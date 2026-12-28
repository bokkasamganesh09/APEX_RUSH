"""APEX RUSH — Persistent Account & Cloud Save Server (HTTP + SQLite)."""

from __future__ import annotations

import hashlib
import hmac
import json
import os
import secrets
import sqlite3
from datetime import datetime, timezone
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any

APP_DIR = Path(__file__).resolve().parent
# Store cloud database outside the app directory so deleting & reinstalling
# the app preserves all player accounts, profiles, cars, and career progress.
CLOUD_DIR = Path.home() / ".apex_rush_cloud"
DB_PATH = CLOUD_DIR / "apex_rush_accounts.db"
PORT = int(os.environ.get("APEX_PORT", "8765"))


def _utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _init_db() -> None:
    CLOUD_DIR.mkdir(parents=True, exist_ok=True)
    with sqlite3.connect(DB_PATH) as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS accounts (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                email TEXT UNIQUE NOT NULL,
                password_hash TEXT NOT NULL,
                salt TEXT NOT NULL,
                account_name TEXT NOT NULL,
                age INTEGER NOT NULL,
                save_json TEXT NOT NULL,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS sessions (
                token TEXT PRIMARY KEY,
                account_id INTEGER NOT NULL,
                created_at TEXT NOT NULL,
                FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE CASCADE
            )
            """
        )
        conn.commit()


def _hash_password(password: str, salt_hex: str) -> str:
    dk = hashlib.pbkdf2_hmac(
        "sha256",
        password.encode("utf-8"),
        bytes.fromhex(salt_hex),
        120_000,
    )
    return dk.hex()


def _db_connect() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


class ApexHandler(SimpleHTTPRequestHandler):
    """Serves static game assets and JSON account/cloud-save endpoints."""

    def __init__(self, *args: Any, **kwargs: Any) -> None:
        super().__init__(*args, directory=str(APP_DIR), **kwargs)

    def end_headers(self) -> None:
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, format: str, *args: Any) -> None:
        # Keep server output concise
        return

    def _send_json(self, status: int, payload: dict[str, Any]) -> None:
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _read_json(self) -> dict[str, Any] | None:
        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            return None
        if length <= 0 or length > 2_000_000:
            return None
        raw = self.rfile.read(length)
        try:
            data = json.loads(raw.decode("utf-8"))
            return data if isinstance(data, dict) else None
        except Exception:
            return None

    def _get_session_account(self, conn: sqlite3.Connection) -> sqlite3.Row | None:
        auth = self.headers.get("Authorization", "")
        if not auth.startswith("Bearer "):
            return None
        token = auth[7:].strip()
        if not token:
            return None
        return conn.execute(
            """
            SELECT a.id, a.email, a.account_name, a.age, a.save_json, a.updated_at
            FROM sessions s
            JOIN accounts a ON a.id = s.account_id
            WHERE s.token = ?
            """,
            (token,),
        ).fetchone()

    def do_GET(self) -> None:
        if self.path == "/api/me":
            with _db_connect() as conn:
                row = self._get_session_account(conn)
                if not row:
                    self._send_json(HTTPStatus.UNAUTHORIZED, {"error": "Invalid or expired session."})
                    return
                self._send_json(
                    HTTPStatus.OK,
                    {
                        "profile": {
                            "email": row["email"],
                            "accountName": row["account_name"],
                            "age": row["age"],
                            "updatedAt": row["updated_at"],
                        },
                        "save": json.loads(row["save_json"]),
                    },
                )
            return

        if self.path == "/api/health":
            self._send_json(HTTPStatus.OK, {"ok": True, "db": str(DB_PATH)})
            return

        super().do_GET()

    def do_POST(self) -> None:
        if self.path == "/api/register":
            data = self._read_json()
            if not data:
                self._send_json(HTTPStatus.BAD_REQUEST, {"error": "Invalid JSON body."})
                return

            email = str(data.get("email", "")).strip().lower()
            password = str(data.get("password", ""))
            account_name = str(data.get("accountName", "")).strip()
            try:
                age = int(data.get("age", 0))
            except (TypeError, ValueError):
                age = 0

            if "@" not in email or "." not in email.split("@")[-1] or len(email) < 5:
                self._send_json(HTTPStatus.BAD_REQUEST, {"error": "Enter a valid Email ID."})
                return
            if len(account_name) < 2 or len(account_name) > 28:
                self._send_json(HTTPStatus.BAD_REQUEST, {"error": "Account Name must be 2-28 characters."})
                return
            if age < 5 or age > 120:
                self._send_json(HTTPStatus.BAD_REQUEST, {"error": "Age must be between 5 and 120."})
                return
            if len(password) < 4:
                self._send_json(HTTPStatus.BAD_REQUEST, {"error": "Password must be at least 4 characters."})
                return

            initial_save = data.get("save")
            if not isinstance(initial_save, dict):
                initial_save = {}
            save_json = json.dumps(initial_save)

            salt = secrets.token_hex(16)
            pw_hash = _hash_password(password, salt)
            now = _utc_now()
            token = secrets.token_urlsafe(32)

            with _db_connect() as conn:
                existing = conn.execute("SELECT id FROM accounts WHERE email = ?", (email,)).fetchone()
                if existing:
                    self._send_json(HTTPStatus.CONFLICT, {"error": "An account with this Email ID already exists. Please sign in."})
                    return

                cur = conn.execute(
                    """
                    INSERT INTO accounts (email, password_hash, salt, account_name, age, save_json, created_at, updated_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (email, pw_hash, salt, account_name, age, save_json, now, now),
                )
                account_id = cur.lastrowid
                conn.execute(
                    "INSERT INTO sessions (token, account_id, created_at) VALUES (?, ?, ?)",
                    (token, account_id, now),
                )
                conn.commit()

            self._send_json(
                HTTPStatus.CREATED,
                {
                    "token": token,
                    "profile": {
                        "email": email,
                        "accountName": account_name,
                        "age": age,
                        "updatedAt": now,
                    },
                    "save": initial_save,
                },
            )
            return

        if self.path == "/api/login":
            data = self._read_json()
            if not data:
                self._send_json(HTTPStatus.BAD_REQUEST, {"error": "Invalid JSON body."})
                return

            email = str(data.get("email", "")).strip().lower()
            password = str(data.get("password", ""))
            if not email or not password:
                self._send_json(HTTPStatus.BAD_REQUEST, {"error": "Email ID and Password are required."})
                return

            with _db_connect() as conn:
                row = conn.execute(
                    "SELECT id, email, password_hash, salt, account_name, age, save_json, updated_at FROM accounts WHERE email = ?",
                    (email,),
                ).fetchone()
                if not row:
                    self._send_json(HTTPStatus.UNAUTHORIZED, {"error": "Invalid Email ID or Password."})
                    return

                candidate = _hash_password(password, row["salt"])
                if not hmac.compare_digest(candidate, row["password_hash"]):
                    self._send_json(HTTPStatus.UNAUTHORIZED, {"error": "Invalid Email ID or Password."})
                    return

                token = secrets.token_urlsafe(32)
                conn.execute(
                    "INSERT INTO sessions (token, account_id, created_at) VALUES (?, ?, ?)",
                    (token, row["id"], _utc_now()),
                )
                conn.commit()

                self._send_json(
                    HTTPStatus.OK,
                    {
                        "token": token,
                        "profile": {
                            "email": row["email"],
                            "accountName": row["account_name"],
                            "age": row["age"],
                            "updatedAt": row["updated_at"],
                        },
                        "save": json.loads(row["save_json"]),
                    },
                )
            return

        if self.path == "/api/logout":
            auth = self.headers.get("Authorization", "")
            if auth.startswith("Bearer "):
                token = auth[7:].strip()
                if token:
                    with _db_connect() as conn:
                        conn.execute("DELETE FROM sessions WHERE token = ?", (token,))
                        conn.commit()
            self._send_json(HTTPStatus.OK, {"ok": True})
            return

        self._send_json(HTTPStatus.NOT_FOUND, {"error": "Unknown endpoint."})

    def do_PUT(self) -> None:
        if self.path == "/api/save":
            data = self._read_json()
            if not data or not isinstance(data.get("save"), dict):
                self._send_json(HTTPStatus.BAD_REQUEST, {"error": "Missing save object."})
                return

            now = _utc_now()
            save_json = json.dumps(data["save"])
            with _db_connect() as conn:
                row = self._get_session_account(conn)
                if not row:
                    self._send_json(HTTPStatus.UNAUTHORIZED, {"error": "Not signed in."})
                    return
                conn.execute(
                    "UPDATE accounts SET save_json = ?, updated_at = ? WHERE id = ?",
                    (save_json, now, row["id"]),
                )
                conn.commit()

            self._send_json(HTTPStatus.OK, {"ok": True, "updatedAt": now})
            return

        self._send_json(HTTPStatus.NOT_FOUND, {"error": "Unknown endpoint."})


def main() -> None:
    _init_db()
    server = ThreadingHTTPServer(("127.0.0.1", PORT), ApexHandler)
    print(f"APEX RUSH server running on http://localhost:{PORT} (DB: {DB_PATH})", flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()

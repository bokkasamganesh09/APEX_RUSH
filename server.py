"""APEX RUSH — Persistent Account & Cloud Save Server (HTTP + SQLite)."""

from __future__ import annotations

import hashlib
import hmac
import json
import os
import re
import secrets
import sqlite3
import string
import threading
import time
from contextlib import contextmanager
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

ROOMS: dict[str, dict[str, Any]] = {}
ROOMS_LOCK = threading.Lock()


def _prune_rooms() -> None:
    now = time.time()
    stale_codes = []
    for code, room in ROOMS.items():
        room["players"] = {
            pid: p for pid, p in room["players"].items()
            if now - p.get("lastSeen", 0) < 30.0
        }
        if not room["players"] or (now - room.get("updatedAt", 0) > 600.0):
            stale_codes.append(code)
    for code in stale_codes:
        ROOMS.pop(code, None)


def _room_summary(room: dict[str, Any]) -> dict[str, Any]:
    return {
        "code": room["code"],
        "trackId": room["trackId"],
        "laps": room["laps"],
        "status": room["status"],
        "hostId": room["hostId"],
        "players": [
            {
                "id": p["id"],
                "name": p["name"],
                "carId": p["carId"],
                "style": p["style"],
                "z": p.get("z", 0),
                "offset": p.get("offset", 0),
                "speed": p.get("speed", 0),
                "lap": p.get("lap", 1),
                "totalProgress": p.get("totalProgress", 0),
                "nitroActive": p.get("nitroActive", False),
                "braking": p.get("braking", False),
                "finished": p.get("finished", False),
                "finishTime": p.get("finishTime", 0),
            }
            for p in room["players"].values()
        ],
    }


def _utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _init_db() -> None:
    CLOUD_DIR.mkdir(parents=True, exist_ok=True)
    with _db_connect() as conn:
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


@contextmanager
def _db_connect():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    try:
        yield conn
        conn.commit()
    finally:
        conn.close()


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

        if self.path == "/api/rooms":
            with ROOMS_LOCK:
                _prune_rooms()
                rooms_list = [
                    {
                        "code": r["code"],
                        "trackId": r["trackId"],
                        "laps": r["laps"],
                        "status": r["status"],
                        "playerCount": len(r["players"]),
                        "hostName": next(iter(r["players"].values()))["name"] if r["players"] else "HOST",
                    }
                    for r in ROOMS.values()
                ]
            self._send_json(HTTPStatus.OK, {"rooms": rooms_list})
            return

        if self.path == "/api/leaderboard":
            with _db_connect() as conn:
                rows = conn.execute(
                    "SELECT account_name, save_json FROM accounts ORDER BY id ASC LIMIT 50"
                ).fetchall()
            board = []
            for r in rows:
                try:
                    sv = json.loads(r["save_json"])
                except Exception:
                    sv = {}
                st = sv.get("stats", {})
                board.append({
                    "name": r["account_name"],
                    "level": sv.get("level", 1),
                    "wins": st.get("wins", 0),
                    "races": st.get("races", 0),
                    "topSpeedKmh": st.get("topSpeedKmh", 0),
                    "stars": sum((sv.get("levelProgress", {}).get("stars") or {}).values()),
                })
            board.sort(key=lambda x: (x["wins"], x["stars"], x["level"], x["topSpeedKmh"]), reverse=True)
            self._send_json(HTTPStatus.OK, {"leaderboard": board[:15]})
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

            raw_id = str(data.get("email", "")).strip()
            email = raw_id.lower() if "@" in raw_id else re.sub(r"[\s\-()]+", "", raw_id)
            password = str(data.get("password", ""))
            account_name = str(data.get("accountName", "")).strip()
            try:
                age = int(data.get("age", 0))
            except (TypeError, ValueError):
                age = 0

            is_email = "@" in email and "." in email.split("@")[-1] and len(email) >= 5
            is_phone = bool(re.fullmatch(r"\+?\d{8,15}", email))
            if not is_email and not is_phone:
                self._send_json(HTTPStatus.BAD_REQUEST, {"error": "Enter a valid Gmail/Email ID or 8-15 digit Mobile Number."})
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
                    self._send_json(HTTPStatus.CONFLICT, {"error": "An account with this Email/Mobile already exists. Please sign in."})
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

            raw_id = str(data.get("email", "")).strip()
            email = raw_id.lower() if "@" in raw_id else re.sub(r"[\s\-()]+", "", raw_id)
            password = str(data.get("password", ""))
            if not email or not password:
                self._send_json(HTTPStatus.BAD_REQUEST, {"error": "Email/Mobile and Password are required."})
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

        if self.path == "/api/rooms/create":
            data = self._read_json() or {}
            name = str(data.get("name", "DRIVER")).strip()[:20] or "DRIVER"
            car_id = str(data.get("carId", "solaris"))
            style = data.get("style") if isinstance(data.get("style"), dict) else {}
            track_id = str(data.get("trackId", "coastal"))
            laps = max(1, min(5, int(data.get("laps", 2) or 2)))
            with ROOMS_LOCK:
                _prune_rooms()
                code = "".join(secrets.choice("ABCDEFGHJKLMNPQRSTUVWXYZ23456789") for _ in range(4))
                while code in ROOMS:
                    code = "".join(secrets.choice("ABCDEFGHJKLMNPQRSTUVWXYZ23456789") for _ in range(4))
                pid = secrets.token_hex(6)
                ROOMS[code] = {
                    "code": code,
                    "trackId": track_id,
                    "laps": laps,
                    "status": "waiting",
                    "hostId": pid,
                    "updatedAt": time.time(),
                    "players": {
                        pid: {
                            "id": pid,
                            "name": name,
                            "carId": car_id,
                            "style": style,
                            "lastSeen": time.time(),
                        }
                    },
                }
                summary = _room_summary(ROOMS[code])
            self._send_json(HTTPStatus.CREATED, {"code": code, "playerId": pid, "room": summary})
            return

        if self.path == "/api/rooms/join":
            data = self._read_json() or {}
            code = str(data.get("code", "")).strip().upper()
            name = str(data.get("name", "DRIVER")).strip()[:20] or "DRIVER"
            car_id = str(data.get("carId", "solaris"))
            style = data.get("style") if isinstance(data.get("style"), dict) else {}
            with ROOMS_LOCK:
                _prune_rooms()
                room = ROOMS.get(code)
                if not room:
                    self._send_json(HTTPStatus.NOT_FOUND, {"error": f"Room {code} not found."})
                    return
                if len(room["players"]) >= 8:
                    self._send_json(HTTPStatus.CONFLICT, {"error": "Room is full (max 8 drivers)."})
                    return
                pid = secrets.token_hex(6)
                room["players"][pid] = {
                    "id": pid,
                    "name": name,
                    "carId": car_id,
                    "style": style,
                    "lastSeen": time.time(),
                }
                room["updatedAt"] = time.time()
                summary = _room_summary(room)
            self._send_json(HTTPStatus.OK, {"code": code, "playerId": pid, "room": summary})
            return

        if self.path == "/api/rooms/start":
            data = self._read_json() or {}
            code = str(data.get("code", "")).strip().upper()
            pid = str(data.get("playerId", ""))
            with ROOMS_LOCK:
                room = ROOMS.get(code)
                if not room:
                    self._send_json(HTTPStatus.NOT_FOUND, {"error": "Room not found."})
                    return
                if room["hostId"] != pid:
                    self._send_json(HTTPStatus.FORBIDDEN, {"error": "Only the host can start the race."})
                    return
                room["status"] = "racing"
                room["updatedAt"] = time.time()
                summary = _room_summary(room)
            self._send_json(HTTPStatus.OK, {"room": summary})
            return

        if self.path == "/api/rooms/sync":
            data = self._read_json() or {}
            code = str(data.get("code", "")).strip().upper()
            pid = str(data.get("playerId", ""))
            with ROOMS_LOCK:
                _prune_rooms()
                room = ROOMS.get(code)
                if not room:
                    self._send_json(HTTPStatus.NOT_FOUND, {"error": "Room closed."})
                    return
                p = room["players"].get(pid)
                if p:
                    p["lastSeen"] = time.time()
                    for k in ("z", "offset", "speed", "lap", "totalProgress", "nitroActive", "braking", "finished", "finishTime"):
                        if k in data:
                            p[k] = data[k]
                room["updatedAt"] = time.time()
                summary = _room_summary(room)
            self._send_json(HTTPStatus.OK, {"room": summary})
            return

        if self.path == "/api/rooms/leave":
            data = self._read_json() or {}
            code = str(data.get("code", "")).strip().upper()
            pid = str(data.get("playerId", ""))
            with ROOMS_LOCK:
                room = ROOMS.get(code)
                if room and pid in room["players"]:
                    room["players"].pop(pid, None)
                    if not room["players"]:
                        ROOMS.pop(code, None)
                    elif room["hostId"] == pid:
                        room["hostId"] = next(iter(room["players"].keys()))
            self._send_json(HTTPStatus.OK, {"ok": True})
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

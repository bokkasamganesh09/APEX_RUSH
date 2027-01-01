"""APEX RUSH automated health, syntax, DOM-ID, and server API test suite."""

from __future__ import annotations

import json
import re
import subprocess
import sys
import tempfile
import threading
import time
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def check_js_syntax() -> None:
    js_files = sorted((ROOT / "js").glob("*.js"))
    assert js_files, "No JS files found in js/"
    for js in js_files:
        res = subprocess.run(["node", "--check", str(js)], capture_output=True, text=True)
        if res.returncode != 0:
            raise AssertionError(f"Syntax error in {js.name}:\n{res.stderr}")
    print(f"OK: {len(js_files)} JS files passed node --check")


def check_dom_ids() -> None:
    html = (ROOT / "index.html").read_text(encoding="utf-8")
    dynamic_ids = {"btnGarageRace", "btnEquipCar", "btnBuyCar"}
    missing = []
    for js in sorted((ROOT / "js").glob("*.js")):
        txt = js.read_text(encoding="utf-8")
        for m in re.finditer(r"getElementById\(['\"]([a-zA-Z0-9_-]+)['\"]\)", txt):
            el_id = m.group(1)
            if el_id in dynamic_ids:
                continue
            if not re.search(rf"""id=['"]{re.escape(el_id)}['"]""", html):
                missing.append(f"{js.name}: #{el_id}")
    if missing:
        raise AssertionError("Missing DOM IDs referenced in JS:\n" + "\n".join(missing))
    print("OK: All getElementById references exist in index.html")


def check_server_apis() -> None:
    sys.path.insert(0, str(ROOT))
    import server as srv  # noqa: PLC0415

    with tempfile.TemporaryDirectory() as tmp:
        srv.CLOUD_DIR = Path(tmp)
        srv.DB_PATH = Path(tmp) / "test_accounts.db"
        srv._init_db()
        httpd = srv.ThreadingHTTPServer(("127.0.0.1", 0), srv.ApexHandler)
        port = httpd.server_address[1]
        th = threading.Thread(target=httpd.serve_forever, daemon=True)
        th.start()
        try:
            base = f"http://127.0.0.1:{port}"
            with urllib.request.urlopen(f"{base}/api/health", timeout=5) as r:
                assert r.status == 200
            req = urllib.request.Request(
                f"{base}/api/register",
                data=json.dumps({
                    "email": "ci.racer@apexrush.io",
                    "accountName": "CI_RACER",
                    "age": 22,
                    "password": "secret123",
                    "save": {"cash": 5000, "level": 2},
                }).encode("utf-8"),
                headers={"Content-Type": "application/json"},
                method="POST",
            )
            with urllib.request.urlopen(req, timeout=5) as r:
                reg = json.loads(r.read().decode("utf-8"))
                assert reg["profile"]["accountName"] == "CI_RACER"

            req_room = urllib.request.Request(
                f"{base}/api/rooms/create",
                data=json.dumps({"name": "CI_RACER", "trackId": "alpine", "laps": 2}).encode("utf-8"),
                headers={"Content-Type": "application/json"},
                method="POST",
            )
            with urllib.request.urlopen(req_room, timeout=5) as r:
                room = json.loads(r.read().decode("utf-8"))
                assert len(room["code"]) == 4

            # Also verify mobile-number registration works and preserves schema
            req_mob = urllib.request.Request(
                f"{base}/api/register",
                data=json.dumps({
                    "email": "9876543210",
                    "accountName": "MOB_RACER",
                    "age": 25,
                    "password": "pass1234",
                    "save": {"cash": 2500, "level": 1},
                }).encode("utf-8"),
                headers={"Content-Type": "application/json"},
                method="POST",
            )
            with urllib.request.urlopen(req_mob, timeout=5) as r:
                mob = json.loads(r.read().decode("utf-8"))
                assert mob["profile"]["accountName"] == "MOB_RACER"
            print("OK: Cloud account (Email + Mobile), SQLite save, and online multiplayer APIs passed")
        finally:
            httpd.shutdown()
            httpd.server_close()


def main() -> None:
    check_js_syntax()
    check_dom_ids()
    check_server_apis()
    print("ALL CHECKS PASSED")


if __name__ == "__main__":
    main()

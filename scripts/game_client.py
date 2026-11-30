"""Tiny stdlib client shared by the headless playtest scripts."""

from __future__ import annotations

import json
import os
import urllib.error
import urllib.request

BASE = os.environ.get("API_BASE", "http://localhost:3001")


class ApiError(RuntimeError):
    pass


def post(action, code=None, token=None, **payload):
    body = json.dumps({"action": action, "code": code, "token": token, **payload}).encode()
    req = urllib.request.Request(
        f"{BASE}/api/game",
        data=body,
        headers={"content-type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=20) as response:
            return json.loads(response.read())
    except urllib.error.HTTPError as exc:
        detail = json.loads(exc.read().decode()).get("error", str(exc))
        raise ApiError(f"{action}: {detail}") from exc


game_post = post


def game_state(code, token=None, since=0):
    params = f"code={code}&since={since}"
    if token:
        params += f"&token={token}"
    with urllib.request.urlopen(f"{BASE}/api/game?{params}", timeout=20) as response:
        return json.loads(response.read())


def check(condition, message):
    if not condition:
        raise AssertionError(message)

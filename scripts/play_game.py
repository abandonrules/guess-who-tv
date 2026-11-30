#!/usr/bin/env python3
"""Headless playtest of the real API.

Creates N players, joins them to stock characters, starts a game and plays turns using the
published rules: pick a friend, ask a catalogue question, the friend answers truthfully from
their own card, apply the answer, then accuse when one suspect remains. Prints a play-by-play
and asserts the privacy/scoring invariants. No third-party packages required.

    PORT=3001 node server/dev.js
    python3 scripts/play_game.py --players 5

Set API_BASE to test a deployed instance.
"""

from __future__ import annotations

import argparse
import json
import os
import random
import urllib.error
import urllib.request

BASE = os.environ.get("API_BASE", "http://localhost:3001")
ROOM_CODE = None
QUESTIONS = [
    ("row-top", "top row"),
    ("row-middle", "middle row"),
    ("row-bottom", "bottom row"),
    ("glasses", "glasses"),
    ("hat", "hat"),
    ("beard", "beard"),
    ("person", "person"),
    ("animal", "animal"),
    ("object", "object"),
]


class GameError(RuntimeError):
    pass


def post(action, token=None, **payload):
    body = json.dumps({"action": action, "token": token, "code": ROOM_CODE, **payload}).encode()
    req = urllib.request.Request(
        f"{BASE}/api/game",
        data=body,
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=20) as response:
            return json.loads(response.read())
    except urllib.error.HTTPError as exc:
        detail = json.loads(exc.read().decode()).get("error", str(exc))
        raise GameError(f"{action}: {detail}") from exc


def snapshot(code, token):
    with urllib.request.urlopen(f"{BASE}/api/game?code={code}&token={token}&since=0", timeout=20) as response:
        return json.loads(response.read())


def check(condition, message):
    if not condition:
        raise AssertionError(message)


def answer_truthfully(state, secret_id):
    """The target answers from their own secret card; the harness remembers the choice from join."""
    card = next((c for c in state["board"] if c["id"] == secret_id), None)
    check(card is not None, "target's own card is missing from the public board")
    return card


def pick_question(state, target_id, private):
    """Choose the catalogue question that best splits this player's current board."""
    eliminated = private["boards"].get(target_id, [])
    candidates = [c for c in state["board"] if c["id"] not in eliminated]
    if len(candidates) <= 1:
        return None
    best = None
    best_balance = -1
    for qid, label in QUESTIONS:
        if qid.startswith("row-"):
            wanted = {"row-top": 0, "row-middle": 1, "row-bottom": 2}[qid]
            matches = sum(1 for c in candidates if c["row"] == wanted)
        elif qid == "person" or qid == "animal" or qid == "object":
            matches = sum(1 for c in candidates if c["category"] == qid)
        else:
            matches = sum(1 for c in candidates if c["traits"].get(qid))
        balance = min(matches, len(candidates) - matches)
        if balance > best_balance:
            best_balance = balance
            best = (qid, label)
    return best


def play(players_count, max_rounds=3, spread_points=False, ai_count=0):
    global ROOM_CODE
    random.seed(7)
    rng = random.Random(42)
    code = post("create")["code"]
    ROOM_CODE = code
    players = []
    for i in range(players_count):
        result = post("join", name=f"Human{i}", characterId=f"stock-{i + 1:02d}")
        players.append({
            "token": result["token"],
            "id": result["playerId"],
            "name": f"Human{i}",
            "secret": f"stock-{i + 1:02d}",
        })
    if ai_count:
        post("add-ai", count=ai_count)
    print(f"Room {code}: {players_count} humans + {ai_count} AI joined")

    state = post("start")["state"]
    check(len(state["board"]) == 31, "board must have 31 cards")
    check([sum(1 for c in state["board"] if c["row"] == row) for row in range(3)] == [7, 10, 14], "bad row sizes")
    print("Board: 31 cards in rows 7/10/14")

    turns = 0
    redeals = 0
    wrong_guesses = 0
    asked = 0

    while state["phase"] == "playing" and turns < players_count * 12:
        active = state["players"][state["activeIndex"]]
        if active.get("isAI"):
            state = post("next")["state"]  # the server plays the AI turn
            continue
        me = next(p for p in players if p["id"] == active["id"])
        view = snapshot(code, me["token"])
        mine = view["private"]
        state = view["state"]

        unsolved_others = [p for p in state["players"] if p["id"] != active["id"] and not p["found"]]
        if not unsolved_others:
            print("All other characters found — redealing identities")
            post("redeal")
            state = snapshot(code, me["token"])["state"]
            redeals += 1
            if redeals >= max_rounds:
                break
            continue

        # Prefer a friend whose board we have already narrowed, otherwise a random one.
        target = max(
            unsolved_others,
            key=lambda p: len(mine["boards"].get(p["id"], [])),
        )
        if rng.random() < 0.35:
            target = rng.choice(unsolved_others)

        data = post("select-target", token=me["token"], targetId=target["id"])
        state, mine = data["state"], data["private"]
        turns += 1

        for _ in range(1):  # a question spends the turn; one per turn
            data = snapshot(code, me["token"])
            state, mine = data["state"], data["private"]
            question = pick_question(state, target["id"], mine)
            if question is None:
                break
            qid, label = question
            target_player = next((p for p in players if p["id"] == target["id"]), None)
            asked_result = post("ask", token=me["token"], questionId=qid)
            state = asked_result["state"]
            if target.get("isAI"):
                # The server answers for the AI and applies the catalogue answer.
                asked += 1
                continue
            card = answer_truthfully(state, target_player["secret"])
            if qid.startswith("row-"):
                answer = "yes" if card["row"] == {"row-top": 0, "row-middle": 1, "row-bottom": 2}[qid] else "no"
            elif qid in ("person", "animal", "object"):
                answer = "yes" if card["category"] == qid else "no"
            else:
                answer = "yes" if card["traits"].get(qid) else "no"
            data = post("answer", token=target_player["token"], answer=answer)
            state = data["state"]
            # Catalogue answers are cross-applied by the server when the answer is recorded.
            asked += 1

        # Asking spends the turn; rotate back to the asker before accusing on the next turn.
        for _ in range(len(players) + 1):
            current = state["players"][state["activeIndex"]]
            if current["id"] == active["id"] or state["phase"] != "playing":
                break
            state = post("next")["state"]

        data = snapshot(code, me["token"])
        state, mine = data["state"], data["private"]
        for _ in range(12):
            if state["players"][state["activeIndex"]]["id"] == me["id"] or state["phase"] != "playing":
                break
            state = post("next")["state"]
        if state["players"][state["activeIndex"]]["id"] == me["id"]:
            post("select-target", token=me["token"], targetId=target["id"])
            state = snapshot(code, me["token"])["state"]
        remaining = [c for c in state["board"] if c["id"] not in mine["boards"].get(target["id"], [])]
        if len(remaining) != 1:
            print(f"  {active['name']} could not isolate {target['name']}: {len(remaining)} suspects left")
            if not remaining:
                raise AssertionError("no suspects left — question logic crossed off the answer")
            chosen = rng.choice(remaining)
        else:
            chosen = remaining[0]

        if spread_points and active["score"] >= 1:
            # Deliberately pass so a different player scores; used to reach the redeal path.
            target_player = next(p for p in players if p["id"] == target["id"])
            chosen = next(c for c in state["board"] if c["id"] != target_player["secret"])

        result = post("accuse", token=me["token"], targetId=target["id"], cardId=chosen["id"])
        state = result["state"]
        found = next(p for p in state["players"] if p["id"] == target["id"])["found"]
        if not found:
            wrong_guesses += 1
        print(f"  {active['name']} accused {target['name']} of {chosen['name']}: {'CORRECT' if found else 'wrong'}")

        # Privacy invariants after every action.
        blob = json.dumps(state)
        check('"boards"' not in blob, "private boards leaked into public state")
        check('"characterId"' not in blob, "chosen cards leaked into public state")
        check('"humanName"' not in blob, "human names leaked into public state")
        check(all(p["photoId"] is None for p in state["players"]), "player cards must not reveal identities")
        check(len(state["board"]) == 31, "board size changed")

    print(
        f"Finished phase={state['phase']} round={state['round']} turns={turns} "
        f"questions={asked} wrong={wrong_guesses} redeals={redeals}"
    )
    print("Scores:", {p["name"]: p["score"] for p in state["players"]})
    return state


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--players", type=int, default=5)
    parser.add_argument("--spread", action="store_true", help="spread points to reach the redeal path")
    parser.add_argument("--ai", type=int, default=0, help="number of AI players the host adds")
    args = parser.parse_args()
    final = play(args.players, spread_points=args.spread, ai_count=args.ai)
    if final["phase"] == "finished":
        winner = next(p for p in final["players"] if p["id"] == final["winnerId"])
        print("Winner:", winner["name"])

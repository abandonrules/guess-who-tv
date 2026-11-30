#!/usr/bin/env python3
"""Headless three-human playthrough of the real API.

Controls every player, makes all guesses and answers public (they are in the state log),
allows a person guess at any time, and keeps asking about food, colour, hobby and person
traits. No dependencies beyond the Python standard library.

    PORT=3001 node server/dev.js
    python3 scripts/play_three.py
"""

from __future__ import annotations

import json
import os
import urllib.request

BASE = os.environ.get("API_BASE", "http://localhost:3001")
ROOM_CODE = None
FOODS = ["pizza", "burger", "sushi", "tacos", "noodles", "icecream", "donut", "cake", "salad", "apple", "grapes", "cheese", "shrimp", "popcorn", "chocolate"]
COLORS = ["red", "blue", "green", "yellow", "purple", "orange", "black", "white"]
HOBBIES = ["reading", "music", "sports", "cooking", "gardening", "gaming", "painting", "hiking"]


def post(action, token=None, **payload):
    body = json.dumps({"action": action, "token": token, "code": ROOM_CODE, **payload}).encode()
    req = urllib.request.Request(f"{BASE}/api/game", data=body, headers={"content-type": "application/json"}, method="POST")
    with urllib.request.urlopen(req, timeout=20) as response:
        return json.loads(response.read())


def view(code, token):
    with urllib.request.urlopen(f"{BASE}/api/game?code={code}&token={token}&since=0", timeout=20) as response:
        return json.loads(response.read())


def question_truth(card, target, qid):
    """Truth for a catalogue question, from the target's own card/attributes."""
    if qid.startswith("row-"):
        return card["row"] == {"top": 0, "middle": 1, "bottom": 2}[qid[4:]]
    if qid.startswith("food-"):
        return target["favoriteFood"] == qid[5:]
    if qid.startswith("color-"):
        return target["favoriteColor"] == qid[6:]
    if qid.startswith("hobby-"):
        return target["hobby"] == qid[6:]
    if qid in ("glasses", "hat", "beard"):
        return bool(card["traits"].get(qid))
    if qid in ("person", "animal", "object"):
        return card["category"] == qid
    raise ValueError(qid)


def pick_question(cards, target, card_by_id):
    best = None
    best_balance = -1
    for qid in [
        "row-top", "row-middle", "row-bottom", "glasses", "hat", "beard", "person", "animal", "object",
        *[f"food-{food}" for food in FOODS],
        *[f"color-{color}" for color in COLORS],
        *[f"hobby-{hobby}" for hobby in HOBBIES],
    ]:
        answers = [question_truth(card_by_id[c["id"]], target, qid) for c in cards]
        yes = sum(answers)
        balance = min(yes, len(answers) - yes)
        if balance > best_balance:
            best_balance = balance
            best = qid
    return best


def play():
    global ROOM_CODE
    code = post("create")["code"]
    ROOM_CODE = code
    players = []
    for index in range(3):
        card_choices = [f"stock-{index * 3 + n + 1:02d}" for n in range(3)]
        food_choices = FOODS[index * 3 : index * 3 + 3]
        joined = post(
            "join", code=code, name=f"Player{index}", cardChoices=card_choices, foodChoices=food_choices,
            favoriteColor=COLORS[index], hobby=HOBBIES[index],
        )
        players.append({"token": joined["token"], "id": joined["playerId"], "name": f"Player{index}"})
    print(f"Room {code}: 3 players joined")
    state = post("start", code)["state"]
    print("Board:", len(state["board"]), "cards")

    guesses = 0
    questions = 0
    for turn in range(40):
        if state["phase"] != "playing":
            break
        active = state["players"][state["activeIndex"]]
        actor = next(p for p in players if p["id"] == active["id"])
        mine = view(code, actor["token"])["private"]
        secrets = {}
        for player in players:
            secrets[player["id"]] = view(code, player["token"])["private"]

        candidates = [p for p in state["players"] if p["id"] != actor["id"] and not p["found"]]
        if not candidates:
            post("next", code)
            state = view(code, actor["token"])["state"]
            continue
        target = candidates[turn % len(candidates)]
        target_private = secrets[target["id"]]
        card_by_id = {card["id"]: card for card in state["board"]}
        eliminated = mine["boards"].get(target["id"], [])
        remaining = [card for card in state["board"] if card["id"] not in eliminated]

        # A person guess is allowed at any time; prefer it when the deck is narrow.
        if remaining and (len(remaining) == 1 or (turn % 4 == 3 and len(remaining) <= 8)):
            chosen = remaining[0] if len(remaining) == 1 else remaining[turn % len(remaining)]
            post("select-target", actor["token"], code=code, targetId=target["id"])
            result = post("accuse", actor["token"], code=code, targetId=target["id"], cardId=chosen["id"])
            state = result["state"]
            correct = next(p for p in state["players"] if p["id"] == target["id"])["found"]
            guesses += 1
            print(f"  {actor['name']} publicly guesses {target['name']} = {chosen['name']}: {'CORRECT' if correct else 'wrong'}")
            continue

        qid = pick_question(remaining, target_private, card_by_id)
        post("select-target", actor["token"], code=code, targetId=target["id"])
        asked = post("ask", actor["token"], code=code, questionId=qid)
        state = asked["state"]
        last = state["questionLog"][-1]
        questions += 1
        print(f"  {actor['name']} asks {target['name']}: {last['question']} -> {last['answer'].upper()}")

    final = view(code, players[0]["token"])["state"]
    print("Public guesses:", len(final["guessLog"]), "public answers:", len(final["questionLog"]))
    print("Scores:", {p["name"]: p["score"] for p in final["players"]})
    print("Winner:", next((p["name"] for p in final["players"] if p["id"] == final["winnerId"]), "none"))
    assert final["guessLog"], "at least one public guess was recorded"
    assert final["questionLog"], "at least one public answer was recorded"


if __name__ == "__main__":
    play()

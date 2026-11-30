import { QUESTIONS, matchesQuestion } from '../shared/questions.js';
import { selectTarget, askQuestion, answerQuestion, accuse, nextTurn } from './_lib.js';

function chooseQuestion(room, asker, targetId) {
  const removed = asker.boards[targetId] ?? [];
  const candidates = room.board
    .filter((card) => !removed.includes(card.id))
    .map((card) => ({ ...card, food: room.cardFoods[card.id] }));
  let best = null;
  let bestBalance = 0;
  for (const question of QUESTIONS) {
    const yes = candidates.filter((card) => matchesQuestion(card, question)).length;
    const balance = Math.min(yes, candidates.length - yes);
    if (balance > bestBalance) {
      bestBalance = balance;
      best = question;
    }
  }
  return best;
}

function aiAnswer(room, target, question) {
  const card = room.board.find((entry) => entry.id === target.characterId);
  if (!card) return 'no';
  return matchesQuestion({ ...card, food: room.cardFoods[card.id] }, question) ? 'yes' : 'no';
}

// Drives all consecutive AI turns after a state change. Stops as soon as a human is needed.
export function runAI(room) {
  for (let guard = 0; guard < 24; guard += 1) {
    if (room.phase !== 'playing') return;
    const active = room.players[room.activeIndex];
    if (!active?.isAI) return;
    if (room.turn.awaitingAnswer) return; // waiting on a human

    const target = room.players.find((player) => player.id === room.turn.targetId) ?? null;

    if (!target) {
      const candidates = room.players.filter((player) => player.id !== active.id && !player.found);
      if (!candidates.length) return;
      const solvable = candidates.find((candidate) => {
        const removed = active.boards[candidate.id] ?? [];
        return room.board.length - removed.length === 1;
      });
      selectTarget(room, active, (solvable ?? candidates[0]).id);
      continue;
    }

    const removed = active.boards[target.id] ?? [];
    const remaining = room.board.filter((card) => !removed.includes(card.id));

    if (!room.turn.question) {
      if (remaining.length === 1 && !target.found) {
        accuse(room, active, target.id, remaining[0].id);
        continue;
      }
      const question = chooseQuestion(room, active, target.id);
      if (!question) {
        nextTurn(room);
        continue;
      }
      askQuestion(room, active, question.id, null);
      if (room.turn.awaitingAnswer && target.isAI) {
        answerQuestion(room, target, aiAnswer(room, target, question));
      }
      continue;
    }

    if (room.turn.awaitingAnswer && target.isAI) {
      // The ask hook normally answers AI targets; this is a safety net.
      const question = QUESTIONS.find((entry) => entry.label === room.turn.question);
      if (!question) return;
      answerQuestion(room, target, aiAnswer(room, target, question));
      continue;
    }
    return;
  }
}

import { QUESTIONS, matchesQuestion } from '../shared/questions.js';
import { selectTarget, askQuestion, answerQuestion, accuse, nextTurn } from './_lib.js';

function chooseQuestion(room, asker, targetId) {
  const removed = asker.boards[targetId] ?? [];
  const candidates = room.board
    .filter((card) => !removed.includes(card.id))
    .map((card) => ({
      ...card,
      food: room.cardFoods[card.id],
      color: room.cardColors[card.id],
      hobby: room.cardHobbies[card.id],
    }));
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
  const answerable = matchesQuestion(
    { ...card, food: room.cardFoods[card.id], color: room.cardColors[card.id], hobby: room.cardHobbies[card.id] },
    question,
  );
  return answerable ? 'yes' : 'no';
}

// One visible AI action per call. Returns the log entry, or null if a human is needed.
export function stepAI(room) {
  if (room.phase !== 'playing') return null;
  const active = room.players[room.activeIndex];
  if (!active?.isAI) return null;

  if (room.turn.awaitingAnswer) {
    if (!room.turn.targetId) return null;
    const waiting = room.players.find((player) => player.id === room.turn.targetId);
    if (!waiting?.isAI) return null; // human owes the answer
    const question = QUESTIONS.find((entry) => entry.id === room.turn.questionId || entry.label === room.turn.question);
    const answer = question ? aiAnswer(room, waiting, question) : 'no';
    answerQuestion(room, waiting, answer);
    return { actor: active.name, action: 'answered', detail: `${question?.label ?? 'question'} — ${answer}`, round: room.round };
  }

  const target = room.players.find((player) => player.id === room.turn.targetId) ?? null;
  if (!target) {
    const candidates = room.players.filter((player) => player.id !== active.id && !player.found);
    if (!candidates.length) return null;
    const chosen = candidates[0];
    selectTarget(room, active, chosen.id);
    return { actor: active.name, action: 'questioning', detail: chosen.name, round: room.round };
  }

  const removed = active.boards[target.id] ?? [];
  const remaining = room.board.filter((card) => !removed.includes(card.id));
  if (!room.turn.question) {
    if (remaining.length === 1 && !target.found) {
      const card = remaining[0];
      const correct = card.id === target.characterId;
      accuse(room, active, target.id, card.id);
      return { actor: active.name, action: 'guessed', detail: `${target.name} = ${card.name} (${correct ? 'correct' : 'wrong'})`, round: room.round };
    }
    const question = chooseQuestion(room, active, target.id);
    if (!question) {
      nextTurn(room);
      return { actor: active.name, action: 'passed', detail: '', round: room.round };
    }
    askQuestion(room, active, question.id, null);
    return { actor: active.name, action: 'asked', detail: `${target.name}: ${question.label}`, round: room.round };
  }
  return null;
}

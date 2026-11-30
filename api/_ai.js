import { QUESTIONS, matchesQuestion, questionById } from '../shared/questions.js';
import { selectTarget, askQuestion, answerQuestion, accuse, nextTurn } from './_lib.js';

function enrichedCard(room, card) {
  return {
    ...card,
    food: room.cardFoods[card.id],
    color: room.cardColors[card.id],
    hobby: room.cardHobbies[card.id],
  };
}

// AI reads the public question log as well as its own swipes.
export function knownEliminations(room, asker, targetId) {
  const removed = new Set(asker.boards[targetId] ?? []);
  for (const entry of room.questionLog) {
    if (entry.targetId !== targetId) continue;
    const question = questionById(entry.questionId);
    if (!question || question.trait === 'food') continue; // food removes tokens, not cards
    for (const card of room.board) {
      if (matchesQuestion(enrichedCard(room, card), question) !== (entry.answer === 'yes')) removed.add(card.id);
    }
  }
  return removed;
}

function chooseQuestion(room, asker, targetId) {
  const removed = knownEliminations(room, asker, targetId);
  const alreadyAsked = new Set(
    room.questionLog
      .filter((entry) => entry.targetId === targetId)
      .map((entry) => entry.questionId)
      .filter(Boolean),
  );
  const candidates = room.board
    .filter((card) => !removed.has(card.id))
    .map((card) => ({
      ...card,
      food: room.cardFoods[card.id],
      color: room.cardColors[card.id],
      hobby: room.cardHobbies[card.id],
    }));
  let best = null;
  let bestBalance = 0;
  for (const question of QUESTIONS) {
    if (alreadyAsked.has(question.id)) continue;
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
  const answerable = matchesQuestion(enrichedCard(room, card), question);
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
    return { actor: active.humanName ?? active.name, action: 'answered', detail: `${question?.label ?? 'question'} — ${answer}`, round: room.round };
  }

  const target = room.players.find((player) => player.id === room.turn.targetId) ?? null;
  if (!target) {
    const candidates = room.players.filter((player) => player.id !== active.id && !player.found);
    if (!candidates.length) return null;
    const aiCandidates = candidates.filter((player) => player.isAI);
    const pool = aiCandidates.length && Math.random() < 0.7 ? aiCandidates : candidates;
    const chosen = pool[Math.floor(Math.random() * pool.length)];
    selectTarget(room, active, chosen.id);
    const display = chosen.humanName ?? chosen.name;
    return { actor: active.humanName ?? active.name, action: 'questioning', detail: display, round: room.round };
  }

  const removed = knownEliminations(room, active, target.id);
  const remaining = room.board.filter((card) => !removed.has(card.id));
  if (!room.turn.question) {
    if (remaining.length === 1 && !target.found) {
      const card = remaining[0];
      const correct = card.id === target.characterId;
      accuse(room, active, target.id, card.id);
      return { actor: active.humanName ?? active.name, action: 'guessed', detail: `${target.humanName ?? target.name} = ${card.name} (${correct ? 'correct' : 'wrong'})`, round: room.round };
    }
    const question = chooseQuestion(room, active, target.id);
    if (!question) {
      nextTurn(room);
      return { actor: active.humanName ?? active.name, action: 'passed', detail: '', round: room.round };
    }
    askQuestion(room, active, question.id, null);
    return { actor: active.humanName ?? active.name, action: 'asked', detail: `${target.humanName ?? target.name}: ${question.label}`, round: room.round };
  }
  return null;
}

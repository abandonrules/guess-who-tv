import { useEffect, useState } from 'react';
import { QUESTIONS, matchesQuestion } from '../../shared/questions.js';
import { Avatar } from '../components/Avatar';
import { photoUrl, type BoardCard, type GameResponse, type PlayerState, type PrivateState, type RoomState } from '../types';

type Post = (action: string, payload?: Record<string, unknown>) => Promise<GameResponse>;

interface Props {
  state: RoomState;
  mine: PrivateState;
  me: PlayerState;
  isActive: boolean;
  post: Post;
}

function CardImage({ card, size = 56 }: { card: BoardCard; size?: number }) {
  const url = photoUrl(card.photoId);
  if (url) return <img className="card-image" style={{ width: size, height: size }} src={url} alt={card.name} />;
  return <div className="card-image card-blank" style={{ width: size, height: size }}>{card.name.slice(0, 1).toUpperCase()}</div>;
}

export function Investigate({ state, mine, me, isActive, post }: Props) {
  const review = state.review?.askerId === me.id ? state.review : null;
  const targetId = state.turn.targetId ?? review?.targetId ?? null;
  const target = state.players.find((player) => player.id === targetId) ?? null;
  const [history, setHistory] = useState<{ cardId: string; keep: boolean }[]>([]);
  const [mode, setMode] = useState<'board' | 'ask'>('board');
  const [questionKind, setQuestionKind] = useState<'person' | 'food'>('person');
  const [confirm, setConfirm] = useState<BoardCard | null>(null);

  const sessionKey = `${state.round}:${targetId}:${review?.question ?? ''}:${review?.answer ?? ''}`;
  useEffect(() => {
    setHistory([]);
    setMode('board');
  }, [sessionKey]);

  const eliminated = target ? mine.boards[target.id] ?? [] : [];
  const remaining = state.board.filter((card) => !eliminated.includes(card.id));
  const usefulQuestions = QUESTIONS.filter((question) => {
    if (question.trait === 'food') return true; // foods are secret; the server knows the answers
    const answers = remaining.map((card) => matchesQuestion(card, question));
    return answers.includes(true) && answers.includes(false);
  });
  const visibleQuestions = usefulQuestions.filter((question) =>
    questionKind === 'food' ? question.trait === 'food' : question.trait !== 'food',
  );

  const ruleOut = async (card: BoardCard, keep: boolean) => {
    if (!target) return;
    setHistory((current) => [...current, { cardId: card.id, keep }]);
    try {
      await post('eliminate', { targetId: target.id, cardId: card.id, keep });
    } catch {
      // The next poll restores the authoritative board.
    }
  };

  const undo = async () => {
    const last = history[history.length - 1];
    if (!last || !target) return;
    setHistory((current) => current.slice(0, -1));
    await post('eliminate', { targetId: target.id, cardId: last.cardId, keep: !last.keep });
  };

  if (!target) {
    return (
      <section className="investigate">
        <p className="eyebrow">Your turn</p>
        <h1>Who are you investigating?</h1>
        <p className="hint-text">Pick a friend. Your boards for each friend are kept separately.</p>
        <div className="friend-grid">
          {state.players
            .filter((player) => player.id !== me.id)
            .map((player) => (
              <button key={player.id} className="friend-tile" onClick={() => void post('select-target', { targetId: player.id })}>
                <Avatar player={player} size={54} />
                <strong>{player.name}</strong>
                <small>{player.isAI ? 'AI · ' : ''}{state.board.length - (mine.boards[player.id]?.length ?? 0)} suspects</small>
              </button>
            ))}
        </div>
      </section>
    );
  }

  if (isActive && state.turn.awaitingAnswer) {
    return (
      <section className="investigate">
        <p className="eyebrow">Question sent</p>
        <h1>“{state.turn.question}”</h1>
        <p className="hint-text">Waiting for {target.name} to answer on their device…</p>
      </section>
    );
  }

  return (
    <section className="investigate">
      <p className="eyebrow">{review ? `Reviewing ${target.name}'s answers` : `Investigating ${target.name}`}</p>
      <h1>{remaining.length} suspects left for {target.name}</h1>
      {review && <div className="banner banner-warn">“{review.question}” — {review.answer?.toUpperCase()}</div>}
      <div className="board-summary">
        {state.players
          .filter((player) => player.id !== me.id)
          .map((player) => (
            <span key={player.id} className={player.id === target.id ? 'active' : ''}>
              {player.name}: {state.board.length - (mine.boards[player.id]?.length ?? 0)}
            </span>
          ))}
      </div>

      <div className="mode-tabs">
        <button className={`btn btn-small ${mode === 'board' ? 'btn-secondary' : 'btn-ghost'}`} onClick={() => setMode('board')}>Board</button>
        {isActive && (
          <button className={`btn btn-small ${mode === 'ask' ? 'btn-secondary' : 'btn-ghost'}`} onClick={() => setMode('ask')}>Ask a question</button>
        )}
      </div>

      {mode === 'ask' ? (
        <div className="question-list">
          <div className="mode-tabs">
            <button className={`btn btn-small ${questionKind === 'person' ? 'btn-secondary' : 'btn-ghost'}`} onClick={() => setQuestionKind('person')}>About them</button>
            <button className={`btn btn-small ${questionKind === 'food' ? 'btn-secondary' : 'btn-ghost'}`} onClick={() => setQuestionKind('food')}>About food</button>
          </div>
          {visibleQuestions.length === 0 ? (
            <p className="hint-text">No useful questions left here — try the other tab or the board.</p>
          ) : (
            visibleQuestions.map((question) => (
              <button key={question.id} className="question-option" onClick={() => void post('ask', { questionId: question.id })}>
                {question.label}
              </button>
            ))
          )}
          <div className="custom-question">
            <input className="text-input" placeholder="Or type your own question" />
            <button
              className="btn btn-secondary"
              onClick={(event) => {
                const input = event.currentTarget.previousElementSibling as HTMLInputElement;
                if (input.value.trim()) void post('ask', { text: input.value });
              }}
            >
              Ask
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="swipe-meta">
            <span>Tap a card to rule it out. Watch the TV for the large version.</span>
            <button className="btn btn-ghost btn-small" disabled={history.length === 0} onClick={() => void undo()}>↶ Undo</button>
          </div>
          <div className="phone-board">
            {state.board.map((card) => {
              const out = eliminated.includes(card.id);
              return (
                <button
                  key={card.id}
                  className={`phone-card ${out ? 'out' : ''} ${card.row === 0 ? 'row-top' : card.row === 1 ? 'row-middle' : 'row-bottom'}`}
                  title={`${card.name} — ${card.description}`}
                  onClick={() => void ruleOut(card, out)}
                >
                  <CardImage card={card} size={52} />
                  <span>{card.name}</span>
                </button>
              );
            })}
          </div>
          {remaining.length === 1 && (
            <div className="guess-ready">
              <p>One suspect left: <strong>{remaining[0].name}</strong></p>
              {isActive ? (
                <button className="btn btn-primary btn-xl" onClick={() => setConfirm(remaining[0])}>Guess this character</button>
              ) : (
                <p className="hint-text">You can guess on your next turn.</p>
              )}
            </div>
          )}
        </>
      )}

      {confirm && target && (
        <div className="modal-backdrop" onClick={() => setConfirm(null)}>
          <div className="modal" onClick={(event) => event.stopPropagation()}>
            <p className="eyebrow">Guess {target.name}</p>
            <CardImage card={confirm} size={92} />
            <h3>{confirm.name}</h3>
            <p>A correct guess scores a point and takes your turn.</p>
            <button className="guess-check" aria-label={`Guess ${confirm.name}`} onClick={() => { setConfirm(null); void post('accuse', { targetId: target.id, cardId: confirm.id }); }}>✓</button>
            <button className="btn btn-ghost btn-small" onClick={() => setConfirm(null)}>Cancel</button>
          </div>
        </div>
      )}
    </section>
  );
}

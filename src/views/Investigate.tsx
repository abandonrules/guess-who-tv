import { useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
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
  const [seen, setSeen] = useState<string[]>([]);
  const [history, setHistory] = useState<{ cardId: string; keep: boolean }[]>([]);
  const [dragX, setDragX] = useState(0);
  const [showDiscards, setShowDiscards] = useState(false);
  const [mode, setMode] = useState<'swipe' | 'ask'>('swipe');
  const [questionKind, setQuestionKind] = useState<'person' | 'food'>('person');
  const [confirm, setConfirm] = useState<BoardCard | null>(null);
  const startX = useRef<number | null>(null);

  const sessionKey = `${state.round}:${targetId}:${review?.question ?? ''}:${review?.answer ?? ''}`;
  useEffect(() => {
    setSeen([]);
    setHistory([]);
    setShowDiscards(false);
    setMode('swipe');
  }, [sessionKey]);

  const eliminated = target ? mine.boards[target.id] ?? [] : [];
  const remaining = state.board.filter((card) => !eliminated.includes(card.id));
  const deck = remaining.filter((card) => !seen.includes(card.id));
  const top = deck[0] ?? null;
  // A question whose answer is already the same for every remaining card is not worth asking.
  const usefulQuestions = QUESTIONS.filter((question) => {
    if (question.trait === 'food') return true; // foods are secret; the server knows the answers
    const answers = remaining.map((card) => matchesQuestion(card, question));
    return answers.includes(true) && answers.includes(false);
  });

  const swipe = async (card: BoardCard, keep: boolean) => {
    if (!target) return;
    setSeen((current) => [...current, card.id]);
    setHistory((current) => [...current, { cardId: card.id, keep }]);
    setDragX(0);
    if (!keep) {
      try {
        await post('eliminate', { targetId: target.id, cardId: card.id, keep: false });
      } catch {
        // Next poll restores the authoritative board.
      }
    }
  };

  const undo = async () => {
    const last = history[history.length - 1];
    if (!last || !target) return;
    setHistory((current) => current.slice(0, -1));
    setSeen((current) => current.filter((id) => id !== last.cardId));
    if (!last.keep) await post('eliminate', { targetId: target.id, cardId: last.cardId, keep: true });
  };

  const pointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    startX.current = event.clientX;
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const pointerUp = () => {
    if (startX.current === null || !top) return;
    const distance = dragX;
    startX.current = null;
    if (distance < -60) void swipe(top, false);
    else if (distance > 60) void swipe(top, true);
    else setDragX(0);
  };

  if (!target) {
    return (
      <section className="investigate">
        <p className="eyebrow">Your turn</p>
        <h1>Who are you investigating?</h1>
        <p className="hint-text">Pick a friend. Your decks for each friend are kept separately.</p>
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
        <p className="hint-text">Waiting for {target.name} to answer — your review deck opens next.</p>
      </section>
    );
  }

  return (
    <section className="investigate">
      <p className="eyebrow">{review ? `Reviewing ${target.name}'s answers` : `Investigating ${target.name}`}</p>
      <h1>{remaining.length} suspects left for {target.name}</h1>
      {review && (
        <div className="banner banner-warn">
          “{review.question}” — {review.answer?.toUpperCase()}
        </div>
      )}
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
        <button className={`btn btn-small ${mode === 'swipe' ? 'btn-secondary' : 'btn-ghost'}`} onClick={() => setMode('swipe')}>Swipe deck</button>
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
          {usefulQuestions.filter((question) => (questionKind === 'food' ? question.trait === 'food' : question.trait !== 'food')).length === 0 ? (
            <p className="hint-text">No useful questions left here — every remaining card has the same answer. Try the other tab or keep swiping.</p>
          ) : (
            usefulQuestions
              .filter((question) => (questionKind === 'food' ? question.trait === 'food' : question.trait !== 'food'))
              .map((question) => (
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
      ) : top ? (
        <>
          <div className="swipe-meta">
            <span>{seen.length} of {state.board.length} reviewed</span>
            <button className="btn btn-ghost btn-small" disabled={history.length === 0} onClick={() => void undo()}>↶ Undo</button>
          </div>
          <div
            className="swipe-card"
            style={{ transform: `translateX(${dragX}px) rotate(${dragX / 24}deg)` }}
            onPointerDown={pointerDown}
            onPointerMove={(event) => { if (startX.current !== null) setDragX(event.clientX - startX.current); }}
            onPointerUp={pointerUp}
            onPointerCancel={() => { startX.current = null; setDragX(0); }}
          >
            <CardImage card={top} size={280} />
            <span className="swipe-stamp left" style={{ opacity: dragX < -20 ? Math.min(-dragX / 90, 1) : 0 }}>DISCARD</span>
            <span className="swipe-stamp right" style={{ opacity: dragX > 20 ? Math.min(dragX / 90, 1) : 0 }}>KEEP</span>
            <div className="swipe-name">{top.name}</div>
            {top.category !== 'person' && <div className="swipe-description">{top.description}</div>}
          </div>
          <div className="swipe-buttons">
            <button className="btn btn-reject" onClick={() => void swipe(top, false)}>✕ Discard</button>
            <button className="btn btn-accept" onClick={() => void swipe(top, true)}>✓ Keep</button>
          </div>
        </>
      ) : (
        <div className="all-reviewed">
          <strong>{remaining.length} suspects left for {target.name}.</strong>
          {remaining.length === 1 ? (
            <>
              <CardImage card={remaining[0]} size={140} />
              <p>{remaining[0].name}</p>
              {isActive ? (
                <button className="btn btn-primary btn-xl" onClick={() => setConfirm(remaining[0])}>Guess this character</button>
              ) : (
                <p className="hint-text">You can guess on your next turn.</p>
              )}
            </>
          ) : (
            <p className="hint-text">You've reviewed this deck. Ask another question on your turn or review your discards.</p>
          )}
          <button className="btn btn-ghost btn-small" onClick={() => setShowDiscards((value) => !value)}>
            {showDiscards ? 'Hide discards' : `Review discards (${eliminated.length})`}
          </button>
        </div>
      )}

      {showDiscards && (
        <div className="ruled-out">
          <div className="suspect-grid compact">
            {state.board.filter((card) => eliminated.includes(card.id)).map((card) => (
              <button key={card.id} className="suspect-tile out" onClick={() => target && void post('eliminate', { targetId: target.id, cardId: card.id, keep: true })}>
                <CardImage card={card} size={40} />
                <span>{card.name}</span>
              </button>
            ))}
          </div>
        </div>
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

import { useEffect, useState } from 'react';
import { QUESTIONS, matchesQuestion } from '../../shared/questions.js';
import { FOODS, foodById } from '../../shared/foods.js';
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
  const [mode, setMode] = useState<'board' | 'ask' | 'history'>('board');
  const [questionKind, setQuestionKind] = useState<'person' | 'food' | 'color' | 'hobby'>('person');
  const [confirm, setConfirm] = useState<BoardCard | null>(null);
  const [blankKind, setBlankKind] = useState<'food' | 'row'>('food');
  const [blankFood, setBlankFood] = useState(FOODS[0].id);
  const [blankRow, setBlankRow] = useState('top');

  const sessionKey = `${state.round}:${targetId}:${review?.question ?? ''}:${review?.answer ?? ''}`;
  useEffect(() => {
    setHistory([]);
    setMode('board');
  }, [sessionKey]);

  const eliminated = target ? mine.boards[target.id] ?? [] : [];
  const remaining = state.board.filter((card) => !eliminated.includes(card.id));
  const foodOptions = target ? state.playerFoods[target.id] ?? [] : [];
  useEffect(() => {
    if (foodOptions.length && !foodOptions.includes(blankFood)) setBlankFood(foodOptions[0]);
  }, [foodOptions, blankFood]);
  const usefulQuestions = QUESTIONS.filter((question) => {
    if (question.trait === 'food') {
      return foodOptions.includes(String(question.value)); // only foods still on their board
    }
    if (['color', 'hobby'].includes(question.trait)) return true; // secret attributes; server knows
    const answers = remaining.map((card) => matchesQuestion(card, question));
    return answers.includes(true) && answers.includes(false);
  });
  const visibleQuestions = usefulQuestions.filter((question) =>
    questionKind === 'person' ? !['food', 'color', 'hobby'].includes(question.trait) : question.trait === questionKind,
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
      <h1>Guessing {target.name}</h1>
      {review && <div className="banner banner-warn">“{review.question}” — {review.answer?.toUpperCase()}</div>}
      <div className="mode-tabs">
        <button className={`btn btn-small ${mode === 'board' ? 'btn-secondary' : 'btn-ghost'}`} onClick={() => setMode('board')}>Board</button>
        {isActive && (
          <button className={`btn btn-small ${mode === 'ask' ? 'btn-secondary' : 'btn-ghost'}`} onClick={() => setMode('ask')}>Ask a question</button>
        )}
        <button className={`btn btn-small ${mode === 'history' ? 'btn-secondary' : 'btn-ghost'}`} onClick={() => setMode('history')}>History</button>
      </div>

      {mode === 'ask' ? (
        <div className="question-list">
          <div className="mode-tabs">
            <button className={`btn btn-small ${questionKind === 'person' ? 'btn-secondary' : 'btn-ghost'}`} onClick={() => setQuestionKind('person')}>About them</button>
            <button className={`btn btn-small ${questionKind === 'food' ? 'btn-secondary' : 'btn-ghost'}`} onClick={() => setQuestionKind('food')}>About food</button>
            <button className={`btn btn-small ${questionKind === 'color' ? 'btn-secondary' : 'btn-ghost'}`} onClick={() => setQuestionKind('color')}>Colour</button>
            <button className={`btn btn-small ${questionKind === 'hobby' ? 'btn-secondary' : 'btn-ghost'}`} onClick={() => setQuestionKind('hobby')}>Hobby</button>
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
          <div className="fill-blank">
            <p className="field-label">Fill in the blank</p>
            <select className="text-input" value={blankKind} onChange={(event) => setBlankKind(event.target.value as 'food' | 'row')}>
              <option value="food">Is their favourite food ___?</option>
              <option value="row">Are they in the ___ row?</option>
            </select>
            {blankKind === 'food' ? (
              <select className="text-input" value={blankFood} onChange={(event) => setBlankFood(event.target.value)}>
                {(foodOptions.length ? foodOptions : FOODS.map((food) => food.id)).map((id) => (
                  <option key={id} value={id}>{foodById(id)?.emoji} {foodById(id)?.label ?? id}</option>
                ))}
              </select>
            ) : (
              <select className="text-input" value={blankRow} onChange={(event) => setBlankRow(event.target.value)}>
                <option value="top">top</option>
                <option value="middle">middle</option>
                <option value="bottom">bottom</option>
              </select>
            )}
            <button
              className="btn btn-secondary"
              onClick={() => void post('ask', { questionId: blankKind === 'food' ? `food-${blankFood}` : `row-${blankRow}` })}
            >
              Ask
            </button>
          </div>
          {target.isAI && <p className="fineprint">AI players answer listed and fill-in-the-blank questions from their own card.</p>}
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
              const isYou = card.id === mine.secretCharacterId;
              return (
                <button
                  key={card.id}
                  className={`phone-card ${out ? 'out' : ''} ${isYou ? 'mine' : ''} ${card.row === 0 ? 'row-top' : card.row === 1 ? 'row-middle' : 'row-bottom'}`}
                  title={isYou ? 'Your own card' : `${card.name} — ${card.description}`}
                  disabled={isYou}
                  onClick={() => void ruleOut(card, out)}
                >
                  <CardImage card={card} size={52} />
                  <span>{card.name}</span>
                  {isYou && <span className="you-tag">YOU</span>}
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

      {mode === 'history' && (
        <div className="history-list">
          <p className="field-label">Questions you asked</p>
          {state.questionLog.filter((entry) => entry.askerId === me.id).length === 0 ? (
            <p className="hint-text">Nothing yet.</p>
          ) : (
            state.questionLog
              .filter((entry) => entry.askerId === me.id)
              .slice(-12)
              .reverse()
              .map((entry, index) => (
                <div className="history-row" key={index}>
                  <strong>{state.players.find((p) => p.id === entry.targetId)?.name}</strong>
                  <span>{entry.question} — {entry.answer?.toUpperCase()}</span>
                </div>
              ))
          )}
          <p className="field-label">Questions people asked you</p>
          {state.questionLog.filter((entry) => entry.targetId === me.id).length === 0 ? (
            <p className="hint-text">Nothing yet.</p>
          ) : (
            state.questionLog
              .filter((entry) => entry.targetId === me.id)
              .slice(-12)
              .reverse()
              .map((entry, index) => (
                <div className="history-row" key={index}>
                  <strong>{state.players.find((p) => p.id === entry.askerId)?.name}</strong>
                  <span>{entry.question} — {entry.answer?.toUpperCase()}</span>
                </div>
              ))
          )}
          <p className="field-label">Public guesses</p>
          {state.guessLog.length === 0 ? (
            <p className="hint-text">No guesses yet.</p>
          ) : (
            state.guessLog.slice(-12).reverse().map((entry, index) => (
              <div className="history-row" key={index}>
                <strong>{state.players.find((p) => p.id === entry.askerId)?.name}</strong>
                <span>
                  guessed {state.players.find((p) => p.id === entry.targetId)?.name} =
                  {state.board.find((c) => c.id === entry.cardId)?.name} ({entry.correct ? 'correct' : 'wrong'})
                </span>
              </div>
            ))
          )}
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

import { useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent, ReactNode } from 'react';
import { useGame } from '../useGame';
import { Avatar } from '../components/Avatar';
import { PhotoInput } from '../components/PhotoInput';
import { cardById } from '../board';
import { QUESTIONS } from '../../shared/questions.js';
import { photoUrl, type BoardCard, type GameResponse, type Gallery, type PlayerState, type PrivateState, type RoomState } from '../types';

type Post = (action: string, payload?: Record<string, unknown>) => Promise<GameResponse>;

const storageKey = (code: string) => `gw:${code}`;

function CardImage({ card, size = 56 }: { card: BoardCard; size?: number }) {
  const url = photoUrl(card.photoId);
  if (url) return <img className="card-image" style={{ width: size, height: size }} src={url} alt={card.name} />;
  return <div className="card-image card-blank" style={{ width: size, height: size }}>{card.name.slice(0, 1).toUpperCase()}</div>;
}

function OwnCard({ state, mine }: { state: RoomState; mine: PrivateState }) {
  const card = cardById(state, mine.secretCharacterId);
  return (
    <div className="own-card">
      {card ? <CardImage card={card} size={68} /> : <div className="card-blank">?</div>}
      <div>
        <strong>{card?.name ?? 'Your card'}</strong>
        <span>Your secret character — only you can see this.</span>
      </div>
    </div>
  );
}

function AnswerPanel({ state, post }: { state: RoomState; post: Post }) {
  return (
    <section className="waiting-panel">
      <p className="eyebrow">Question for you</p>
      <h1>{state.turn.question}</h1>
      <p className="hint-text">Answer truthfully — only the asker sees the result.</p>
      <div className="answer-buttons">
        <button className="btn btn-accept btn-xl" onClick={() => void post('answer', { answer: 'yes' })}>Yes</button>
        <button className="btn btn-reject btn-xl" onClick={() => void post('answer', { answer: 'no' })}>No</button>
      </div>
    </section>
  );
}

function Investigate({ state, mine, me, post }: { state: RoomState; mine: PrivateState; me: PlayerState; post: Post }) {
  const [mode, setMode] = useState<'board' | 'question' | 'accuse'>('board');
  const [custom, setCustom] = useState('');
  const [confirm, setConfirm] = useState<BoardCard | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [dragX, setDragX] = useState(0);
  const startX = useRef<number | null>(null);
  const applied = useRef<string | null>(null);

  const target = state.players.find((player) => player.id === state.turn.targetId) ?? null;
  const eliminated = target ? mine.boards[target.id] ?? [] : [];
  const remaining = state.board.filter((card) => !eliminated.includes(card.id));
  const key = `${state.round}:${target?.id}:${state.turn.questionId}:${state.turn.answer}`;
  const canApply = Boolean(target && state.turn.questionId && state.turn.answer);

  useEffect(() => {
    if (!canApply || applied.current === key) return;
    applied.current = key;
    void post('apply-question', { targetId: target?.id });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, canApply]);

  useEffect(() => {
    setMode('board');
    setConfirm(null);
  }, [state.turn.targetId]);

  const ruleOut = async (card: BoardCard, keep: boolean) => {
    if (!target) return;
    await post('eliminate', { targetId: target.id, cardId: card.id, keep });
  };

  const pointerDown = (event: ReactPointerEvent<HTMLButtonElement>, id: string) => {
    startX.current = event.clientX;
    setDragId(id);
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const pointerUp = (card: BoardCard) => {
    if (startX.current === null) return;
    const distance = dragX;
    startX.current = null;
    setDragId(null);
    setDragX(0);
    if (Math.abs(distance) > 60) void ruleOut(card, distance > 0);
  };

  if (!target) {
    return (
      <section className="investigate">
        <p className="eyebrow">Your turn</p>
        <h1>Who are you investigating?</h1>
        <p className="hint-text">Pick a friend. Your deductions about each friend are kept separately.</p>
        <div className="friend-grid">
          {state.players
            .filter((player) => player.id !== me.id)
            .map((player) => (
              <button key={player.id} className="friend-tile" onClick={() => void post('select-target', { targetId: player.id })}>
                <Avatar player={player} size={54} />
                <strong>{player.name}</strong>
                <small>{player.found ? 'found' : `${mine.boards[player.id]?.length ?? 0} ruled out`}</small>
              </button>
            ))}
        </div>
      </section>
    );
  }

  if (state.turn.awaitingAnswer) {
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
      <p className="eyebrow">Investigating {target.name}</p>
      <h1>{remaining.length} suspects left</h1>
      {state.turn.question && (
        <div className="banner banner-warn">
          “{state.turn.question}” — {state.turn.answer?.toUpperCase()}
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
        <button className={`btn btn-small ${mode === 'board' ? 'btn-secondary' : 'btn-ghost'}`} onClick={() => setMode('board')}>Suspects</button>
        <button className={`btn btn-small ${mode === 'question' ? 'btn-secondary' : 'btn-ghost'}`} onClick={() => setMode('question')}>Ask again</button>
        <button className={`btn btn-small ${mode === 'accuse' ? 'btn-secondary' : 'btn-ghost'}`} onClick={() => setMode('accuse')}>Accuse</button>
      </div>

      {mode === 'question' ? (
        <div className="question-list">
          {QUESTIONS.map((question) => (
            <button key={question.id} className="question-option" onClick={() => void post('ask', { questionId: question.id })}>
              {question.label}
            </button>
          ))}
          <div className="custom-question">
            <input className="text-input" placeholder="Or type your own question" value={custom} onChange={(event) => setCustom(event.target.value)} />
            <button className="btn btn-secondary" disabled={!custom.trim()} onClick={() => { void post('ask', { text: custom }); setCustom(''); }}>Ask</button>
          </div>
        </div>
      ) : mode === 'accuse' ? (
        <div className="accuse-grid">
          {state.board.map((card) => {
            const out = eliminated.includes(card.id);
            return (
              <button key={card.id} className={`suspect-tile ${out ? 'out' : ''}`} disabled={out || target.found} onClick={() => setConfirm(card)} title={card.description}>
                <CardImage card={card} />
                <span>{card.name}</span>
              </button>
            );
          })}
        </div>
      ) : (
        <>
          <p className="hint-text">Tap a card to rule it out. Swipe right to bring it back.</p>
          <div className="suspect-grid">
            {remaining.map((card) => (
              <button
                key={card.id}
                className={`suspect-tile ${dragId === card.id ? 'dragging' : ''}`}
                style={dragId === card.id ? { transform: `translateX(${dragX}px)` } : undefined}
                onPointerDown={(event) => pointerDown(event, card.id)}
                onPointerMove={(event) => { if (startX.current !== null) setDragX(event.clientX - startX.current); }}
                onPointerUp={() => pointerUp(card)}
                onClick={() => { if (dragId === null) void ruleOut(card, false); }}
                title={card.description}
              >
                <CardImage card={card} />
                <span>{card.name}</span>
              </button>
            ))}
          </div>
          {eliminated.length > 0 && (
            <div className="ruled-out">
              <p className="field-label">Ruled out — tap to restore</p>
              <div className="suspect-grid compact">
                {state.board.filter((card) => eliminated.includes(card.id)).map((card) => (
                  <button key={card.id} className="suspect-tile out" onClick={() => void ruleOut(card, true)}>
                    <CardImage card={card} size={40} />
                    <span>{card.name}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {confirm && (
        <div className="modal-backdrop" onClick={() => setConfirm(null)}>
          <div className="modal" onClick={(event) => event.stopPropagation()}>
            <p className="eyebrow">Accuse {target.name}</p>
            <CardImage card={confirm} size={92} />
            <h3>{confirm.name}</h3>
            <p>A correct accusation scores a point. A wrong one ends your turn.</p>
            <button className="guess-check" aria-label={`Accuse ${confirm.name}`} onClick={() => { setConfirm(null); void post('accuse', { targetId: target.id, cardId: confirm.id }); }}>✓</button>
            <button className="btn btn-ghost btn-small" onClick={() => setConfirm(null)}>Cancel</button>
          </div>
        </div>
      )}
    </section>
  );
}

export function PhoneView({ code }: { code: string }) {
  const [token, setToken] = useState<string | null>(() => localStorage.getItem(storageKey(code)));
  const [name, setName] = useState('');
  const [photoId, setPhotoId] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);
  const [gallery, setGallery] = useState<Gallery | null>(null);
  const [selectedCharacterId, setSelectedCharacterId] = useState<string | null>(null);
  const [useUpload, setUseUpload] = useState(false);
  const { state, mine, error, online, post } = useGame(code, token);

  useEffect(() => {
    if (token) return;
    let alive = true;
    const load = async () => {
      try {
        const res = await fetch(`/api/gallery?code=${encodeURIComponent(code)}`, { cache: 'no-store' });
        if (res.ok && alive) setGallery(await res.json());
      } catch {
        // retry on next tick
      }
    };
    void load();
    const timer = window.setInterval(load, 2000);
    return () => { alive = false; window.clearInterval(timer); };
  }, [code, token]);

  useEffect(() => {
    if (token && state && !mine) {
      localStorage.removeItem(storageKey(code));
      setToken(null);
    }
  }, [token, state, mine, code]);

  const join = async () => {
    setJoining(true);
    try {
      const data = await post('join', {
        name,
        photoId: selectedCharacterId ? undefined : photoId,
        characterId: selectedCharacterId ?? undefined,
      });
      if (data.token) {
        localStorage.setItem(storageKey(code), data.token);
        setToken(data.token);
      }
    } finally {
      setJoining(false);
    }
  };

  const shell = (children: ReactNode) => (
    <main className="phone-screen">
      {!online && <div className="banner banner-warn">Connection lost — retrying…</div>}
      {error && <div className="banner banner-error">{error}</div>}
      {children}
      <footer className="phone-footer">Room {code} · private view</footer>
    </main>
  );

  if (!token || !state || !mine) {
    return shell(
      <section className="join-panel">
        <p className="eyebrow">Room {code}</p>
        <h1>Join the game</h1>
        <p className="hint-text">Add your name, then pick the person or animal that will be your secret character.</p>
        <label className="field-label" htmlFor="player-name">Your name</label>
        <input id="player-name" className="text-input" maxLength={40} placeholder="e.g. Sam" value={name} onChange={(event) => setName(event.target.value)} />
        <p className="field-label">Pick your secret character</p>
        {gallery && gallery.characters.length > 0 ? (
          <div className="photo-picker">
            {gallery.characters.map((character) => {
              const url = photoUrl(character.photoId);
              return (
                <button
                  key={character.id}
                  className={`photo-choice ${selectedCharacterId === character.id ? 'selected' : ''}`}
                  disabled={character.claimed}
                  title={character.description}
                  onClick={() => { setSelectedCharacterId(character.id); setPhotoId(character.photoId); setPreview(url); }}
                >
                  {url ? <img src={url} alt={character.name} /> : <span>{character.name.slice(0, 1).toUpperCase()}</span>}
                  <small>{character.name}</small>
                  {character.claimed && <span className="taken">TAKEN</span>}
                </button>
              );
            })}
          </div>
        ) : (
          <p className="fineprint">No library photos yet — upload your own below.</p>
        )}
        {gallery && gallery.characters.length > 0 && (
          <button className="btn btn-ghost btn-small" onClick={() => setUseUpload((value) => !value)}>
            {useUpload ? '← Back to library' : 'Upload my own instead'}
          </button>
        )}
        {(useUpload || !gallery?.characters.length) && (
          <PhotoInput preview={preview} onUploaded={(id, url) => { setSelectedCharacterId(null); setPhotoId(id); setPreview(url); }} />
        )}
        {selectedCharacterId && (
          <p className="fineprint">Your secret character will be <strong>{gallery?.characters.find((c) => c.id === selectedCharacterId)?.name}</strong>.</p>
        )}
        <button className="btn btn-primary btn-xl" disabled={joining || !name.trim() || !photoId} onClick={() => void join()}>
          {joining ? 'Joining…' : 'Join game →'}
        </button>
      </section>,
    );
  }

  const mePlayer = state.players.find((player) => player.id === mine.playerId) ?? null;
  if (!mePlayer) {
    return shell(<section className="waiting-panel"><h1>Finding you…</h1></section>);
  }

  if (state.phase === 'lobby') {
    return shell(
      <section className="waiting-panel">
        <p className="eyebrow">You're in!</p>
        <h1>Hi {mine.youName} 👋</h1>
        <OwnCard state={state} mine={mine} />
        <p className="hint-text">Waiting for the TV to start…</p>
        <div className="waiting-list">
          {state.players.map((player) => (
            <div key={player.id} className="waiting-row">
              <Avatar player={player} size={34} />
              <span>{player.name}</span>
              {player.isHost && <span className="host-tag">HOST</span>}
            </div>
          ))}
        </div>
        {mePlayer.isHost && <button className="btn btn-primary btn-xl" onClick={() => void post('start')}>Start game →</button>}
      </section>,
    );
  }

  if (state.phase === 'finished') {
    const winner = state.players.find((player) => player.id === state.winnerId);
    return shell(
      <section className="waiting-panel">
        <p className="eyebrow">Game over</p>
        <h1>🏆 {winner?.name ?? 'Nobody'} wins!</h1>
        <div className="waiting-list">
          {state.players.map((player) => (
            <div key={player.id} className="waiting-row"><Avatar player={player} size={34} /><span>{player.name}</span><strong>{player.score} pts</strong></div>
          ))}
        </div>
        <button className="btn btn-primary btn-xl" onClick={() => void post('reset')}>Play again</button>
      </section>,
    );
  }

  const active = state.players[state.activeIndex];
  const isAsking = active?.id === mePlayer.id;
  const isTarget = state.turn.targetId === mePlayer.id && state.turn.awaitingAnswer;

  return shell(
    <div className="turn-view">
      <OwnCard state={state} mine={mine} />
      {isTarget ? (
        <AnswerPanel state={state} post={post} />
      ) : isAsking ? (
        <Investigate state={state} mine={mine} me={mePlayer} post={post} />
      ) : (
        <section className="waiting-panel">
          <p className="eyebrow">Not your turn</p>
          <h1>{active?.name} is investigating</h1>
          <p className="hint-text">Watch the TV. You'll be up next.</p>
          {state.turn.question && <div className="banner banner-warn">“{state.turn.question}”</div>}
        </section>
      )}
    </div>,
  );
}

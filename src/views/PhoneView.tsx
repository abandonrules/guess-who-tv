import { useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent, ReactNode } from 'react';
import { useGame } from '../useGame';
import { Avatar } from '../components/Avatar';
import { PhotoInput } from '../components/PhotoInput';
import { boardCards, isFound, isOut, type BoardCard } from '../board';
import { photoUrl, type GameResponse, type Gallery, type PublicPlayer, type RoomState } from '../types';

type Post = (action: string, payload?: Record<string, unknown>) => Promise<GameResponse>;

const storageKey = (code: string) => `gw:${code}`;

function TurnView({
  state,
  me,
  active,
  result,
  post,
}: {
  state: RoomState;
  me: PublicPlayer;
  active: PublicPlayer;
  result: 'correct' | 'wrong' | null;
  post: Post;
}) {
  const [seen, setSeen] = useState<string[]>([]);
  const [drag, setDrag] = useState(0);
  const startX = useRef<number | null>(null);
  const [confirm, setConfirm] = useState<BoardCard | null>(null);

  useEffect(() => {
    setSeen([]);
    setDrag(0);
  }, [state.activeIndex, state.round]);

  const cards = boardCards(state);
  const deck = cards.filter(
    (card) => card.id !== me.id && !isOut(card, active) && !seen.includes(card.id),
  );
  const top = deck[0] ?? null;
  const remaining = cards.filter((card) => !isOut(card, active)).length;
  const found = result === 'correct' ? cards.find((card) => card.id === active.guess) : null;

  const doSwipe = async (keep: boolean) => {
    if (!top || active.solved) return;
    setSeen((current) => [...current, top.id]);
    setDrag(0);
    try {
      await post('swipe', { cardId: top.id, keep });
    } catch {
      // The next poll restores the authoritative board.
    }
  };

  const pointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    startX.current = event.clientX;
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const pointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (startX.current !== null) setDrag(event.clientX - startX.current);
  };
  const pointerUp = () => {
    if (startX.current === null) return;
    const distance = drag;
    startX.current = null;
    if (distance < -80) void doSwipe(false);
    else if (distance > 80) void doSwipe(true);
    else setDrag(0);
  };

  return (
    <div className="turn-view">
      <header className="phone-header">
        <p className="eyebrow">Your turn · Round {state.round}</p>
        <h1>Who are you?</h1>
        <p className="hint-text">
          You secretly have another player's card. Ask yes/no questions, swipe away everyone it
          can't be, then tap your guess on the board.
        </p>
      </header>

      {result === 'correct' && (
        <div className="banner banner-success">
          <strong>🎉 You got it — you're {found?.name ?? 'them'}!</strong>
          <button className="btn btn-primary btn-small" onClick={() => void post('next')}>Next player →</button>
        </div>
      )}
      {result === 'wrong' && (
        <div className="banner banner-warn">Nope — that card is out. Keep going!</div>
      )}

      <section className="swipe-section">
        <div className="swipe-meta">
          <span>{remaining} cards still possible</span>
          <span>{seen.length} reviewed</span>
        </div>
        {top && !active.solved ? (
          <>
            <div
              className="swipe-card"
              style={{ transform: `translateX(${drag}px) rotate(${drag / 24}deg)`, opacity: 1 - Math.min(Math.abs(drag) / 220, 0.5) }}
              onPointerDown={pointerDown}
              onPointerMove={pointerMove}
              onPointerUp={pointerUp}
              onPointerCancel={() => { startX.current = null; setDrag(0); }}
            >
              {top.photoId ? (
                <img src={`/api/photo?id=${encodeURIComponent(top.photoId)}`} alt={top.name} draggable={false} />
              ) : (
                <div className="swipe-blank">{top.name.slice(0, 1).toUpperCase()}</div>
              )}
              <span className="swipe-stamp left" style={{ opacity: drag < -20 ? Math.min(-drag / 90, 1) : 0 }}>NOT ME</span>
              <span className="swipe-stamp right" style={{ opacity: drag > 20 ? Math.min(drag / 90, 1) : 0 }}>KEEP</span>
              <div className="swipe-name">{top.name}</div>
              {top.type === 'character' && <div className="swipe-description">{top.description}</div>}
            </div>
            <div className="swipe-buttons">
              <button className="btn btn-reject" disabled={active.solved} onClick={() => void doSwipe(false)}>✕ Not me</button>
              <button className="btn btn-accept" disabled={active.solved} onClick={() => void doSwipe(true)}>✓ Could be me</button>
            </div>
          </>
        ) : (
          <div className="all-reviewed">
            {active.solved ? 'Answer locked in.' : 'You have reviewed every card — tap a tile below to guess.'}
          </div>
        )}
      </section>

      <section className="board-section">
        <h2>Tap a card to guess</h2>
        <div className="mini-grid">
          {cards.map((card) => {
            const out = isOut(card, active);
            const foundCard = isFound(card) && card.guess === active.guess;
            return (
              <button
                key={card.id}
                className={`mini-tile ${out ? 'out' : ''} ${foundCard ? 'found' : ''} ${card.type === 'character' ? 'character' : ''}`}
                disabled={out || active.solved}
                onClick={() => setConfirm(card)}
                title={card.description}
              >
                <Avatar player={card} size={50} />
                <span>{card.name}</span>
              </button>
            );
          })}
        </div>
      </section>

      {confirm && (
        <div className="modal-backdrop" onClick={() => setConfirm(null)}>
          <div className="modal" onClick={(event) => event.stopPropagation()}>
            <p className="eyebrow">Lock in your guess</p>
            <Avatar player={confirm} size={92} />
            <h3>{confirm.name}</h3>
            <p>If you're wrong, that card is ruled out and you keep your turn.</p>
            <button
              className="guess-check"
              aria-label={`Guess ${confirm.name}`}
              onClick={() => {
                setConfirm(null);
                void post('guess', { cardId: confirm.id });
              }}
            >
              ✓
            </button>
            <button className="btn btn-ghost btn-small" onClick={() => setConfirm(null)}>Cancel</button>
          </div>
        </div>
      )}
    </div>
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
  const { state, you, youName, result, error, online, post } = useGame(code, token);

  useEffect(() => {
    if (token) return;
    let alive = true;
    const load = async () => {
      try {
        const res = await fetch(`/api/gallery?code=${encodeURIComponent(code)}`, { cache: 'no-store' });
        if (res.ok && alive) setGallery(await res.json());
      } catch {
        // Keep the last gallery and try again on the next tick.
      }
    };
    void load();
    const timer = window.setInterval(load, 2000);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [code, token]);

  useEffect(() => {
    if (token && state && !you) {
      localStorage.removeItem(storageKey(code));
      setToken(null);
    }
  }, [token, state, you, code]);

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

  if (!token || !state) {
    return shell(
      <section className="join-panel">
        <p className="eyebrow">Room {code}</p>
        <h1>Join the game</h1>
        <p className="hint-text">Add your name, then pick the person or animal that will represent you on the TV.</p>
        <label className="field-label" htmlFor="player-name">Your name</label>
        <input
          id="player-name"
          className="text-input"
          maxLength={24}
          placeholder="e.g. Sam"
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        <p className="field-label">Pick your photo</p>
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
                  onClick={() => {
                    setSelectedCharacterId(character.id);
                    setPhotoId(character.photoId);
                    setPreview(url);
                  }}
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
          <PhotoInput
            preview={preview}
            onUploaded={(id, url) => {
              setSelectedCharacterId(null);
              setPhotoId(id);
              setPreview(url);
            }}
          />
        )}
        {selectedCharacterId && (
          <p className="fineprint">
            On the TV you'll be <strong>{gallery?.characters.find((c) => c.id === selectedCharacterId)?.name}</strong>.
          </p>
        )}
        {gallery && gallery.takenPhotos.length > 0 && (
          <p className="fineprint">Already chosen: {gallery.takenPhotos.map((p) => p.name).join(', ')}</p>
        )}
        <button className="btn btn-primary btn-xl" disabled={joining || !name.trim() || !photoId} onClick={() => void join()}>
          {joining ? 'Joining…' : 'Join game →'}
        </button>
        <p className="fineprint">Your photo is shared on the TV. Your secret role is never shown there.</p>
      </section>,
    );
  }

  const me = state.players.find((p) => p.id === you) ?? null;
  if (!me) {
    return shell(
      <section className="join-panel">
        <h1>Finding you…</h1>
        <p className="hint-text">Reconnecting to room {code}.</p>
      </section>,
    );
  }

  if (state.phase === 'lobby') {
    return shell(
      <section className="waiting-panel">
        <p className="eyebrow">You're in!</p>
        <h1>Hi {youName ?? me.name} 👋</h1>
        <Avatar player={me} size={88} />
        <p className="hint-text">
          {youName && youName !== me.name ? `You're playing as ${me.name}. ` : ''}Waiting for the TV to start…
        </p>
        <div className="waiting-list">
          {state.players.map((player) => (
            <div key={player.id} className="waiting-row">
              <Avatar player={player} size={34} />
              <span>{player.name}</span>
              {player.isHost && <span className="host-tag">HOST</span>}
            </div>
          ))}
        </div>
        {me.isHost && (
          <button className="btn btn-primary btn-xl" onClick={() => void post('start')}>Start game →</button>
        )}
      </section>,
    );
  }

  if (state.phase === 'finished') {
    const winner = state.players.find((p) => p.id === state.winnerId);
    return shell(
      <section className="waiting-panel">
        <p className="eyebrow">Round {state.round} complete</p>
        <h1>🏆 {winner?.name ?? 'Nobody'} wins!</h1>
        <div className="waiting-list">
          {state.players.map((player) => (
            <div key={player.id} className="waiting-row">
              <Avatar player={player} size={34} />
              <span>{player.name}</span>
              <strong>{player.score} pts</strong>
            </div>
          ))}
        </div>
        <button className="btn btn-primary btn-xl" onClick={() => void post('reset')}>Play another round</button>
      </section>,
    );
  }

  const active = state.players[state.activeIndex];
  if (!active) return shell(<p>Waiting for the game…</p>);

  if (active.id !== me.id) {
    return shell(
      <section className="waiting-panel">
        <p className="eyebrow">Not your turn yet</p>
        <h1>It's {active.name}'s turn</h1>
        <Avatar player={active} size={88} />
        <p className="hint-text">Watch the TV to follow along. You'll be up next.</p>
        <div className="your-card">
          <Avatar player={me} size={48} />
          <div><strong>{me.name}</strong><span>Your own card — your secret identity is hidden.</span></div>
        </div>
      </section>,
    );
  }

  return shell(<TurnView state={state} me={me} active={active} result={result} post={post} />);
}

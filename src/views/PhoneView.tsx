import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { foodById } from '../../shared/foods.js';
import { useGame } from '../useGame';
import { Avatar } from '../components/Avatar';
import { PhotoInput } from '../components/PhotoInput';
import { Investigate } from './Investigate';
import { photoUrl, type Gallery } from '../types';

const storageKey = (code: string) => `gw:${code}`;

export function PhoneView({ code }: { code: string }) {
  const [token, setToken] = useState<string | null>(() => localStorage.getItem(storageKey(code)));
  const [name, setName] = useState('');
  const [photoId, setPhotoId] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);
  const [gallery, setGallery] = useState<Gallery | null>(null);
  const [selectedCharacterId, setSelectedCharacterId] = useState<string | null>(null);
  const [useUpload, setUseUpload] = useState(false);
  const [favoriteFood, setFavoriteFood] = useState<string | null>(null);
  const [pickSeed] = useState(() => {
    const key = `gw:pick:${code}`;
    let seed = sessionStorage.getItem(key);
    if (!seed) {
      seed = crypto.randomUUID();
      sessionStorage.setItem(key, seed);
    }
    return seed;
  });
  const { state, mine, error, online, post } = useGame(code, token);

  useEffect(() => {
    if (token) return;
    let alive = true;
    const load = async () => {
      try {
        const res = await fetch(`/api/gallery?code=${encodeURIComponent(code)}&seed=${encodeURIComponent(pickSeed)}`, { cache: 'no-store' });
        if (res.ok && alive) setGallery(await res.json());
      } catch {
        // retry on next tick
      }
    };
    void load();
    const timer = window.setInterval(load, 2000);
    return () => { alive = false; window.clearInterval(timer); };
  }, [code, token, pickSeed]);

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
        favoriteFood,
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
                  title={character.description}
                  onClick={() => { setSelectedCharacterId(character.id); setPhotoId(character.photoId); setPreview(url); }}
                >
                  {url ? <img src={url} alt={character.name} /> : <span>{character.name.slice(0, 1).toUpperCase()}</span>}
                  <small>{character.name}</small>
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
        <p className="field-label">Your favourite food (keep it secret)</p>
        <div className="food-picker">
          {(gallery?.foods ?? []).map((food) => (
            <button
              key={food.id}
              className={`food-choice ${favoriteFood === food.id ? 'selected' : ''}`}
              onClick={() => setFavoriteFood(food.id)}
              title={food.label}
            >
              {food.emoji}
            </button>
          ))}
        </div>
        <button className="btn btn-primary btn-xl" disabled={joining || !name.trim() || !photoId || !favoriteFood} onClick={() => void join()}>
          {joining ? 'Joining…' : 'Join game →'}
        </button>
      </section>,
    );
  }

  const me = state.players.find((player) => player.id === mine.playerId) ?? null;
  if (!me) return shell(<section className="waiting-panel"><h1>Finding you…</h1></section>);

  const secretCard = state.board.find((card) => card.id === mine.secretCharacterId) ?? null;
  const secretUrl = photoUrl(secretCard?.photoId ?? null);
  const secretDisplay = (
    <div className="own-card">
      {secretUrl ? <img className="card-image" style={{ width: 68, height: 68 }} src={secretUrl} alt="" /> : <div className="card-blank">?</div>}
      <div>
        <strong>{secretCard?.name ?? 'Your card'}</strong>
        <span>
          Your secret character — only you can see this.
          {mine.favoriteFood && foodById(mine.favoriteFood) && (
            <> Favourite food: {foodById(mine.favoriteFood)?.emoji} {foodById(mine.favoriteFood)?.label}.</>
          )}
        </span>
      </div>
    </div>
  );

  if (state.phase === 'lobby') {
    return shell(
      <section className="waiting-panel">
        <p className="eyebrow">You're in!</p>
        <h1>Hi {mine.youName} 👋</h1>
        {secretDisplay}
        <p className="hint-text">Waiting for the TV to start…</p>
        <div className="waiting-list">
          {state.players.map((player) => (
            <div key={player.id} className="waiting-row">
              <Avatar player={player} size={34} />
              <span>{player.name}</span>
              {player.isHost && <span className="host-tag">HOST</span>}
              {player.isAI && <span className="ai-tag">AI</span>}
            </div>
          ))}
        </div>
        {me.isHost && <button className="btn btn-primary btn-xl" onClick={() => void post('start')}>Start game →</button>}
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
  const isActive = active?.id === me.id;
  const isAnswering = state.turn.targetId === me.id && state.turn.awaitingAnswer;

  return shell(
    <div className="turn-view">
      {secretDisplay}
      {isAnswering ? (
        <section className="waiting-panel">
          <p className="eyebrow">Question for you</p>
          <h1>{state.turn.question}</h1>
          <p className="hint-text">Answer truthfully — only the asker sees the result.</p>
          <div className="answer-buttons">
            <button className="btn btn-accept btn-xl" onClick={() => void post('answer', { answer: 'yes' })}>Yes</button>
            <button className="btn btn-reject btn-xl" onClick={() => void post('answer', { answer: 'no' })}>No</button>
          </div>
        </section>
      ) : isActive ? (
        <Investigate state={state} mine={mine} me={me} isActive post={post} />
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

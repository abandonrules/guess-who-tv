import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { foodById } from '../../shared/foods.js';
import { COLORS, HOBBIES } from '../../shared/extras.js';
import { randomName } from '../../shared/names.js';
import { useGame } from '../useGame';
import { Avatar } from '../components/Avatar';
import { Investigate } from './Investigate';
import { photoUrl, type Gallery } from '../types';

const storageKey = (code: string) => `gw:${code}`;

export function PhoneView({ code }: { code: string }) {
  const [token, setToken] = useState<string | null>(() => localStorage.getItem(storageKey(code)));
  const [name, setName] = useState(() => randomName());
  const [joining, setJoining] = useState(false);
  const [gallery, setGallery] = useState<Gallery | null>(null);
  const [roundIndex, setRoundIndex] = useState(0);
  const [cardPicks, setCardPicks] = useState<(string | null)[]>([null, null, null]);
  const [foodPicks, setFoodPicks] = useState<(string | null)[]>([null, null, null]);
  const [favoriteColor, setFavoriteColor] = useState<string | null>(null);
  const [hobby, setHobby] = useState<string | null>(null);
  const autoJoined = useRef(false);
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
        cardChoices: cardPicks,
        foodChoices: foodPicks,
        favoriteColor,
        hobby,
      });
      if (data.token) {
        localStorage.setItem(storageKey(code), data.token);
        setToken(data.token);
      }
    } finally {
      setJoining(false);
    }
  };

  useEffect(() => {
    if (token || autoJoined.current || joining) return;
    if (!name.trim()) return;
    if (!cardPicks.every(Boolean) || !foodPicks.every(Boolean) || !favoriteColor || !hobby) return;
    autoJoined.current = true;
    void join();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, joining, name, cardPicks, foodPicks, favoriteColor, hobby]);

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
        <p className="hint-text">Pick one character and one food from each of three screens. The game secretly keeps one of each.</p>
        <label className="field-label" htmlFor="player-name">Your name (you can change it)</label>
        <div className="name-row">
          <input id="player-name" className="text-input" maxLength={40} placeholder="Your name" value={name} onChange={(event) => setName(event.target.value)} />
          <button className="btn btn-ghost btn-small" onClick={() => setName(randomName([name]))} title="Pick another name">🎲</button>
        </div>
        {!gallery ? (
          <p className="muted">Loading choices…</p>
        ) : (
          <>
            <p className="invite-status">
          {cardPicks.filter(Boolean).length}/3 characters and {foodPicks.filter(Boolean).length}/3 foods chosen
          {cardPicks.filter(Boolean).length === 3 && foodPicks.filter(Boolean).length === 3 ? ' — joining…' : ''}
        </p>
        <p className="field-label">Screen {roundIndex + 1} of 3 · choose a character and a food</p>
            <div className="photo-picker">
              {(gallery.rounds[roundIndex] ?? []).map((character) => {
                const url = photoUrl(character.photoId);
                return (
                  <button
                    key={character.id}
                    className={`photo-choice ${cardPicks[roundIndex] === character.id ? 'selected' : ''}`}
                    title={character.description}
                    onClick={() => setCardPicks((current) => current.map((id, i) => (i === roundIndex ? character.id : id)))}
                  >
                    {url ? <img src={url} alt={character.name} /> : <span>{character.name.slice(0, 1).toUpperCase()}</span>}
                    <small>{character.name}</small>
                  </button>
                );
              })}
            </div>
            <p className="field-label">Choose a food</p>
            <div className="food-picker">
              {(gallery.foodRounds[roundIndex] ?? []).map((food) => (
                <button
                  key={food.id}
                  className={`food-choice ${foodPicks[roundIndex] === food.id ? 'selected' : ''}`}
                  title={food.label}
                  onClick={() => setFoodPicks((current) => current.map((id, i) => (i === roundIndex ? food.id : id)))}
                >
                  {food.emoji}
                </button>
              ))}
            </div>
            {roundIndex === 2 && (
              <>
                <p className="field-label">Favourite colour</p>
                <div className="food-picker">
                  {COLORS.map((color) => (
                    <button key={color.id} className={`food-choice ${favoriteColor === color.id ? 'selected' : ''}`} onClick={() => setFavoriteColor(color.id)} title={color.label}>
                      {color.emoji}
                    </button>
                  ))}
                </div>
                <p className="field-label">Hobby</p>
                <div className="food-picker">
                  {HOBBIES.map((entry) => (
                    <button key={entry.id} className={`food-choice ${hobby === entry.id ? 'selected' : ''}`} onClick={() => setHobby(entry.id)} title={entry.label}>
                      {entry.emoji}
                    </button>
                  ))}
                </div>
              </>
            )}
            {roundIndex < 2 ? (
              <button
                className="btn btn-secondary btn-xl"
                disabled={!name.trim() || !cardPicks[roundIndex] || !foodPicks[roundIndex]}
                onClick={() => setRoundIndex((index) => index + 1)}
              >
                Next screen →
              </button>
            ) : (
              <button
                className="btn btn-primary btn-xl"
                disabled={joining || !name.trim() || !cardPicks[roundIndex] || !foodPicks[roundIndex] || !favoriteColor || !hobby}
                onClick={() => void join()}
              >
                {joining ? 'Joining…' : 'Join game →'}
              </button>
            )}
          </>
        )}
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
            <> Favourite food: {foodById(mine.favoriteFood)?.emoji} {foodById(mine.favoriteFood)?.label}. </>
          )}
          {secretCard && <> Row: {['top', 'middle', 'bottom'][secretCard.row] ?? '?'} ({secretCard.row + 1} of 3). </>}
          {mine.favoriteColor && <> Colour: {COLORS.find((color) => color.id === mine.favoriteColor)?.emoji}. </>}
          {mine.hobby && <> Hobby: {HOBBIES.find((entry) => entry.id === mine.hobby)?.emoji}.</>}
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
          <p className="hint-text">Answer truthfully — everyone sees the result on the TV.</p>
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

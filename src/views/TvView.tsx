import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { useGame } from '../useGame';
import { Avatar } from '../components/Avatar';
import { InviteLink } from '../components/InviteLink';
import { BOARD_ROWS, BOARD_SIZE, boardCards, isFound, isGuessed, isOut, remainingCount, type BoardCard } from '../board';
import { photoUrl, type PublicPlayer } from '../types';

function BoardCardView({ card, active }: { card: BoardCard; active: PublicPlayer }) {
  const out = isOut(card, active);
  const isGuess = isGuessed(card, active);
  const found = isFound(card) && isGuess;
  const url = photoUrl(card.photoId);
  return (
    <div
      className={`tv-card ${out ? 'out' : ''} ${isGuess && !found ? 'guessing' : ''} ${found ? 'found' : ''} ${card.type === 'character' ? 'character' : ''}`}
      title={card.description}
    >
      <div className="tv-card-portrait">
        {url ? <img src={url} alt="" /> : <div className="tv-card-blank">{card.name.slice(0, 1).toUpperCase()}</div>}
        {card.type === 'character' && <span className="card-kind">CARD</span>}
        {found && <span className="card-badge found">FOUND!</span>}
        {isGuess && !found && <span className="card-badge guessing">?</span>}
        {out && !isGuess && <span className="card-badge out">OUT</span>}
      </div>
      <div className="tv-card-caption">
        <strong>{card.name}</strong>
        {card.isHost && <span className="host-dot" title="Host">★</span>}
      </div>
    </div>
  );
}

export function TvView({ roomCode }: { roomCode: string }) {
  const [code, setCode] = useState(roomCode);
  const creating = useRef(false);
  const { state, error, post } = useGame(code, null);

  useEffect(() => {
    if (code || creating.current) return;
    creating.current = true;
    (async () => {
      try {
        const res = await fetch('/api/game', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'create' }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? 'Could not create a room.');
        window.history.replaceState(null, '', `/tv?room=${data.code}`);
        setCode(data.code);
      } catch {
        creating.current = false;
      }
    })();
  }, [code]);

  const active = state?.players[state.activeIndex] ?? null;
  const winner = state?.players.find((p) => p.id === state.winnerId) ?? null;
  const joinUrl = `${window.location.origin}/?room=${code}`;
  const backgroundUrl = photoUrl(state?.backgroundPhotoId ?? null);
  const cards = state ? boardCards(state) : [];
  let cursor = 0;
  const rows = BOARD_ROWS.map((size) => {
    const row = cards.slice(cursor, cursor + size);
    cursor += size;
    return { size, row };
  });
  const missingSlots = Math.max(0, BOARD_SIZE - cards.length);

  return (
    <main
      className="tv-screen"
      style={
        backgroundUrl
          ? {
              backgroundImage: `linear-gradient(rgba(7, 11, 22, .86), rgba(7, 11, 22, .93)), url(${backgroundUrl})`,
              backgroundSize: 'cover',
              backgroundPosition: 'center',
            }
          : undefined
      }
    >
      {error && <div className="banner banner-error">{error}</div>}
      {!code || !state ? (
        <div className="tv-loading">Setting up the TV…</div>
      ) : (
        <>
          <header className="tv-header">
            <div className="brand">GUESS<span>WHO?</span></div>
            <div className="room-pill">ROOM <strong>{state.code}</strong></div>
            <div className="header-qr" title="Scan to join or rejoin this room">
              <QRCodeSVG value={joinUrl} size={64} level="M" bgColor="#ffffff" fgColor="#10162c" />
            </div>
            <div className="phase-pill">
              {state.phase === 'lobby' ? 'Waiting for players' : state.phase === 'finished' ? 'Game over' : `Round ${state.round}`}
            </div>
            <a className="tv-gear" href="/?view=admin" title="Character admin" aria-label="Character admin">⚙</a>
          </header>

          {state.phase === 'lobby' ? (
            <section className="tv-lobby">
              <div className="qr-panel">
                <h2>Scan to join</h2>
                <div className="qr-frame">
                  <QRCodeSVG value={joinUrl} size={236} level="M" includeMargin bgColor="#ffffff" fgColor="#10162c" />
                </div>
                <p>Open your camera, scan, and add your name + photo.</p>
                <div className="big-code">{state.code}</div>
                <InviteLink code={state.code} />
              </div>
              <div className="lobby-players">
                <h2>Players <span>{state.players.length}/20</span></h2>
                <div className="lobby-grid">
                  {state.players.map((player) => (
                    <div className="lobby-player" key={player.id}>
                      <Avatar player={player} size={64} />
                      <span>{player.name}</span>
                    </div>
                  ))}
                  {state.players.length === 0 && <p className="muted">No players yet — scan the code!</p>}
                </div>
                <button
                  className="btn btn-primary btn-xl"
                  disabled={state.players.length < 2}
                  onClick={() => void post('start')}
                >
                  {state.players.length < 2 ? 'Need at least 2 players' : 'Start game →'}
                </button>
              </div>
            </section>
          ) : (
            <>
              <section className="score-strip" aria-label="Remaining cards per player">
                {state.players.map((player) => (
                  <div
                    className={`score-chip ${player.id === active?.id ? 'active' : ''} ${player.solved ? 'solved' : ''}`}
                    key={player.id}
                  >
                    <Avatar player={player} size={34} />
                    <span className="score-name">{player.name}</span>
                    <span className="score-count">{remainingCount(state, player)} left</span>
                  </div>
                ))}
              </section>

              <section className="tv-board">
                {state.phase === 'playing' && active && (
                  <div className="turn-banner">
                    <Avatar player={active} size={44} />
                    <div>
                      <strong>{active.name}'s turn</strong>
                      <span>Swipe on your device to rule cards out, then tap a card to guess.</span>
                    </div>
                    <div className="turn-score"><small>SCORE</small> {active.score}</div>
                  </div>
                )}
                {state.phase === 'finished' && (
                  <div className="winner-banner">
                    <span>🏆 {winner?.name ?? 'Nobody'} wins!</span>
                    <small>Best score — fewest cards left when they guessed.</small>
                  </div>
                )}
                <div className="card-rows">
                  {rows.map(({ size, row }, index) => (
                    <div className="card-row" style={{ '--columns': size } as CSSProperties} key={index}>
                      {active &&
                        row.map((card) => (
                          <BoardCardView key={card.id} card={card} active={active} />
                        ))}
                      {Array.from({ length: Math.max(0, size - row.length) }, (_, slot) => (
                        <div className="card-placeholder" key={`empty-${index}-${slot}`}>?</div>
                      ))}
                    </div>
                  ))}
                </div>
              </section>

              <footer className="tv-footer">
                <span className="muted">
                  {missingSlots > 0
                    ? `${missingSlots} empty board slots — add characters in the admin studio.`
                    : "Private guesses stay on each player's device until they are found."}
                </span>
                <div className="footer-actions">
                  {state.phase === 'playing' && (
                    <button className="btn btn-secondary" onClick={() => void post('next')}>Next player →</button>
                  )}
                  <button className="btn btn-ghost" onClick={() => void post('reset')}>New round</button>
                </div>
              </footer>
            </>
          )}
        </>
      )}
    </main>
  );
}

import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { foodById } from '../../shared/foods.js';
import { useGame } from '../useGame';
import { Avatar } from '../components/Avatar';
import { InviteLink } from '../components/InviteLink';
import { boardRows, cardById } from '../board';
import { photoUrl, type BoardCard, type RoomState } from '../types';

function BoardCardView({ card, state, remaining }: { card: BoardCard; state: RoomState; remaining: string[] }) {
  const owner = state.reveals.find((reveal) => reveal.cardId === card.id);
  const ruledOut = Boolean(state.publicBoard.targetId) && !remaining.includes(card.id) && !owner;
  const url = photoUrl(card.photoId);
  const revealedColor = state.cardColorReveals[card.id];
  const foods = state.cardFoodTokens[card.id] ?? [];
  return (
    <div className={`tv-card ${owner ? 'found' : ''} ${ruledOut ? 'ruled-out' : ''} ${card.row === 0 ? 'row-top' : card.row === 1 ? 'row-middle' : 'row-bottom'}`} title={card.description}>
      <div className="tv-card-portrait">
        {url ? <img src={url} alt="" /> : <div className="tv-card-blank">{card.name.slice(0, 1).toUpperCase()}</div>}
        {revealedColor && <span className="color-frame" style={{ borderColor: revealedColor }} title={`Favourite colour: ${revealedColor}`} />}
        {foods.length > 0 && <span className="card-foods">{foods.map((food) => <span key={food}>{foodById(food)?.emoji}</span>)}</span>}
        {owner && <span className="card-badge found" title={`Found by ${owner.name}`}>FOUND!{owner.foundBy ? ` · ${state.players.find((p) => p.id === owner.foundBy)?.name ?? ''}` : ''}</span>}
      </div>
      <div className="tv-card-caption">
        <strong>{card.name}</strong>
        {owner && <span className="host-dot" title="Found">★</span>}
      </div>
    </div>
  );
}

export function TvView({ roomCode }: { roomCode: string }) {
  const [code, setCode] = useState(roomCode);
  const creating = useRef(false);
  const { state, error, post } = useGame(code, null);
  const aiActive = Boolean(state?.phase === 'playing' && state.players[state.activeIndex]?.isAI);

  useEffect(() => {
    if (!aiActive || !code) return;
    const timer = window.setTimeout(() => {
      void post('ai-step').catch(() => undefined);
    }, 1400);
    return () => window.clearTimeout(timer);
  }, [aiActive, code, state, post]);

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
  const target = state ? state.players.find((player) => player.id === state.turn.targetId) ?? null : null;
  const askedCard = state ? cardById(state, state.turn.questionId) : null;
  const winner = state?.players.find((player) => player.id === state.winnerId) ?? null;
  const joinUrl = `${window.location.origin}/?room=${code}`;
  const backgroundUrl = photoUrl(state?.backgroundPhotoId ?? null);
  const allFound = state
    ? !state.players.some((player) => player.id !== active?.id && !player.found)
    : false;
  const rows = state ? boardRows(state) : [];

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
                <p>Pick a person or animal, then investigate your friends.</p>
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
                      {player.isAI && <span className="ai-tag">AI</span>}
                    </div>
                  ))}
                  {state.players.length === 0 && <p className="muted">No players yet — scan the code!</p>}
                </div>
                <button className="btn btn-secondary" onClick={() => void post('add-ai', { count: 1 })}>
                  + Add AI player
                </button>
                <button className="btn btn-primary btn-xl" disabled={state.players.length < 2} onClick={() => void post('start')}>
                  {state.players.length < 2 ? 'Need at least 2 players' : 'Start game →'}
                </button>
              </div>
            </section>
          ) : (
            <>
              <section className="score-strip" aria-label="Scores">
                {state.players.map((player) => {
                  const reveal = state.reveals.find((entry) => entry.playerId === player.id);
                  const revealedCard = reveal ? state.board.find((card) => card.id === reveal.cardId) : null;
                  const finder = reveal?.foundBy ? state.players.find((entry) => entry.id === reveal.foundBy) : null;
                  const cardUrl = photoUrl(revealedCard?.photoId ?? null);
                  return (
                  <div className={`score-chip ${player.id === active?.id ? 'active' : ''} ${player.found ? 'solved' : ''}`} key={player.id}>
                    {cardUrl ? (
                      <img className="avatar found-avatar" style={{ width: 34, height: 34 }} src={cardUrl} alt="" />
                    ) : (
                      <Avatar player={player} size={34} />
                    )}
                    <span className="score-name">{player.name}</span>
                    {finder && <span className="found-by">found by {finder.name}</span>}
                    {player.isAI && <span className="ai-tag">AI</span>}
                    <span className="food-tokens" title="Possible foods">
                      {(state.playerFoods[player.id] ?? []).map((food) => (
                        <span key={food} className="food-token">{foodById(food)?.emoji}</span>
                      ))}
                    </span>
                    <span className="score-count">{player.score} pts{player.found ? ' · found' : ''}</span>
                  </div>
                  );
                })}
              </section>

              <section className="tv-board">
                {state.phase === 'playing' && active && (
                  <div className="turn-banner">
                    <Avatar player={active} size={44} />
                    <div className="turn-copy">
                      <strong>{active.name} is questioning {target?.name ?? '…'}</strong>
                      <span>
                        {state.turn.question
                          ? `“${state.turn.question}”${state.turn.answer ? ` — ${state.turn.answer.toUpperCase()}` : state.turn.awaitingAnswer ? ' — waiting for answer' : ''}`
                          : 'Pick a friend and ask a question on your phone.'}
                      </span>
                      {askedCard && <small>Question: {askedCard.name}</small>}
                    </div>
                  </div>
                )}
                {state.publicBoard.targetId && state.phase === 'playing' && (
                  <div className="suspect-feed">
                    <div className="suspect-feed-copy">
                      <strong>
                        NOW GUESSING: {state.players.find((player) => player.id === state.publicBoard.targetId)?.name}
                      </strong>
                      <small>
                        {state.players.find((player) => player.id === state.publicBoard.ownerId)?.name}'s board ·{' '}
                        {state.publicBoard.remaining.length} suspects left · live
                      </small>
                    </div>
                    <div className="suspect-chips">
                      {state.board
                        .filter((card) => state.publicBoard.remaining.includes(card.id))
                        .map((card) => <span key={card.id}>{card.name}</span>)}
                    </div>
                  </div>
                )}
                {state.aiLog.length > 0 && (
                  <div className="ai-log">
                    <strong>AI turns</strong>
                    <div>
                      {state.aiLog.slice(-5).map((entry, index) => (
                        <span key={index}>{entry.actor} {entry.action} {entry.detail}</span>
                      ))}
                    </div>
                  </div>
                )}
                {state.phase === 'finished' && (
                  <div className="winner-banner">
                    <span>🏆 {winner?.name ?? 'Nobody'} wins!</span>
                    <small>First to two points.</small>
                  </div>
                )}
                <div className="card-rows">
                  {rows.map(({ size, row }, index) => (
                    <div className="card-row" style={{ '--columns': size } as CSSProperties} key={index}>
                      {row.map((card) => (
                        <BoardCardView key={card.id} card={card} state={state} remaining={state.publicBoard.remaining} />
                      ))}
                    </div>
                  ))}
                </div>
              </section>

              <footer className="tv-footer">
                <span className="muted">Deductions stay private on each phone.</span>
                <div className="footer-actions">
                  {state.phase === 'playing' && allFound && (
                    <button className="btn btn-primary" onClick={() => void post('redeal')}>Deal new identities</button>
                  )}
                  {state.phase === 'playing' && (
                    <button className="btn btn-secondary" onClick={() => void post('next')}>Next player →</button>
                  )}
                  <button className="btn btn-ghost" onClick={() => void post('reset')}>New game</button>
                </div>
              </footer>
            </>
          )}
        </>
      )}
    </main>
  );
}

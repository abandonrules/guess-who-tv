import { useState } from 'react';

export function Landing() {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const create = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/game', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'create' }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Could not create a room.');
      window.location.href = `/tv?room=${data.code}`;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create a room.');
      setBusy(false);
    }
  };

  const join = () => {
    const clean = code.trim().toUpperCase();
    if (clean.length < 4) return setError('Enter the 4-letter code shown on the TV.');
    window.location.href = `/?room=${clean}`;
  };

  return (
    <main className="landing">
      <div className="landing-glow" />
      <section className="landing-card">
        <p className="eyebrow">A TV + phone party game</p>
        <h1>GUESS<br /><span>WHO?</span></h1>
        <p className="subtitle">
          Open the game on your TV, then use your phone or tablet to swipe, eliminate and guess
          which opponent you secretly are.
        </p>
        <div className="landing-actions">
          <button className="btn btn-primary btn-xl" disabled={busy} onClick={() => void create()}>
            {busy ? 'Setting up…' : '📺 Open on TV'}
          </button>
          <div className="join-box">
            <label htmlFor="code">Already have a game? Enter the code</label>
            <div className="join-row">
              <input
                id="code"
                className="code-input"
                maxLength={4}
                placeholder="ABCD"
                value={code}
                onChange={(event) => setCode(event.target.value.toUpperCase())}
                onKeyDown={(event) => event.key === 'Enter' && join()}
              />
              <button className="btn btn-secondary" onClick={join}>Join</button>
            </div>
          </div>
        </div>
        {error && <p className="form-error">{error}</p>}
        <p className="fineprint">
          3–12 players is the sweet spot. Nothing private is ever shown on the TV.
          <br />
          <a href="/?view=admin">Character admin →</a>
        </p>
      </section>
    </main>
  );
}

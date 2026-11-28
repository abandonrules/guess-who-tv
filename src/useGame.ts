import { useCallback, useEffect, useRef, useState } from 'react';
import type { GameResponse, RoomState } from './types';

export function useGame(code: string, token: string | null) {
  const [state, setState] = useState<RoomState | null>(null);
  const [you, setYou] = useState<string | null>(null);
  const [youName, setYouName] = useState<string | null>(null);
  const [result, setResult] = useState<'correct' | 'wrong' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [online, setOnline] = useState(true);
  const versionRef = useRef(0);

  const apply = useCallback((data: GameResponse) => {
    versionRef.current = data.version;
    if (data.state) {
      setState(data.state);
      setYou(data.you ?? null);
      setYouName(data.youName ?? null);
      setResult(data.result ?? null);
    }
  }, []);

  useEffect(() => {
    versionRef.current = 0;
    setState(null);
    setYou(null);
    setYouName(null);
    setResult(null);
    if (!code) return;

    let alive = true;
    const tick = async () => {
      try {
        const params = new URLSearchParams({ code, since: String(versionRef.current) });
        if (token) params.set('token', token);
        const res = await fetch(`/api/game?${params}`, { cache: 'no-store' });
        const data: GameResponse = await res.json();
        if (!alive) return;
        if (!res.ok) {
          setError(data.error ?? 'Request failed');
          if (res.status === 404) setState(null);
          return;
        }
        setOnline(true);
        if (!data.unchanged) apply(data);
        setError(null);
      } catch {
        if (alive) setOnline(false);
      }
    };

    void tick();
    const timer = window.setInterval(tick, 900);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [code, token, apply]);

  const post = useCallback(
    async (action: string, payload: Record<string, unknown> = {}) => {
      try {
        const res = await fetch('/api/game', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code, token, action, ...payload }),
        });
        const data: GameResponse = await res.json();
        if (!res.ok) throw new Error(data.error ?? 'Request failed');
        apply(data);
        setError(null);
        return data;
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Request failed';
        setError(message);
        throw err;
      }
    },
    [code, token, apply],
  );

  return {
    state,
    you,
    youName,
    result,
    error,
    online,
    post,
    clearError: () => setError(null),
  };
}

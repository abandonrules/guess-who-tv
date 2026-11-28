import { useEffect, useState } from 'react';
import { Landing } from './views/Landing';
import { TvView } from './views/TvView';
import { PhoneView } from './views/PhoneView';
import { AdminView } from './views/AdminView';

function params() {
  return new URLSearchParams(window.location.search);
}

export default function App() {
  const [initial] = useState(() => params());
  const view = initial.get('view') ?? (window.location.pathname === '/tv' ? 'tv' : null);
  const room = (initial.get('room') ?? '').toUpperCase();

  useEffect(() => {
    document.documentElement.dataset.view =
      view === 'tv' ? 'tv' : view === 'phone' ? 'phone' : view === 'admin' ? 'admin' : 'landing';
  }, [view]);

  if (view === 'admin') return <AdminView />;
  if (view === 'tv') return <TvView roomCode={room} />;
  if (room) return <PhoneView code={room} />;
  return <Landing />;
}

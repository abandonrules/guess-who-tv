import { useEffect, useState } from 'react';
import { Landing } from './views/Landing';
import { TvView } from './views/TvView';
import { PhoneView } from './views/PhoneView';
import { AdminView } from './views/AdminView';
import { VersionBadge } from './components/VersionBadge';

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

  let screen;
  if (view === 'admin') screen = <AdminView />;
  else if (view === 'tv') screen = <TvView roomCode={room} />;
  else if (room) screen = <PhoneView code={room} />;
  else screen = <Landing />;

  return (
    <>
      {screen}
      <VersionBadge />
    </>
  );
}

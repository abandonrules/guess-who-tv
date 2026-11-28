import { useRef, useState } from 'react';

interface Props {
  code: string;
  compact?: boolean;
}

export function InviteLink({ code, compact = false }: Props) {
  const url = `${window.location.origin}/?room=${code}`;
  const input = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<string | null>(null);

  const share = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'Join my Guess Who game',
          text: `Join my Guess Who game (room ${code})`,
          url,
        });
        setStatus('Invite sent!');
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return;
        // Fall through to clipboard.
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setStatus('Link copied — send it to your friends!');
    } catch {
      input.current?.select();
      setStatus('Select the link below and copy it.');
    }
  };

  return (
    <div className={`invite-link ${compact ? 'compact' : ''}`}>
      {!compact && <p className="invite-label">Or send the join link</p>}
      <div className="invite-row">
        <input ref={input} readOnly value={url} aria-label="Join link" onFocus={(event) => event.target.select()} />
        <button className="btn btn-secondary" onClick={() => void share()}>Share link</button>
      </div>
      {status && <p className="invite-status">{status}</p>}
    </div>
  );
}

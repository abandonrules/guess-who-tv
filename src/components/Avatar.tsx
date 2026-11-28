import { photoUrl, type PublicPlayer } from '../types';

interface Props {
  player: Pick<PublicPlayer, 'id' | 'name' | 'photoId'>;
  size?: number;
  className?: string;
}

function colorFor(id: string) {
  let hash = 0;
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) % 360;
  return `hsl(${hash} 65% 42%)`;
}

export function Avatar({ player, size = 48, className = '' }: Props) {
  const url = photoUrl(player.photoId);
  const style = { width: size, height: size, background: colorFor(player.id) };
  if (url) {
    return <img className={`avatar ${className}`} style={style} src={url} alt={player.name} />;
  }
  return (
    <div className={`avatar avatar-fallback ${className}`} style={style} aria-label={player.name}>
      {player.name.slice(0, 1).toUpperCase()}
    </div>
  );
}

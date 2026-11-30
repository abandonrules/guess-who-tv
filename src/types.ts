export type Phase = 'lobby' | 'playing' | 'finished';

export interface PublicPlayer {
  id: string;
  name: string;
  photoId: string | null;
  characterId?: string | null;
  characterDescription?: string | null;
  score: number;
  eliminated: string[];
  guess: string | null;
  solved: boolean;
  isHost: boolean;
}

export interface CharacterCard {
  id: string;
  name: string;
  description: string;
  photoId: string | null;
  active?: boolean;
}

export interface RoomState {
  code: string;
  phase: Phase;
  round: number;
  activeIndex: number;
  winnerId: string | null;
  backgroundPhotoId: string | null;
  characters: CharacterCard[];
  players: PublicPlayer[];
}

export interface GameResponse {
  version: number;
  state?: RoomState;
  you?: string | null;
  youName?: string | null;
  result?: 'correct' | 'wrong' | null;
  unchanged?: boolean;
  error?: string;
  token?: string;
  playerId?: string;
  code?: string;
}

export interface GalleryCharacter {
  id: string;
  name: string;
  description: string;
  photoId: string | null;
  claimed: boolean;
}

export interface Gallery {
  characters: GalleryCharacter[];
  takenPhotos: { id: string; name: string; photoId: string | null }[];
}

export const photoUrl = (id: string | null): string | null => {
  if (!id) return null;
  if (id.startsWith('stock:')) return `/stock/${id.slice(6)}.svg`;
  return `/api/photo?id=${encodeURIComponent(id)}`;
};

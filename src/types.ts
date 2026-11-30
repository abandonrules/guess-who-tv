export type Phase = 'lobby' | 'playing' | 'finished';

export interface CardTraits {
  glasses: boolean;
  hat: boolean;
  beard: boolean;
}

export interface BoardCard {
  id: string;
  name: string;
  description: string;
  photoId: string | null;
  category: 'person' | 'animal' | 'object';
  traits: CardTraits;
  row: number;
}

export interface PlayerState {
  id: string;
  name: string;
  photoId: string | null;
  characterId: string | null;
  score: number;
  found: boolean;
  isAI: boolean;
  isHost: boolean;
}

export interface TurnState {
  targetId: string | null;
  question: string | null;
  questionId: string | null;
  custom: boolean;
  awaitingAnswer: boolean;
  answer: 'yes' | 'no' | null;
}

export interface RoomState {
  code: string;
  phase: Phase;
  round: number;
  activeIndex: number;
  winnerId: string | null;
  backgroundPhotoId: string | null;
  board: BoardCard[];
  foundIds: string[];
  reveals: { playerId: string; name: string; cardId: string; foundBy: string | null }[];
  turn: TurnState;
  review: { askerId: string; targetId: string; question: string | null; questionId: string | null; answer: 'yes' | 'no' } | null;
  publicBoard: { ownerId: string | null; targetId: string | null; remaining: string[] };
  sharedBoards: Record<string, string[]>;
  playerFoods: Record<string, string[]>;
  colorReveals: Record<string, string>;
  cardColorReveals: Record<string, string>;
  cardFoodTokens: Record<string, string[]>;
  foodBadges: Record<string, { food: string; yes: boolean }[]>;
  questionLog: { askerId: string; targetId: string; question: string | null; questionId: string | null; answer: 'yes' | 'no'; round: number }[];
  aiLog: { actor: string; action: string; detail: string; round: number }[];
  guessLog: { askerId: string; targetId: string; cardId: string; correct: boolean; round: number }[];
  players: PlayerState[];
}

export interface PrivateState {
  playerId: string;
  youName: string;
  favoriteFood: string | null;
  favoriteColor: string | null;
  hobby: string | null;
  secretCharacterId: string | null;
  boards: Record<string, string[]>;
}

export interface GameResponse {
  version: number;
  state?: RoomState;
  private?: PrivateState | null;
  unchanged?: boolean;
  error?: string;
  token?: string;
  playerId?: string;
}

export interface CharacterCard {
  id: string;
  name: string;
  description: string;
  photoId: string | null;
  active?: boolean;
  category?: 'person' | 'animal' | 'object';
  traits?: CardTraits;
}

export interface GalleryCharacter extends CharacterCard {}

export interface Gallery {
  rounds: GalleryCharacter[][];
  foodRounds: { id: string; label: string; emoji: string }[][];
}

export const photoUrl = (id: string | null): string | null => {
  if (!id) return null;
  if (id.startsWith('stock:')) return `/stock/${id.slice(6)}.svg`;
  return `/api/photo?id=${encodeURIComponent(id)}`;
};

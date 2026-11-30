import type { CharacterCard, PublicPlayer, RoomState } from './types';

export const BOARD_ROWS = [7, 10, 14] as const;
export const BOARD_SIZE = BOARD_ROWS.reduce((sum, size) => sum + size, 0);

export interface BoardCard {
  id: string;
  name: string;
  description: string;
  photoId: string | null;
  type: 'player' | 'character';
  score?: number;
  isHost?: boolean;
  solved?: boolean;
  guess?: string | null;
}

export function boardCards(state: RoomState): BoardCard[] {
  return [
    ...state.players.map((player) => ({
      ...player,
      description: player.characterDescription ?? `Player — ${player.name}`,
      type: 'player' as const,
    })),
    ...state.characters.map((character: CharacterCard) => ({ ...character, type: 'character' as const })),
  ];
}

export const isOut = (card: BoardCard, active: PublicPlayer) => active.eliminated.includes(card.id);
export const isGuessed = (card: BoardCard, active: PublicPlayer) => active.guess === card.id;
export const isFound = (card: BoardCard) => card.type === 'player' && card.solved === true;

export function remainingCount(state: RoomState, player: PublicPlayer) {
  return boardCards(state).length - player.eliminated.length;
}

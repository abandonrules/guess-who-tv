import type { BoardCard, RoomState } from './types';

export const BOARD_ROWS = [7, 10, 14] as const;
export const BOARD_SIZE = BOARD_ROWS.reduce((sum, size) => sum + size, 0);

export function boardRows(state: RoomState) {
  let cursor = 0;
  return BOARD_ROWS.map((size) => {
    const row = state.board.slice(cursor, cursor + size);
    cursor += size;
    return { size, row };
  });
}

export function cardById(state: RoomState, id: string | null): BoardCard | null {
  return id ? state.board.find((card) => card.id === id) ?? null : null;
}

export function outFor(eliminated: string[], cardId: string) {
  return eliminated.includes(cardId);
}

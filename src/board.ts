import type { BoardCard, RoomState } from './types';

export const BOARD_ROWS = [7, 10, 14] as const;
export const BOARD_SIZE = BOARD_ROWS.reduce((sum, size) => sum + size, 0);

// Rows are rebuilt from the cards still in play, so a row cleared by a question disappears.
export function boardRows(state: RoomState) {
  const targetId = state.publicBoard.targetId;
  const removed = targetId ? state.sharedBoards[targetId] ?? [] : [];
  const visible = state.board.filter((card) => !removed.includes(card.id));
  return BOARD_ROWS.map((_, row) => visible.filter((card) => card.row === row)).filter((row) => row.length > 0);
}

export function cardById(state: RoomState, id: string | null): BoardCard | null {
  return id ? state.board.find((card) => card.id === id) ?? null : null;
}

export function outFor(eliminated: string[], cardId: string) {
  return eliminated.includes(cardId);
}

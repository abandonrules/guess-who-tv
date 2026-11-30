export interface Food {
  id: string;
  label: string;
  emoji: string;
}

export const FOODS: Food[];
export const FOOD_QUESTIONS: { id: string; label: string; trait: string; value: string; food: string }[];
export function foodById(id: string): Food | null;

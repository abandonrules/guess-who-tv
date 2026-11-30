export interface Question {
  id: string;
  label: string;
  trait: string;
  value: string | number | boolean;
  food?: string;
}

export const QUESTIONS: Question[];
export function questionById(id: string): Question | null;
export function matchesQuestion(card: unknown, question: Question | null): boolean | null;

// Shared question catalogue. Cards carry category + traits from the stock manifest.
import { FOOD_QUESTIONS } from './foods.js';
import { EXTRA_QUESTIONS } from './extras.js';

const PERSON_QUESTIONS = [
  { id: 'row-top', label: 'Are they in the top row?', trait: 'row', value: 0 },
  { id: 'row-middle', label: 'Are they in the middle row?', trait: 'row', value: 1 },
  { id: 'row-bottom', label: 'Are they in the bottom row?', trait: 'row', value: 2 },
  { id: 'glasses', label: 'Do they wear glasses?', trait: 'glasses', value: true },
  { id: 'hat', label: 'Are they wearing a hat?', trait: 'hat', value: true },
  { id: 'beard', label: 'Do they have facial hair?', trait: 'beard', value: true },
  { id: 'person', label: 'Is it a person?', trait: 'category', value: 'person' },
  { id: 'animal', label: 'Is it an animal?', trait: 'category', value: 'animal' },
  { id: 'object', label: 'Is it a household object?', trait: 'category', value: 'object' },
];

export const QUESTIONS = [...PERSON_QUESTIONS, ...FOOD_QUESTIONS, ...EXTRA_QUESTIONS];

export function questionById(id) {
  return QUESTIONS.find((question) => question.id === id) ?? null;
}

export function matchesQuestion(card, question) {
  if (!question) return null;
  const actual =
    question.trait === 'row'
      ? card.row
      : question.trait === 'category'
        ? card.category
        : question.trait === 'food'
          ? card.food
          : question.trait === 'color'
            ? card.color
            : question.trait === 'hobby'
              ? card.hobby
              : card.traits?.[question.trait];
  return actual === question.value;
}

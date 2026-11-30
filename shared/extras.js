export const COLORS = [
  { id: 'red', label: 'red', emoji: '🔴' },
  { id: 'blue', label: 'blue', emoji: '🔵' },
  { id: 'green', label: 'green', emoji: '🟢' },
  { id: 'yellow', label: 'yellow', emoji: '🟡' },
  { id: 'purple', label: 'purple', emoji: '🟣' },
  { id: 'orange', label: 'orange', emoji: '🟠' },
  { id: 'black', label: 'black', emoji: '⚫' },
  { id: 'white', label: 'white', emoji: '⚪' },
];

export const HOBBIES = [
  { id: 'reading', label: 'reading', emoji: '📚' },
  { id: 'music', label: 'music', emoji: '🎵' },
  { id: 'sports', label: 'sports', emoji: '⚽' },
  { id: 'cooking', label: 'cooking', emoji: '🍳' },
  { id: 'gardening', label: 'gardening', emoji: '🌱' },
  { id: 'gaming', label: 'gaming', emoji: '🎮' },
  { id: 'painting', label: 'painting', emoji: '🎨' },
  { id: 'hiking', label: 'hiking', emoji: '🥾' },
];

export const EXTRA_QUESTIONS = [
  ...COLORS.map((color) => ({
    id: `color-${color.id}`,
    label: `Is their favourite colour ${color.label}?`,
    trait: 'color',
    value: color.id,
  })),
  ...HOBBIES.map((hobby) => ({
    id: `hobby-${hobby.id}`,
    label: `Is their hobby ${hobby.label}?`,
    trait: 'hobby',
    value: hobby.id,
  })),
];

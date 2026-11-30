export const NAMES = [
  'Alex', 'Blair', 'Casey', 'Drew', 'Ellis', 'Finley', 'Gray', 'Harper',
  'Indigo', 'Jordan', 'Kai', 'Logan', 'Morgan', 'Nova', 'Quinn', 'Riley',
  'Sasha', 'Tatum', 'Uma', 'Val', 'Wren', 'Yara', 'Zane', 'Ash',
  'Bailey', 'Cameron', 'Devon', 'Emery', 'Felix', 'Gale',
];

export function randomName(exclude = []) {
  const taken = new Set(exclude.filter(Boolean));
  const free = NAMES.filter((name) => !taken.has(name));
  const pool = free.length ? free : NAMES;
  return pool[Math.floor(Math.random() * pool.length)];
}

export const FOODS = [
  { id: 'pizza', label: 'pizza', emoji: '🍕' },
  { id: 'burger', label: 'a burger', emoji: '🍔' },
  { id: 'sushi', label: 'sushi', emoji: '🍣' },
  { id: 'tacos', label: 'tacos', emoji: '🌮' },
  { id: 'noodles', label: 'noodles', emoji: '🍜' },
  { id: 'icecream', label: 'ice cream', emoji: '🍦' },
  { id: 'donut', label: 'a donut', emoji: '🍩' },
  { id: 'cake', label: 'cake', emoji: '🍰' },
  { id: 'salad', label: 'salad', emoji: '🥗' },
  { id: 'apple', label: 'an apple', emoji: '🍎' },
  { id: 'grapes', label: 'grapes', emoji: '🍇' },
  { id: 'cheese', label: 'cheese', emoji: '🧀' },
  { id: 'shrimp', label: 'shrimp', emoji: '🍤' },
  { id: 'popcorn', label: 'popcorn', emoji: '🍿' },
  { id: 'chocolate', label: 'chocolate', emoji: '🍫' },
];

export const FOOD_QUESTIONS = FOODS.map((food) => ({
  id: `food-${food.id}`,
  label: `Is ${food.label} their favourite food?`,
  trait: 'food',
  value: food.id,
  food: food.id,
}));

export const foodById = (id) => FOODS.find((food) => food.id === id) ?? null;

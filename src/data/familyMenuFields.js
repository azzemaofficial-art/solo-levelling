import { mealWeeks, swapPools } from './cutPlan.js';
import { menu16Dishes, menu16Weeks } from './menu16.js';

const dishes = new Set([...Object.values(swapPools).flat(), ...menu16Dishes.filter(d => d.family)].map(d => d.id));
const families = new Map(menu16Dishes.filter(d => d.family).map(d => [d.id, d.family]));
const slots = new Map();
menu16Weeks.forEach((week, w) => week.forEach((day, d) => day.slots.forEach(slot => {
  if (slot.family) slots.set(`${w + mealWeeks.length}-${d}-${slot.label}`, slot.family);
})));

export const maxFamilyFields = dishes.size + slots.size;
export function validFamilyValue(field, value) {
  if (typeof field !== 'string' || typeof value !== 'string') return false;
  const id = field.slice(2);
  if (field.startsWith('v:')) return dishes.has(id) && ['', 'up', 'down', 'super'].includes(value);
  return field.startsWith('s:') && slots.has(id) && (!value || slots.get(id) === families.get(value));
}

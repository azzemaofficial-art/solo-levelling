// Spesa di una settimana del menu: ricette + pasti fissi, divisa per reparto.
// Serve alla pagina Pasti e al messaggio Telegram della domenica (lib/cutReminders.js).
import { recipeFor, weekShopping } from './mealPrefs.js';

const EATING_OUT = /^(McDonald|Pizza|Pranzo dalla mamma|Uscita)/;
const SAME = { albume: 'albume in brick', 'pane pita': 'pita', uovo: 'uova', 'uovo intero': 'uova', 'uova intere (sgusciate)': 'uova', "olio d'oliva": 'olio evo', 'olio extravergine': 'olio evo', 'proteine in polvere': 'whey', 'whey al cioccolato (chocowafer)': 'whey', 'insalata e pomodoro': 'insalata', 'bistecca o fettine di cavallo': 'carne di cavallo', 'verdure a scelta': 'verdura di stagione', verdure: 'verdura di stagione', piadina: 'piadine', gocciole: 'biscotti Gocciole', skyr: 'skyr bianco', pomodori: 'pomodoro', 'pomodori maturi': 'pomodoro', gallette: 'gallette di riso', 'coriandolo fresco': 'coriandolo' };
// Il primo reparto che riconosce il nome vince: per questo la dispensa sta davanti.
const PANTRY = /^(aceto|olio|salsa|semi|burro d|latte di cocco|cetriolini|amido|succo|brodo|mais)|in polvere/i;
const GROUPS = [
  ['🥩 Carne e pesce', /\bpollo|tacchino|manzo|cavallo|vitello|maiale|salmone|tonno|merluzzo|platessa|gamber|prosciutto|speck|bresaola|orata|sgombro|alici|sardin|calamar|cozze|surimi|macinat|hamburger|polpo|seppi|trota|branzino|nasello/i],
  ['🥛 Frigo: latte e uova', /latte|yogurt|skyr|^uov|albume|mozzarella|feta|parmigiano|ricotta|formaggio|burro|kefir|tofu|stracchino|grana|cheddar|emmental|sottilett|panna/i],
  ['🥬 Frutta e verdura', /patat|carot|pomodor|cipoll|peperon|funghi|cetriol|spinaci|banana|zucchin|lattuga|insalata|cavol|avocado|limone|lime|aglio|prezzemolo|coriandolo|aneto|zenzero|frutt|mel[ae]\b|per[ae]\b|mirtill|fragol|verdur|basilico|broccol|melanzan|rucola|sedano|finocch|asparag|\bmenta|rosmarino|aranc|ananas|mango|kiwi|porro|edamame|piselli|fagiolini|radicchio|bietol|zucca|germogli|pak choi/i],
  ['🍚 Pane, pasta, riso, legumi', /pasta|riso|spaghetti|cannelloni|tagliatelle|pane|panino|pita|piadin|avena|farina|gnocchi|gallette|cous|farro|quinoa|toast|tortilla|noodle|panko|biscotti|cereali|fagioli|ceci|lenticchie|orzo/i],
];
const SHELF = '🫙 Dispensa (controlla cosa hai)';

// «Pane 50 g» → grammi · «Banana 1», «2 frutti», «4 Gocciole» → pezzi · acqua e creatina si saltano
function fixedItem(text) {
  if (/^(acqua|creatina)/i.test(text)) return null;
  const weight = text.match(/^(.+?) (\d+)(?:–(\d+))? (g|ml)\b/);
  if (weight) return [weight[1], Number(weight[3] || weight[2]), 'g'];
  const pieces = text.match(/^(\d+) (.+)$/) || text.match(/^(.+) (\d+)$/)?.map((x, i, m) => m[[0, 2, 1][i]]);
  return pieces ? [/^frutt/i.test(pieces[2]) ? 'frutta fresca' : pieces[2], Number(pieces[1]), 'pz'] : [text.replace(/ \(.*$/, ''), 0, ''];
}

const amount = (name, grams, pieces) => {
  const parts = [];
  if (grams) parts.push(/^uov/i.test(name) ? `${Math.ceil(grams / 55)} (≈ ${Math.round(grams)} g)` : grams >= 1000 ? `${(grams / 1000).toLocaleString('it-IT', { maximumFractionDigits: 1 })} kg` : `${Math.round(grams)} g`);
  if (pieces) parts.push(`${pieces} ${pieces === 1 ? 'pezzo' : 'pezzi'}`);
  return parts.join(' + ');
};

export function shoppingList(week, people = 1) {
  const items = new Map(), out = [];
  const add = (raw, grams, pieces) => {
    const low = raw.trim().toLowerCase(), name = SAME[low] || low, was = items.get(name) || [0, 0];
    items.set(name, [was[0] + grams, was[1] + pieces]);
  };
  for (const [name, grams] of weekShopping(week, people)) add(name, grams, 0);
  for (const day of week) for (const slot of day.slots) {
    if (EATING_OUT.test(slot.meal)) { out.push(`${day.day}: ${slot.meal.split(/[:+]/)[0].trim()}`); continue; }
    const dish = recipeFor(slot.meal);
    if (!dish || dish.dose) continue;
    for (const text of dish.ingredients || []) {
      const item = fixedItem(text);
      if (item) add(item[0], item[2] === 'g' ? item[1] : 0, item[2] === 'pz' ? item[1] : 0);
    }
  }
  const groups = new Map([...GROUPS.map(([title]) => [title, []]), [SHELF, []]]);
  for (const [name, [grams, pieces]] of [...items].sort((a, b) => b[1][0] - a[1][0] || b[1][1] - a[1][1])) {
    const title = (!PANTRY.test(name) && GROUPS.find(([, words]) => words.test(name))?.[0]) || SHELF;
    groups.get(title).push([name, amount(name, grams, pieces)]);
  }
  return { groups: [...groups].filter(([, rows]) => rows.length), out };
}

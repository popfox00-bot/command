// Shopping's rules, apart from the screen: what was typed read as a meal (to eat out) or as things to buy (food or
// anything else: paper towels, superglue…), where in a store each usually is (offline), and the searches for nearby
// restaurants and stores (links the person taps; nothing is sent until they do).

/** Where things usually are in a store (a supermarket, a big-box store, a hardware store): section → words. */
export const AISLES = {
  'Produce': ['apple', 'banana', 'orange', 'lemon', 'lime', 'avocado', 'tomato', 'potato', 'onion', 'garlic', 'ginger', 'carrot', 'celery', 'lettuce', 'spinach', 'kale', 'arugula', 'cucumber', 'pepper', 'bell pepper', 'jalapeno', 'zucchini', 'squash', 'broccoli', 'cauliflower', 'cabbage', 'mushroom', 'corn', 'green bean', 'pea', 'asparagus', 'berries', 'strawberry', 'blueberry', 'raspberry', 'grape', 'peach', 'pear', 'mango', 'pineapple', 'watermelon', 'melon', 'cilantro', 'parsley', 'basil', 'mint', 'rosemary', 'thyme', 'scallion', 'green onion', 'shallot', 'leek', 'beet', 'radish', 'sweet potato', 'herbs', 'salad'],
  'Meat & seafood': ['chicken', 'beef', 'steak', 'ground beef', 'pork', 'bacon', 'sausage', 'ham', 'turkey', 'lamb', 'salmon', 'tuna steak', 'shrimp', 'fish', 'cod', 'tilapia', 'crab', 'lobster', 'scallop', 'chorizo', 'ribs', 'brisket', 'meatball'],
  'Deli': ['salami', 'prosciutto', 'pepperoni', 'deli meat', 'hummus', 'rotisserie chicken', 'olives'],
  'Dairy & eggs': ['milk', 'butter', 'cheese', 'cheddar', 'mozzarella', 'parmesan', 'feta', 'goat cheese', 'cream cheese', 'ricotta', 'yogurt', 'sour cream', 'cream', 'heavy cream', 'half and half', 'egg', 'eggs', 'cottage cheese', 'oat milk', 'almond milk'],
  'Bakery': ['bread', 'baguette', 'bagel', 'bun', 'buns', 'roll', 'tortilla', 'pita', 'croissant', 'muffin', 'naan', 'sourdough'],
  'Pasta, rice & grains': ['pasta', 'spaghetti', 'penne', 'noodle', 'noodles', 'ramen', 'rice', 'quinoa', 'couscous', 'oats', 'oatmeal', 'lasagna', 'macaroni', 'barley', 'farro'],
  'Canned & jarred': ['beans', 'black beans', 'chickpeas', 'lentils', 'canned tomato', 'tomato sauce', 'tomato paste', 'salsa', 'broth', 'stock', 'soup', 'tuna', 'coconut milk', 'pasta sauce', 'marinara', 'pickles', 'peanut butter', 'jam', 'jelly', 'honey'],
  'Baking': ['flour', 'sugar', 'brown sugar', 'baking soda', 'baking powder', 'yeast', 'vanilla', 'chocolate chips', 'cocoa', 'cornstarch', 'powdered sugar', 'sprinkles'],
  'Spices & oils': ['salt', 'black pepper', 'paprika', 'cumin', 'oregano', 'cinnamon', 'chili powder', 'curry', 'turmeric', 'nutmeg', 'garlic powder', 'onion powder', 'olive oil', 'oil', 'vegetable oil', 'vinegar', 'soy sauce', 'hot sauce', 'sriracha', 'ketchup', 'mustard', 'mayo', 'mayonnaise', 'bbq sauce', 'dressing', 'sesame oil', 'fish sauce', 'worcestershire'],
  'Frozen': ['frozen', 'ice cream', 'frozen pizza', 'frozen vegetables', 'frozen fruit', 'waffles', 'fries', 'popsicle'],
  'Snacks': ['chips', 'crackers', 'pretzels', 'popcorn', 'nuts', 'almonds', 'peanuts', 'cookies', 'granola', 'granola bar', 'candy', 'chocolate'],
  'Breakfast & cereal': ['cereal', 'pancake mix', 'syrup', 'maple syrup', 'coffee', 'tea'],
  'Drinks': ['water', 'sparkling water', 'soda', 'juice', 'orange juice', 'beer', 'wine', 'kombucha', 'sports drink'],
  'International': ['tortilla chips', 'taco shells', 'curry paste', 'miso', 'kimchi', 'gochujang', 'rice paper', 'wonton wrappers', 'tahini'],
  'Paper & cleaning': ['paper towels', 'paper towel', 'toilet paper', 'tissues', 'napkins', 'paper plates', 'trash bags', 'garbage bags', 'dish soap', 'dishwasher detergent', 'laundry detergent', 'detergent', 'fabric softener', 'dryer sheets', 'bleach', 'cleaner', 'disinfectant wipes', 'wipes', 'sponge', 'sponges', 'aluminum foil', 'foil', 'plastic wrap', 'zip bags', 'ziploc bags', 'parchment paper', 'mop', 'broom'],
  'Health & beauty': ['shampoo', 'conditioner', 'soap', 'body wash', 'toothpaste', 'toothbrush', 'floss', 'mouthwash', 'deodorant', 'razor', 'razors', 'shaving cream', 'lotion', 'sunscreen', 'band aids', 'bandages', 'ibuprofen', 'tylenol', 'advil', 'pain reliever', 'allergy medicine', 'vitamins', 'cough drops', 'contact solution', 'makeup', 'cotton balls', 'q tips', 'hand sanitizer'],
  'Baby': ['diapers', 'baby wipes', 'formula', 'baby food'],
  'Pet': ['dog food', 'cat food', 'cat litter', 'litter', 'dog treats', 'pet food'],
  'Hardware & tools': ['superglue', 'super glue', 'glue', 'tape', 'duct tape', 'electrical tape', 'nails', 'screws', 'hammer', 'screwdriver', 'drill', 'wrench', 'pliers', 'wd 40', 'zip ties', 'light bulb', 'light bulbs', 'extension cord', 'paint', 'sandpaper', 'caulk', 'hooks', 'command strips', 'flashlight', 'measuring tape'],
  'Electronics': ['batteries', 'battery', 'aa batteries', 'aaa batteries', 'charger', 'phone charger', 'usb cable', 'cable', 'headphones', 'earbuds', 'hdmi cable', 'power bank', 'sd card', 'memory card', 'mouse', 'keyboard'],
  'Office & school': ['pens', 'pen', 'pencils', 'paper', 'printer paper', 'notebook', 'envelopes', 'stamps', 'stapler', 'staples', 'scissors', 'markers', 'sharpie', 'post its', 'sticky notes', 'folders', 'printer ink', 'ink'],
  'Home & kitchen': ['candles', 'storage bins', 'hangers', 'towels', 'sheets', 'pillow', 'mug', 'plates', 'cups', 'pan', 'pot', 'knife', 'cutting board', 'water filter', 'air filter'],
  'Garden & outdoor': ['potting soil', 'soil', 'seeds', 'fertilizer', 'hose', 'charcoal', 'propane', 'ice melt', 'bug spray', 'plants'],
  'Automotive': ['motor oil', 'windshield washer fluid', 'wiper blades', 'antifreeze', 'car wash', 'jumper cables'],
  'Clothing': ['socks', 'underwear', 't shirt', 'shirt', 'gloves', 'hat', 'jacket', 'shoes'],
};
/** The sections a supermarket has (the rest: a big-box, hardware or other store). */
export const GROCERY = new Set(['Produce', 'Meat & seafood', 'Deli', 'Dairy & eggs', 'Bakery', 'Pasta, rice & grains', 'Canned & jarred', 'Baking', 'Spices & oils', 'Frozen', 'Snacks', 'Breakfast & cereal', 'Drinks', 'International']);
const WORD_AISLE = new Map(Object.entries(AISLES).flatMap(([aisle, words]) => words.map((w) => [w, aisle])));
const fold = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
const singular = (w) => (w.endsWith('ies') ? `${w.slice(0, -3)}y` : w.endsWith('oes') ? w.slice(0, -2) : w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w);

/** The section of the store an item is usually in, or '' (not known). The longest matching name wins ("bell pepper"). */
export function aisleOf(item) {
  const f = fold(item); if (!f) return '';
  for (const t of [f, singular(f)]) if (WORD_AISLE.has(t)) return WORD_AISLE.get(t);
  let best = ''; let len = 0;
  for (const [w, a] of WORD_AISLE) { const re = new RegExp(`(^| )${w}( |$)`); if (w.length > len && (re.test(f) || re.test(f.split(' ').map(singular).join(' ')))) { best = a; len = w.length; } }
  return best;
}

/** What was typed, as a list: split on commas, "and", "&", "+" and new lines; blanks dropped. */
export const itemsOf = (text) => String(text ?? '').split(/,|\n|\band\b|&|\+|;/i).map((s) => s.trim()).filter(Boolean);

/**
 * Whether it reads as things to buy (a list, or things a store sells: food or anything else) or a meal to eat out.
 * → 'ingredients' (to buy) | 'meal'.
 */
export function kindOf(text) {
  const items = itemsOf(text); if (!items.length) return 'meal';
  if (items.length > 1) return 'ingredients';
  return aisleOf(items[0]) && fold(items[0]).split(' ').length <= 3 ? 'ingredients' : 'meal';
}

const enc = encodeURIComponent;
/**
 * The searches for a place: { lat, lon, name } (or null: "near me"). → [{ label, url }] for a meal (restaurants), or for
 * one ingredient (stores that sell it).
 */
export function mealLinks(meal, place) {
  const near = place?.name ? ` near ${place.name}` : ' near me';
  const ll = place && Number.isFinite(place.lat) ? `${place.lat},${place.lon}` : '';
  return [
    { label: 'Google Maps', url: `https://www.google.com/maps/search/?api=1&query=${enc(`${meal} restaurant${near}`)}` },
    { label: 'Apple Maps', url: `https://maps.apple.com/?q=${enc(`${meal} restaurant`)}${ll ? `&sll=${ll}` : ''}` },
    { label: 'Web search', url: `https://www.google.com/search?q=${enc(`best ${meal}${near}`)}` },
    { label: 'Yelp', url: `https://www.yelp.com/search?find_desc=${enc(meal)}${place?.name ? `&find_loc=${enc(place.name)}` : ''}` },
  ];
}
/** The kind of store for an item: a grocery store for food, else a store (big-box, hardware…) that sells it. */
export const storeKind = (item) => (GROCERY.has(aisleOf(item)) ? 'grocery store' : aisleOf(item) === 'Hardware & tools' ? 'hardware store' : 'store');
export function itemLinks(item, place) {
  const near = place?.name ? ` near ${place.name}` : ' near me';
  const ll = place && Number.isFinite(place.lat) ? `${place.lat},${place.lon}` : '';
  const kind = storeKind(item);
  return [
    { label: 'Stores on Google Maps', url: `https://www.google.com/maps/search/?api=1&query=${enc(`${kind} ${item}${near}`)}` },
    { label: 'Apple Maps', url: `https://maps.apple.com/?q=${enc(`${kind} ${item}`)}${ll ? `&sll=${ll}` : ''}` },
    { label: 'Who has it in stock', url: `https://www.google.com/search?q=${enc(`buy ${item} in stock${near}`)}` },
  ];
}
/** Stores nearby for a whole list: grocery stores if it's all food, else stores (a supermarket or a big-box store). */
export const storesLink = (place, items = []) => `https://www.google.com/maps/search/?api=1&query=${enc(`${items.length && items.every((i) => GROCERY.has(aisleOf(i))) ? 'grocery stores' : 'supermarkets and department stores'}${place?.name ? ` near ${place.name}` : ' near me'}`)}`;

/** The list grouped by store section (in the order you'd walk a store), unknown ones last. → [[aisle, items]]. */
export function byAisle(items) {
  const order = [...Object.keys(AISLES), 'Other'];
  const g = new Map(); for (const it of items) { const a = aisleOf(it) || 'Other'; if (!g.has(a)) g.set(a, []); g.get(a).push(it); }
  return [...g.entries()].sort((x, y) => order.indexOf(x[0]) - order.indexOf(y[0]));
}

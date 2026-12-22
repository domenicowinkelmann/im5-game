export const ITEMS = [
  { id: 'suit_orange',   category: 'suit', name: 'Signalorange',    rarity: 'common', color: '#ff7a1a', accent: '#1d2633', pattern: 'chevron', default: true },
  { id: 'suit_glacier',  category: 'suit', name: 'Gletscherblau',   rarity: 'common', color: '#5fb6e8', accent: '#14324a', pattern: 'ice' },
  { id: 'suit_forest',   category: 'suit', name: 'Tannengrün',      rarity: 'common', color: '#3f8a4f', accent: '#1b2b1f', pattern: 'camo' },
  { id: 'suit_midnight', category: 'suit', name: 'Mitternacht',     rarity: 'rare',   color: '#2a3160', accent: '#8f9bff', pattern: 'stars', fx: 'twinkle' },
  { id: 'suit_flamingo', category: 'suit', name: 'Flamingo',        rarity: 'rare',   color: '#ff6fa8', accent: '#3a1530', pattern: 'feathers' },
  { id: 'suit_alpine',   category: 'suit', name: 'Alpenrot',        rarity: 'rare',   color: '#d8262f', accent: '#ffffff', pattern: 'swiss' },
  { id: 'suit_tiger',    category: 'suit', name: 'Tiger',           rarity: 'rare',   color: '#ff9a1a', accent: '#141414', pattern: 'tiger' },
  { id: 'suit_chrome',   category: 'suit', name: 'Chrom',           rarity: 'epic',   color: '#cfd6de', accent: '#5a6470', pattern: 'carbon', metal: true, fx: 'pulse' },
  { id: 'suit_neon',     category: 'suit', name: 'Neon',            rarity: 'epic',   color: '#b6ff2e', accent: '#111111', pattern: 'circuit', glow: true, fx: 'pulse' },
  { id: 'suit_lava',     category: 'suit', name: 'Lava',            rarity: 'epic',   color: '#ff5a1a', accent: '#1a0f0c', pattern: 'lava', glow: true, fx: 'pulse' },
  { id: 'suit_gold',     category: 'suit', name: 'Goldener Adler',  rarity: 'legendary', color: '#ffc83d', accent: '#5a3a00', pattern: 'eagle', metal: true, glow: true, fx: 'pulse' },
  { id: 'suit_aurora',   category: 'suit', name: 'Nordlicht',       rarity: 'legendary', color: '#3dffb0', accent: '#0b1030', pattern: 'aurora', glow: true, fx: 'flow' },

  { id: 'trail_white',   category: 'trail', name: 'Wolkenweiss', rarity: 'common', color: '#ffffff', default: true },
  { id: 'trail_red',     category: 'trail', name: 'Signalrot',   rarity: 'common', color: '#ff3b3b' },
  { id: 'trail_sky',     category: 'trail', name: 'Himmelblau',  rarity: 'common', color: '#58c4ff' },
  { id: 'trail_fire',    category: 'trail', name: 'Feuer',       rarity: 'rare',   color: '#ffb000', color2: '#ff2200' },
  { id: 'trail_toxic',   category: 'trail', name: 'Giftgrün',    rarity: 'rare',   color: '#7dff4f', color2: '#00b37a' },
  { id: 'trail_galaxy',  category: 'trail', name: 'Galaxie',     rarity: 'epic',   color: '#8b5cff', color2: '#22d3ee' },
  { id: 'trail_rainbow', category: 'trail', name: 'Regenbogen',  rarity: 'legendary', color: '#ff4d6d', rainbow: true },

  { id: 'char_dude',     category: 'character', name: 'Flieger', rarity: 'common', color: '#ff7a1a', icon: '🙂', default: true },
  { id: 'char_globi',    category: 'character', name: 'Globi',   rarity: 'mythic', color: '#3d7bff', icon: '🐦', model: 'globi' },
  { id: 'char_toni',     category: 'character', name: 'Toni',    rarity: 'mythic', color: '#c98a4a', icon: '🧔', model: 'toni' },
  { id: 'char_goelae',   category: 'character', name: 'Gölä',    rarity: 'mythic', color: '#7a5a3a', icon: '🎸', model: 'goelae' },
  { id: 'char_pingu',    category: 'character', name: 'Pingu',   rarity: 'mythic', color: '#1d2633', icon: '🐧', model: 'pingu' },
];

export const CATEGORIES = { suit: 'Anzug', trail: 'Spur', character: 'Figur' };

export const DEFAULT_LOADOUT = { suit: 'suit_orange', trail: 'trail_white', character: 'char_dude' };

const byId = new Map(ITEMS.map((i) => [i.id, i]));
export const getItem = (id) => byId.get(id);
export const itemsByCategory = (cat) => ITEMS.filter((i) => i.category === cat);

export const dropPool = (rarity) => ITEMS.filter((i) => i.rarity === rarity && !i.default);

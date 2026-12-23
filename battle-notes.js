const TYPES = ["Normal","Fire","Water","Electric","Grass","Ice","Fighting","Poison","Ground","Flying","Psychic","Bug","Rock","Ghost","Dragon","Dark","Steel","Fairy"];
const STORAGE_KEY = 'twfBattleNotesV1';
const TEAM_HISTORY_KEY = 'twfTeamHistoryV1';
const SLOT_COUNT = 6;
const HISTORY_TEAM_SIZE = 10;
const SIDES = ['ally', 'enemy'];
const QUESTION_SPRITE = 'https://play.pokemonshowdown.com/sprites/gen5/0.png';
const TYPE_SHORT = {
  Normal: 'No', Fire: 'Fi', Water: 'Wa', Electric: 'El', Grass: 'Gr', Ice: 'Ic',
  Fighting: 'Fg', Poison: 'Po', Ground: 'Gd', Flying: 'Fl', Psychic: 'Ps', Bug: 'Bu',
  Rock: 'Ro', Ghost: 'Gh', Dragon: 'Dr', Dark: 'Da', Steel: 'St', Fairy: 'Fa'
};
const TYPE_FROM_SHORT = Object.fromEntries(Object.entries(TYPE_SHORT).map(([name, code]) => [code, name]));
TYPE_FROM_SHORT.xx = '';
const USAGE_URLS = [
  'https://data.pkmn.cc/stats/gen9ou.json',
  'https://data.pkmn.cc/stats/gen9nationaldex.json'
];

let pokedexData = {};
let usageAbilities = {};
let typeChartData = {};
let itemAliases = {};
let importTargetSide = 'ally';
let importTab = 'text';
let selectedHistoryId = '';
let pendingImport = null;
let state = emptyState();

function emptySlot() {
  return {
    species: '',
    type1: '',
    type2: '',
    ability: '',
    item: '',
    moves: ['', '', '', ''],
    notes: '',
    shiny: false
  };
}

function cloneSlot(slot) {
  const src = slot && typeof slot === 'object' ? slot : {};
  const moves = Array.isArray(src.moves) ? src.moves.slice(0, 4) : [];
  while (moves.length < 4) moves.push('');
  return {
    species: String(src.species || ''),
    type1: TYPES.includes(src.type1) ? src.type1 : '',
    type2: TYPES.includes(src.type2) ? src.type2 : '',
    ability: String(src.ability || ''),
    item: String(src.item || ''),
    moves: moves.map(move => String(move || '')),
    notes: String(src.notes || ''),
    shiny: Boolean(src.shiny)
  };
}

function emptyState() {
  return {
    version: 1,
    activeSlot: { ally: 0, enemy: 0 },
    ally: Array.from({ length: SLOT_COUNT }, emptySlot),
    enemy: Array.from({ length: SLOT_COUNT }, emptySlot),
    draft: {
      ally: emptySlot(),
      enemy: emptySlot()
    }
  };
}

function clampSlotIndex(value) {
  const n = parseInt(value, 10);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(SLOT_COUNT - 1, n));
}

function normalizeState(raw) {
  const next = emptyState();
  if (!raw || typeof raw !== 'object') return next;
  next.activeSlot.ally = clampSlotIndex(raw.activeSlot && raw.activeSlot.ally);
  next.activeSlot.enemy = clampSlotIndex(raw.activeSlot && raw.activeSlot.enemy);
  SIDES.forEach(side => {
    const list = Array.isArray(raw[side]) ? raw[side] : [];
    next[side] = Array.from({ length: SLOT_COUNT }, (_, i) => cloneSlot(list[i]));
    const draftSrc = raw.draft && raw.draft[side] ? raw.draft[side] : next[side][next.activeSlot[side]];
    next.draft[side] = cloneSlot(draftSrc);
  });
  return next;
}

function dexId(name) {
  return String(name || '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

function toID(text) {
  return dexId(text);
}

function getSpriteUrl(speciesName, isShiny) {
  if (!speciesName) return QUESTION_SPRITE;
  const spriteId = speciesName.toLowerCase().replace(/[^a-z0-9-]/g, '');
  const folder = isShiny ? 'gen5-shiny' : 'gen5';
  return 'https://play.pokemonshowdown.com/sprites/' + folder + '/' + spriteId + '.png';
}

function getSourceDex() {
  return (pokedexData && Object.keys(pokedexData).length > 0) ? pokedexData : (window.BattlePokedex || {});
}

function findSpeciesEntry(name) {
  const sourceDex = getSourceDex();
  if (!name) return null;
  const id = toID(name);
  if (sourceDex[id]) return sourceDex[id];
  return Object.values(sourceDex).find(entry => entry && entry.name && toID(entry.name) === id) || null;
}

function findMoveEntry(name) {
  if (!name) return null;
  const dex = window.BattleMovedex || {};
  const key = toID(name);
  if (dex[key]) return dex[key];
  return Object.values(dex).find(move => move && move.name && toID(move.name) === key) || null;
}

function firstOfficialAbility(entry) {
  if (!entry || !entry.abilities) return '';
  return entry.abilities['0'] || entry.abilities[0] || '';
}

function officialTypes(entry) {
  if (!entry || !Array.isArray(entry.types)) return { type1: '', type2: '' };
  return {
    type1: TYPES.includes(entry.types[0]) ? entry.types[0] : '',
    type2: TYPES.includes(entry.types[1]) ? entry.types[1] : ''
  };
}

function pickMostUsedAbility(map) {
  let best = '';
  let bestVal = -1;
  Object.entries(map || {}).forEach(([name, value]) => {
    const n = Number(value);
    if (!name || !Number.isFinite(n) || n <= bestVal) return;
    bestVal = n;
    best = name;
  });
  return best;
}

function lookupUsageAbility(speciesName) {
  if (!speciesName || !usageAbilities || !Object.keys(usageAbilities).length) return '';
  if (usageAbilities[speciesName]) return pickMostUsedAbility(usageAbilities[speciesName]);
  const id = toID(speciesName);
  const match = Object.keys(usageAbilities).find(name => toID(name) === id);
  return match ? pickMostUsedAbility(usageAbilities[match]) : '';
}

function suggestAbility(speciesName) {
  const usage = lookupUsageAbility(speciesName);
  if (usage) return usage;
  return firstOfficialAbility(findSpeciesEntry(speciesName));
}

function slotHasData(slot) {
  const data = cloneSlot(slot);
  return Boolean(
    data.species.trim() ||
    data.ability.trim() ||
    data.item.trim() ||
    data.notes.trim() ||
    data.shiny ||
    data.moves.some(Boolean)
  );
}

function sideEl(side, suffix) {
  return document.getElementById(side + suffix);
}

function readEditor(side) {
  const current = state[side][state.activeSlot[side]] || emptySlot();
  return {
    species: (sideEl(side, 'Species')?.value || '').trim(),
    type1: sideEl(side, 'Type1')?.value || '',
    type2: sideEl(side, 'Type2')?.value || '',
    ability: (sideEl(side, 'Ability')?.value || '').trim(),
    item: (sideEl(side, 'Item')?.value || '').trim(),
    moves: [1, 2, 3, 4].map(i => (sideEl(side, 'Move' + i)?.value || '').trim()),
    notes: sideEl(side, 'Notes')?.value || '',
    shiny: Boolean(current.shiny)
  };
}

function writeEditor(side, slot) {
  const data = cloneSlot(slot);
  const species = sideEl(side, 'Species');
  const type1 = sideEl(side, 'Type1');
  const type2 = sideEl(side, 'Type2');
  const ability = sideEl(side, 'Ability');
  const item = sideEl(side, 'Item');
  const notes = sideEl(side, 'Notes');
  if (species) species.value = data.species;
  if (type1) type1.value = data.type1;
  if (type2) type2.value = data.type2;
  if (ability) ability.value = data.ability;
  if (item) item.value = data.item;
  data.moves.forEach((move, idx) => {
    const input = sideEl(side, 'Move' + (idx + 1));
    if (input) input.value = move;
  });
  if (notes) notes.value = data.notes;
  updateSprite(side, data.species, data.shiny);
  syncTypePickers(side);
  updateAbilityItemDetails(side, data);
  applyMoveTypeStyles(side);
  renderBelowFold(side);
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({
    version: 1,
    activeSlot: { ally: state.activeSlot.ally, enemy: state.activeSlot.enemy },
    ally: state.ally.map(cloneSlot),
    enemy: state.enemy.map(cloneSlot),
    draft: {
      ally: cloneSlot(state.draft.ally),
      enemy: cloneSlot(state.draft.enemy)
    }
  }));
}

function persist() {
  SIDES.forEach(side => {
    const idx = state.activeSlot[side];
    const current = readEditor(side);
    state[side][idx] = cloneSlot(current);
    state.draft[side] = cloneSlot(current);
  });
  saveState();
}

function loadState() {
  try {
    state = normalizeState(JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null'));
  } catch (e) {
    state = emptyState();
  }
}

function closeAllTypePickers() {
  document.querySelectorAll('.type-picker.is-open').forEach(el => el.classList.remove('is-open'));
}

function renderTypePickerButton(picker, value) {
  const btn = picker.querySelector('.type-picker-btn');
  if (!btn) return;
  if (!value) {
    btn.innerHTML = '<span class="type-pill is-empty">(Nenhum)</span><span>▾</span>';
    return;
  }
  btn.innerHTML = '<span class="type-badge type-' + value + '">' + value + '</span><span>▾</span>';
}

function syncTypePickers(side) {
  ['Type1', 'Type2'].forEach(kind => {
    const picker = sideEl(side, kind + 'Picker');
    const input = sideEl(side, kind);
    if (!picker || !input) return;
    renderTypePickerButton(picker, input.value);
    picker.querySelectorAll('.type-pill').forEach(pill => {
      pill.classList.toggle('is-selected', pill.dataset.value === input.value);
    });
  });
}

function buildTypePickers() {
  SIDES.forEach(side => {
    ['Type1', 'Type2'].forEach(kind => {
      const picker = sideEl(side, kind + 'Picker');
      const input = sideEl(side, kind);
      if (!picker || !input) return;
      picker.innerHTML = '';

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'type-picker-btn';
      btn.addEventListener('click', event => {
        event.stopPropagation();
        const willOpen = !picker.classList.contains('is-open');
        closeAllTypePickers();
        picker.classList.toggle('is-open', willOpen);
      });

      const menu = document.createElement('div');
      menu.className = 'type-picker-menu';
      ['', ...TYPES].forEach(type => {
        const pill = document.createElement('button');
        pill.type = 'button';
        pill.className = 'type-pill' + (type ? ' type-' + type : ' is-empty');
        pill.dataset.value = type;
        pill.textContent = type || '(Nenhum)';
        pill.addEventListener('click', event => {
          event.stopPropagation();
          input.value = type;
          picker.classList.remove('is-open');
          onSideInput(side);
          syncTypePickers(side);
        });
        menu.appendChild(pill);
      });

      picker.append(btn, menu);
    });
  });
}

function fillDatalist(id, items) {
  const dl = document.getElementById(id);
  if (!dl) return;
  dl.innerHTML = '';
  items.forEach(val => {
    const opt = document.createElement('option');
    opt.value = val;
    dl.appendChild(opt);
  });
}

function injectDataScript(relativePath) {
  return new Promise(resolve => {
    window.exports = window;
    const s = document.createElement('script');
    s.src = 'https://play.pokemonshowdown.com/data/' + relativePath;
    s.onload = () => resolve(true);
    s.onerror = () => resolve(false);
    document.head.appendChild(s);
  });
}

async function loadLocalExport(path, exportName) {
  try {
    const src = await fetch(path).then(res => (res.ok ? res.text() : ''));
    if (!src) return null;
    const module = { exports: {} };
    const runner = new Function('module', 'exports', 'require', src + '\nreturn module.exports;');
    const exported = runner(module, module.exports, function () { return {}; }) || {};
    return exported[exportName] || module.exports[exportName] || null;
  } catch (e) {
    return null;
  }
}

async function loadMovesText() {
  if (window.MovesText || window.BattleMovedexText) return true;
  const urls = [
    'https://play.pokemonshowdown.com/data/text/moves.js',
    'https://cdn.jsdelivr.net/npm/pokemon-showdown/dist/data/text/moves.js',
    'https://unpkg.com/pokemon-showdown/dist/data/text/moves.js'
  ];
  for (const url of urls) {
    try {
      const src = await fetch(url).then(res => (res.ok ? res.text() : ''));
      if (!src || src.trim().startsWith('<')) continue;
      const module = { exports: {} };
      const runner = new Function('module', 'exports', 'require', src + '\nreturn module.exports;');
      const exported = runner(module, module.exports, function () { return {}; }) || {};
      const table = exported.MovesText || exported.BattleMovedexText || module.exports.MovesText;
      if (table && typeof table === 'object' && Object.keys(table).length) {
        window.MovesText = table;
        return true;
      }
    } catch (e) {}
  }
  const localText = await loadLocalExport('dist/data/text/moves.js', 'MovesText');
  if (localText && typeof localText === 'object') {
    window.MovesText = localText;
    return true;
  }
  return false;
}

function textTableReady(name) {
  const table = window[name];
  return Boolean(table && typeof table === 'object' && Object.keys(table).length);
}

async function ensureTextTable(globalName, path, exportName) {
  if (textTableReady(globalName)) return true;
  const local = await loadLocalExport(path, exportName);
  if (local && typeof local === 'object' && Object.keys(local).length) {
    window[globalName] = local;
    return true;
  }
  return false;
}

async function ensureDataset(globalName, path, exportName) {
  if (textTableReady(globalName)) return true;
  const local = await loadLocalExport(path, exportName);
  if (local && typeof local === 'object' && Object.keys(local).length) {
    window[globalName] = local;
    return true;
  }
  return false;
}

function itemDexId(name) {
  return String(name || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function loadClassicScript(src) {
  return new Promise(resolve => {
    const existing = document.querySelector('script[src="' + src + '"]');
    if (existing) {
      resolve(true);
      return;
    }
    const script = document.createElement('script');
    script.src = src;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.head.appendChild(script);
  });
}

async function ensureLocalDescriptionTables() {
  if (textTableReady('AbilitiesText') && textTableReady('ItemsText')) return true;
  await loadClassicScript('descriptions.js');
  return textTableReady('AbilitiesText') && textTableReady('ItemsText');
}

async function loadCanonicalItemData() {
  await ensureLocalDescriptionTables();
  if (!textTableReady('ItemsText')) {
    const text = await loadLocalExport('dist/data/text/items.js', 'ItemsText');
    if (text && typeof text === 'object' && Object.keys(text).length) window.ItemsText = text;
  }
  if (!textTableReady('BattleItems')) {
    const items = await loadLocalExport('dist/data/items.js', 'Items');
    if (items && typeof items === 'object' && Object.keys(items).length) window.BattleItems = items;
  }
  if (!Object.keys(itemAliases).length) {
    const aliases = await loadLocalExport('dist/data/aliases.js', 'Aliases');
    if (aliases && typeof aliases === 'object') itemAliases = aliases;
  }
}

async function loadCanonicalShowdownData() {
  await ensureLocalDescriptionTables();
  await loadCanonicalItemData();
  const files = ['pokedex.js', 'abilities.js', 'moves.js', 'items.js', 'text.js', 'text/abilities.js', 'text/items.js'];
  for (const file of files) await injectDataScript(file);
  await loadMovesText();
  if (!textTableReady('AbilitiesText')) {
    await ensureTextTable('AbilitiesText', 'dist/data/text/abilities.js', 'AbilitiesText');
  }
  await ensureTextTable('MovesText', 'dist/data/text/moves.js', 'MovesText');
  await ensureDataset('BattleAbilities', 'dist/data/abilities.js', 'Abilities');
  await ensureDataset('BattleMovedex', 'dist/data/moves.js', 'Moves');
  await loadCanonicalItemData();
}

async function loadTypeChart() {
  if (typeChartData && Object.keys(typeChartData).length) return true;
  const localChart = await loadLocalExport('dist/data/typechart.js', 'TypeChart');
  if (localChart && typeof localChart === 'object') {
    typeChartData = localChart;
    return true;
  }
  await injectDataScript('typechart.js');
  typeChartData = window.BattleTypeChart || window.TypeChart || {};
  return Object.keys(typeChartData).length > 0;
}

function getBestDesc(textEntry) {
  if (!textEntry || typeof textEntry !== 'object') return '';
  if (textEntry.shortDesc) return textEntry.shortDesc;
  if (textEntry.desc) return textEntry.desc;
  const fallbackKey = Object.keys(textEntry).find(k => k.toLowerCase().includes('desc') && typeof textEntry[k] === 'string');
  return fallbackKey ? textEntry[fallbackKey] : '';
}

function getMoveDesc(move) {
  if (!move) return '';
  const key = dexId(move.name);
  const tables = [window.MovesText, window.BattleMovedexText, window.BattleText];
  for (const table of tables) {
    if (table && table[key]) {
      const desc = getBestDesc(table[key]);
      if (desc) return desc;
    }
  }
  return getBestDesc(move);
}

function formatMovePower(move) {
  if (!move) return '—';
  if (move.category === 'Status') return 'Status';
  if (!move.basePower) return '—';
  return 'BP ' + move.basePower;
}

function chartCodeToMultiplier(code) {
  if (code === 1) return 2;
  if (code === 2) return 0.5;
  if (code === 3) return 0;
  return 1;
}

function getDefendTypes(slot) {
  const types = [];
  if (slot && TYPES.includes(slot.type1)) types.push(slot.type1);
  if (slot && TYPES.includes(slot.type2) && slot.type2 !== slot.type1) types.push(slot.type2);
  return types;
}

function effectivenessAgainst(attackType, defendTypes) {
  if (!attackType || !defendTypes.length) return 1;
  const chart = typeChartData && Object.keys(typeChartData).length
    ? typeChartData
    : (window.BattleTypeChart || window.TypeChart || {});
  let mult = 1;
  defendTypes.forEach(defendType => {
    const row = chart[toID(defendType)];
    const taken = row && row.damageTaken ? row.damageTaken[attackType] : 0;
    mult *= chartCodeToMultiplier(taken);
  });
  return mult;
}

function formatMultiplier(mult) {
  if (mult === 0.25) return '0.25x';
  if (mult === 0.5) return '0.5x';
  if (mult === 1) return '1x';
  if (mult === 2) return '2x';
  if (mult === 4) return '4x';
  if (mult === 0) return '0x';
  return String(mult) + 'x';
}

function bucketMultiplier(mult) {
  if (mult >= 2) return 'weak';
  if (mult === 1) return 'neutral';
  if (mult > 0) return 'resist';
  return 'immune';
}

function renderTypeMatchupBadges(entries, showExact) {
  if (!entries.length) return '<span class="bn-matchup-empty">—</span>';
  return entries.map(entry => {
    const extra = showExact && entry.mult !== 1 ? '<small>' + formatMultiplier(entry.mult) + '</small>' : '';
    return '<span class="type-badge type-' + entry.type + '">' + entry.type + extra + '</span>';
  }).join('');
}

function fillMatchupGroup(side, prefix, buckets, showExact) {
  const map = {
    Weak: buckets.weak,
    Neutral: buckets.neutral,
    Resist: buckets.resist,
    Immune: buckets.immune
  };
  Object.keys(map).forEach(key => {
    const box = document.getElementById(side + prefix + key);
    if (box) box.innerHTML = renderTypeMatchupBadges(map[key], showExact);
  });
}

function emptyMatchupBuckets() {
  return { weak: [], neutral: [], resist: [], immune: [] };
}

function renderDefensiveTypes(side, slot) {
  const grid = sideEl(side, 'DefTypes');
  if (!grid) return;
  const defendTypes = getDefendTypes(slot);
  if (!defendTypes.length) {
    grid.innerHTML = '<div class="bn-matchup-empty-state">Defina Type 1 para calcular as fraquezas e resistências.</div>';
    return;
  }
  if (!grid.querySelector('.bn-matchup-row')) {
    grid.innerHTML =
      '<div class="bn-matchup-row"><span class="bn-mult">4x/2x</span><div class="bn-matchup-types" id="' + side + 'DefWeak"></div></div>' +
      '<div class="bn-matchup-row"><span class="bn-mult">1x</span><div class="bn-matchup-types" id="' + side + 'DefNeutral"></div></div>' +
      '<div class="bn-matchup-row"><span class="bn-mult">0.5x/0.25x</span><div class="bn-matchup-types" id="' + side + 'DefResist"></div></div>' +
      '<div class="bn-matchup-row"><span class="bn-mult">0x</span><div class="bn-matchup-types" id="' + side + 'DefImmune"></div></div>';
  }
  const buckets = emptyMatchupBuckets();
  TYPES.forEach(attackType => {
    const mult = effectivenessAgainst(attackType, defendTypes);
    buckets[bucketMultiplier(mult)].push({ type: attackType, mult });
  });
  fillMatchupGroup(side, 'Def', buckets, true);
}

function getOffensiveMoves(slot) {
  return (slot.moves || []).map(name => String(name || '').trim()).filter(Boolean).map(findMoveEntry).filter(move => {
    return move && move.category && move.category !== 'Status' && move.type;
  });
}

function renderOffensiveTypes(side, slot) {
  const grid = sideEl(side, 'OffTypes');
  if (!grid) return;
  const damagingMoves = getOffensiveMoves(slot);
  if (!damagingMoves.length) {
    grid.innerHTML = '<div class="bn-matchup-empty-state">Nenhum golpe ofensivo válido neste slot.</div>';
    return;
  }
  if (!grid.querySelector('.bn-matchup-row')) {
    grid.innerHTML =
      '<div class="bn-matchup-row"><span class="bn-mult">4x/2x</span><div class="bn-matchup-types" id="' + side + 'OffWeak"></div></div>' +
      '<div class="bn-matchup-row"><span class="bn-mult">1x</span><div class="bn-matchup-types" id="' + side + 'OffNeutral"></div></div>' +
      '<div class="bn-matchup-row"><span class="bn-mult">0.5x/0.25x</span><div class="bn-matchup-types" id="' + side + 'OffResist"></div></div>' +
      '<div class="bn-matchup-row"><span class="bn-mult">0x</span><div class="bn-matchup-types" id="' + side + 'OffImmune"></div></div>';
  }
  const buckets = emptyMatchupBuckets();
  TYPES.forEach(defendType => {
    let best = null;
    damagingMoves.forEach(move => {
      const mult = effectivenessAgainst(move.type, [defendType]);
      if (best === null || mult > best) best = mult;
    });
    buckets[bucketMultiplier(best)].push({ type: defendType, mult: best });
  });
  fillMatchupGroup(side, 'Off', buckets, true);
}

function renderMoveDetails(side, slot) {
  const details = sideEl(side, 'MoveDetails');
  if (!details) return;
  details.innerHTML = slot.moves.map((name, idx) => {
    if (!name) {
      return '<article class="bn-move-card is-empty"><div class="bn-move-card-name">Golpe ' + (idx + 1) + '</div><div class="bn-move-card-desc">Nenhum golpe neste slot.</div></article>';
    }
    const move = findMoveEntry(name);
    if (!move) {
      return '<article class="bn-move-card"><div class="bn-move-card-name">' + escapeHtml(name) + '</div><div class="bn-move-card-desc">Golpe fora do dataset atual.</div></article>';
    }
    const type = move.type || 'Normal';
    const desc = getMoveDesc(move) || 'Sem descrição disponível.';
    return (
      '<article class="bn-move-card">' +
        '<div class="bn-move-card-head">' +
          '<div class="bn-move-card-name">' + escapeHtml(move.name || name) + '</div>' +
          '<span class="type-badge type-' + type + '">' + escapeHtml(type) + '</span>' +
        '</div>' +
        '<div class="bn-move-card-meta">' +
          '<span>Cat: <strong>' + escapeHtml(move.category || '—') + '</strong></span>' +
          '<span>' + escapeHtml(formatMovePower(move)) + '</span>' +
        '</div>' +
        '<div class="bn-move-card-desc">' + escapeHtml(desc) + '</div>' +
      '</article>'
    );
  }).join('');
}

function ingestUsagePayload(payload) {
  const table = payload && payload.pokemon && typeof payload.pokemon === 'object'
    ? payload.pokemon
    : (payload && payload.data && typeof payload.data === 'object' ? payload.data : null);
  if (!table) return false;
  const next = {};
  Object.entries(table).forEach(([name, entry]) => {
    const abilities = entry && (entry.abilities || entry.Abilities);
    if (abilities && typeof abilities === 'object') next[name] = abilities;
  });
  if (!Object.keys(next).length) return false;
  usageAbilities = next;
  return true;
}

async function loadUsageAbilities() {
  for (const url of USAGE_URLS) {
    try {
      const res = await fetch(url);
      if (!res.ok) continue;
      const payload = await res.json();
      if (ingestUsagePayload(payload)) return true;
    } catch (e) {}
  }
  return false;
}

async function loadShowdownLookups() {
  await ensureLocalDescriptionTables();
  SIDES.forEach(side => updateAbilityItemDetails(side, readEditor(side)));
  await loadCanonicalShowdownData();
  await loadTypeChart();
  await loadUsageAbilities();

  if (window.BattlePokedex) {
    pokedexData = window.BattlePokedex;
    const names = Object.values(window.BattlePokedex)
      .filter(p => p && p.num > 0 && p.name)
      .map(p => p.name)
      .sort();
    fillDatalist('speciesList', names);
  }
  if (window.BattleAbilities) {
    const abNames = Object.values(window.BattleAbilities)
      .filter(a => a && a.name && a.name !== 'No Ability')
      .map(a => a.name)
      .sort();
    fillDatalist('abilitiesList', abNames);
  }
  if (window.BattleMovedex) {
    const moveNames = Object.values(window.BattleMovedex)
      .filter(m => m && m.name && !m.isNonstandard)
      .map(m => m.name)
      .sort();
    fillDatalist('movesList', moveNames);
  }
  if (window.BattleItems) {
    const itemNames = Object.values(window.BattleItems)
      .filter(item => item && item.name)
      .map(item => item.name)
      .sort();
    fillDatalist('itemsList', itemNames);
  }
  SIDES.forEach(side => {
    applyMoveTypeStyles(side);
    updateAbilityItemDetails(side, readEditor(side));
    renderBelowFold(side);
  });
}

function updateSprite(side, species, shiny) {
  const img = sideEl(side, 'Sprite');
  if (!img) return;
  img.src = getSpriteUrl(species, shiny);
  img.onerror = function () {
    this.onerror = null;
    if (shiny) {
      this.src = getSpriteUrl(species, false);
      this.onerror = function () {
        this.onerror = null;
        this.src = QUESTION_SPRITE;
      };
      return;
    }
    this.src = QUESTION_SPRITE;
  };
}

function findAbilityEntry(name) {
  if (!name) return null;
  const dex = window.BattleAbilities || {};
  const key = toID(name);
  if (dex[key]) return dex[key];
  return Object.values(dex).find(entry => entry && entry.name && toID(entry.name) === key) || null;
}

function resolveItemId(name) {
  const raw = itemDexId(name);
  if (!raw) return '';
  if ((window.ItemsText && window.ItemsText[raw]) || (window.BattleItems && window.BattleItems[raw])) return raw;
  const alias = itemAliases[raw];
  if (typeof alias === 'string') {
    const mapped = itemDexId(alias);
    if (mapped && ((window.ItemsText && window.ItemsText[mapped]) || (window.BattleItems && window.BattleItems[mapped]))) {
      return mapped;
    }
  }
  const textMatch = Object.entries(window.ItemsText || {}).find(([, entry]) => entry && entry.name && itemDexId(entry.name) === raw);
  if (textMatch) return textMatch[0];
  const itemMatch = Object.entries(window.BattleItems || {}).find(([, entry]) => entry && entry.name && itemDexId(entry.name) === raw);
  if (itemMatch) return itemMatch[0];
  return raw;
}

function findItemEntry(name) {
  if (!name) return null;
  const dex = window.BattleItems || {};
  const key = resolveItemId(name);
  if (dex[key]) return dex[key];
  return Object.values(dex).find(entry => entry && entry.name && itemDexId(entry.name) === itemDexId(name)) || null;
}

function resolveAbilityId(name) {
  const raw = dexId(name);
  if (!raw) return '';
  if (window.AbilitiesText && window.AbilitiesText[raw]) return raw;
  if (window.BattleAbilities && window.BattleAbilities[raw]) return raw;
  const textMatch = Object.entries(window.AbilitiesText || {}).find(([, entry]) => entry && entry.name && dexId(entry.name) === raw);
  if (textMatch) return textMatch[0];
  const abilityMatch = Object.entries(window.BattleAbilities || {}).find(([, entry]) => entry && entry.name && dexId(entry.name) === raw);
  if (abilityMatch) return abilityMatch[0];
  return raw;
}

function getCurrentDesc(entry) {
  if (!entry || typeof entry !== 'object') return '';
  if (typeof entry.shortDesc === 'string' && entry.shortDesc.trim()) return entry.shortDesc;
  if (typeof entry.desc === 'string' && entry.desc.trim()) return entry.desc;
  return '';
}

function getAbilityDesc(abilityName) {
  if (!abilityName) return '';
  const key = resolveAbilityId(abilityName);
  const local = window.AbilitiesText && window.AbilitiesText[key];
  const localDesc = getCurrentDesc(local);
  if (localDesc) return localDesc;
  const battle = window.BattleText && window.BattleText[key];
  return getCurrentDesc(battle);
}

function getCanonicalItemDesc(entry) {
  if (!entry || typeof entry !== 'object') return '';
  if (typeof entry.shortDesc === 'string' && entry.shortDesc.trim()) return entry.shortDesc;
  if (typeof entry.desc === 'string' && entry.desc.trim()) return entry.desc;
  return '';
}

const ITEM_DESC_FALLBACK = {
  sitrusberry: 'Restores 1/4 max HP when at 1/2 max HP or less. Single use.',
  rockyhelmet: 'If holder is hit by a contact move, the attacker loses 1/6 of its max HP.'
};

const ABILITY_DESC_FALLBACK = {
  torrent: "At 1/3 or less of its max HP, this Pokemon's offensive stat is 1.5x with Water attacks.",
  solarpower: "If Sun is active, this Pokemon's Sp. Atk is 1.5x; loses 1/8 max HP per turn.",
  supremeoverlord: "This Pokemon's moves have 10% more power for each fainted ally, up to 5 allies.",
  asoneglastrier: 'Combination of the Unnerve and Chilling Neigh Abilities.'
};

function getItemDesc(itemName) {
  if (!itemName) return '';
  const key = resolveItemId(itemName);
  const entry = window.ItemsText && window.ItemsText[key];
  return getCanonicalItemDesc(entry) || ITEM_DESC_FALLBACK[key] || '';
}

function setCompactDesc(box, text, fallback) {
  if (!box) return;
  box.textContent = text || '';
  box.classList.toggle('is-fallback', Boolean(fallback));
}

function updateAbilityItemDetails(side, slot) {
  const abilityName = String(slot && slot.ability || '').trim();
  const itemName = String(slot && slot.item || '').trim();
  const abilityBox = sideEl(side, 'AbilityDesc');
  const itemBox = sideEl(side, 'ItemDesc');
  const spriteEl = sideEl(side, 'ItemSprite');

  if (!abilityName) {
    setCompactDesc(abilityBox, 'Sem ability neste slot.', true);
  } else {
    const desc = getAbilityDesc(abilityName) || ABILITY_DESC_FALLBACK[resolveAbilityId(abilityName)] || '';
    setCompactDesc(abilityBox, desc || 'Sem descrição de ability no dataset atual.', !desc);
  }

  if (spriteEl) {
    const item = findItemEntry(itemName);
    const spritenum = item && item.spritenum;
    if (typeof spritenum === 'number') {
      const x = -(spritenum % 16) * 24;
      const y = -Math.floor(spritenum / 16) * 24;
      spriteEl.style.backgroundImage = 'url("https://play.pokemonshowdown.com/sprites/itemicons-sheet.png")';
      spriteEl.style.backgroundPosition = x + 'px ' + y + 'px';
      spriteEl.classList.add('is-visible');
    } else {
      spriteEl.style.backgroundImage = '';
      spriteEl.classList.remove('is-visible');
    }
  }

  if (!itemName) {
    setCompactDesc(itemBox, 'Sem item neste slot.', true);
  } else {
    const desc = getItemDesc(itemName);
    setCompactDesc(itemBox, desc || 'Sem descrição de item no dataset atual.', !desc);
  }
}

function updateDefTypeMirror(side, slot) {
  const box = document.getElementById(side + 'DefTypeMirror');
  if (!box) return;
  const types = [slot.type1, slot.type2].filter(Boolean);
  box.innerHTML = types.length
    ? types.map(type => '<span class="type-badge type-' + type + '">' + type + '</span>').join('')
    : '<span class="bn-type-mirror-empty">—</span>';
}

function updateNotesTitle(side, slot) {
  const title = document.getElementById(side + 'NotesTitle');
  if (!title) return;
  const species = String(slot && slot.species || '').trim();
  title.textContent = 'Observações — ' + (species || ('Slot #' + (state.activeSlot[side] + 1)));
}

function applyMoveTypeStyles(side) {
  for (let i = 1; i <= 4; i++) {
    const input = sideEl(side, 'Move' + i);
    if (!input) continue;
    const move = findMoveEntry(input.value.trim());
    if (move && move.type) input.dataset.type = move.type;
    else delete input.dataset.type;
  }
}

function renderSlotList(side) {
  const list = sideEl(side, 'SlotList');
  if (!list) return;
  const active = state.activeSlot[side];
  list.innerHTML = state[side].map((slot, idx) => {
    const name = slot.species || 'Vazio';
    const emptyClass = slot.species ? '' : ' is-empty';
    const activeClass = idx === active ? ' active' : '';
    const shinyClass = slot.shiny ? ' is-shiny' : '';
    return (
      '<button type="button" class="bn-slot-card' + activeClass + '" data-side="' + side + '" data-slot="' + idx + '" role="option" aria-selected="' + (idx === active) + '">' +
        '<img class="' + shinyClass.trim() + '" src="' + getSpriteUrl(slot.species, slot.shiny) + '" alt="" onerror="this.src=\'' + QUESTION_SPRITE + '\'" />' +
        '<span class="bn-slot-meta">' +
          '<span class="bn-slot-index">#' + (idx + 1) + '</span> ' +
          '<span class="bn-slot-name' + emptyClass + '">' + escapeHtml((slot.shiny ? '✨ ' : '') + name) + '</span>' +
        '</span>' +
      '</button>'
    );
  }).join('');
}

function escapeHtml(text) {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderBelowFold(side) {
  const slot = cloneSlot(state[side][state.activeSlot[side]]);
  const belowSlot = document.getElementById(side + 'BelowSlot');
  const activeLabel = sideEl(side, 'ActiveLabel');
  if (belowSlot) belowSlot.textContent = String(state.activeSlot[side] + 1);
  if (activeLabel) activeLabel.textContent = 'Slot ' + (state.activeSlot[side] + 1);

  renderMoveDetails(side, slot);
  renderDefensiveTypes(side, slot);
  renderOffensiveTypes(side, slot);
  updateDefTypeMirror(side, slot);
  updateNotesTitle(side, slot);
}

function renderSide(side) {
  const slot = state[side][state.activeSlot[side]];
  writeEditor(side, slot);
  renderSlotList(side);
}

function renderAll() {
  SIDES.forEach(renderSide);
}

function selectSlot(side, index) {
  if (!SIDES.includes(side)) return;
  persist();
  state.activeSlot[side] = clampSlotIndex(index);
  renderSide(side);
  persist();
}

function applySpeciesAutofill(side, options) {
  const opts = options || {};
  const input = sideEl(side, 'Species');
  const name = (input?.value || '').trim();
  const current = readEditor(side);
  const entry = name ? findSpeciesEntry(name) : null;
  if (entry) {
    if (input) input.value = entry.name;
    const types = officialTypes(entry);
    const type1 = sideEl(side, 'Type1');
    const type2 = sideEl(side, 'Type2');
    if (type1) type1.value = types.type1;
    if (type2) type2.value = types.type2;
    if (opts.fillAbility !== false) {
      const ability = sideEl(side, 'Ability');
      if (ability) ability.value = suggestAbility(entry.name);
    }
  }
  persist();
  renderSide(side);
}

function onSpeciesChange(side) {
  applySpeciesAutofill(side, { fillAbility: true });
}

function onSideInput(side) {
  persist();
  const current = readEditor(side);
  updateSprite(side, current.species, current.shiny);
  syncTypePickers(side);
  updateAbilityItemDetails(side, current);
  applyMoveTypeStyles(side);
  renderSlotList(side);
  renderBelowFold(side);
}

function showToast(message, warn) {
  const toast = document.getElementById('toast');
  if (!toast) return;
  toast.textContent = message;
  toast.classList.add('is-visible');
  toast.classList.toggle('is-warn', !!warn);
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => {
    toast.classList.remove('is-visible');
  }, 3200);
}

function openModal(id) {
  const modal = document.getElementById(id);
  if (modal) modal.hidden = false;
}

function closeModal(id) {
  const modal = document.getElementById(id);
  if (modal) modal.hidden = true;
}

function setResetWarn(message) {
  const warn = document.getElementById('resetSessionWarn');
  if (!warn) return;
  if (!message) {
    warn.hidden = true;
    warn.textContent = '';
    return;
  }
  warn.hidden = false;
  warn.textContent = message;
}

function openResetModal() {
  persist();
  const nameInput = document.getElementById('resetHistoryNameInput');
  const noteInput = document.getElementById('resetHistoryNoteInput');
  if (nameInput) nameInput.value = '';
  if (noteInput) noteInput.value = '';
  setResetWarn('');
  openModal('resetSessionModal');
}

function closeResetModal() {
  closeModal('resetSessionModal');
}

function clearBattleNotesSession() {
  state = emptyState();
  saveState();
  renderAll();
}

function confirmResetSession() {
  clearBattleNotesSession();
  closeResetModal();
  showToast('Sessão de Battle Notes apagada.');
}

function emptyHistorySlot() {
  return {
    species: '', nickname: '', type1: 'Normal', type2: '', level: 50, tera: 'Normal', nature: 'Hardy',
    shiny: false,
    stats: { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
    evs: { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
    ability: '', item: '', moves: ['', '', '', '']
  };
}

function toHistorySlot(slot) {
  const data = cloneSlot(slot);
  if (!data.species.trim()) return emptyHistorySlot();
  const entry = findSpeciesEntry(data.species);
  const stats = entry && entry.baseStats
    ? { ...entry.baseStats }
    : { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 };
  const type1 = data.type1 || (entry ? officialTypes(entry).type1 : '') || 'Normal';
  return {
    species: data.species,
    nickname: '',
    type1,
    type2: data.type2 || '',
    level: 50,
    tera: type1,
    nature: 'Hardy',
    shiny: data.shiny,
    stats,
    evs: { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
    ability: data.ability,
    item: data.item,
    moves: data.moves.slice()
  };
}

function makeHistoryId() {
  return 'twf-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
}

function readRawTeamHistoryList() {
  try {
    const raw = JSON.parse(localStorage.getItem(TEAM_HISTORY_KEY) || 'null');
    if (Array.isArray(raw)) return raw.slice();
    if (raw && Array.isArray(raw.snapshots)) return raw.snapshots.slice();
    if (raw && Array.isArray(raw.history)) return raw.history.slice();
    return [];
  } catch (e) {
    return [];
  }
}

function persistEnemyTeamHistory(name, note) {
  const team = [];
  for (let i = 0; i < SLOT_COUNT; i++) team.push(toHistorySlot(state.enemy[i]));
  while (team.length < HISTORY_TEAM_SIZE) team.push(emptyHistorySlot());
  const entry = {
    id: makeHistoryId(),
    name: String(name || '').trim(),
    note: String(note || '').trim(),
    savedAt: new Date().toISOString(),
    team
  };
  const list = readRawTeamHistoryList();
  list.unshift(entry);
  localStorage.setItem(TEAM_HISTORY_KEY, JSON.stringify(list));
  return entry;
}

function saveEnemyTeamAndExit() {
  persist();
  const hasEnemy = state.enemy.some(slot => String(slot.species || '').trim());
  if (!hasEnemy) {
    setResetWarn('Preencha ao menos 1 Pokémon no time inimigo antes de salvar.');
    showToast('O time inimigo está vazio. Nada foi gravado.', true);
    return;
  }
  const nameInput = document.getElementById('resetHistoryNameInput');
  const noteInput = document.getElementById('resetHistoryNoteInput');
  try {
    persistEnemyTeamHistory(nameInput ? nameInput.value : '', noteInput ? noteInput.value : '');
  } catch (e) {
    setResetWarn('Não foi possível gravar o histórico. A sessão foi mantida.');
    showToast('Falha ao salvar o time inimigo. A sessão não foi limpa.', true);
    return;
  }
  clearBattleNotesSession();
  closeResetModal();
  showToast('Time inimigo salvo no histórico. Sessão de Battle Notes limpa.');
}

function normalizeTwfTypeCode(code) {
  const raw = String(code || '');
  if (raw.toLowerCase() === 'xx') return 'xx';
  return raw.charAt(0).toUpperCase() + raw.charAt(1).toLowerCase();
}

function parseTwfHeaderCode(headerName) {
  const match = String(headerName || '').trim().match(/^z([A-Za-z]{2})([A-Za-z]{2})([0-9a-fA-F]{12})\s*\((.+)\)\s*$/);
  if (!match) return null;
  const code1 = normalizeTwfTypeCode(match[1]);
  const code2 = normalizeTwfTypeCode(match[2]);
  return {
    species: match[4].trim(),
    type1: TYPE_FROM_SHORT[code1] || '',
    type2: Object.prototype.hasOwnProperty.call(TYPE_FROM_SHORT, code2) ? TYPE_FROM_SHORT[code2] : ''
  };
}

function hydrateImportedSlot(raw) {
  const slot = emptySlot();
  const speciesName = String(raw.species || '').trim();
  const entry = findSpeciesEntry(speciesName);
  slot.species = (entry && entry.name) || speciesName;
  slot.shiny = Boolean(raw.shiny);
  slot.ability = String(raw.ability || '').trim();
  slot.item = String(raw.item || '').trim();
  slot.moves = [0, 1, 2, 3].map(i => String((raw.moves && raw.moves[i]) || '').trim());
  slot.notes = '';

  const importedType1 = TYPES.includes(raw.type1) ? raw.type1 : '';
  const importedType2 = TYPES.includes(raw.type2) ? raw.type2 : '';
  if (raw.keepImportedTypes && (importedType1 || importedType2)) {
    slot.type1 = importedType1;
    slot.type2 = importedType2;
  } else if (entry) {
    const types = officialTypes(entry);
    slot.type1 = types.type1;
    slot.type2 = types.type2;
  } else {
    slot.type1 = importedType1;
    slot.type2 = importedType2;
  }

  if (!slot.ability) slot.ability = suggestAbility(slot.species);
  return slot;
}

function parseImportedPokemonBlock(block) {
  const lines = String(block || '').split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  if (!lines.length) return null;

  let header = lines[0];
  let item = '';
  const atIndex = header.indexOf(' @ ');
  if (atIndex !== -1) {
    item = header.slice(atIndex + 3).trim();
    header = header.slice(0, atIndex).trim();
  }
  if (header.endsWith(' (M)') || header.endsWith(' (F)')) header = header.slice(0, -4).trim();

  const raw = { species: '', type1: '', type2: '', ability: '', item, moves: [], shiny: false, keepImportedTypes: false };
  const twf = parseTwfHeaderCode(header);
  if (twf) {
    raw.species = twf.species;
    raw.type1 = twf.type1;
    raw.type2 = twf.type2;
    raw.keepImportedTypes = true;
  } else if (header.endsWith(')') && header.includes('(')) {
    const open = header.lastIndexOf('(');
    raw.species = header.slice(open + 1, -1).trim();
  } else {
    raw.species = header;
  }
  if (!raw.species) return null;

  for (let i = 1; i < lines.length; i++) {
    const line = lines[i];
    if (line.startsWith('Ability: ') || line.startsWith('Trait: ')) {
      raw.ability = line.slice(line.indexOf(':') + 1).trim();
    } else if (/^Shiny:\s*Yes$/i.test(line)) {
      raw.shiny = true;
    } else if (line.startsWith('-') || line.startsWith('~')) {
      const move = line.replace(/^[-~]\s*/, '').trim();
      if (move && raw.moves.length < 4) raw.moves.push(move);
    }
  }
  return hydrateImportedSlot(raw);
}

function parseImportedTeamText(text) {
  const raw = String(text || '').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const blocks = raw.split(/\n\s*\n/).map(block => block.trim()).filter(Boolean);
  return blocks.map(parseImportedPokemonBlock).filter(Boolean);
}

function readTeamHistory() {
  try {
    const raw = JSON.parse(localStorage.getItem(TEAM_HISTORY_KEY) || 'null');
    const list = Array.isArray(raw) ? raw : (raw && Array.isArray(raw.snapshots) ? raw.snapshots : (raw && Array.isArray(raw.history) ? raw.history : []));
    return list.map((entry, index) => {
      if (!entry || typeof entry !== 'object') return null;
      const teamSlots = Array.isArray(entry.team) ? entry.team : (Array.isArray(entry.slots) ? entry.slots : []);
      return {
        id: String(entry.id || ('partial-' + index)),
        name: String(entry.name || '').trim(),
        note: String(entry.note || '').trim(),
        savedAt: entry.savedAt || '',
        team: teamSlots
      };
    }).filter(Boolean).sort((a, b) => String(b.savedAt).localeCompare(String(a.savedAt)));
  } catch (e) {
    return [];
  }
}

function historyDisplayName(entry) {
  if (entry.name) return entry.name;
  const date = new Date(entry.savedAt);
  if (!Number.isNaN(date.getTime())) return 'Time de ' + date.toLocaleString('pt-BR');
  return 'Time salvo';
}

function extractHistoryLeads(entry) {
  const teamSlots = Array.isArray(entry.team) ? entry.team : [];
  const leads = teamSlots.slice(0, SLOT_COUNT).map(slot => hydrateImportedSlot({
    species: slot && slot.species,
    type1: slot && slot.type1,
    type2: slot && slot.type2,
    ability: slot && slot.ability,
    item: slot && slot.item,
    moves: slot && slot.moves,
    shiny: slot && (slot.shiny || slot.isShiny),
    keepImportedTypes: Boolean(slot && (slot.type1 || slot.type2))
  }));
  const reserves = teamSlots.slice(SLOT_COUNT, HISTORY_TEAM_SIZE).filter(slot => slot && String(slot.species || '').trim());
  return { leads, reserveCount: reserves.length };
}

function setImportTab(tab) {
  importTab = tab === 'history' ? 'history' : 'text';
  const textTab = document.getElementById('importTabText');
  const historyTab = document.getElementById('importTabHistory');
  const textPanel = document.getElementById('importTextPanel');
  const historyPanel = document.getElementById('importHistoryPanel');
  if (textTab) {
    textTab.classList.toggle('is-active', importTab === 'text');
    textTab.setAttribute('aria-selected', importTab === 'text' ? 'true' : 'false');
  }
  if (historyTab) {
    historyTab.classList.toggle('is-active', importTab === 'history');
    historyTab.setAttribute('aria-selected', importTab === 'history' ? 'true' : 'false');
  }
  if (textPanel) textPanel.hidden = importTab !== 'text';
  if (historyPanel) historyPanel.hidden = importTab !== 'history';
}

function renderImportHistoryList() {
  const list = document.getElementById('importHistoryList');
  if (!list) return;
  const history = readTeamHistory();
  if (!history.length) {
    list.innerHTML = '<div class="import-history-empty">Nenhum time salvo no histórico.</div>';
    selectedHistoryId = '';
    return;
  }
  if (!history.some(entry => entry.id === selectedHistoryId)) selectedHistoryId = history[0].id;
  list.innerHTML = history.map(entry => {
    const selected = entry.id === selectedHistoryId ? ' is-selected' : '';
    const occupied = (entry.team || []).filter(slot => slot && String(slot.species || '').trim());
    const sprites = occupied.map(slot => {
      const shiny = Boolean(slot.shiny || slot.isShiny);
      const src = getSpriteUrl(slot.species, shiny);
      const label = escapeHtml(slot.nickname || slot.species);
      return '<img src="' + escapeHtml(src) + '" alt="' + label + '" title="' + label + '" onerror="this.remove()" />';
    }).join('');
    return (
      '<button type="button" class="import-history-item' + selected + '" data-history-id="' + escapeHtml(entry.id) + '">' +
        '<span>' +
          '<div class="import-history-name">' + escapeHtml(historyDisplayName(entry)) + '</div>' +
          '<div class="import-history-meta">' + occupied.length + ' Pokémon' + (entry.note ? ' · ' + escapeHtml(entry.note) : '') + '</div>' +
        '</span>' +
        (sprites ? '<div class="import-history-sprites">' + sprites + '</div>' : '') +
      '</button>'
    );
  }).join('');
}

function openImportModal(side) {
  persist();
  importTargetSide = SIDES.includes(side) ? side : 'ally';
  selectedHistoryId = '';
  pendingImport = null;
  const title = document.getElementById('importSlotTitle');
  const hint = document.getElementById('importSlotHint');
  const area = document.getElementById('importSlotArea');
  const sideLabel = importTargetSide === 'ally' ? 'Aliado' : 'Inimigo';
  if (title) title.textContent = 'Import · ' + sideLabel;
  if (hint) hint.textContent = 'Importe só no lado ' + sideLabel + '. Titulares ocupam os slots 1 a 6; reservas e excedentes são ignorados.';
  if (area) area.value = '';
  setImportTab('text');
  renderImportHistoryList();
  openModal('importSlotModal');
}

function closeImportModal() {
  closeModal('importSlotModal');
}

function closeOverwriteModal() {
  closeModal('importOverwriteModal');
}

function occupiedImportIndexes(side, leads) {
  return leads
    .map((slot, idx) => (slot && slot.species ? idx : -1))
    .filter(idx => idx >= 0 && slotHasData(state[side][idx]));
}

function commitImport(side, leads) {
  persist();
  leads.forEach((lead, idx) => {
    if (!lead || !lead.species) return;
    const notes = state[side][idx] ? state[side][idx].notes : '';
    state[side][idx] = cloneSlot({ ...lead, notes });
  });
  state.activeSlot[side] = 0;
  state.draft[side] = cloneSlot(state[side][0]);
  saveState();
  renderSide(side);
}

function finishImport(payload) {
  const side = payload.side;
  const leads = payload.leads;
  const filled = leads.filter(slot => slot && slot.species);
  if (!filled.length) {
    showToast('Nenhum titular válido encontrado para importar.', true);
    return;
  }
  const occupied = occupiedImportIndexes(side, leads);
  pendingImport = payload;
  if (occupied.length) {
    const hint = document.getElementById('importOverwriteHint');
    const sideLabel = side === 'ally' ? 'Aliado' : 'Inimigo';
    if (hint) {
      hint.textContent = 'Os slots ' + occupied.map(i => i + 1).join(', ') + ' do lado ' + sideLabel +
        ' já têm dados. Confirme para substituir espécie, tipos, ability, item e golpes. As observações de cada slot são mantidas.';
    }
    openModal('importOverwriteModal');
    return;
  }
  applyPendingImport();
}

function applyPendingImport() {
  if (!pendingImport) return;
  const payload = pendingImport;
  pendingImport = null;
  closeOverwriteModal();
  closeImportModal();
  commitImport(payload.side, payload.leads);
  if (payload.reserveCount > 0 || payload.extraCount > 0) {
    const bits = [];
    if (payload.reserveCount > 0) bits.push(payload.reserveCount + ' reserva(s) ignorada(s)');
    if (payload.extraCount > 0) bits.push(payload.extraCount + ' excedente(s) ignorado(s)');
    showToast('Import aplicado nos titulares. ' + bits.join(' · ') + '.', true);
  } else {
    showToast('Titulares importados no lado ' + (payload.side === 'ally' ? 'Aliado' : 'Inimigo') + '.');
  }
}

function applyImportFromModal() {
  persist();
  const side = importTargetSide;
  if (importTab === 'history') {
    const entry = readTeamHistory().find(item => item.id === selectedHistoryId);
    if (!entry) {
      showToast('Selecione um time do histórico.', true);
      return;
    }
    const extracted = extractHistoryLeads(entry);
    const leads = Array.from({ length: SLOT_COUNT }, (_, i) => extracted.leads[i] || emptySlot());
    finishImport({ side, leads, reserveCount: extracted.reserveCount, extraCount: 0 });
    return;
  }

  const parsed = parseImportedTeamText(document.getElementById('importSlotArea')?.value || '');
  if (!parsed.length) {
    showToast('Nenhum Pokémon válido encontrado no texto.', true);
    return;
  }
  const leads = Array.from({ length: SLOT_COUNT }, (_, i) => parsed[i] || emptySlot());
  finishImport({
    side,
    leads,
    reserveCount: 0,
    extraCount: Math.max(0, parsed.length - SLOT_COUNT)
  });
}

function bindSide(side) {
  const species = sideEl(side, 'Species');
  const ability = sideEl(side, 'Ability');
  const item = sideEl(side, 'Item');
  const notes = sideEl(side, 'Notes');
  if (species) {
    species.addEventListener('change', () => onSpeciesChange(side));
    species.addEventListener('input', () => onSideInput(side));
  }
  if (ability) {
    ability.addEventListener('input', () => onSideInput(side));
    ability.addEventListener('change', () => onSideInput(side));
  }
  if (item) {
    item.addEventListener('input', () => onSideInput(side));
    item.addEventListener('change', () => onSideInput(side));
  }
  if (notes) notes.addEventListener('input', () => onSideInput(side));
  for (let i = 1; i <= 4; i++) {
    const move = sideEl(side, 'Move' + i);
    if (!move) continue;
    move.addEventListener('input', () => onSideInput(side));
    move.addEventListener('change', () => onSideInput(side));
  }
  const list = sideEl(side, 'SlotList');
  if (list) {
    list.addEventListener('click', event => {
      const btn = event.target.closest('.bn-slot-card');
      if (!btn) return;
      selectSlot(side, btn.dataset.slot);
    });
  }
  const importBtn = sideEl(side, 'ImportBtn');
  if (importBtn) importBtn.addEventListener('click', () => openImportModal(side));
}

function bindUi() {
  buildTypePickers();
  SIDES.forEach(bindSide);

  document.getElementById('resetSessionBtn')?.addEventListener('click', openResetModal);
  document.getElementById('closeResetSessionBtn')?.addEventListener('click', closeResetModal);
  document.getElementById('cancelResetSessionBtn')?.addEventListener('click', closeResetModal);
  document.getElementById('confirmResetSessionBtn')?.addEventListener('click', confirmResetSession);
  document.getElementById('saveEnemyAndExitBtn')?.addEventListener('click', saveEnemyTeamAndExit);
  document.getElementById('closeImportSlotBtn')?.addEventListener('click', closeImportModal);
  document.getElementById('cancelImportSlotBtn')?.addEventListener('click', closeImportModal);
  document.getElementById('applyImportSlotBtn')?.addEventListener('click', applyImportFromModal);
  document.getElementById('closeImportOverwriteBtn')?.addEventListener('click', closeOverwriteModal);
  document.getElementById('cancelImportOverwriteBtn')?.addEventListener('click', () => {
    pendingImport = null;
    closeOverwriteModal();
  });
  document.getElementById('confirmImportOverwriteBtn')?.addEventListener('click', applyPendingImport);

  document.getElementById('importTabs')?.addEventListener('click', event => {
    const btn = event.target.closest('[data-import-tab]');
    if (!btn) return;
    setImportTab(btn.getAttribute('data-import-tab'));
    if (importTab === 'history') renderImportHistoryList();
  });

  document.getElementById('importHistoryList')?.addEventListener('click', event => {
    const btn = event.target.closest('[data-history-id]');
    if (!btn) return;
    selectedHistoryId = btn.getAttribute('data-history-id') || '';
    renderImportHistoryList();
  });

  document.querySelectorAll('[data-modal-cancel]').forEach(el => {
    el.addEventListener('click', () => {
      const kind = el.getAttribute('data-modal-cancel');
      if (kind === 'reset') closeResetModal();
      if (kind === 'import') closeImportModal();
      if (kind === 'overwrite') {
        pendingImport = null;
        closeOverwriteModal();
      }
    });
  });

  document.addEventListener('click', () => closeAllTypePickers());

  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    closeAllTypePickers();
    closeResetModal();
    closeImportModal();
    pendingImport = null;
    closeOverwriteModal();
  });
}

function init() {
  bindUi();
  loadState();
  renderAll();
  persist();
  loadShowdownLookups();
}

init();

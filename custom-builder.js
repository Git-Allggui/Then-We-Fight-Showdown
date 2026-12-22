const TYPES = ["Normal","Fire","Water","Electric","Grass","Ice","Fighting","Poison","Ground","Flying","Psychic","Bug","Rock","Ghost","Dragon","Dark","Steel","Fairy"];
const TYPE_EMOJIS = {
  Normal: '⚪', Fire: '🔥', Water: '💧', Electric: '⚡', Grass: '🌿', Ice: '❄️',
  Fighting: '🥊', Poison: '☠️', Ground: '🏜️', Flying: '🌪️', Psychic: '🔮', Bug: '🐞',
  Rock: '🪨', Ghost: '👻', Dragon: '🐉', Dark: '🌑', Steel: '⚙️', Fairy: '✨'
};
const NATURES = {
  Hardy: [null, null], Lonely: ['atk', 'def'], Brave: ['atk', 'spe'], Adamant: ['atk', 'spa'], Naughty: ['atk', 'spd'],
  Bold: ['def', 'atk'], Docile: [null, null], Relaxed: ['def', 'spe'], Impish: ['def', 'spa'], Lax: ['def', 'spd'],
  Timid: ['spe', 'atk'], Hasty: ['spe', 'def'], Serious: [null, null], Jolly: ['spe', 'spa'], Naive: ['spe', 'spd'],
  Modest: ['spa', 'atk'], Mild: ['spa', 'def'], Quiet: ['spa', 'spe'], Bashful: [null, null], Rash: ['spa', 'spd'],
  Calm: ['spd', 'atk'], Gentle: ['spd', 'def'], Sassy: ['spd', 'spe'], Careful: ['spd', 'spa'], Quirky: [null, null]
};
const STAT_KEYS = [
  { key: 'hp', label: 'HP' }, { key: 'atk', label: 'Atk' }, { key: 'def', label: 'Def' },
  { key: 'spa', label: 'SpA' }, { key: 'spd', label: 'SpD' }, { key: 'spe', label: 'Spe' }
];

const QUESTION_SPRITE = 'https://play.' + 'pokemonshowdown.com' + '/sprites/gen5/0.png';
const TEAM_STORAGE_PRIMARY = 'customFusionTeamV3';
const TEAM_STORAGE_FALLBACK = 'customFusionTeamV4';

let pokedexData = {};
let activeSlot = 0;
let currentDraftPokes = [];
let currentDraftAbilities = [];
let draftSession = { rollCount: 0, blockedPokeKeys: [], blockedAbilityKeys: [] };

function emptySlot() {
  return {
    species: '', nickname: '', type1: 'Normal', type2: '', level: 50, tera: 'Normal', nature: 'Hardy',
    shiny: false,
    stats: { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
    evs: { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
    ability: '', item: '', moves: ['', '', '', '']
  };
}

function defaultSlot(species, type1, type2, stats, ability, item, moves) {
  return {
    species, nickname: '', type1, type2, level: 50, tera: type1, nature: 'Hardy',
    shiny: false,
    stats: { ...stats },
    evs: { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
    ability, item, moves: [...moves]
  };
}

function normalizeSlot(slot) {
  const base = emptySlot();
  if (!slot || typeof slot !== 'object') return base;
  const moves = Array.isArray(slot.moves) ? slot.moves : [];
  return {
    ...base,
    ...slot,
    stats: { ...base.stats, ...(slot.stats || {}) },
    evs: { ...base.evs, ...(slot.evs || {}) },
    moves: [moves[0] || '', moves[1] || '', moves[2] || '', moves[3] || ''],
    shiny: Boolean(slot.shiny)
  };
}

function parseStoredTeam(key) {
  try {
    const raw = JSON.parse(localStorage.getItem(key) || 'null');
    if (Array.isArray(raw) && raw.length === 10) return raw.map(normalizeSlot);
  } catch (e) {}
  return null;
}

function loadSavedTeam() {
  return parseStoredTeam(TEAM_STORAGE_PRIMARY) || parseStoredTeam(TEAM_STORAGE_FALLBACK);
}

function defaultTeam() {
  return [
    defaultSlot('Charizard', 'Fire', 'Flying', { hp: 78, atk: 84, def: 78, spa: 109, spd: 85, spe: 100 }, 'Blaze', 'Heavy-Duty Boots', ['Flamethrower', 'Air Slash', 'Roost', 'Dragon Pulse']),
    defaultSlot('Blastoise', 'Water', '', { hp: 79, atk: 83, def: 100, spa: 85, spd: 105, spe: 78 }, 'Torrent', 'Leftovers', ['Surf', 'Ice Beam', 'Rapid Spin', 'Dark Pulse']),
    defaultSlot('Venusaur', 'Grass', 'Poison', { hp: 80, atk: 82, def: 83, spa: 100, spd: 100, spe: 80 }, 'Overgrow', 'Black Sludge', ['Giga Drain', 'Sludge Bomb', 'Earth Power', 'Synthesis']),
    defaultSlot('Pikachu', 'Electric', '', { hp: 35, atk: 55, def: 40, spa: 50, spd: 50, spe: 90 }, 'Static', 'Light Ball', ['Thunderbolt', 'Volt Tackle', 'Surf', 'Quick Attack']),
    defaultSlot('Gengar', 'Ghost', 'Poison', { hp: 60, atk: 65, def: 60, spa: 130, spd: 75, spe: 110 }, 'Cursed Body', 'Focus Sash', ['Shadow Ball', 'Sludge Wave', 'Focus Blast', 'Nasty Plot']),
    defaultSlot('Dragonite', 'Dragon', 'Flying', { hp: 91, atk: 134, def: 95, spa: 100, spd: 100, spe: 80 }, 'Multiscale', 'Lum Berry', ['Dragon Dance', 'Outrage', 'Extreme Speed', 'Earthquake']),
    emptySlot(), emptySlot(), emptySlot(), emptySlot()
  ];
}

let savedTeam = loadSavedTeam();
let team = savedTeam || defaultTeam();

function readUiFlag(key) {
  return localStorage.getItem(key) === '1';
}

function writeUiFlag(key, on) {
  localStorage.setItem(key, on ? '1' : '0');
}

function updateStickyOffsets() {
  const nav = document.getElementById('pageNav');
  const height = nav ? Math.ceil(nav.getBoundingClientRect().height) : 48;
  document.documentElement.style.setProperty('--nav-h', height + 'px');
}

function applyNavCollapsed(collapsed) {
  const nav = document.getElementById('pageNav');
  const btn = document.getElementById('navCollapseBtn');
  if (!nav || !btn) return;
  nav.classList.toggle('is-collapsed', collapsed);
  btn.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
  btn.textContent = collapsed ? '▸' : '▾';
  btn.title = collapsed ? 'Expandir seletor de páginas' : 'Recolher seletor de páginas';
  writeUiFlag('twfNavCollapsed', collapsed);
  updateStickyOffsets();
}

function applyDockCollapsed(collapsed) {
  const workspace = document.getElementById('workspace');
  const btn = document.getElementById('teamDockToggle');
  if (!workspace) return;
  workspace.classList.toggle('dock-collapsed', collapsed);
  if (btn) {
    btn.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
    btn.textContent = collapsed ? '⟩' : '⟨';
    btn.title = collapsed ? 'Expandir dock do time' : 'Recolher dock do time';
  }
  writeUiFlag('twfTeamDockCollapsed', collapsed);
}

function setMobileDockOpen(open) {
  const dock = document.getElementById('teamDock');
  const btn = document.getElementById('teamDockMobileBtn');
  const backdrop = document.getElementById('teamDockBackdrop');
  if (!dock) return;
  dock.classList.toggle('is-open', open);
  if (btn) btn.setAttribute('aria-expanded', open ? 'true' : 'false');
  if (backdrop) backdrop.hidden = !open;
}

function initUiChrome() {
  applyNavCollapsed(readUiFlag('twfNavCollapsed'));
  applyDockCollapsed(readUiFlag('twfTeamDockCollapsed'));
  updateStickyOffsets();

  const navBtn = document.getElementById('navCollapseBtn');
  if (navBtn) {
    navBtn.addEventListener('click', () => {
      applyNavCollapsed(!document.getElementById('pageNav').classList.contains('is-collapsed'));
    });
  }

  const dockBtn = document.getElementById('teamDockToggle');
  if (dockBtn) {
    dockBtn.addEventListener('click', () => {
      applyDockCollapsed(!document.getElementById('workspace').classList.contains('dock-collapsed'));
    });
  }

  const mobileBtn = document.getElementById('teamDockMobileBtn');
  if (mobileBtn) {
    mobileBtn.addEventListener('click', () => {
      const dock = document.getElementById('teamDock');
      setMobileDockOpen(!dock.classList.contains('is-open'));
    });
  }

  const backdrop = document.getElementById('teamDockBackdrop');
  if (backdrop) backdrop.addEventListener('click', () => setMobileDockOpen(false));

  window.addEventListener('resize', updateStickyOffsets);
  document.addEventListener('click', (event) => {
    if (!event.target.closest('.type-picker')) closeAllTypePickers();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      closeAllTypePickers();
      setMobileDockOpen(false);
    }
  });
}

async function init() {
  persist();
  initUiChrome();
  loadDraftSession();
  updateDraftRollLabels();
  populateSelects();
  buildTypePickers();
  buildStatRows();
  renderTeamBar();
  loadSlotToEditor(0);
  await loadAllShowdownScripts();
}

function populateSelects() {
  const t1 = document.getElementById('type1Select');
  const t2 = document.getElementById('type2Select');
  const tera = document.getElementById('teraSelect');
  const nat = document.getElementById('natureSelect');

  const noneOpt = document.createElement('option');
  noneOpt.value = '';
  noneOpt.textContent = '(Nenhum)';
  t2.appendChild(noneOpt);

  TYPES.forEach(t => {
    [t1, t2].forEach(sel => {
      const opt = document.createElement('option');
      opt.value = t;
      opt.textContent = t;
      sel.appendChild(opt);
    });
    const teraOpt = document.createElement('option');
    teraOpt.value = t;
    teraOpt.textContent = (TYPE_EMOJIS[t] || '') + ' ' + t;
    tera.appendChild(teraOpt);
  });

  Object.entries(NATURES).forEach(([name, [up, down]]) => {
    const suffix = up ? ' (+' + up.toUpperCase() + ', -' + down.toUpperCase() + ')' : ' (Neutra)';
    const opt = document.createElement('option');
    opt.value = name;
    opt.textContent = name + suffix;
    nat.appendChild(opt);
  });
}

function closeAllTypePickers() {
  document.querySelectorAll('.type-picker.is-open').forEach(el => el.classList.remove('is-open'));
}

function typePickerCaption(value, useEmoji, allowEmpty) {
  if (!value) return allowEmpty ? '(Nenhum)' : 'Normal';
  return (useEmoji ? ((TYPE_EMOJIS[value] || '') + ' ') : '') + value;
}

function renderTypePickerButton(picker, value, useEmoji, allowEmpty) {
  const btn = picker.querySelector('.type-picker-btn');
  if (!btn) return;
  if (!value && allowEmpty) {
    btn.innerHTML = '<span class="type-pill is-empty">(Nenhum)</span><span>▾</span>';
    return;
  }
  const type = value || 'Normal';
  const caption = typePickerCaption(type, useEmoji, allowEmpty);
  btn.innerHTML = '<span class="type-badge type-' + type + '">' + caption + '</span><span>▾</span>';
}

function syncTypePickers() {
  [
    { pickerId: 'type1Picker', selectId: 'type1Select', allowEmpty: false },
    { pickerId: 'type2Picker', selectId: 'type2Select', allowEmpty: true },
    { pickerId: 'teraPicker', selectId: 'teraSelect', allowEmpty: false }
  ].forEach(cfg => {
    const picker = document.getElementById(cfg.pickerId);
    const select = document.getElementById(cfg.selectId);
    if (!picker || !select) return;
    const useEmoji = picker.dataset.emoji === '1';
    renderTypePickerButton(picker, select.value, useEmoji, cfg.allowEmpty);
    picker.querySelectorAll('.type-pill').forEach(pill => {
      pill.classList.toggle('is-selected', pill.dataset.value === select.value);
    });
  });
}

function buildTypePickers() {
  [
    { pickerId: 'type1Picker', selectId: 'type1Select', allowEmpty: false },
    { pickerId: 'type2Picker', selectId: 'type2Select', allowEmpty: true },
    { pickerId: 'teraPicker', selectId: 'teraSelect', allowEmpty: false }
  ].forEach(cfg => {
    const picker = document.getElementById(cfg.pickerId);
    const select = document.getElementById(cfg.selectId);
    if (!picker || !select) return;
    const useEmoji = picker.dataset.emoji === '1';
    picker.innerHTML = '';

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'type-picker-btn';
    btn.addEventListener('click', (event) => {
      event.stopPropagation();
      const willOpen = !picker.classList.contains('is-open');
      closeAllTypePickers();
      picker.classList.toggle('is-open', willOpen);
    });

    const menu = document.createElement('div');
    menu.className = 'type-picker-menu';

    const values = cfg.allowEmpty ? ['', ...TYPES] : TYPES.slice();
    values.forEach(type => {
      const pill = document.createElement('button');
      pill.type = 'button';
      pill.className = 'type-pill' + (type ? ' type-' + type : ' is-empty');
      pill.dataset.value = type;
      pill.textContent = type ? typePickerCaption(type, useEmoji, cfg.allowEmpty) : '(Nenhum)';
      pill.addEventListener('click', (event) => {
        event.stopPropagation();
        select.value = type;
        picker.classList.remove('is-open');
        onTypeSelectChange();
      });
      menu.appendChild(pill);
    });

    picker.append(btn, menu);
  });
  syncTypePickers();
}

function onTypeSelectChange() {
  saveCurrentSlot();
  renderStats();
  syncTypePickers();
}

function buildStatRows() {
  const container = document.getElementById('statsContainer');
  container.innerHTML = '';
  STAT_KEYS.forEach(s => {
    const row = document.createElement('div');
    row.className = 'stat-row';

    const lbl = document.createElement('div');
    lbl.className = 'stat-label';
    lbl.textContent = s.label;

    const inp = document.createElement('input');
    inp.type = 'number';
    inp.id = 'stat_' + s.key;
    inp.min = 0;
    inp.max = 255;
    inp.value = 0;
    inp.oninput = () => onStatInput(s.key, inp.value);

    const barBg = document.createElement('div');
    barBg.className = 'stat-bar-bg';
    const barFill = document.createElement('div');
    barFill.className = 'stat-bar-fill';
    barFill.id = 'bar_' + s.key;
    barFill.style.width = '0%';
    barBg.appendChild(barFill);

    const evInp = document.createElement('input');
    evInp.type = 'number';
    evInp.id = 'ev_' + s.key;
    evInp.min = 0;
    evInp.max = 252;
    evInp.value = 0;
    evInp.title = 'EV ' + s.label;
    evInp.setAttribute('aria-label', 'EV ' + s.label);
    evInp.oninput = () => onEvInput(s.key, evInp.value);

    const fin = document.createElement('div');
    fin.className = 'stat-final';
    fin.id = 'final_' + s.key;
    fin.textContent = '0';

    row.append(lbl, inp, barBg, evInp, fin);
    container.appendChild(row);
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
    s.src = 'https://play.' + 'pokemonshowdown.com' + '/data/' + relativePath;
    s.onload = () => resolve(true);
    s.onerror = () => resolve(false);
    document.head.appendChild(s);
  });
}

async function loadMovesText() {
  if (window.MovesText || window.BattleMovedexText) return;
  const urls = [
    'https://play.pokemonshowdown.com/data/text/moves.js',
    'https://cdn.jsdelivr.net/npm/pokemon-showdown/dist/data/text/moves.js',
    'https://unpkg.com/pokemon-showdown/dist/data/text/moves.js'
  ];
  for (const url of urls) {
    try {
      const src = await fetch(url).then(res => (res.ok ? res.text() : ''));
      if (!src) continue;
      const module = { exports: {} };
      const runner = new Function('module', 'exports', 'require', src + '\nreturn module.exports;');
      const exported = runner(module, module.exports, function () { return {}; }) || {};
      const table = exported.MovesText || exported.BattleMovedexText || module.exports.MovesText;
      if (table && typeof table === 'object') {
        window.MovesText = table;
        return;
      }
    } catch (e) {}
  }
}

async function loadAllShowdownScripts() {
  const files = ['pokedex.js', 'abilities.js', 'moves.js', 'items.js', 'text.js', 'text/abilities.js', 'text/items.js'];
  for (const f of files) {
    await injectDataScript(f);
  }
  await loadMovesText();

  if (window.BattlePokedex) {
    pokedexData = window.BattlePokedex;
    const names = Object.values(window.BattlePokedex).filter(p => p && p.num > 0 && p.name).map(p => p.name).sort();
    fillDatalist('speciesList', names);
  }
  if (window.BattleAbilities) {
    const abNames = Object.values(window.BattleAbilities).filter(a => a && a.name && a.name !== 'No Ability').map(a => a.name).sort();
    fillDatalist('abilitiesList', abNames);
  }
  if (window.BattleMovedex) {
    const moveNames = Object.values(window.BattleMovedex).filter(m => m && m.name && !m.isNonstandard).map(m => m.name).sort();
    fillDatalist('movesList', moveNames);
  }
  if (window.BattleItems) {
    const itemNames = Object.values(window.BattleItems).filter(i => i && i.name).map(i => i.name).sort();
    fillDatalist('itemsList', itemNames);
  }

  if (team[activeSlot]) {
    updateAbilityDescription(team[activeSlot].ability);
    updateItemDescription(team[activeSlot].item);
    applyMoveTypeStyles();
    renderMoveDetails();
  }
}

function onSpeciesChange() {
  const name = document.getElementById('speciesInput').value.trim();
  if (!name) {
    saveCurrentSlot();
    return;
  }
  const sourceDex = (pokedexData && Object.keys(pokedexData).length > 0) ? pokedexData : (window.BattlePokedex || {});
  const key = name.toLowerCase().replace(/[^a-z0-9]/g, '');
  const entry = sourceDex[key];
  if (entry) {
    team[activeSlot].species = entry.name;
    team[activeSlot].type1 = entry.types[0] || 'Normal';
    team[activeSlot].type2 = entry.types[1] || '';
    team[activeSlot].tera = entry.types[0] || 'Normal';
    team[activeSlot].stats = { ...entry.baseStats };
    if (!team[activeSlot].ability && entry.abilities) {
      team[activeSlot].ability = entry.abilities['0'] || '';
    }
    loadSlotToEditor(activeSlot);
  } else {
    saveCurrentSlot();
  }
}

function onStatInput(key, val) {
  team[activeSlot].stats[key] = Math.max(0, Math.min(255, parseInt(val, 10) || 0));
  renderStats();
  persist();
}

function onEvInput(key, val) {
  if (!team[activeSlot].evs) team[activeSlot].evs = { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 };
  team[activeSlot].evs[key] = Math.max(0, Math.min(252, parseInt(val, 10) || 0));
  renderStats();
  persist();
}

function evTotal(evs) {
  const src = evs || {};
  return STAT_KEYS.reduce((sum, s) => sum + (src[s.key] || 0), 0);
}

function renderStats() {
  const p = team[activeSlot];
  const lvl = Math.max(1, Math.min(100, parseInt(document.getElementById('levelInput').value, 10) || 50));
  const natName = document.getElementById('natureSelect').value || 'Hardy';
  p.level = lvl;
  p.nature = natName;
  const [upStat, downStat] = NATURES[natName] || [null, null];

  let bst = 0;
  STAT_KEYS.forEach(s => {
    const base = p.stats[s.key] || 0;
    const ev = p.evs ? (p.evs[s.key] || 0) : 0;
    bst += base;
    document.getElementById('stat_' + s.key).value = base;
    const evInput = document.getElementById('ev_' + s.key);
    if (evInput) evInput.value = ev;

    const pct = Math.min(100, Math.round((base / 200) * 100));
    const bar = document.getElementById('bar_' + s.key);
    bar.style.width = pct + '%';
    bar.style.background = base >= 120 ? '#22c55e' : base >= 80 ? '#38bdf8' : '#f59e0b';

    let finalVal = 0;
    if (base > 0) {
      if (s.key === 'hp') {
        finalVal = Math.floor(((2 * base + 31 + Math.floor(ev / 4)) * lvl) / 100) + lvl + 10;
      } else {
        let raw = Math.floor(((2 * base + 31 + Math.floor(ev / 4)) * lvl) / 100) + 5;
        if (upStat === s.key) raw = Math.floor(raw * 1.1);
        if (downStat === s.key) raw = Math.floor(raw * 0.9);
        finalVal = raw;
      }
    }
    document.getElementById('final_' + s.key).textContent = finalVal;
  });
  document.getElementById('bstDisplay').textContent = 'BST Total: ' + bst;

  const total = evTotal(p.evs);
  const totalEl = document.getElementById('evTotal');
  const tagEl = document.getElementById('evCustomTag');
  if (totalEl) totalEl.textContent = String(total);
  if (tagEl) tagEl.classList.toggle('is-visible', total > 510);
}

function getSpriteUrl(speciesName, isShiny = false) {
  if (!speciesName) return QUESTION_SPRITE;
  const spriteId = speciesName.toLowerCase().replace(/[^a-z0-9-]/g, '');
  const folder = isShiny ? 'gen5-shiny' : 'gen5';
  return 'https://play.' + 'pokemonshowdown.com' + '/sprites/' + folder + '/' + spriteId + '.png';
}

function renderTypeBadges(typesArray) {
  return (typesArray || [])
    .filter(Boolean)
    .map(t => `<span class="type-badge type-${t}">${t}</span>`)
    .join('');
}

function getBestDesc(textEntry) {
  if (!textEntry || typeof textEntry !== 'object') return '';
  if (textEntry.shortDesc) return textEntry.shortDesc;
  if (textEntry.desc) return textEntry.desc;
  const fallbackKey = Object.keys(textEntry).find(k => k.toLowerCase().includes('desc') && typeof textEntry[k] === 'string');
  return fallbackKey ? textEntry[fallbackKey] : '';
}

function setDescBox(box, text) {
  if (!box) return;
  if (text) {
    box.textContent = text;
    box.classList.add('is-visible');
  } else {
    box.textContent = '';
    box.classList.remove('is-visible');
  }
}

function updateAbilityDescription(abilityName) {
  const box = document.getElementById('abilityDescBox');
  if (!abilityName) {
    setDescBox(box, '');
    return;
  }
  const key = abilityName.toLowerCase().replace(/[^a-z0-9]/g, '');
  const entry = (window.AbilitiesText && window.AbilitiesText[key]) || (window.BattleText && window.BattleText[key]) || {};
  const desc = getBestDesc(entry);
  setDescBox(box, desc ? '⚡ ' + desc : '');
}

function updateItemDescription(itemName) {
  const box = document.getElementById('itemDescBox');
  const spriteEl = document.getElementById('itemSprite');

  if (!itemName) {
    setDescBox(box, '');
    if (spriteEl) spriteEl.classList.remove('is-visible');
    return;
  }

  const key = itemName.toLowerCase().replace(/[^a-z0-9]/g, '');

  if (spriteEl) {
    const item = window.BattleItems && window.BattleItems[key];
    const spritenum = item && item.spritenum;
    if (typeof spritenum === 'number') {
      const x = -(spritenum % 16) * 24;
      const y = -Math.floor(spritenum / 16) * 24;
      spriteEl.style.backgroundImage = 'url("https://play.pokemonshowdown.com/sprites/itemicons-sheet.png")';
      spriteEl.style.backgroundPosition = x + 'px ' + y + 'px';
      spriteEl.classList.add('is-visible');
    } else {
      spriteEl.classList.remove('is-visible');
    }
  }

  const entry = (window.ItemsText && window.ItemsText[key]) || (window.BattleText && window.BattleText[key]) || {};
  const desc = getBestDesc(entry);
  setDescBox(box, desc ? '🎒 ' + desc : '');
}

function findMoveEntry(name) {
  if (!name) return null;
  const dex = window.BattleMovedex || {};
  const key = dexId(name);
  if (dex[key]) return dex[key];
  return Object.values(dex).find(move => move && move.name && dexId(move.name) === key) || null;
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

function applyMoveTypeStyles() {
  for (let i = 1; i <= 4; i++) {
    const input = document.getElementById('move' + i);
    if (!input) continue;
    const move = findMoveEntry(input.value.trim());
    if (move && move.type) input.dataset.type = move.type;
    else delete input.dataset.type;
  }
}

function formatMoveAccuracy(move) {
  if (!move) return '—';
  if (move.accuracy === true) return '—';
  return String(move.accuracy);
}

function renderMoveDetails() {
  const grid = document.getElementById('moveDetailsGrid');
  if (!grid) return;
  const names = [1, 2, 3, 4].map(i => (document.getElementById('move' + i)?.value || '').trim());
  grid.innerHTML = names.map((name, idx) => {
    if (!name) {
      return '<article class="move-detail-card is-empty"><div class="move-detail-name">Golpe ' + (idx + 1) + '</div><div class="move-detail-desc">Nenhum golpe selecionado.</div></article>';
    }
    const move = findMoveEntry(name);
    if (!move) {
      return '<article class="move-detail-card"><div class="move-detail-name">' + name + '</div><div class="move-detail-desc">Aguardando dados de window.BattleMovedex.</div></article>';
    }
    const desc = getMoveDesc(move) || 'Sem descrição disponível.';
    const type = move.type || 'Normal';
    return `
      <article class="move-detail-card">
        <div class="move-detail-head">
          <div class="move-detail-name">${escapeHtml(move.name || name)}</div>
          <span class="type-badge type-${type}">${escapeHtml(type)}</span>
        </div>
        <div class="move-detail-meta">
          <span>Cat: <strong>${escapeHtml(move.category || '—')}</strong></span>
          <span>Power: <strong>${escapeHtml(move.basePower || '—')}</strong></span>
          <span>Acc: <strong>${escapeHtml(formatMoveAccuracy(move))}</strong></span>
          <span>PP: <strong>${escapeHtml(move.pp || '—')}</strong></span>
        </div>
        <div class="move-detail-desc">${escapeHtml(desc)}</div>
      </article>
    `;
  }).join('');
}

function loadSlotToEditor(idx) {
  activeSlot = idx;
  const p = team[idx];
  document.getElementById('speciesInput').value = p.species || '';
  document.getElementById('nicknameInput').value = p.nickname || '';
  document.getElementById('type1Select').value = p.type1 || 'Normal';
  document.getElementById('type2Select').value = p.type2 || '';
  document.getElementById('levelInput').value = p.level || 50;
  document.getElementById('teraSelect').value = p.tera || 'Normal';
  document.getElementById('natureSelect').value = p.nature || 'Hardy';
  document.getElementById('abilityInput').value = p.ability || '';
  document.getElementById('itemInput').value = p.item || '';
  document.getElementById('move1').value = p.moves[0] || '';
  document.getElementById('move2').value = p.moves[1] || '';
  document.getElementById('move3').value = p.moves[2] || '';
  document.getElementById('move4').value = p.moves[3] || '';

  const shinyCheckbox = document.getElementById('shinyInput') || document.getElementById('isShiny');
  if (shinyCheckbox) shinyCheckbox.checked = Boolean(p.shiny);

  const spriteEl = document.getElementById('pokeSprite');
  spriteEl.src = getSpriteUrl(p.species, p.shiny);
  spriteEl.onerror = () => { spriteEl.src = QUESTION_SPRITE; };

  updateAbilityDescription(p.ability);
  updateItemDescription(p.item);
  syncTypePickers();
  applyMoveTypeStyles();
  renderMoveDetails();
  renderStats();
  renderTeamBar();
  if (window.matchMedia('(max-width: 1099px)').matches) setMobileDockOpen(false);
}

function saveCurrentSlot() {
  const p = team[activeSlot];
  p.species = document.getElementById('speciesInput').value.trim();
  p.nickname = document.getElementById('nicknameInput').value.trim();
  p.type1 = document.getElementById('type1Select').value;
  p.type2 = document.getElementById('type2Select').value;
  p.level = Math.max(1, Math.min(100, parseInt(document.getElementById('levelInput').value, 10) || 50));
  p.tera = document.getElementById('teraSelect').value;
  p.nature = document.getElementById('natureSelect').value;
  p.ability = document.getElementById('abilityInput').value.trim();
  p.item = document.getElementById('itemInput').value.trim();
  p.moves = [
    document.getElementById('move1').value.trim(),
    document.getElementById('move2').value.trim(),
    document.getElementById('move3').value.trim(),
    document.getElementById('move4').value.trim()
  ];

  const shinyCheckbox = document.getElementById('shinyInput') || document.getElementById('isShiny');
  if (shinyCheckbox) p.shiny = shinyCheckbox.checked;

  const spriteEl = document.getElementById('pokeSprite');
  spriteEl.src = getSpriteUrl(p.species, p.shiny);
  spriteEl.onerror = () => { spriteEl.src = QUESTION_SPRITE; };

  updateAbilityDescription(p.ability);
  updateItemDescription(p.item);
  syncTypePickers();
  applyMoveTypeStyles();
  renderMoveDetails();
  persist();
  renderTeamBar();
}

function slotBst(p) {
  const s = (p && p.stats) || {};
  return (s.hp || 0) + (s.atk || 0) + (s.def || 0) + (s.spa || 0) + (s.spd || 0) + (s.spe || 0);
}

function createSlotCard(p, idx, isBench) {
  const card = document.createElement('div');
  card.className = 'slot-card' + (isBench ? ' bench' : '') + (idx === activeSlot ? ' active' : '');
  card.onclick = () => loadSlotToEditor(idx);

  const img = document.createElement('img');
  img.src = getSpriteUrl(p.species, p.shiny);
  img.onerror = () => { img.src = QUESTION_SPRITE; };

  const meta = document.createElement('div');
  meta.className = 'slot-meta';

  const nameDiv = document.createElement('div');
  nameDiv.className = 'slot-name';
  if (!p.species) {
    nameDiv.textContent = isBench ? 'Reserva Vazia' : 'Slot Vazio (?)';
    nameDiv.classList.add('is-empty');
  } else {
    nameDiv.textContent = (p.shiny ? '✨ ' : '') + (p.nickname || p.species);
  }

  const typesDiv = document.createElement('div');
  typesDiv.className = 'slot-types';
  if (!p.species) {
    typesDiv.textContent = 'Não sorteado';
  } else {
    typesDiv.innerHTML = renderTypeBadges([p.type1, p.type2]);
  }

  const bstDiv = document.createElement('div');
  bstDiv.className = 'slot-bst';
  bstDiv.textContent = p.species ? ('BST ' + slotBst(p)) : 'BST —';

  const actions = document.createElement('div');
  actions.className = 'slot-actions';

  const focusBtn = document.createElement('button');
  focusBtn.type = 'button';
  focusBtn.className = 'focus-btn';
  focusBtn.textContent = 'Focar';
  focusBtn.onclick = (e) => {
    e.stopPropagation();
    loadSlotToEditor(idx);
  };

  const swapBtn = document.createElement('button');
  swapBtn.type = 'button';
  swapBtn.className = 'swap-btn';
  swapBtn.textContent = isBench ? '⬆ Titular' : '⬇ Reserva';
  swapBtn.onclick = (e) => {
    e.stopPropagation();
    swapBenchAndStarter(idx, isBench);
  };

  actions.append(focusBtn, swapBtn);
  meta.append(nameDiv, typesDiv, bstDiv, actions);
  card.append(img, meta);
  return card;
}

function swapBenchAndStarter(idx, isBench) {
  if (isBench) {
    const targetStarter = (activeSlot >= 0 && activeSlot < 6) ? activeSlot : 0;
    const temp = team[targetStarter];
    team[targetStarter] = team[idx];
    team[idx] = temp;
    loadSlotToEditor(targetStarter);
  } else {
    let targetBench = team.findIndex((s, i) => i >= 6 && !s.species);
    if (targetBench === -1) targetBench = 6;
    const temp = team[idx];
    team[idx] = team[targetBench];
    team[targetBench] = temp;
    loadSlotToEditor(idx);
  }
  persist();
}

function renderTeamBar() {
  const bar = document.getElementById('teamBar');
  const bench = document.getElementById('benchBar');
  bar.innerHTML = '';
  if (bench) bench.innerHTML = '';

  team.forEach((p, idx) => {
    if (idx < 6) {
      bar.appendChild(createSlotCard(p, idx, false));
    } else if (bench) {
      bench.appendChild(createSlotCard(p, idx, true));
    }
  });
}

function resetSlot() {
  team[activeSlot] = emptySlot();
  loadSlotToEditor(activeSlot);
  persist();
}

function persist() {
  const payload = JSON.stringify(team);
  localStorage.setItem(TEAM_STORAGE_PRIMARY, payload);
  localStorage.setItem(TEAM_STORAGE_FALLBACK, payload);
}

function copyShowdownTeam() {
  const TYPE_SHORT = {
    Normal: 'No', Fire: 'Fi', Water: 'Wa', Electric: 'El', Grass: 'Gr', Ice: 'Ic',
    Fighting: 'Fg', Poison: 'Po', Ground: 'Gd', Flying: 'Fl', Psychic: 'Ps', Bug: 'Bu',
    Rock: 'Ro', Ghost: 'Gh', Dragon: 'Dr', Dark: 'Da', Steel: 'St', Fairy: 'Fa'
  };
  const toHex = n => Math.max(1, Math.min(255, n)).toString(16).padStart(2, '0');

  const starters = team.slice(0, 6).filter(p => p.species && p.species.trim());
  const lines = starters.map(p => {
    const tCode = (TYPE_SHORT[p.type1] || 'No') + (p.type2 ? (TYPE_SHORT[p.type2] || 'xx') : 'xx');
    const hexStats = [p.stats.hp || 1, p.stats.atk || 1, p.stats.def || 1, p.stats.spa || 1, p.stats.spd || 1, p.stats.spe || 1].map(toHex).join('');
    const header = 'z' + tCode + hexStats + ' (' + p.species + ')' + (p.item ? ' @ ' + p.item : '');
    const out = [header];
    if (p.ability) out.push('Ability: ' + p.ability);
    if (p.level !== 100) out.push('Level: ' + p.level);
    if (p.shiny) out.push('Shiny: Yes');
    if (p.tera) out.push('Tera Type: ' + p.tera);
    const evs = p.evs || { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 };
    out.push('EVs: ' + evs.hp + ' HP / ' + evs.atk + ' Atk / ' + evs.def + ' Def / ' + evs.spa + ' SpA / ' + evs.spd + ' SpD / ' + evs.spe + ' Spe');
    if (p.nature && p.nature !== 'Hardy') out.push(p.nature + ' Nature');
    p.moves.filter(Boolean).forEach(m => out.push('- ' + m));
    return out.join('\n');
  }).join('\n\n');

  navigator.clipboard.writeText(lines).then(() => {
    const toast = document.getElementById('toast');
    toast.classList.add('is-visible');
    setTimeout(() => { toast.classList.remove('is-visible'); }, 3000);
  });
}

function dexId(name) {
  return String(name || '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

function findDexEntry(sourceDex, name) {
  if (!name || !sourceDex) return null;
  const id = dexId(name);
  if (sourceDex[id]) return sourceDex[id];
  for (const entry of Object.values(sourceDex)) {
    if (entry && entry.name && dexId(entry.name) === id) return entry;
  }
  return null;
}

const REGIONAL_FORMS = ['alola', 'galar', 'hisui', 'paldea'];

function regionalSuffix(mon) {
  if (!mon) return '';
  const forme = String(mon.forme || '').toLowerCase();
  const byForme = REGIONAL_FORMS.find(region => forme === region || forme.startsWith(region + '-'));
  if (byForme) return byForme;
  const name = String(mon.name || '').toLowerCase();
  return REGIONAL_FORMS.find(region => name.endsWith('-' + region) || name.includes('-' + region + '-')) || '';
}

function getEvolutionRootKey(p, sourceDex) {
  if (!p) return '';
  const chain = [];
  const seen = new Set();
  let current = p;
  while (current && current.name && !seen.has(current.name)) {
    seen.add(current.name);
    chain.push(current);
    if (current.prevo) {
      const prev = findDexEntry(sourceDex, current.prevo);
      if (!prev) break;
      current = prev;
      continue;
    }
    const regional = chain.some(regionalSuffix);
    if (!regional && current.baseSpecies && dexId(current.baseSpecies) !== dexId(current.name)) {
      const base = findDexEntry(sourceDex, current.baseSpecies);
      if (!base) break;
      current = base;
      continue;
    }
    break;
  }
  const region = chain.map(regionalSuffix).find(Boolean) || '';
  const root = chain[chain.length - 1] || p;
  const baseName = root.baseSpecies || root.name || '';
  return dexId(baseName) + region;
}

function abilityDraftKey(name) {
  return dexId(name);
}

function loadDraftSession() {
  try {
    const raw = JSON.parse(localStorage.getItem('twfDraftSessionV1') || 'null');
    if (raw && typeof raw === 'object') {
      draftSession = {
        rollCount: Number(raw.rollCount) || 0,
        blockedPokeKeys: Array.isArray(raw.blockedPokeKeys) ? raw.blockedPokeKeys.filter(Boolean) : [],
        blockedAbilityKeys: Array.isArray(raw.blockedAbilityKeys) ? raw.blockedAbilityKeys.filter(Boolean) : []
      };
    }
  } catch (e) {
    draftSession = { rollCount: 0, blockedPokeKeys: [], blockedAbilityKeys: [] };
  }
  updateSessionIndicators();
}

function saveDraftSession() {
  localStorage.setItem('twfDraftSessionV1', JSON.stringify({
    rollCount: draftSession.rollCount,
    blockedPokeKeys: draftSession.blockedPokeKeys,
    blockedAbilityKeys: draftSession.blockedAbilityKeys
  }));
  updateSessionIndicators();
}

function updateSessionIndicators() {
  const rolls = document.getElementById('sessionRollCount');
  const blocked = document.getElementById('sessionBlockedCount');
  if (rolls) rolls.textContent = String(draftSession.rollCount || 0);
  const total = (draftSession.blockedPokeKeys || []).length + (draftSession.blockedAbilityKeys || []).length;
  if (blocked) blocked.textContent = String(total);
}

function resetDraftSession() {
  if (!confirm('Deseja iniciar uma nova sessão? Isso zerará o contador de rolls e liberará todos os Pokémon e Habilidades já sorteados.')) return;
  draftSession = { rollCount: 0, blockedPokeKeys: [], blockedAbilityKeys: [] };
  saveDraftSession();
}

function getDraftRollCount() {
  const n = parseInt(document.getElementById('draftRollCount')?.value, 10);
  if (!Number.isFinite(n)) return 3;
  return Math.min(10, Math.max(1, n));
}

function updateDraftRollLabels() {
  const n = getDraftRollCount();
  const pokeBtn = document.getElementById('rollPokeBtn');
  const abilBtn = document.getElementById('rollAbilBtn');
  if (pokeBtn) pokeBtn.textContent = '🐾 Sortear ' + n + ' Pokémon';
  if (abilBtn) abilBtn.textContent = '⚡ Sortear ' + n + ' Habilidades';
}

function rememberBlocked(list, key) {
  if (key && !list.includes(key)) list.push(key);
}

function pickAvoidingKeys(items, count, keyFn, blockedKeys) {
  const blocked = new Set(blockedKeys.filter(Boolean));
  const copy = items.filter(item => {
    const key = keyFn(item);
    return key && !blocked.has(key);
  });
  const result = [];
  while (result.length < count && copy.length) {
    const idx = Math.floor(Math.random() * copy.length);
    const chosen = copy.splice(idx, 1)[0];
    const key = keyFn(chosen);
    blocked.add(key);
    for (let i = copy.length - 1; i >= 0; i--) {
      if (keyFn(copy[i]) === key) copy.splice(i, 1);
    }
    result.push(chosen);
  }
  return result;
}

function jsAttr(value) {
  return String(value).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

function escapeHtml(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function ensureDexLoaded() {
  const sourceDex = (pokedexData && Object.keys(pokedexData).length > 0) ? pokedexData : (window.BattlePokedex || {});
  const sourceAbil = window.BattleAbilities || {};

  if (!Object.keys(sourceDex).length) {
    alert('Aguarde 2 segundos para carregar a Pokédex e clique novamente!');
    return null;
  }

  if (!pokedexData || Object.keys(pokedexData).length === 0) {
    pokedexData = sourceDex;
  }
  return { sourceDex, sourceAbil };
}

function collectValidPokemon(data) {
  const allowNormal = document.getElementById('fltNormal')?.checked ?? true;
  const allowLegend = document.getElementById('fltLegend')?.checked ?? true;
  const allowMega = document.getElementById('fltMega')?.checked ?? true;
  const finalOnly = document.getElementById('fltFinalOnly')?.checked ?? true;
  const reqType = document.getElementById('fltType')?.value || '';
  const minBst = parseInt(document.getElementById('fltMinBst')?.value, 10) || 0;
  const maxBstRaw = parseInt(document.getElementById('fltMaxBst')?.value, 10);
  const maxBst = isNaN(maxBstRaw) ? 1200 : maxBstRaw;
  const statKey = document.getElementById('fltStatKey')?.value || '';
  const minStatVal = parseInt(document.getElementById('fltStatVal')?.value, 10) || 0;
  const legendTags = ['Restricted Legendary', 'Sub-Legendary', 'Mythical', 'Ultra Beast', 'Paradox'];

  return Object.values(data.sourceDex).filter(p => {
    if (!p || !p.name || typeof p.num !== 'number' || p.num <= 0 || !p.baseStats) return false;
    if (p.forme && ['Cosplay', 'Starter', 'Totem', 'Gmax'].some(tag => p.forme.includes(tag))) return false;

    const isMega = Boolean(
      (p.forme && (p.forme === 'Mega' || p.forme === 'Mega-X' || p.forme === 'Mega-Y' || p.forme.startsWith('Mega'))) ||
      (p.name && (p.name.includes('-Mega') || p.name.includes(' Mega')))
    );

    const baseEntry = p.baseSpecies ? data.sourceDex[dexId(p.baseSpecies)] : null;
    const ownTags = Array.isArray(p.tags) ? p.tags : [];
    const baseTags = (baseEntry && Array.isArray(baseEntry.tags)) ? baseEntry.tags : [];
    const allTags = [...ownTags, ...baseTags];

    const isLegend = Boolean(
      allTags.some(t => legendTags.includes(t)) ||
      (p.forme && p.forme === 'Primal')
    );

    const isNormal = !isMega && !isLegend;

    if (isMega && !allowMega) return false;
    if (isLegend && !allowLegend) return false;
    if (isNormal && !allowNormal) return false;

    if (finalOnly && !isMega && Array.isArray(p.evos) && p.evos.length > 0) return false;
    if (reqType && (!Array.isArray(p.types) || !p.types.includes(reqType))) return false;

    const bst = (p.baseStats.hp || 0) + (p.baseStats.atk || 0) + (p.baseStats.def || 0) +
                (p.baseStats.spa || 0) + (p.baseStats.spd || 0) + (p.baseStats.spe || 0);
    if (bst < minBst || bst > maxBst) return false;

    if (statKey && (p.baseStats[statKey] || 0) < minStatVal) return false;

    return true;
  });
}

function makeDraftPokeEntry(p) {
  const shinyOdds = parseInt(document.getElementById('fltShinyOdds')?.value, 10) || 0;
  return { pokemon: p, isShiny: shinyOdds >= 1 && Math.floor(Math.random() * shinyOdds) === 0 };
}

function renderDraftPokemonList() {
  const pokeListEl = document.getElementById('draftPokeList');
  if (!pokeListEl) return;
  pokeListEl.innerHTML = currentDraftPokes.map((entry, index) => {
    const p = entry.pokemon;
    const isShiny = entry.isShiny;
    const s = p.baseStats;
    const bst = (s.hp || 0) + (s.atk || 0) + (s.def || 0) + (s.spa || 0) + (s.spd || 0) + (s.spe || 0);
    const nativeAbils = p.abilities ? Object.values(p.abilities).filter(Boolean).join(' / ') : '—';
    const spriteUrl = getSpriteUrl(p.name, isShiny);
    const shinyBadge = isShiny ? ' ✨ <span class="draft-poke-shiny">(SHINY!)</span>' : '';
    const safeName = jsAttr(p.name);

    return `
      <div class="draft-poke-row ${isShiny ? 'shiny' : ''}" onclick="applyDraftPokemon('${safeName}', ${isShiny})">
        <button type="button" class="reroll-card-btn" title="Rerodar apenas este" onclick="event.stopPropagation(); rerollSinglePokemon(${index})">🔄</button>
        <img class="draft-poke-sprite" src="${spriteUrl}" onerror="this.src='${getSpriteUrl(p.name, false)}'" />
        <div>
          <div class="draft-poke-name">${p.name}${shinyBadge}</div>
          <div class="draft-poke-types">${renderTypeBadges(p.types)}</div>
        </div>
        <div class="draft-poke-abils">
          <span>Habilidades originais:</span> <strong>${nativeAbils}</strong>
        </div>
        <div class="draft-stats-grid">
          <div class="stat-pill"><span>HP</span><strong>${s.hp}</strong></div>
          <div class="stat-pill"><span>Atk</span><strong>${s.atk}</strong></div>
          <div class="stat-pill"><span>Def</span><strong>${s.def}</strong></div>
          <div class="stat-pill"><span>SpA</span><strong>${s.spa}</strong></div>
          <div class="stat-pill"><span>SpD</span><strong>${s.spd}</strong></div>
          <div class="stat-pill"><span>Spe</span><strong>${s.spe}</strong></div>
          <div class="stat-pill bst"><span>BST</span><strong>${bst}</strong></div>
        </div>
      </div>
    `;
  }).join('');
}

function showDraftResults(which) {
  const resultsBox = document.getElementById('draftResults');
  resultsBox.classList.add('is-open');
  document.getElementById(which).classList.add('is-open');
}

function rollDraftPokemon() {
  const data = ensureDexLoaded();
  if (!data) return;

  const validPokes = collectValidPokemon(data);
  if (!validPokes.length) {
    alert('Nenhum Pokémon encontrado com essa combinação de filtros! Tente afrouxar algum valor.');
    return;
  }

  const pickedPokes = pickAvoidingKeys(
    validPokes,
    getDraftRollCount(),
    p => getEvolutionRootKey(p, data.sourceDex),
    draftSession.blockedPokeKeys
  );
  if (!pickedPokes.length) {
    alert('Todos os Pokémon que passam nos filtros já foram bloqueados nesta sessão.');
    return;
  }

  pickedPokes.forEach(p => rememberBlocked(draftSession.blockedPokeKeys, getEvolutionRootKey(p, data.sourceDex)));
  currentDraftPokes = pickedPokes.map(makeDraftPokeEntry);
  draftSession.rollCount += 1;
  saveDraftSession();
  renderDraftPokemonList();
  showDraftResults('draftPokeBox');
}

function rerollSinglePokemon(index) {
  const data = ensureDexLoaded();
  if (!data || !currentDraftPokes[index]) return;

  const validPokes = collectValidPokemon(data);
  const onScreen = currentDraftPokes
    .filter((_, i) => i !== index)
    .map(entry => getEvolutionRootKey(entry.pokemon, data.sourceDex));
  const picked = pickAvoidingKeys(
    validPokes,
    1,
    p => getEvolutionRootKey(p, data.sourceDex),
    [...draftSession.blockedPokeKeys, ...onScreen]
  );
  if (!picked.length) {
    alert('Não há outro Pokémon disponível para rerolar com os filtros e bloqueios atuais.');
    return;
  }

  currentDraftPokes[index] = makeDraftPokeEntry(picked[0]);
  rememberBlocked(draftSession.blockedPokeKeys, getEvolutionRootKey(picked[0], data.sourceDex));
  draftSession.rollCount += 1;
  saveDraftSession();
  renderDraftPokemonList();
}

function collectValidAbilities(data) {
  const abilText = window.AbilitiesText || {};
  const battleText = window.BattleText || {};

  let validAbilities = Object.entries(data.sourceAbil)
    .filter(([key, a]) => a && a.name && a.name !== 'No Ability' && (a.num === undefined || a.num > 0))
    .map(([key, a]) => {
      const txt = abilText[key] || battleText[key] || {};
      return {
        name: a.name,
        key: abilityDraftKey(a.name || key),
        desc: getBestDesc(txt) || 'Sem descrição disponível.'
      };
    });

  if (!validAbilities.length) {
    const abSet = new Set();
    Object.values(data.sourceDex).forEach(p => {
      if (p.abilities) Object.values(p.abilities).forEach(ab => { if (ab && ab !== 'No Ability') abSet.add(ab); });
    });
    validAbilities = Array.from(abSet).map(name => {
      const key = abilityDraftKey(name);
      const txt = (window.AbilitiesText && window.AbilitiesText[key]) || {};
      return { name, key, desc: getBestDesc(txt) || '' };
    });
  }
  return validAbilities;
}

function renderDraftAbilityList() {
  const abListEl = document.getElementById('draftAbilityList');
  if (!abListEl) return;
  abListEl.innerHTML = currentDraftAbilities.map((ab, index) => `
    <div class="draft-abil-row" onclick="applyDraftAbility('${jsAttr(ab.name)}')">
      <button type="button" class="reroll-card-btn" title="Rerodar apenas este" onclick="event.stopPropagation(); rerollSingleAbility(${index})">🔄</button>
      <div class="draft-abil-name">⚡ ${ab.name}</div>
      <div class="draft-abil-desc">${ab.desc}</div>
    </div>
  `).join('');
}

function rollDraftAbilities() {
  const data = ensureDexLoaded();
  if (!data) return;

  const validAbilities = collectValidAbilities(data);
  if (!validAbilities.length) {
    alert('Nenhuma habilidade encontrada.');
    return;
  }

  const pickedAbilities = pickAvoidingKeys(
    validAbilities,
    getDraftRollCount(),
    ab => ab.key || abilityDraftKey(ab.name),
    draftSession.blockedAbilityKeys
  );
  if (!pickedAbilities.length) {
    alert('Todas as habilidades disponíveis já foram bloqueadas nesta sessão.');
    return;
  }

  pickedAbilities.forEach(ab => rememberBlocked(draftSession.blockedAbilityKeys, ab.key || abilityDraftKey(ab.name)));
  currentDraftAbilities = pickedAbilities;
  draftSession.rollCount += 1;
  saveDraftSession();
  renderDraftAbilityList();
  showDraftResults('draftAbilityBox');
}

function rerollSingleAbility(index) {
  const data = ensureDexLoaded();
  if (!data || !currentDraftAbilities[index]) return;

  const validAbilities = collectValidAbilities(data);
  const onScreen = currentDraftAbilities
    .filter((_, i) => i !== index)
    .map(ab => ab.key || abilityDraftKey(ab.name));
  const picked = pickAvoidingKeys(
    validAbilities,
    1,
    ab => ab.key || abilityDraftKey(ab.name),
    [...draftSession.blockedAbilityKeys, ...onScreen]
  );
  if (!picked.length) {
    alert('Não há outra habilidade disponível para rerolar com os bloqueios atuais.');
    return;
  }

  currentDraftAbilities[index] = picked[0];
  rememberBlocked(draftSession.blockedAbilityKeys, picked[0].key || abilityDraftKey(picked[0].name));
  draftSession.rollCount += 1;
  saveDraftSession();
  renderDraftAbilityList();
}

function pickRandomUnique(arr, count) {
  const copy = [...arr];
  const result = [];
  for (let i = 0; i < count && copy.length > 0; i++) {
    const idx = Math.floor(Math.random() * copy.length);
    result.push(copy.splice(idx, 1)[0]);
  }
  return result;
}

function applyDraftPokemon(speciesName, isShiny = false) {
  const input = document.getElementById('speciesInput');
  if (input) {
    input.value = speciesName;
    onSpeciesChange();
  }
  team[activeSlot].shiny = isShiny;
  const shinyCheckbox = document.getElementById('shinyInput') || document.getElementById('isShiny');
  if (shinyCheckbox) shinyCheckbox.checked = isShiny;

  loadSlotToEditor(activeSlot);
  persist();
}

function applyDraftAbility(abilityName) {
  const input = document.getElementById('abilityInput');
  if (input) input.value = abilityName;
  team[activeSlot].ability = abilityName;
  updateAbilityDescription(abilityName);
  persist();
  renderTeamBar();
}

init();

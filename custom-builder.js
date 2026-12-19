const TYPES = ["Normal","Fire","Water","Electric","Grass","Ice","Fighting","Poison","Ground","Flying","Psychic","Bug","Rock","Ghost","Dragon","Dark","Steel","Fairy"];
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

let pokedexData = {};
let activeSlot = 0;

function defaultSlot(species, type1, type2, stats, ability, item, moves) {
  return {
    species, nickname: '', type1, type2, level: 100, tera: type1, nature: 'Hardy',
    stats: { ...stats },
    evs: { hp: 84, atk: 84, def: 84, spa: 84, spd: 84, spe: 84 },
    ability, item, moves: [...moves]
  };
}

let team = JSON.parse(localStorage.getItem('customFusionTeamV2')) || [
  defaultSlot('Charizard', 'Fire', 'Flying', { hp: 78, atk: 84, def: 78, spa: 109, spd: 85, spe: 100 }, 'Blaze', 'Heavy-Duty Boots', ['Flamethrower', 'Air Slash', 'Roost', 'Dragon Pulse']),
  defaultSlot('Blastoise', 'Water', '', { hp: 79, atk: 83, def: 100, spa: 85, spd: 105, spe: 78 }, 'Torrent', 'Leftovers', ['Surf', 'Ice Beam', 'Rapid Spin', 'Dark Pulse']),
  defaultSlot('Venusaur', 'Grass', 'Poison', { hp: 80, atk: 82, def: 83, spa: 100, spd: 100, spe: 80 }, 'Overgrow', 'Black Sludge', ['Giga Drain', 'Sludge Bomb', 'Earth Power', 'Synthesis']),
  defaultSlot('Pikachu', 'Electric', '', { hp: 35, atk: 55, def: 40, spa: 50, spd: 50, spe: 90 }, 'Static', 'Light Ball', ['Thunderbolt', 'Volt Tackle', 'Surf', 'Quick Attack']),
  defaultSlot('Gengar', 'Ghost', 'Poison', { hp: 60, atk: 65, def: 60, spa: 130, spd: 75, spe: 110 }, 'Cursed Body', 'Focus Sash', ['Shadow Ball', 'Sludge Wave', 'Focus Blast', 'Nasty Plot']),
  defaultSlot('Dragonite', 'Dragon', 'Flying', { hp: 91, atk: 134, def: 95, spa: 100, spd: 100, spe: 80 }, 'Multiscale', 'Lum Berry', ['Dragon Dance', 'Outrage', 'Extreme Speed', 'Earthquake'])
];

async function init() {
  populateSelects();
  buildStatRows();
  await loadShowdownData();
  renderTeamBar();
  loadSlotToEditor(0);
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
    [t1, t2, tera].forEach(sel => {
      const opt = document.createElement('option');
      opt.value = t;
      opt.textContent = t;
      sel.appendChild(opt);
    });
  });

  Object.entries(NATURES).forEach(([name, [up, down]]) => {
    const suffix = up ? ' (+' + up.toUpperCase() + ', -' + down.toUpperCase() + ')' : ' (Neutra)';
    const opt = document.createElement('option');
    opt.value = name;
    opt.textContent = name + suffix;
    nat.appendChild(opt);
  });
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
    inp.min = 1;
    inp.max = 255;
    inp.value = 80;
    inp.oninput = () => onStatInput(s.key, inp.value);

    const barBg = document.createElement('div');
    barBg.className = 'stat-bar-bg';
    const barFill = document.createElement('div');
    barFill.className = 'stat-bar-fill';
    barFill.id = 'bar_' + s.key;
    barFill.style.width = '35%';
    barBg.appendChild(barFill);

    const fin = document.createElement('div');
    fin.className = 'stat-final';
    fin.id = 'final_' + s.key;
    fin.textContent = '201';

    row.append(lbl, inp, barBg, fin);
    container.appendChild(row);
  });
}

function fillDatalist(id, items) {
  const dl = document.getElementById(id);
  dl.innerHTML = '';
  items.forEach(val => {
    const opt = document.createElement('option');
    opt.value = val;
    dl.appendChild(opt);
  });
}

async function loadShowdownData() {
  try {
    const base = 'https://play.' + 'pokemonshowdown.com' + '/data/';
    const [dexRes, movesRes, itemsRes, abilRes] = await Promise.all([
      fetch(base + 'pokedex.json').then(r => r.json()),
      fetch(base + 'moves.json').then(r => r.json()),
      fetch(base + 'items.json').then(r => r.json()),
      fetch(base + 'abilities.json').then(r => r.json())
    ]);
    pokedexData = dexRes;
    fillDatalist('speciesList', Object.values(dexRes).filter(p => p.num > 0).map(p => p.name));
    fillDatalist('movesList', Object.values(movesRes).map(m => m.name));
    fillDatalist('itemsList', Object.values(itemsRes).map(i => i.name));
    fillDatalist('abilitiesList', Object.values(abilRes).map(a => a.name));
  } catch (e) {
    console.warn('Autocomplete externo indisponivel.', e);
  }
}

function onSpeciesChange() {
  const name = document.getElementById('speciesInput').value.trim();
  const key = name.toLowerCase().replace(/[^a-z0-9]/g, '');
  const entry = pokedexData[key];
  if (entry) {
    team[activeSlot].species = entry.name;
    team[activeSlot].type1 = entry.types[0] || 'Normal';
    team[activeSlot].type2 = entry.types[1] || '';
    team[activeSlot].tera = entry.types[0] || 'Normal';
    team[activeSlot].stats = { ...entry.baseStats };
    team[activeSlot].ability = entry.abilities ? entry.abilities['0'] : '';
    loadSlotToEditor(activeSlot);
  } else {
    saveCurrentSlot();
  }
}

function onStatInput(key, val) {
  team[activeSlot].stats[key] = Math.max(1, Math.min(255, parseInt(val, 10) || 1));
  renderStats();
  persist();
}

function onEvInput(key, val) {
  team[activeSlot].evs[key] = Math.max(0, Math.min(252, parseInt(val, 10) || 0));
  renderStats();
  persist();
}

function renderStats() {
  const p = team[activeSlot];
  const lvl = Math.max(1, Math.min(100, parseInt(document.getElementById('levelInput').value, 10) || 100));
  const natName = document.getElementById('natureSelect').value || 'Hardy';
  p.level = lvl;
  p.nature = natName;
  const [upStat, downStat] = NATURES[natName] || [null, null];

  let bst = 0;
  STAT_KEYS.forEach(s => {
    const base = p.stats[s.key];
    const ev = p.evs ? (p.evs[s.key] || 0) : 84;
    bst += base;
    document.getElementById('stat_' + s.key).value = base;
    document.getElementById('ev_' + s.key).value = ev;

    const pct = Math.min(100, Math.round((base / 200) * 100));
    const bar = document.getElementById('bar_' + s.key);
    bar.style.width = pct + '%';
    bar.style.background = base >= 120 ? '#22c55e' : base >= 80 ? '#38bdf8' : '#f59e0b';

    let finalVal = 0;
    if (s.key === 'hp') {
      finalVal = Math.floor(((2 * base + 31 + Math.floor(ev / 4)) * lvl) / 100) + lvl + 10;
    } else {
      let raw = Math.floor(((2 * base + 31 + Math.floor(ev / 4)) * lvl) / 100) + 5;
      if (upStat === s.key) raw = Math.floor(raw * 1.1);
      if (downStat === s.key) raw = Math.floor(raw * 0.9);
      finalVal = raw;
    }
    document.getElementById('final_' + s.key).textContent = finalVal;
  });
  document.getElementById('bstDisplay').textContent = 'BST Total: ' + bst;
}

function getSpriteUrl(speciesName) {
  const spriteId = speciesName.toLowerCase().replace(/[^a-z0-9-]/g, '');
  return 'https://play.' + 'pokemonshowdown.com' + '/sprites/gen5/' + spriteId + '.png';
}

function loadSlotToEditor(idx) {
  activeSlot = idx;
  const p = team[idx];
  document.getElementById('speciesInput').value = p.species;
  document.getElementById('nicknameInput').value = p.nickname;
  document.getElementById('type1Select').value = p.type1;
  document.getElementById('type2Select').value = p.type2;
  document.getElementById('levelInput').value = p.level;
  document.getElementById('teraSelect').value = p.tera;
  document.getElementById('natureSelect').value = p.nature || 'Hardy';
  document.getElementById('abilityInput').value = p.ability;
  document.getElementById('itemInput').value = p.item;
  document.getElementById('move1').value = p.moves[0] || '';
  document.getElementById('move2').value = p.moves[1] || '';
  document.getElementById('move3').value = p.moves[2] || '';
  document.getElementById('move4').value = p.moves[3] || '';

  document.getElementById('pokeSprite').src = getSpriteUrl(p.species);
  renderStats();
  renderTeamBar();
}

function saveCurrentSlot() {
  const p = team[activeSlot];
  p.species = document.getElementById('speciesInput').value.trim() || 'Pikachu';
  p.nickname = document.getElementById('nicknameInput').value.trim();
  p.type1 = document.getElementById('type1Select').value;
  p.type2 = document.getElementById('type2Select').value;
  p.level = parseInt(document.getElementById('levelInput').value, 10) || 100;
  p.tera = document.getElementById('teraSelect').value;
  p.nature = document.getElementById('natureSelect').value;
  p.ability = document.getElementById('abilityInput').value.trim();
  p.item = document.getElementById('itemInput').value.trim();
  p.moves = [
    document.getElementById('move1').value.trim(),
    document.getElementById('move2').value.trim(),
    document.getElementById('move3').value.trim(),
    document.getElementById('move4').value.trim()
  ].filter(Boolean);

  document.getElementById('pokeSprite').src = getSpriteUrl(p.species);
  persist();
  renderTeamBar();
}

function renderTeamBar() {
  const bar = document.getElementById('teamBar');
  bar.innerHTML = '';
  team.forEach((p, idx) => {
    const card = document.createElement('div');
    card.className = 'slot-card' + (idx === activeSlot ? ' active' : '');
    card.onclick = () => loadSlotToEditor(idx);

    const img = document.createElement('img');
    img.src = getSpriteUrl(p.species);
    img.onerror = () => { img.src = 'https://pokemonshowdown.com'; };

    const nameDiv = document.createElement('div');
    nameDiv.className = 'slot-name';
    nameDiv.textContent = p.nickname || p.species;

    const typesDiv = document.createElement('div');
    typesDiv.className = 'slot-types';
    typesDiv.textContent = p.type2 ? (p.type1 + ' / ' + p.type2) : p.type1;

    card.append(img, nameDiv, typesDiv);
    bar.appendChild(card);
  });
}

function resetSlot() {
  team[activeSlot] = defaultSlot('Pikachu', 'Electric', '', { hp: 35, atk: 55, def: 40, spa: 50, spd: 50, spe: 90 }, 'Static', 'Light Ball', ['Thunderbolt', 'Volt Tackle', 'Iron Tail', 'Quick Attack']);
  loadSlotToEditor(activeSlot);
  persist();
}

function persist() {
  localStorage.setItem('customFusionTeamV2', JSON.stringify(team));
}

function copyShowdownTeam() {
  const TYPE_SHORT = {
    Normal: 'No', Fire: 'Fi', Water: 'Wa', Electric: 'El', Grass: 'Gr', Ice: 'Ic',
    Fighting: 'Fg', Poison: 'Po', Ground: 'Gd', Flying: 'Fl', Psychic: 'Ps', Bug: 'Bu',
    Rock: 'Ro', Ghost: 'Gh', Dragon: 'Dr', Dark: 'Da', Steel: 'St', Fairy: 'Fa'
  };
  const toHex = n => Math.max(1, Math.min(255, n)).toString(16).padStart(2, '0');
  const lines = team.map(p => {
    const tCode = (TYPE_SHORT[p.type1] || 'No') + (p.type2 ? (TYPE_SHORT[p.type2] || 'xx') : 'xx');
    const hexStats = [p.stats.hp, p.stats.atk, p.stats.def, p.stats.spa, p.stats.spd, p.stats.spe].map(toHex).join('');
    const header = 'z' + tCode + hexStats + ' (' + p.species + ')' + (p.item ? ' @ ' + p.item : '');
    const out = [header];
    if (p.ability) out.push('Ability: ' + p.ability);
    if (p.level !== 100) out.push('Level: ' + p.level);
    if (p.tera) out.push('Tera Type: ' + p.tera);
    const evs = p.evs || { hp: 84, atk: 84, def: 84, spa: 84, spd: 84, spe: 84 };
    out.push('EVs: ' + evs.hp + ' HP / ' + evs.atk + ' Atk / ' + evs.def + ' Def / ' + evs.spa + ' SpA / ' + evs.spd + ' SpD / ' + evs.spe + ' Spe');
    if (p.nature && p.nature !== 'Hardy') out.push(p.nature + ' Nature');
    p.moves.forEach(m => out.push('- ' + m));
    return out.join('\n');
  }).join('\n\n');

  navigator.clipboard.writeText(lines).then(() => {
    const toast = document.getElementById('toast');
    toast.style.display = 'block';
    setTimeout(() => { toast.style.display = 'none'; }, 3000);
  });
}
init();

// --- ROLETA THEN WE FIGHT (SORTEIO SEPARADO + FILTROS + SHINY + DESCRICAO ABILITY) ---
function ensureDexLoaded() {
  const sourceDex = (pokedexData && Object.keys(pokedexData).length > 0) ? pokedexData : (window.BattlePokedex || {});
  const sourceAbil = window.BattleAbilities || {};

  if (!Object.keys(sourceDex).length) {
    alert('Aguarde 2 segundos para carregar a Pokédex e clique novamente!');
    return null;
  }

  if (!pokedexData || Object.keys(pokedexData).length === 0) {
    pokedexData = sourceDex;
    if (typeof fillDatalist === 'function') {
      fillDatalist('speciesList', Object.values(sourceDex).filter(p => p.num > 0).map(p => p.name));
      if (Object.keys(sourceAbil).length) {
        fillDatalist('abilitiesList', Object.values(sourceAbil).map(a => a.name));
      }
    }
  }
  return { sourceDex, sourceAbil };
}

function rollDraftPokemon() {
  const data = ensureDexLoaded();
  if (!data) return;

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
  const shinyOdds = parseInt(document.getElementById('fltShinyOdds')?.value, 10) || 0;

  const legendTags = ['Restricted Legendary', 'Sub-Legendary', 'Mythical', 'Ultra Beast', 'Paradox'];

  const validPokes = Object.values(data.sourceDex).filter(p => {
    if (!p || !p.name || typeof p.num !== 'number' || p.num <= 0 || !p.baseStats) return false;
    if (p.forme && ['Cosplay', 'Starter', 'Totem', 'Gmax'].some(tag => p.forme.includes(tag))) return false;

    const isMega = Boolean(
      (p.forme && (p.forme === 'Mega' || p.forme === 'Mega-X' || p.forme === 'Mega-Y' || p.forme.startsWith('Mega'))) ||
      (p.name && (p.name.includes('-Mega') || p.name.includes(' Mega')))
    );

    const baseEntry = p.baseSpecies ? data.sourceDex[p.baseSpecies.toLowerCase().replace(/[^a-z0-9]/g, '')] : null;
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

  if (!validPokes.length) {
    alert('Nenhum Pokémon encontrado com essa combinação de filtros! Tente afrouxar algum valor.');
    return;
  }

  const pickedPokes = pickRandomUnique(validPokes, 3);
  const pokeListEl = document.getElementById('draftPokeList');

  pokeListEl.innerHTML = pickedPokes.map(p => {
    const isShiny = shinyOdds >= 1 && Math.floor(Math.random() * shinyOdds) === 0;
    const bst = (p.baseStats.hp || 0) + (p.baseStats.atk || 0) + (p.baseStats.def || 0) +
                (p.baseStats.spa || 0) + (p.baseStats.spd || 0) + (p.baseStats.spe || 0);
    const statBadge = statKey ? ` • ${statKey.toUpperCase()}: ${p.baseStats[statKey]}` : '';

    let spriteUrl = getSpriteUrl(p.name);
    if (isShiny) {
      spriteUrl = spriteUrl.replace('/ani/', '/ani-shiny/').replace('/dex/', '/dex-shiny/');
    }

    const borderStyle = isShiny ? 'border:1px solid #facc15; box-shadow:0 0 8px rgba(250,204,21,0.35);' : 'border:1px solid #475569;';
    const shinyBadge = isShiny ? ' ✨ <span style="color:#facc15; font-size:0.75rem;">(SHINY!)</span>' : '';

    return `
      <button type="button" onclick="applyDraftPokemon('${p.name.replace(/'/g, "\\'")}', ${isShiny})"
        style="display:flex; align-items:center; gap:10px; background:#1e293b; color:#f8fafc; ${borderStyle} border-radius:6px; padding:6px 10px; cursor:pointer; text-align:left;">
        <img src="${spriteUrl}" style="width:44px; height:34px; object-fit:contain;" onerror="this.src='${getSpriteUrl(p.name)}'" />
        <div>
          <div style="font-weight:700; font-size:0.9rem;">${p.name}${shinyBadge}</div>
          <div style="font-size:0.75rem; color:#94a3b8;">${p.types.join(' / ')} • BST: ${bst}${statBadge}</div>
        </div>
      </button>
    `;
  }).join('');

  document.getElementById('draftResults').style.display = 'grid';
  document.getElementById('draftPokeBox').style.display = 'block';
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
    if (typeof fillDatalist === 'function') {
      fillDatalist('speciesList', Object.values(sourceDex).filter(p => p.num > 0).map(p => p.name));
      if (Object.keys(sourceAbil).length) {
        fillDatalist('abilitiesList', Object.values(sourceAbil).map(a => a.name));
      }
    }
  }
  return { sourceDex, sourceAbil };
}

function rollDraftAbilities() {
  const data = ensureDexLoaded();
  if (!data) return;

  let validAbilities = Object.values(data.sourceAbil)
    .filter(a => a && a.name && a.name !== 'No Ability' && (a.num === undefined || a.num > 0))
    .map(a => ({ name: a.name, desc: a.shortDesc || a.desc || '' }));

  if (!validAbilities.length) {
    const abSet = new Set();
    Object.values(data.sourceDex).forEach(p => {
      if (p.abilities) Object.values(p.abilities).forEach(ab => { if (ab && ab !== 'No Ability') abSet.add(ab); });
    });
    validAbilities = Array.from(abSet).map(name => ({ name, desc: '' }));
  }

  const pickedAbilities = pickRandomUnique(validAbilities, 3);
  const abListEl = document.getElementById('draftAbilityList');

  abListEl.innerHTML = pickedAbilities.map(ab => `
    <button type="button" onclick="applyDraftAbility('${ab.name.replace(/'/g, "\\'")}')"
      style="background:#1e293b; color:#f8fafc; border:1px solid #475569; border-radius:6px; padding:9px 12px; cursor:pointer; text-align:left;">
      <div style="font-weight:700; font-size:0.92rem; color:#38bdf8;">⚡ ${ab.name}</div>
      ${ab.desc ? `<div style="font-size:0.76rem; color:#94a3b8; margin-top:3px; line-height:1.35;">${ab.desc}</div>` : ''}
    </button>
  `).join('');

  document.getElementById('draftResults').style.display = 'grid';
  document.getElementById('draftAbilityBox').style.display = 'block';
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
    if (typeof onSpeciesChange === 'function') onSpeciesChange();
  }

  const shinyCheckbox = document.getElementById('shinyInput') || document.getElementById('isShiny');
  if (shinyCheckbox) {
    shinyCheckbox.checked = isShiny;
    shinyCheckbox.dispatchEvent(new Event('change'));
  }
  if (typeof team !== 'undefined' && team[activeSlot]) {
    team[activeSlot].shiny = isShiny;
    if (typeof persist === 'function') persist();
    if (typeof renderTeamBar === 'function') renderTeamBar();
  }
}

function applyDraftAbility(abilityName) {
  const input = document.getElementById('abilityInput');
  if (input) input.value = abilityName;
  if (typeof team !== 'undefined' && team[activeSlot]) {
    team[activeSlot].ability = abilityName;
    if (typeof persist === 'function') persist();
    if (typeof renderTeamBar === 'function') renderTeamBar();
  }
}




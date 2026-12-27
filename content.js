const NPC = 'img[data-tutorial^="giver-"]';
const POPOVER = '.mantine-Popover-dropdown';
const BEST = 'mafia-xp-best';
const SCANNING = 'mafia-xp-scanning';
const missions = new Map();
const stats = {drinks: 0, cash: 0, xp: 0, missions: 0};
const DRINK_LIMIT = 10;
let dailyDrinks = null;
let dailyScanDone = false;

let map = '';
let scanAt = 0;
let scanning = false;
let revision = 0;
let running = false;
let autoRefill = false;
let refillPending = false;
let runId = 0;
let status = 'Ready.';

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const key = npc => npc.dataset.tutorial;
const onPage = () => location.pathname.startsWith('/game/godfather');
const onPolicePage = () => /^\/game\/police\/?$/.test(location.pathname);
const normalize = text => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().replace(/[^a-z0-9]/g, '');

function visible(el, ignoreOpacity = false) {
  if (!el?.isConnected) return false;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 && r.right > 0 && r.bottom > 0 &&
    r.left < innerWidth && r.top < innerHeight &&
    (!el.checkVisibility || el.checkVisibility({checkOpacity: !ignoreOpacity, checkVisibilityCSS: true}));
}

function npcs() {
  return onPage() ? [...document.querySelectorAll(NPC)].filter(el => visible(el)) : [];
}

function popovers(hidden = false) {
  return [...document.querySelectorAll(POPOVER)].filter(p =>
    visible(p, hidden) && p.textContent.includes('Complete mission'));
}

function number(text) {
  return text?.trim() ? Number(text.trim().replace(/,/g, '')) : NaN;
}

function value(root, icon) {
  const img = root.querySelector(`img[src*="/assets/${icon}-"]`);
  for (let el = img?.parentElement; el && el !== root; el = el.parentElement) {
    const values = [...el.querySelectorAll('*')]
      .filter(p => !p.children.length && /^\d[\d,]*(?:\.\d+)?$/.test(p.textContent.trim()));
    if (values.length === 1) return number(values[0].textContent);
    if (values.length > 1) break;
  }
  return NaN;
}

function read(npc, popup) {
  const name = popup.querySelector('p')?.textContent.trim() || '';
  if (popup.getAttribute('aria-labelledby') !== npc.id &&
      normalize(name) !== normalize(key(npc).slice(6))) return false;
  const energy = value(popup, 'energy');
  const xp = value(popup, 'brain');
  if (!Number.isFinite(energy) || energy <= 0 || !Number.isFinite(xp) || xp < 0) return false;
  missions.set(key(npc), {name, energy, xp, ratio: xp / energy});
  return true;
}

function mouse(npc, type) {
  const r = npc.getBoundingClientRect();
  npc.dispatchEvent(new MouseEvent(type, {
    bubbles: type === 'mouseover' || type === 'mouseout',
    view: window,
    clientX: Math.round(r.left + r.width / 2),
    clientY: Math.round(r.top + r.height / 2)
  }));
}

function npcPoint(npc) {
  const r = npc.getBoundingClientRect();
  const size = 64;
  let pixels;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(npc, 0, 0, size, size);
    pixels = ctx.getImageData(0, 0, size, size).data;
  } catch {}

  for (const fy of [0.3, 0.45, 0.2, 0.6, 0.8, 0.1, 0.9]) {
    for (const fx of [0.5, 0.4, 0.6, 0.3, 0.7, 0.15, 0.85]) {
      const x = Math.round(r.left + r.width * fx);
      const y = Math.round(r.top + r.height * fy);
      if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) continue;
      const i = (Math.floor(fy * size) * size + Math.floor(fx * size)) * 4 + 3;
      if (!pixels || pixels[i] >= 200) return {clientX: x, clientY: y};
    }
  }
  return {
    clientX: Math.round((Math.max(0, r.left) + Math.min(innerWidth - 1, r.right)) / 2),
    clientY: Math.round((Math.max(0, r.top) + Math.min(innerHeight - 1, r.bottom)) / 2)
  };
}

async function openNpc(npc, id) {
  const point = npcPoint(npc);
  function send(type, buttons = 0) {
    const pointer = type.startsWith('pointer');
    const enter = type.endsWith('enter');
    const options = {
      ...point, bubbles: !enter, cancelable: !enter, composed: !enter,
      view: window, button: pointer && /(?:over|enter|move)$/.test(type) ? -1 : 0,
      buttons, detail: /^(?:click|mousedown|mouseup)$/.test(type) ? 1 : 0
    };
    npc.dispatchEvent(pointer ? new PointerEvent(type, {
      ...options, pointerId: 1, pointerType: 'mouse', isPrimary: true,
      pressure: buttons ? 0.5 : 0
    }) : new MouseEvent(type, options));
  }

  for (const type of ['pointerover', 'pointerenter', 'mouseover', 'mouseenter', 'pointermove', 'mousemove']) send(type);
  await wait(180);
  active(id);
  await closeFamilyWar(id);
  active(id);
  if (!npc.isConnected || !mapReady()) throw new Error('NPC is no longer available.');
  send('pointerdown', 1);
  send('mousedown', 1);
  send('pointerup');
  send('mouseup');
  if (npc.isConnected && mapReady()) send('click');
}

function reset(delay) {
  revision++;
  missions.clear();
  scanAt = Date.now() + delay;
  document.querySelectorAll(`.${BEST}`).forEach(el => el.classList.remove(BEST));
}

function energyAvailable() {
  return number(document.body.innerText.match(/\bEnergy\s*:\s*([\d,]+(?:\.\d+)?)/i)?.[1]);
}

function bestNpc(list, available) {
  if (!list.length || !list.every(npc => missions.has(key(npc)))) return null;
  return list.filter(npc => missions.get(key(npc)).energy <= available)
    .sort((a, b) => missions.get(key(b)).ratio - missions.get(key(a)).ratio)[0] || null;
}

function highlight(list) {
  const available = energyAvailable();
  const best = bestNpc(list, Number.isFinite(available) ? available : Infinity);
  list.forEach(npc => npc.classList.toggle(BEST, npc === best));
}

async function scan(list, token) {
  scanning = true;
  document.documentElement.classList.add(SCANNING);
  try {
    for (const npc of list) {
      if (token !== revision || !npc.isConnected || !onPage()) break;
      mouse(npc, 'mouseover');
      try {
        const start = performance.now();
        let fallback = false;
        while (token === revision && npc.isConnected && onPage() && performance.now() - start < 1500) {
          if (popovers(true).some(popup => read(npc, popup))) break;
          if (!fallback && performance.now() - start >= 250) {
            mouse(npc, 'mouseenter');
            fallback = true;
          }
          await wait(25);
        }
      } finally {
        if (!(token !== revision && npc.matches(':hover'))) {
          mouse(npc, 'mouseout');
          mouse(npc, 'mouseleave');
        }
      }
      if (token !== revision) break;
      if (npc !== list.at(-1)) await wait(60);
    }
    if (token === revision) highlight(npcs());
    if (token === revision && !running && !dailyScanDone && mapReady() && !document.hidden) {
      dailyScanDone = true;
      try {
        await findRefillNpc(() => {
          if (running || token !== revision || !mapReady()) throw new Error('Scan interrupted.');
        });
      } catch {}
    }
  } finally {
    const end = performance.now() + 400;
    while (token === revision && popovers(true).length && performance.now() < end) await wait(25);
    document.documentElement.classList.remove(SCANNING);
    scanning = false;
  }
}

function buttons(label, root = document) {
  return [...root.querySelectorAll('button,[role="button"],input[type="button"],input[type="submit"],.clickable')]
    .filter(el => visible(el) && (el.innerText || el.value || '').trim().replace(/\s+/g, ' ').toLowerCase() === label.toLowerCase());
}

function button(label) {
  const matches = buttons(label);
  return matches.length === 1 ? matches[0] : null;
}

function enabled(el) {
  return visible(el) && !el.disabled && !el.matches(':disabled,[disabled],[aria-disabled="true"],[data-disabled]:not([data-disabled="false"])') &&
    getComputedStyle(el).pointerEvents !== 'none';
}

function modal() {
  return [...document.querySelectorAll('.mantine-Modal-content,[role="dialog"]:not(.mantine-Popover-dropdown)')].some(el => visible(el));
}

function mapReady() {
  return npcs().length > 0 && !modal() && !['Start', 'Cancel', 'Okay', 'Skip', 'Complete Now'].some(label => buttons(label).length) && !drinkButtons().length && !drinkPanel() && !missionIntroMarker();
}

function missionDetails(start) {
  for (let el = start.parentElement; el && el !== document.body; el = el.parentElement) {
    if (!el.querySelector('img[src*="/assets/energy-"]') || !el.querySelector('img[src*="/assets/brain-"]')) continue;
    const times = [...new Set([...el.querySelectorAll('*')]
      .filter(p => !p.children.length && visible(p) && /^\d{1,3}:\d{2}(?::\d{2})?$/.test(p.textContent.trim()))
      .map(p => p.textContent.trim()))];
    if (times.length !== 1) continue;
    const parts = times[0].split(':').map(Number);
    if (parts.slice(1).some(n => n >= 60)) continue;
    return {time: times[0], seconds: parts.reduce((sum, n) => sum * 60 + n, 0), energy: value(el, 'energy'), xp: value(el, 'brain')};
  }
  return null;
}

function active(id) {
  if (!running || id !== runId) throw new Error('Stopped.');
}

async function until(id, check, timeout, message) {
  let end = Date.now() + timeout;
  while (Date.now() <= end) {
    active(id);
    const before = Date.now();
    if (await closeFamilyWar(id)) end += Date.now() - before;
    active(id);
    const result = check();
    if (result) return result;
    await wait(200);
  }
  throw new Error(typeof message === 'function' ? message() : message);
}

function stop(message) {
  running = false;
  runId++;
  status = message;
  reset(150);
}

function frontButton(label, root = document) {
  const matches = buttons(label, root).filter(el => {
    if (!enabled(el)) return false;
    const r = el.getBoundingClientRect();
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return hit && (hit === el || el.contains(hit));
  });
  // If nested interactive elements share the same label, use the inner one.
  const inner = matches.filter(el => !matches.some(other => other !== el && el.contains(other)));
  return inner.length === 1 ? inner[0] : null;
}

function familyWarPanel() {
  const selector = 'h1,h2,h3,h4,p,span,div,header,[role="heading"]';
  const isTitle = el => /^family war$/i.test(el.textContent.trim()) && visible(el);
  const dialogs = [...document.querySelectorAll('.mantine-Modal-content,[role="dialog"]:not(.mantine-Popover-dropdown)')]
    .filter(el => visible(el) && [...el.querySelectorAll(selector)].some(isTitle));
  if (dialogs.length) return dialogs.find(el => !dialogs.some(other => other !== el && el.contains(other))) || null;

  for (const title of [...document.querySelectorAll(selector)].filter(isTitle)) {
    for (let el = title; el && el !== document.body; el = el.parentElement) {
      if (el.querySelector(NPC)) break;
      if (visible(el) && buttons('View', el).length && buttons('Okay', el).length) return el;
    }
  }
  return null;
}

async function closeFamilyWar(id) {
  active(id);
  let panel = familyWarPanel();
  if (!panel) return false;
  const previous = status;
  status = 'Closing Family war notification...';
  const deadline = Date.now() + 5000;
  const clicked = new Set();
  while (Date.now() <= deadline) {
    active(id);
    panel = familyWarPanel();
    if (!panel) {
      status = previous;
      return true;
    }
    const okay = frontButton('Okay', panel);
    if (okay && !clicked.has(panel) && !clicked.has(okay)) {
      clicked.add(panel);
      clicked.add(okay);
      okay.click();
    }
    await wait(200);
  }
  throw new Error('Could not close the Family war notification.');
}

function policeWarning() {
  if (!onPolicePage()) return null;
  const titles = [...document.querySelectorAll('h1,h2,h3,h4,p,span,div,header,[role="heading"]')]
    .filter(el => visible(el) && /^watch out\s*!\s*police\s*!$/i.test(textOf(el)));
  for (const title of titles) {
    for (let panel = title; panel && panel !== document.body; panel = panel.parentElement) {
      if (buttons('Attack', panel).length && buttons('Escape', panel).length) return panel;
    }
  }
  return null;
}

async function escapePolice(id) {
  active(id);
  if (!policeWarning()) return false;
  const previous = status;
  status = 'Police encounter: escaping...';
  const deadline = Date.now() + 10000;
  let clicked = false;
  while (Date.now() <= deadline) {
    active(id);
    await closeFamilyWar(id);
    active(id);
    const panel = policeWarning();
    if (!panel) {
      status = previous;
      return clicked;
    }
    const escape = !clicked && frontButton('Escape', panel);
    if (escape) {
      clicked = true;
      escape.click();
    }
    await wait(200);
  }
  throw new Error('Could not escape the police encounter.');
}

async function waitForMission(id, finish) {
  let escaped = false;
  while (Date.now() < finish) {
    active(id);
    await closeFamilyWar(id);
    if (await escapePolice(id)) escaped = true;
    await wait(Math.max(0, Math.min(250, finish - Date.now())));
  }
  active(id);
  await closeFamilyWar(id);
  return escaped;
}

function levelUpPanel() {
  // The Level Up heading may be an image; the reward text is the marker.
  const reward = /your reward\s*:/i;
  const markers = [...document.querySelectorAll('p,span,div,h1,h2,h3')]
    .filter(el => visible(el) && reward.test(el.textContent) &&
      ![...el.children].some(child => reward.test(child.textContent)));
  for (const marker of markers) {
    for (let el = marker; el && el !== document.body; el = el.parentElement) {
      if (/attribute points/i.test(el.textContent) && buttons('Okay', el).length) return el;
    }
  }
  return null;
}

function levelUpOkay() {
  const panel = levelUpPanel();
  return panel ? frontButton('Okay', panel) : null;
}

function resultReward(okay) {
  function amount(panel, icon) {
    const imgs = [...panel.querySelectorAll(`img[src*="/assets/${icon}-"]`)].filter(el => visible(el));
    if (imgs.length !== 1) return NaN;
    for (let row = imgs[0].parentElement; row && row !== panel; row = row.parentElement) {
      const text = textOf(row);
      if (/^(?:\d+|\d{1,3}(?:[,.]\d{3})+)$/.test(text)) {
        return Number(text.replace(/[,.]/g, ''));
      }
    }
    return NaN;
  }
  for (let panel = okay.parentElement; panel && panel !== document.body; panel = panel.parentElement) {
    if (panel.querySelector(NPC) || /\bEnergy\s*:/i.test(textOf(panel))) break;
    const cash = amount(panel, 'cash');
    const xp = amount(panel, 'brain');
    if (Number.isSafeInteger(cash) && Number.isSafeInteger(xp)) return {cash, xp};
  }
  return null;
}

function resultButtons(label, root = document, allowPlain = false) {
  const known = [...root.querySelectorAll(interactives)].filter(el =>
    visible(el) && (textOf(el) || el.value || '').trim().toLowerCase() === label.toLowerCase());
  const extra = [...root.querySelectorAll('a,[tabindex],[aria-label],img[alt],div,span,p')].filter(el =>
    visible(el) && [textOf(el), el.getAttribute('aria-label'), el.getAttribute('alt')]
      .some(text => text?.trim().toLowerCase() === label.toLowerCase()) &&
    (allowPlain || el.matches('a[href],[tabindex]') || getComputedStyle(el).cursor === 'pointer') &&
    !known.some(other => other.contains(el)));
  return [...known, ...extra];
}

function frontResultButton(label, root = document, allowPlain = false) {
  const matches = resultButtons(label, root, allowPlain).filter(el => {
    if (!enabled(el) || el.closest('[disabled],[aria-disabled="true"],[data-disabled]:not([data-disabled="false"])')) return false;
    const r = el.getBoundingClientRect();
    return [0.5, 0.25, 0.75].some(x => {
      const hit = document.elementFromPoint(r.left + r.width * x, r.top + r.height / 2);
      return hit && el.contains(hit);
    });
  });
  const inner = matches.filter(el => !matches.some(other => other !== el && el.contains(other)));
  return inner.length === 1 ? inner[0] : null;
}

function missionIntroMarker() {
  const text = /you have almost completed your mission|final showdown/i;
  if (!text.test(textOf(document.body))) return null;
  return [...document.querySelectorAll('p,span,div,h1,h2,h3,section,article')].find(el =>
    visible(el) && text.test(textOf(el)) &&
    ![...el.children].some(child => visible(child) && text.test(textOf(child)))) || null;
}

function missionIntroPanel(marker) {
  for (let panel = marker; panel && panel !== document.body; panel = panel.parentElement) {
    if (panel.querySelector(NPC) || /\bEnergy\s*:/i.test(textOf(panel))) break;
    if (resultButtons('Okay', panel, true).length) return panel;
  }
  return null;
}

async function finishMission(id, track = false, escaped = false) {
  let reward = null;
  const clicked = new Map();
  let deadline = Date.now() + 30000;
  let readySince = 0;
  let count = 0;
  let acted = escaped;
  let introClicked = false;
  let book = null;
  let reason = 'Mission result screen did not appear.';
  status = 'Waiting for mission result...';

  while (Date.now() <= deadline) {
    active(id);
    if (await closeFamilyWar(id)) {
      readySince = 0;
      deadline = Date.now() + 30000;
      continue;
    }
    if (await escapePolice(id)) {
      if (++count > 15) throw new Error('Too many result screens. Automation stopped.');
      acted = true;
      readySince = 0;
      deadline = Date.now() + 30000;
      continue;
    }
    for (const el of clicked.keys()) {
      if (!visible(el)) clicked.delete(el);
    }

    const level = levelUpPanel();
    const intro = missionIntroMarker();
    let el = null;
    let action = '';
    if (level) {
      el = frontResultButton('Okay', level);
      action = 'level';
    }
    if (!el && intro) {
      const panel = missionIntroPanel(intro);
      if (panel) book = panel;
      el = panel ? frontResultButton('Okay', panel, true) : null;
      action = 'intro';
    }
    if (!el && !level && (!intro || introClicked)) {
      const scoped = !intro && visible(book) ? book : null;
      const find = label => frontResultButton(label) || (scoped && frontResultButton(label, scoped, true));
      const okay = find('Okay');
      const skip = !okay && find('Skip');
      if (okay || skip) {
        el = okay || skip;
        action = okay ? 'okay' : 'skip';
      }
    }

    const currentReward = el && action === 'okay' && !onPolicePage() ? resultReward(el) : null;
    if (currentReward) action = 'reward';

    reason = intro && action === 'intro'
      ? (introClicked ? 'Mission intro: Okay clicked, but the battle did not open.' : 'Mission intro: Okay button not found or not clickable.')
      : el && clicked.get(el) === action ? `Mission ${action}: screen did not change after clicking.`
      : introClicked && !acted ? 'Mission intro confirmed, but the battle or result screen did not appear.'
      : acted ? 'Could not return to the map after the mission result.' : 'Mission result: Okay or Skip button not found or not clickable.';

    if (el && clicked.get(el) !== action) {
      if (++count > 15) throw new Error('Too many result screens. Automation stopped.');
      active(id);
      clicked.set(el, action);
      if (action === 'intro') introClicked = true;
      else acted = true;
      readySince = 0;
      status = action === 'level' ? 'Level Up: closing reward screen...' :
        action === 'intro' ? 'Mission ready: confirming Okay to start the battle...' :
        action === 'skip' ? 'Skipping battle...' : 'Confirming mission result...';
      if (track && !reward && currentReward) reward = currentReward;
      el.click();
      deadline = Date.now() + 30000;
      await wait(500);
      continue;
    }

    if (acted && !level && !intro && !el && mapReady() && !resultButtons('Okay').length && !resultButtons('Skip').length) {
      readySince ||= Date.now();
      if (Date.now() - readySince >= 2000) return reward;
    } else readySince = 0;

    await wait(200);
  }
  throw new Error(reason);
}

const REFILL = /^refill energy$/i;

const textOf = el => (el?.innerText || el?.textContent || '').trim().replace(/\s+/g, ' ');
const amountPattern = /^\+?\s*\d[\d,]*(?:\.\d+)?$/;
const interactives = 'button,[role="button"],input[type="button"],input[type="submit"],.clickable,.mantine-Button-root';

function drinkKind(el) {
  const labels = [textOf(el), el.getAttribute('aria-label') || '', el.value || '',
    ...[...el.querySelectorAll('span,p,div')].filter(child => visible(child)).map(textOf)];
  const kinds = new Set();
  for (const label of labels) {
    const match = label.trim().match(/^(?:[\d,.]+\s*(?:gold)?\s*)?(free\s+drink|drinks)(?:\s*[\d,.]+\s*(?:gold)?)?$/i);
    if (match) kinds.add(/^free/i.test(match[1]) ? 'free' : 'paid');
  }
  return kinds.size === 1 ? [...kinds][0] : null;
}

function drinkButtons(root = document) {
  return [...root.querySelectorAll(interactives)].filter(el => visible(el) && drinkKind(el));
}

function frontDrinkButton(panel) {
  const candidates = drinkButtons(panel);
  const kind = candidates.some(el => drinkKind(el) === 'free') ? 'free' : 'paid';
  const matches = candidates.filter(el => drinkKind(el) === kind).filter(el => {
    if (!enabled(el) || el.closest('[disabled],[aria-disabled="true"],[data-disabled]:not([data-disabled="false"])')) return false;
    const r = el.getBoundingClientRect();
    return [0.5, 0.75, 0.25].some(x => {
      const hit = document.elementFromPoint(r.left + r.width * x, r.top + r.height / 2);
      return hit && (hit === el || el.contains(hit));
    });
  });
  const inner = matches.filter(el => !matches.some(other => other !== el && el.contains(other)));
  return inner.length === 1 ? inner[0] : null;
}

function drinkPrice(buy) {
  // Mantine renders the price in a portal outside the Drinks panel.
  const controls = (buy.getAttribute('aria-controls') || '').split(/\s+/).filter(Boolean);
  const popovers = [...document.querySelectorAll(POPOVER)].filter(pop => {
    if (!visible(pop)) return false;
    const label = pop.getAttribute('aria-labelledby');
    return controls.length
      ? controls.includes(pop.id) && (!label || label === buy.id)
      : Boolean(buy.id && label === buy.id);
  });
  if (popovers.length !== 1) return NaN;

  const icons = [...popovers[0].querySelectorAll('img[alt="Gold"]')].filter(el => visible(el));
  if (icons.length !== 1) return NaN;
  const labels = [...icons[0].parentElement.querySelectorAll('.mantine-Text-root')].filter(el => visible(el));
  if (labels.length !== 1) return NaN;
  const text = textOf(labels[0]);
  return /^\d+$/.test(text) ? Number(text) : NaN;
}

function drinkEnergy(panel) {
  const amounts = new Set();
  for (const icon of panel.querySelectorAll('img[src*="energy" i],img[alt*="energy" i],svg[aria-label*="energy" i]')) {
    if (!visible(icon)) continue;
    for (let row = icon.parentElement; row && panel.contains(row); row = row.parentElement) {
      const text = textOf(row);
      if (!text) continue;
      if (amountPattern.test(text)) amounts.add(number(text.replace(/^\+\s*/, '')));
      break;
    }
  }
  if (amounts.size === 1) return [...amounts][0];
  if (amounts.size > 1) return NaN;
  // A drink reward row may use unnamed inline icons: energy + plus sign.
  for (const row of panel.querySelectorAll('div,p,span')) {
    const text = textOf(row);
    if (!visible(row) || !amountPattern.test(text)) continue;
    const icons = [...row.querySelectorAll('img,svg')].filter(el => visible(el));
    if (icons.length >= 2 || (icons.length && text.startsWith('+'))) {
      amounts.add(number(text.replace(/^\+\s*/, '')));
    }
  }
  return amounts.size === 1 ? [...amounts][0] : NaN;
}

function refillEnabled(id) {
  active(id);
  if (!autoRefill) throw new Error('Auto refill is off.');
}

function refillPopovers() {
  return [...document.querySelectorAll(POPOVER)].filter(el => visible(el, true) &&
    [...el.querySelectorAll('p,span,div')].some(p => !p.children.length && REFILL.test(p.textContent.trim())));
}

async function findRefillNpc(check) {
  const parents = new Set(npcs().map(npc => npc.parentElement));
  const priority = npc => /cookie|refill|bartend|barman|drink/i.test(`${npc.dataset.tutorial || ''} ${npc.getAttribute('src') || ''}`) ? 2 : parents.has(npc.parentElement) ? 1 : 0;
  const candidates = [...document.querySelectorAll('img.clickable,img[aria-haspopup="dialog"],img[data-tutorial],img[src*="/assets/cookie-" i]')]
    .filter(npc => !npc.matches(NPC) && visible(npc) && (priority(npc) || npc.getBoundingClientRect().height >= 60))
    .sort((a, b) => priority(b) - priority(a));
  document.documentElement.classList.add(SCANNING);
  try {
    for (const npc of candidates) {
      check();
      if (!mapReady() || !visible(npc)) continue;
      const before = new Set(refillPopovers());
      mouse(npc, 'mouseover');
      let found = false;
      try {
        const start = performance.now();
        let fallback = false;
        while (performance.now() - start < 1000) {
          check();
          const popup = refillPopovers().find(popup => {
            const owner = popup.getAttribute('aria-labelledby');
            return owner ? owner === npc.id || document.getElementById(owner)?.contains(npc) : !before.has(popup);
          });
          if (popup) {
            rememberDrinks(tooltipDrinksCount(popup));
            found = true;
            break;
          }
          if (!fallback && performance.now() - start >= 250) {
            mouse(npc, 'mouseenter');
            fallback = true;
          }
          await wait(25);
        }
      } finally {
        mouse(npc, 'mouseout');
        mouse(npc, 'mouseleave');
      }
      if (found) return npc;
      await wait(60);
    }
    return null;
  } finally {
    document.documentElement.classList.remove(SCANNING);
  }
}

function validDrinks(match) {
  if (!match) return null;
  const used = Number(match[1]), limit = Number(match[2]);
  return Number.isSafeInteger(used) && Number.isSafeInteger(limit) &&
    limit > 0 && used >= 0 && used <= limit ? {used, limit} : null;
}

function drinksCount(panel) {
  return validDrinks(textOf(panel).match(/Drinks\s+today\s*:\s*(\d+)\s*\/\s*(\d+)/i));
}

function tooltipDrinksCount(popup) {
  const counts = [...textOf(popup).matchAll(/\b(\d+)\s*\/\s*(\d+)\b/g)];
  return counts.length === 1 ? validDrinks(counts[0]) : null;
}

function rememberDrinks(count) {
  if (count) dailyDrinks = count.used;
}

function dailyLimitReached() {
  return dailyDrinks !== null && dailyDrinks >= DRINK_LIMIT;
}

function syncDailyDrinks() {
  const panel = drinkPanel();
  if (panel) rememberDrinks(drinksCount(panel));
  else {
    const popups = refillPopovers();
    if (popups.length === 1) rememberDrinks(tooltipDrinksCount(popups[0]));
  }
}

function drinkPanel() {
  const panels = new Set();
  for (const close of buttons('Close')) {
    let candidate = null;
    for (let el = close.parentElement; el && el !== document.body; el = el.parentElement) {
      if (!visible(el) || !drinksCount(el)) continue;
      if (/what can i do for you\?|needs a drink/i.test(textOf(el))) {
        candidate = el;
        break;
      }
      if (drinkButtons(el).length && !candidate && Number.isFinite(drinkEnergy(el))) candidate = el;
    }
    if (candidate) panels.add(candidate);
  }
  const inner = [...panels].filter(el => ![...panels].some(other => other !== el && el.contains(other)));
  return inner.length === 1 ? inner[0] : null;
}

function drinkOffer(panel) {
  if (!panel) return {error: 'Drinks panel not found.'};
  const count = drinksCount(panel);
  if (!count || count.limit <= 0) return {error: 'Could not read the daily drinks limit.'};
  rememberDrinks(count);
  if (count.used >= Math.min(count.limit, DRINK_LIMIT)) return {error: 'Daily drinks limit reached.'};
  if (!drinkButtons(panel).length) return {error: 'Drinks button not found.'};
  const buy = frontDrinkButton(panel);
  if (!buy) return {error: 'Drinks button is disabled or not accessible.'};
  const kind = drinkKind(buy);
  const price = drinkPrice(buy);
  if (price !== (kind === 'free' ? 0 : 125)) return {error: Number.isFinite(price) ? `Unexpected drink price: ${price} Gold.` : 'Could not read the Drinks price.'};
  const energy = drinkEnergy(panel);
  if (energy !== 20) return {error: Number.isFinite(energy) ? `Unexpected refill amount: ${energy} energy.` : 'Could not read the refill amount.'};
  if ([...panel.querySelectorAll('input[type="number"],input[type="range"],select')].some(el => visible(el) && Number(el.value) !== 1)) return {error: 'Drink quantity is not one.'};
  return {buy, kind, price, ...count};
}

async function closeDrinkPanel(id) {
  const panel = drinkPanel();
  if (panel) {
    const close = await until(id, () => frontButton('Close', drinkPanel() || panel), 3000, 'Close button not found. Close the Drinks panel manually.');
    active(id);
    close.click();
  }
  await until(id, mapReady, 5000, 'Return to The Godfather map.');
}

async function refillEnergy(id) {
  refillEnabled(id);
  status = 'Finding the energy NPC...';
  const npc = await findRefillNpc(() => refillEnabled(id));
  if (dailyLimitReached()) throw new Error('Daily drinks limit reached (10/10).');
  refillEnabled(id);
  if (!npc) throw new Error('Refill Energy NPC not found.');
  status = 'Opening the energy NPC...';
  try {
    await openNpc(npc, id);
  } finally {
    mouse(npc, 'mouseout');
    mouse(npc, 'mouseleave');
  }
  await until(id, drinkPanel, 8000, 'Drinks panel not found.');
  let reason = 'Could not read the Drinks offer.';
  const offer = await until(id, () => {
    refillEnabled(id);
    const result = drinkOffer(drinkPanel());
    if (result.error) {
      reason = status = result.error;
      if (reason === 'Daily drinks limit reached.') throw new Error(reason);
      return null;
    }
    return result;
  }, 4500, () => reason);
  refillEnabled(id);
  const current = energyAvailable();
  const minimum = Math.min(...[...missions.values()].map(m => m.energy));
  if (!Number.isFinite(current) || !Number.isFinite(minimum)) throw new Error('Could not verify current energy. Refill cancelled.');
  if (current >= minimum) {
    await closeDrinkPanel(id);
    return;
  }
  const latest = drinkOffer(drinkPanel());
  if (latest.error || latest.buy !== offer.buy || latest.kind !== offer.kind || latest.price !== offer.price || latest.used !== offer.used || latest.limit !== offer.limit) throw new Error('Refill offer changed.');
  refillEnabled(id);
  refillPending = true;
  status = latest.kind === 'free' ? 'Taking one free drink...' : 'Buying one drink for 125 Gold...';
  latest.buy.click();
  await until(id, () => {
    const energy = energyAvailable();
    const after = drinksCount(drinkPanel());
    if (after && after.used > offer.used + 1) throw new Error('Unexpected drinks count. No further purchases attempted.');
    return Number.isFinite(energy) && (after ? after.used === offer.used + 1 && energy >= current + 19.99 : energy >= current + 19.99);
  }, 12000, 'Refill not verified. No further purchases attempted.');
  stats.drinks++;
  rememberDrinks({used: offer.used + 1, limit: offer.limit});
  if (dailyLimitReached()) {
    try {
      await closeDrinkPanel(id);
    } finally {
      if (running && id === runId) stop('Daily drinks limit reached (10/10).');
    }
    return;
  }
  await closeDrinkPanel(id);
  status = 'Energy refilled. Calculating missions...';
}

async function autoRun(id) {
  let checkedDaily = false;
  try {
    while (running && id === runId) {
      status = 'Calculating missions...';
      const ready = await until(id, () => !scanning && (levelUpOkay() || policeWarning() || (mapReady() && !popovers().length)), 12000, 'Map is not ready.');
      if (ready !== true) {
        await finishMission(id);
        continue;
      }
      if (autoRefill && !checkedDaily) {
        checkedDaily = true;
        status = 'Checking daily drinks...';
        await findRefillNpc(() => refillEnabled(id));
        active(id);
      }
      if (autoRefill && dailyLimitReached()) throw new Error('Daily drinks limit reached (10/10).');
      const list = npcs();
      reset(0);
      scanAt = 0;
      await scan(list, revision);
      active(id);
      if (await closeFamilyWar(id)) continue;
      if (levelUpPanel() || onPolicePage()) {
        await finishMission(id);
        continue;
      }
      if (!mapReady() || npcs().length !== list.length || list.some(npc => !npc.isConnected || !missions.has(key(npc)))) {
        throw new Error('Could not read all missions.');
      }
      const available = energyAvailable();
      if (!Number.isFinite(available)) throw new Error('Could not read current energy.');
      const npc = bestNpc(list, available);
      if (!npc) {
        if (!autoRefill) throw new Error('Not enough energy.');
        if (refillPending) throw new Error('A refill was already attempted. Complete a mission before refilling again.');
        await refillEnergy(id);
        continue;
      }
      const mission = missions.get(key(npc));
      status = `${mission.name}: opening mission...`;
      let start;
      try {
        await openNpc(npc, id);
        start = await until(id, () => button('Start'), 10000, 'Start button not found.');
      } catch (error) {
        active(id);
        if (error.message === 'Start button not found.' && mapReady()) {
          throw new Error(`${mission.name}: NPC mission panel did not open.`);
        }
        throw error;
      } finally {
        mouse(npc, 'mouseout');
        mouse(npc, 'mouseleave');
      }
      if (!enabled(start)) throw new Error('Start is disabled. Energy may be insufficient.');
      const details = await until(id, () => missionDetails(start), 3000, 'Could not read mission duration.');
      if (!Number.isFinite(details.energy) || !Number.isFinite(details.xp)) throw new Error('Could not verify mission values.');
      if (Math.abs(details.energy - mission.energy) > 0.001 || details.xp !== mission.xp) throw new Error('Mission values changed.');
      const current = energyAvailable();
      if (Number.isFinite(current) && details.energy > current) throw new Error('Not enough energy.');
      active(id);
      await closeFamilyWar(id);
      active(id);
      if (!enabled(start)) throw new Error('Start is disabled.');
      start.click();
      const finish = Date.now() + (details.seconds + 5) * 1000;
      status = `${mission.name}: ${details.time} + 5 seconds remaining.`;
      await until(id, () => !button('Start') && (button('Cancel') || button('Okay') || policeWarning()), 10000, 'Mission did not start.');
      const escaped = await waitForMission(id, finish);

      const reward = await finishMission(id, true, escaped);
      stats.missions++;
      if (reward) {
        stats.cash += reward.cash;
        stats.xp += reward.xp;
      }
      refillPending = false;
    }
  } catch (error) {
    if (running && id === runId) stop(error.message);
  }
}

function tick() {
  if (running) return;
  const list = npcs();
  const current = list.map(key).sort().join('|');
  if (current !== map) {
    map = current;
    dailyScanDone = false;
    reset(150);
  }
  if (!list.length) return;
  if (!scanning) syncDailyDrinks();
  const open = popovers();
  if (!scanning && scanAt && Date.now() >= scanAt && !open.length && mapReady() && !document.hidden) {
    scanAt = 0;
    scan(list, revision).catch(error => console.warn('[Mafia XP]', error));
  }
  if (!scanning && !scanAt) {
    for (const popup of open) list.some(npc => read(npc, popup));
  }
  highlight(list);
}

document.addEventListener('pointerover', event => {
  if (!running && event.isTrusted && scanning && event.target.closest?.(NPC)) reset(150);
}, true);

document.addEventListener('click', event => {
  if (!event.isTrusted) return;
  if (running) stop('Manual input detected. Stopped.');
  else if (onPage() && (event.target.closest?.(NPC) || popovers().length)) reset(1800);
}, true);

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (!['status', 'toggle', 'refillOn', 'refillOff'].includes(message.mafiaXP)) return;
  if (message.mafiaXP === 'refillOn') autoRefill = true;
  if (message.mafiaXP === 'refillOff') autoRefill = false;
  if (message.mafiaXP === 'toggle') {
    if (running) stop('Stopped.');
    else if (mapReady()) {
      running = true;
      const id = ++runId;
      reset(0);
      status = 'Starting...';
      wait(350).then(() => {
        if (running && id === runId) autoRun(id);
      });
    } else status = 'Return to The Godfather map.';
  }
  const canStart = mapReady();
  respond({running, canStart, autoRefill, dailyDrinks, stats: {...stats}, status: running || canStart ? status : status === 'Ready.' ? 'Return to The Godfather map.' : status});
});

setInterval(tick, 200);
tick();

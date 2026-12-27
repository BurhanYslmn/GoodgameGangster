const NPC = 'img[data-tutorial^="giver-"]';
const POPOVER = '.mantine-Popover-dropdown';
const BEST = {xp: 'mafia-xp-best', cash: 'mafia-cash-best', activity: 'mafia-activity-best'};
const BEST_SELECTOR = Object.values(BEST).map(name => `.${name}`).join(',');
const MODES = {xp: 'XP', cash: 'Cash', activity: 'Activity Points'};
let optimization = 'xp';
const SCANNING = 'mafia-xp-scanning';
const missions = new Map();
const stats = {drinks: 0, cash: 0, xp: 0, missions: 0};
const DRINK_LIMIT = 10;
let dailyDrinks = null;
let freeDrinks = null;
let dailyScanDone = false;
let nextDailyCheckAt = 0;
let refreshDrinksRequested = false;
let readingPanel = false;
let idleScanStatus = '';
const PROTOCOL = 13;
let idleMapReady = false;
let idleNpcs = [];

let map = '';
let scanAt = 0;
let scanning = false;
let revision = 0;
let running = false;
let autoRefill = false;
let refillPending = false;
let runId = 0;
let runTask = null;
let closeBackground = null;
let status = 'Ready.';
let clockReady = false;
let backgroundTab = false;
let fallbackFrames = 0;
const waiters = new Set();
const inBackground = () => document.hidden || (clockReady && backgroundTab);

document.addEventListener('mafia-xp-clock-fallback', () => {
  if (!clockReady) return;
  if (++fallbackFrames === 1) console.info('[Mafia XP] Native frames stalled. Background frame clock is active.');
});

function clockEvent(name) {
  document.dispatchEvent(new Event(`mafia-xp-clock-${name}`));
}

function startClock() {
  let acknowledged = false;
  const ack = () => { acknowledged = true; };
  document.addEventListener('mafia-xp-clock-ready', ack, {once: true});
  clockEvent('start');
  document.removeEventListener('mafia-xp-clock-ready', ack);
  if (!acknowledged) throw new Error('Game frame clock missing. Refresh the game after updating the extension.');
  clockReady = true;
  fallbackFrames = 0;
}

function pulseClock(background) {
  backgroundTab = !!background;
  clockEvent('pulse');
  for (const wake of [...waiters]) wake();
}

function stopClock() {
  clockReady = false;
  backgroundTab = false;
  clockEvent('stop');
  for (const wake of [...waiters]) wake(true);
}


// UI timeouts must not expire just because Chrome suspended a hidden tab.
let uiTime = 0;
let lastUiTick = performance.now();
let wasHidden = inBackground();
function uiNow() {
  const now = performance.now();
  const elapsed = Math.max(0, now - lastUiTick);
  uiTime += wasHidden || inBackground() ? Math.min(elapsed, 250) : elapsed;
  lastUiTick = now;
  wasHidden = inBackground();
  return uiTime;
}
document.addEventListener('visibilitychange', uiNow);
document.addEventListener('resume', uiNow);

// Use the extension worker for short delays during an automation run.
// Keep a local timer as a fallback if the worker is unavailable.
function wait(ms) {
  return new Promise(resolve => {
    const end = performance.now() + ms;
    let done = false;
    let requested = false;
    const timer = setTimeout(finish, ms);
    function wake(force = false) {
      if (force || performance.now() >= end) finish();
    }
    waiters.add(wake);
    function finish() {
      if (done) return;
      done = true;
      waiters.delete(wake);
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', request);
      resolve();
    }
    function request() {
      if (done || requested || clockReady || (!running && !document.hidden) || !globalThis.chrome?.runtime?.sendMessage) return;
      requested = true;
      try {
        chrome.runtime.sendMessage({mafiaXPWait: Math.ceil(Math.max(0, end - performance.now()))}, reply => {
          if (!chrome.runtime.lastError && reply?.ok) finish();
        });
      } catch {} // The local timer remains available.
    }
    document.addEventListener('visibilitychange', request);
    request();
  });
}

// React to DOM changes rather than depending only on polling timers.
function waitForChange() {
  return new Promise(resolve => {
    const started = performance.now();
    let done = false;
    let waking = false;
    const observer = new MutationObserver(wake);
    function finish() {
      if (done) return;
      done = true;
      observer.disconnect();
      document.removeEventListener('visibilitychange', wake);
      document.removeEventListener('resume', wake);
      resolve();
    }
    function wake() {
      if (done || waking) return;
      waking = true;
      const remaining = 75 - (performance.now() - started);
      if (remaining <= 0) finish();
      else wait(remaining).then(finish);
    }
    observer.observe(document.documentElement, {subtree: true, childList: true, attributes: true, characterData: true});
    document.addEventListener('visibilitychange', wake);
    document.addEventListener('resume', wake);
    wait(200).then(finish);
  });
}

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
  return [...document.querySelectorAll(POPOVER)].filter(p => visible(p, hidden) &&
    (p.textContent.includes('Complete mission') ||
      (p.querySelector('img[src*="/assets/energy-"]') && p.querySelector('img[src*="/assets/brain-"]'))));
}

function number(text) {
  return text?.trim() ? Number(text.trim().replace(/,/g, '')) : NaN;
}

function iconKind(img) {
  const file = (img.getAttribute('src') || '').split(/[?#]/)[0].split('/').pop() || '';
  const name = file.toLowerCase();
  const labels = [img.getAttribute('alt'), img.getAttribute('title'), img.getAttribute('aria-label')]
    .filter(Boolean).map(normalize);
  if (/^energy[-_.]/.test(name) || labels.includes('energy')) return 'energy';
  if (/^brain[-_.]/.test(name) || labels.some(label => ['brain', 'xp', 'experience', 'experiencepoints'].includes(label))) return 'brain';
  if (/^(?:cash|money|banknote|banknotes|dollar|dollars)[-_.]/.test(name) || labels.some(label => ['cash', 'money', 'banknote', 'banknotes', 'dollar', 'dollars'].includes(label))) return 'cash';
  if (/^(?:activity(?:[-_]?points?)?|action[-_]?points?|ap)[-_.]/.test(name) || labels.some(label => ['activity', 'activitypoint', 'activitypoints', 'actionpoints', 'ap'].includes(label))) return 'activity';
  if (/^(?:gold|honor|honour|time|clock|level|respect|attribute|stamina)[-_.]/.test(name) ||
      labels.some(label => /^(?:gold|honou?r|time|duration|level|respect|attributepoints|stamina)$/.test(label))) return 'other';
  return null;
}

function iconAmount(root, img, kind) {
  const parse = text => {
    const t = text.trim().replace(/^\+\s*/, '');
    if (kind === 'energy') return /^\d[\d,]*(?:\.\d+)?$/.test(t) ? number(t) : NaN;
    return /^(?:\d+|\d{1,3}(?:[,.\s]\d{3})+)$/.test(t) ? Number(t.replace(/[,.\s]/g, '')) : NaN;
  };
  for (let el = img?.parentElement; el && el !== root; el = el.parentElement) {
    // Never read a number from a different icon's row.
    if (el.querySelectorAll('img').length > 1) break;
    const n = parse(el.textContent);
    if (Number.isFinite(n)) return n;
    const values = [...el.querySelectorAll('*')].filter(p => !p.children.length)
      .map(p => parse(p.textContent)).filter(Number.isFinite);
    if (values.length === 1) return values[0];
    if (values.length > 1) break;
  }
  return NaN;
}

function value(root, kind) {
  const icons = [...root.querySelectorAll('img')];
  const named = icons.filter(img => iconKind(img) === kind);
  const amounts = named.map(img => iconAmount(root, img, kind)).filter(Number.isFinite);
  if (amounts.length === 1) return amounts[0];
  if (kind === 'energy' || kind === 'brain') {
    const img = root.querySelector(`img[src*="/assets/${kind}-"]`);
    const numeric = /^\d[\d,]*(?:\.\d+)?$/;
    for (let el = img?.parentElement; el && el !== root; el = el.parentElement) {
      if (el.querySelectorAll('img[src*="/assets/energy-"],img[src*="/assets/brain-"]').length > 1) break;
      const text = el.textContent.trim();
      if (numeric.test(text)) return number(text);
      const values = [...el.querySelectorAll('*')].filter(p => !p.children.length && numeric.test(p.textContent.trim()));
      if (values.length === 1) return number(values[0].textContent);
      if (values.length > 1) break;
    }
  }
  if (named.length || !['cash', 'activity'].includes(kind)) return NaN;

  // Recognize the game's XP / Cash / Activity reward rows even when
  // the second or third image has no semantic asset name or alt text.
  // Do not guess when the row order or the group is ambiguous.
  const brain = icons.filter(img => iconKind(img) === 'brain');
  if (brain.length !== 1) return NaN;
  for (let group = brain[0].parentElement; group; group = group.parentElement) {
    const rows = [...group.querySelectorAll('img')].map(img => ({img, kind: iconKind(img), amount: iconAmount(root, img, iconKind(img))}))
      .filter(row => Number.isFinite(row.amount) && row.kind !== 'energy');
    if (rows.length === 3 && rows[0].img === brain[0] &&
        [null, 'cash'].includes(rows[1].kind) && [null, 'activity'].includes(rows[2].kind)) {
      return rows[kind === 'cash' ? 1 : 2].amount;
    }
    if (rows.length > 3 || group === root) break;
  }
  return NaN;
}

function missionReady(npc, mode = optimization) {
  const mission = missions.get(key(npc));
  return mission && Number.isFinite(mission.energy) && mission.energy > 0 && Number.isFinite(mission[mode]) && mission[mode] >= 0;
}

function popupOwner(npc, popup) {
  const owner = popup.getAttribute('aria-labelledby');
  if (owner && owner === npc.id) return true;
  const wrapper = owner && document.getElementById(owner);
  if (wrapper && wrapper.contains(npc) && wrapper.querySelectorAll(NPC).length <= 1) return true;
  for (let el = npc; el && el !== document.body; el = el.parentElement) {
    if (popup.id && (el.getAttribute('aria-controls') || '').split(/\s+/).includes(popup.id) &&
        el.querySelectorAll(NPC).length <= 1) return true;
    if (el.querySelectorAll(NPC).length > 1) break;
  }
  return false;
}

function read(npc, popup, mode = optimization) {
  const name = popup.querySelector('p')?.textContent.trim() || '';
  const expected = normalize(key(npc).slice(6));
  const matchesName = expected && [name, ...[...popup.querySelectorAll('p,span')]
    .filter(el => !el.children.length).map(el => el.textContent.trim())].some(text => normalize(text) === expected);
  if (!popupOwner(npc, popup) && !matchesName) return false;
  const energy = value(popup, 'energy');
  const xp = value(popup, 'brain');
  if (!Number.isFinite(energy) || energy <= 0 || !Number.isFinite(xp) || xp < 0) return false;
  const cash = value(popup, 'cash');
  const activity = value(popup, 'activity');
  storeMission(npc, {name: name || key(npc).slice(6), energy, xp, cash, activity});
  return missionReady(npc, mode);
}

function storeMission(npc, info) {
  const previous = missions.get(key(npc));
  const same = previous && previous.energy === info.energy && previous.xp === info.xp;
  const result = {...info};
  for (const mode of ['cash', 'activity']) {
    if (!Number.isFinite(result[mode]) && same) result[mode] = previous[mode];
  }
  missions.set(key(npc), result);
}

function mouse(el, type) {
  const r = el.getBoundingClientRect();
  const pointer = type.startsWith('pointer');
  const options = {
    bubbles: /(?:over|out|move)$/.test(type), view: window,
    clientX: Math.round(r.left + r.width / 2),
    clientY: Math.round(r.top + r.height / 2)
  };
  el.dispatchEvent(pointer ? new PointerEvent(type, {
    ...options, pointerId: 1, pointerType: 'mouse', isPrimary: true, button: -1
  }) : new MouseEvent(type, options));
}

// Count completed checks rather than wall-clock time. In a hidden tab a
// single game timer can be delayed by many seconds before a tooltip appears.
async function hoverRead(npc, readValue, valid) {
  if (!valid()) return null;
  mouse(npc, 'mouseover');
  let pointer = false;
  try {
    for (let i = 0; ; i++) {
      if (!valid()) return null;
      const result = readValue();
      if (result) return result;
      if (i >= (inBackground() ? 24 : 12)) return null;
      if (i === 3) mouse(npc, 'mouseenter');
      if (i === 7) {
        pointer = true;
        for (const type of ['pointerover', 'pointerenter', 'pointermove']) mouse(npc, type);
      }
      await wait(inBackground() ? 350 : 150);
    }
  } finally {
    if (pointer) {
      mouse(npc, 'pointerout');
      mouse(npc, 'pointerleave');
    }
    mouse(npc, 'mouseout');
    mouse(npc, 'mouseleave');
  }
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

async function openNpc(npc, id, check = () => active(id)) {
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
  check();
  if (id != null) await closeFamilyWar(id);
  check();
  if (!npc.isConnected || !mapReady()) throw new Error('NPC is no longer available.');
  send('pointerdown', 1);
  send('mousedown', 1);
  send('pointerup');
  send('mouseup');
  check();
  if (npc.isConnected && mapReady()) send('click');
}

function reset(delay) {
  revision++;
  missions.clear();
  scanAt = Date.now() + delay;
  clearHighlights();
}

function energyAvailable() {
  return number(textOf(document.body).match(/\bEnergy\s*:\s*([\d,]+(?:\.\d+)?)/i)?.[1]);
}

function bestNpc(list, mode = optimization) {
  if (!list.length || !list.every(npc => missionReady(npc, mode))) return null;
  const ratio = npc => {
    const mission = missions.get(key(npc));
    return mission[mode] / mission.energy;
  };
  return [...list].sort((a, b) => ratio(b) - ratio(a))[0];
}

function clearHighlights() {
  document.querySelectorAll(BEST_SELECTOR).forEach(el => el.classList.remove(...Object.values(BEST)));
}

function highlight(list) {
  const best = bestNpc(list);
  document.querySelectorAll(BEST_SELECTOR).forEach(el => {
    if (el !== best) el.classList.remove(...Object.values(BEST));
  });
  for (const npc of list) {
    for (const [mode, name] of Object.entries(BEST)) {
      npc.classList.toggle(name, npc === best && optimization === mode);
    }
  }
}

function setOptimization(mode) {
  if (!Object.hasOwn(MODES, mode) || mode === optimization) return;
  optimization = mode;
  clearHighlights();
  if (!running) {
    idleScanStatus = `Reading ${MODES[mode]} missions...`;
    scanAt = Date.now();
  }
  if (mapReady()) highlight(npcs());
}

function checkScan(token, id) {
  if (token !== revision || !onPage()) throw new Error('Scan interrupted.');
  if (id != null) active(id);
  else if (running) throw new Error('Scan interrupted.');
}

async function scanUntil(check, test, timeout) {
  const end = uiNow() + timeout;
  while (true) {
    check();
    const result = test();
    if (result) return result;
    if (uiNow() >= end) return null;
    await waitForChange();
  }
}

// A hover tooltip may only contain XP and energy. Read the full pre-start
// mission panel when a selected reward is missing, without starting a mission.
async function readMissionPanel(npc, mode, token, id) {
  const check = () => checkScan(token, id);
  readingPanel = true;
  try {
    check();
    if (!mapReady()) return false;
    try { await openNpc(npc, id, check); }
    finally { mouse(npc, 'mouseout'); mouse(npc, 'mouseleave'); }
    const start = await scanUntil(check, () => frontButton('Start') || button('Start'), 8000);
    if (!start) return false;
    const details = await scanUntil(check, () => missionDetails(start, mode), 5000);
    if (details) {
      const previous = missions.get(key(npc));
      storeMission(npc, {...details, name: previous?.name || key(npc).slice(6)});
    }
    // Never press Start or cancel an already-running mission during a scan.
    // Only close a pre-start panel that still contains this Start control.
    const close = await scanUntil(check, () => {
      if (!start.isConnected || !visible(start)) return null;
      for (let panel = start.parentElement; panel && panel !== document.body; panel = panel.parentElement) {
        if (panel.querySelector(NPC) || /\bEnergy\s*:/i.test(textOf(panel))) break;
        for (const label of ['Close', 'Back', 'Cancel']) {
          const control = frontButton(label, panel);
          if (control) return control;
        }
      }
      return null;
    }, 3000);
    if (!close) throw new Error('Close the mission preview manually; no safe Close button was found.');
    check();
    close.click();
    if (!await scanUntil(check, mapReady, 8000)) throw new Error('Mission preview did not close.');
    return !!details;
  } finally {
    readingPanel = false;
  }
}

// Read the actual bartender panel while Auto Missions is off, too. This is
// strictly a read-only check; it never invokes drinkOffer or a buy button.
async function checkIdleDrinks(token) {
  const check = () => checkScan(token, null);
  const force = refreshDrinksRequested;
  refreshDrinksRequested = false;
  nextDailyCheckAt = Date.now() + 10000;
  const npc = await findRefillNpc(() => {
    check();
    if (!mapReady() || document.hidden) throw new Error('Scan interrupted.');
  });
  check();
  if (!npc) return false;
  if (dailyDrinks !== null && (!paidLimitReached() || (!force && freeDrinks !== null))) return true;
  readingPanel = true;
  try {
    try { await openNpc(npc, null, check); }
    finally { mouse(npc, 'mouseout'); mouse(npc, 'mouseleave'); }
    const panel = await scanUntil(check, drinkPanel, 8000);
    if (!panel) return false;
    const snapshot = await scanUntil(check, () => {
      const current = drinkPanel();
      const count = drinksCount(current);
      if (!count) return null;
      const free = panelFreeDrinks(current);
      if (count.used >= DRINK_LIMIT && free === null) return null;
      return {...count, free};
    }, 5000);
    if (snapshot) rememberDrinks(snapshot, snapshot.free);
    const close = await scanUntil(check, () => frontButton('Close', drinkPanel() || panel), 3000);
    if (!close) throw new Error('Close the Drinks panel manually.');
    check();
    close.click();
    if (!await scanUntil(check, mapReady, 8000)) throw new Error('Drinks panel did not close.');
    return !!snapshot;
  } finally {
    readingPanel = false;
  }
}

async function scan(list, token) {
  if (scanning) return;
  scanning = true;
  const id = running ? runId : null;
  const mode = optimization;
  const keys = list.map(key);
  document.documentElement.classList.add(SCANNING);
  try {
    // The popup can request a fresh check at the paid limit, even if auto
    // refill is disabled or all mission rewards have already been scanned.
    if (id == null && !dailyScanDone && Date.now() >= nextDailyCheckAt && mapReady() && !document.hidden) {
      idleScanStatus = 'Checking daily and free drinks...';
      dailyScanDone = await checkIdleDrinks(token);
    }
    for (const name of keys) {
      const npc = npcs().find(n => key(n) === name);
      if (!npc) break;
      const valid = () => token === revision && npc.isConnected && onPage() && mapReady() &&
        (id != null ? running && runId === id : !running && !document.hidden);
      if (!valid()) break;
      if (missionReady(npc, mode)) continue;
      const message = `Reading ${MODES[mode]} mission: ${name.slice(6)}...`;
      if (id != null) status = message;
      else idleScanStatus = message;
      await hoverRead(npc, () => popovers(true).some(popup => read(npc, popup, mode)), valid);
      if (valid() && mode !== 'xp' && !missionReady(npc, mode)) {
        await readMissionPanel(npc, mode, token, id);
      }
      if (token === revision) await wait(100);
    }
    if (token === revision) {
      highlight(npcs());
      if (id == null) {
        const missing = npcs().filter(npc => !missionReady(npc));
        idleScanStatus = missing.length ? `Reading ${MODES[optimization]} rewards: ${missing.length} NPC(s) not verified. Retrying...` : '';
        if (mapReady()) {
          idleMapReady = true;
          idleNpcs = npcs();
          map = idleNpcs.map(key).sort().join('|');
        }
      }
    }
  } catch (error) {
    if (id != null) throw error;
    if (token === revision && !running) idleScanStatus = error.message === 'Scan interrupted.' ? '' : error.message;
  } finally {
    for (let i = 0; i < 4 && token === revision && popovers(true).length; i++) await wait(100);
    document.documentElement.classList.remove(SCANNING);
    scanning = false;
  }
}

function buttons(label, root = document) {
  return [...root.querySelectorAll('button,[role="button"],input[type="button"],input[type="submit"],.clickable,.mantine-Button-root')]
    .filter(el => visible(el) && [textOf(el), el.value, el.getAttribute('aria-label')].some(text => typeof text === 'string' && text.trim().toLowerCase() === label.toLowerCase()));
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

function missionDetails(start, mode = optimization) {
  for (let el = start.parentElement; el && el !== document.body; el = el.parentElement) {
    if (el.querySelector(NPC) || /\bEnergy\s*:/i.test(textOf(el))) break;
    const icons = [...el.querySelectorAll('img')].map(iconKind);
    if (!icons.includes('energy') || !icons.includes('brain')) continue;
    const times = [...new Set([...el.querySelectorAll('*')]
      .filter(p => !p.children.length && visible(p) && /^\d{1,3}:\d{2}(?::\d{2})?$/.test(p.textContent.trim()))
      .map(p => p.textContent.trim()))];
    if (times.length !== 1) continue;
    const parts = times[0].split(':').map(Number);
    if (parts.slice(1).some(n => n >= 60)) continue;
    const details = {time: times[0], seconds: parts.reduce((sum, n) => sum * 60 + n, 0),
      energy: value(el, 'energy'), xp: value(el, 'brain'), cash: value(el, 'cash'), activity: value(el, 'activity')};
    if (Number.isFinite(details.energy) && Number.isFinite(details.xp) && Number.isFinite(details[mode])) return details;
  }
  return null;
}

function active(id) {
  if (!running || id !== runId) throw new Error('Stopped.');
}

async function until(id, check, timeout, message, keepWaitingHidden = false) {
  let end = uiNow() + timeout;
  while (true) {
    active(id);
    const before = uiNow();
    if (await closeFamilyWar(id)) end += uiNow() - before;
    active(id);
    const result = check();
    if (result) return result;
    if (uiNow() >= end) {
      if (!keepWaitingHidden || !inBackground()) throw new Error(typeof message === 'function' ? message() : message);
      status = `Background tab: ${typeof message === 'function' ? message() : message} Waiting...`;
      end = uiNow() + timeout;
    }
    await waitForChange();
  }
}

function stop(message) {
  running = false;
  runId++;
  status = message;
  closeBackground?.();
  reset(150);
}

function hitControl(el) {
  const r = el.getBoundingClientRect();
  return [[.5,.5],[.25,.5],[.75,.5]].some(([x,y]) => {
    const hit = document.elementFromPoint(r.left + r.width*x, r.top + r.height*y);
    return hit && (hit === el || el.contains(hit));
  });
}

function noHitSurface(el) {
  const r = el.getBoundingClientRect();
  return [[.5,.5],[.25,.5],[.75,.5]].every(([x,y]) => {
    const hit = document.elementFromPoint(r.left + r.width*x, r.top + r.height*y);
    return !hit || hit === document.body || hit === document.documentElement;
  });
}

function frontButton(label, root = document) {
  const candidates = buttons(label, root).filter(el => enabled(el) &&
    !el.closest('[disabled],[aria-disabled="true"],[data-disabled]:not([data-disabled="false"])'));
  const inner = matches => matches.filter(el => !matches.some(other => other !== el && el.contains(other)));
  const matches = inner(candidates.filter(hitControl));
  if (matches.length === 1) return matches[0];
  const unique = inner(candidates);
  // Only a unique semantic control may be used if the hidden tab has no hit-test surface.
  if (inBackground() && !matches.length && unique.length === 1 && noHitSurface(unique[0])) return unique[0];
  return null;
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
  let deadline = uiNow() + 5000;
  const clicked = new Set();
  while (true) {
    active(id);
    panel = familyWarPanel();
    if (!panel) {
      status = previous;
      return true;
    }
    if (uiNow() >= deadline) {
      if (!inBackground()) throw new Error('Could not close the Family war notification.');
      deadline = uiNow() + 5000;
    }
    const okay = frontButton('Okay', panel);
    if (okay && !clicked.has(panel) && !clicked.has(okay)) {
      clicked.add(panel);
      clicked.add(okay);
      okay.click();
    }
    await waitForChange();
  }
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
  let deadline = uiNow() + 10000;
  let clicked = false;
  let closingLevel = false;
  let levelClick = null;
  while (true) {
    active(id);
    await closeFamilyWar(id);
    active(id);
    const panel = policeWarning();
    if (!panel) {
      status = previous;
      return clicked;
    }

    const level = levelUpPanel();
    if (level) {
      if (!closingLevel) {
        closingLevel = true;
        status = 'Level Up: closing reward screen...';
        deadline = uiNow() + 60000;
      }
      if (uiNow() >= deadline) {
        if (!inBackground()) throw new Error('Could not close the Level Up reward screen.');
        deadline = uiNow() + 60000;
      }
      const okay = frontResultButton('Okay', level, true);
      const same = levelClick?.el === okay;
      const retry = same && (levelClick.tries < 3 || (levelClick.hidden && !inBackground())) && uiNow() - levelClick.at >= 2000;
      if (okay && (!same || retry)) {
        levelClick = {el: okay, at: uiNow(), hidden: inBackground(), tries: same && levelClick.hidden === inBackground() ? levelClick.tries + 1 : 1};
        clickResult(okay, retry);
      }
      await waitForChange();
      continue;
    }
    if (closingLevel) {
      closingLevel = false;
      levelClick = null;
      status = 'Police encounter: escaping...';
      deadline = uiNow() + 10000;
    }

    if (uiNow() >= deadline) {
      if (!inBackground()) throw new Error('Could not escape the police encounter.');
      deadline = uiNow() + 10000;
    }
    const escape = !clicked && frontButton('Escape', panel);
    if (escape) {
      clicked = true;
      escape.click();
    }
    await waitForChange();
  }
}

async function waitForMission(id, finish) {
  let escaped = false;
  while (Date.now() < finish) {
    active(id);
    await closeFamilyWar(id);
    if (await escapePolice(id)) escaped = true;
    if (missionIntroMarker()) break;
    await waitForChange();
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

function resultLabel(el, label) {
  const expected = normalize(label);
  return [textOf(el), el.value, el.getAttribute('aria-label'), el.getAttribute('alt')]
    .some(text => typeof text === 'string' && normalize(text) === expected);
}

function resultButtons(label, root = document, allowPlain = false) {
  const known = [...root.querySelectorAll(interactives)].filter(el => visible(el) && resultLabel(el, label));
  const extra = [...root.querySelectorAll('*')].filter(el => {
    if (!allowPlain && !el.matches('a,[tabindex],[aria-label],img[alt],div,span,p')) return false;
    if (!resultLabel(el, label) || !visible(el) || known.some(other => other.contains(el))) return false;
    return allowPlain || el.matches('a[href],[tabindex]') || getComputedStyle(el).cursor === 'pointer';
  });
  return [...known, ...extra];
}

function frontResultButton(label, root = document, allowPlain = false) {
  const semantic = frontButton(label, root);
  if (semantic) return semantic;
  const disabled = ':disabled,[disabled],[aria-disabled="true"],[data-disabled]:not([data-disabled="false"])';
  const matches = new Set();
  for (const el of resultButtons(label, root, allowPlain)) {
    if (el.closest(disabled)) continue;
    const r = el.getBoundingClientRect();
    for (const [x, y] of [[.5,.5],[.25,.5],[.75,.5],[.5,.25],[.5,.75]]) {
      const hit = document.elementFromPoint(r.left + r.width * x, r.top + r.height * y);
      if (!hit || hit.closest(disabled)) continue;
      // The text can be on a non-clickable layer above the actual control.
      for (let control = el; control && control !== document.body && root.contains(control); control = control.parentElement) {
        if (!resultLabel(control, label)) break;
        if (!enabled(control) || !control.contains(hit)) continue;
        matches.add(control.matches(interactives) ? control : hit);
        break;
      }
      if ([...matches].some(target => target === hit || target.contains(hit))) break;
    }
  }
  const inner = [...matches].filter(el => ![...matches].some(other => other !== el && el.contains(other)));
  if (inner.length === 1) return inner[0];
  // Multiple visible layers of the same control can produce different hit targets.
  const controls = resultButtons(label, root, allowPlain).filter(el =>
    enabled(el) && !el.closest(disabled) && inner.length && inner.every(hit => el.contains(hit)));
  const control = controls.find(el => !controls.some(other => other !== el && el.contains(other)));
  if (control) return control;
  if (inBackground() && root !== document && !inner.length) {
    const candidates = resultButtons(label, root, allowPlain).filter(el =>
      enabled(el) && !el.closest(disabled) &&
      (el.matches(interactives) || getComputedStyle(el).cursor === 'pointer'));
    const unique = candidates.filter(el => !candidates.some(other => other !== el && el.contains(other)));
    if (unique.length === 1 && noHitSurface(unique[0])) return unique[0];
  }
  return null;
}

function missionIntroMarker() {
  const phrase = /youhavealmostcompletedyourmission|finalshowdown/;
  const matches = el => phrase.test(normalize(el.textContent || ''));
  if (!matches(document.body)) return null;
  return [...document.body.querySelectorAll('*')].reverse().find(el =>
    matches(el) && visible(el) && phrase.test(normalize(textOf(el))) &&
    ![...el.children].some(matches)) || null;
}

function missionIntroPanel(marker) {
  for (let panel = marker; panel && panel !== document.body; panel = panel.parentElement) {
    if (panel.querySelector(NPC) || /\bEnergy\s*:/i.test(textOf(panel))) break;
    if (resultButtons('Okay', panel, true).length) return panel;
  }
  return null;
}

function clickResult(el, retry) {
  if (!retry && typeof el.click === 'function') {
    el.click();
    return;
  }
  const r = el.getBoundingClientRect();
  const options = {bubbles: true, cancelable: true, composed: true, view: window,
    clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, button: 0};
  for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']) {
    if (!el.isConnected) break;
    const buttons = type.endsWith('down') ? 1 : 0;
    el.dispatchEvent(type.startsWith('pointer')
      ? new PointerEvent(type, {...options, buttons, pointerId: 1, pointerType: 'mouse', isPrimary: true})
      : new MouseEvent(type, {...options, buttons, detail: 1}));
  }
}

async function finishMission(id, track = false, escaped = false) {
  let reward = null;
  const clicked = new Map();
  let deadline = uiNow() + 60000;
  let readySince = 0;
  let count = 0;
  let acted = escaped;
  let introClicked = false;
  let book = null;
  let reason = 'Mission result screen did not appear.';
  status = 'Waiting for mission result...';

  while (true) {
    active(id);
    if (await closeFamilyWar(id)) {
      readySince = 0;
      deadline = uiNow() + 60000;
      continue;
    }
    if (await escapePolice(id)) {
      if (++count > 15) throw new Error('Too many result screens. Automation stopped.');
      acted = true;
      readySince = 0;
      deadline = uiNow() + 60000;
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
      el = frontResultButton('Okay', level, true);
      action = 'level';
    } else if (intro) {
      const panel = missionIntroPanel(intro);
      if (panel) book = panel;
      el = panel ? frontResultButton('Okay', panel, true) : frontResultButton('Okay', document, true);
      action = 'intro';
    } else {
      const scoped = visible(book) ? book : null;
      const skip = scoped && frontResultButton('Skip', scoped, true);
      const okay = scoped && frontResultButton('Okay', scoped, true);
      el = skip || okay;
      action = skip ? 'skip' : 'okay';
      if (!el) {
        el = frontResultButton('Okay', document, true);
        if (!el) {
          el = frontResultButton('Skip', document, true);
          action = 'skip';
        }
      }
    }

    const currentReward = el && action === 'okay' && !onPolicePage() ? resultReward(el) : null;
    if (currentReward) action = 'reward';
    const previous = el && clicked.get(el);
    const same = previous && previous.action === action;
    const retry = same && (previous.tries < 3 || (previous.hidden && !inBackground())) && uiNow() - previous.at >= 2000;

    reason = action === 'intro'
      ? (introClicked ? 'Mission intro: Okay clicked, but the battle did not open.' : 'Mission intro: Okay button not found or not clickable.')
      : el && same ? `Mission ${action}: screen did not change after clicking.`
      : introClicked && !acted ? 'Mission intro confirmed, but the battle or result screen did not appear.'
      : acted ? 'Could not return to the map after the mission result.' : 'Mission result: Okay or Skip button not found or not clickable.';

    if (el && (!same || retry)) {
      if (!same && ++count > 15) throw new Error('Too many result screens. Automation stopped.');
      active(id);
      clicked.set(el, {action, at: uiNow(), hidden: inBackground(), tries: same && previous.hidden === inBackground() ? previous.tries + 1 : 1});
      if (action === 'intro') introClicked = true;
      else acted = true;
      readySince = 0;
      status = action === 'level' ? 'Level Up: closing reward screen...' :
        action === 'intro' ? 'Mission ready: confirming Okay to start the battle...' :
        action === 'skip' ? 'Skipping battle...' : 'Confirming mission result...';
      if (track && !reward && currentReward) reward = currentReward;
      clickResult(el, retry);
      if (!same) deadline = uiNow() + 60000;
      await wait(500);
      continue;
    }

    if (acted && !level && !intro && !el && mapReady() && !resultButtons('Okay', document, true).length && !resultButtons('Skip', document, true).length) {
      readySince ||= uiNow();
      if (uiNow() - readySince >= 2500) return reward;
    } else readySince = 0;

    if (uiNow() >= deadline) {
      // A hidden page may stop rendering its game UI. Keep the current mission
      // and retry detection, without re-starting it or resetting click limits.
      if (inBackground()) {
        status = 'Background tab: waiting for the mission screen...';
        deadline = uiNow() + 60000;
      } else break;
    }
    await waitForChange();
  }
  console.warn('[Mafia XP] Mission screen timeout', {
    intro: !!missionIntroMarker(),
    okay: resultButtons('Okay', document, true).length,
    skip: resultButtons('Skip', document, true).length,
    reason
  });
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
  const valid = candidates.filter(el => drinkKind(el) === kind && enabled(el) &&
    !el.closest('[disabled],[aria-disabled="true"],[data-disabled]:not([data-disabled="false"])'));
  const inner = matches => matches.filter(el => !matches.some(other => other !== el && el.contains(other)));
  const matches = inner(valid.filter(hitControl));
  if (matches.length === 1) return matches[0];
  const unique = inner(valid);
  return inBackground() && !matches.length && unique.length === 1 && noHitSurface(unique[0]) ? unique[0] : null;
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
  const alreadyScanning = document.documentElement.classList.contains(SCANNING);
  document.documentElement.classList.add(SCANNING);
  try {
    for (const npc of candidates) {
      check();
      if (!mapReady() || !visible(npc)) continue;
      const before = new Set(refillPopovers());
      const found = await hoverRead(npc, () => {
        const popup = refillPopovers().find(p =>
          popupOwner(npc, p) || (!p.getAttribute('aria-labelledby') && !before.has(p)));
        if (!popup) return false;
        rememberDrinks(tooltipDrinksCount(popup), freeDrinksCount(popup));
        return true;
      }, () => {
        check();
        return mapReady() && visible(npc);
      });
      if (found) return npc;
      await wait(100);
    }
    return null;
  } finally {
    if (!alreadyScanning) document.documentElement.classList.remove(SCANNING);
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

function freeDrinksCount(panel) {
  const match = textOf(panel).match(/\bFree\s+drinks\s*:\s*(\d+)\b/i);
  const free = match ? Number(match[1]) : null;
  return Number.isSafeInteger(free) ? free : null;
}

function hasFreeDrinksLabel(panel) {
  return /\bFree\s+drinks\s*:/i.test(textOf(panel));
}

function tooltipDrinksCount(popup) {
  const counts = [...textOf(popup).matchAll(/\b(\d+)\s*\/\s*(\d+)\b/g)];
  return counts.length === 1 ? validDrinks(counts[0]) : null;
}

const freeCounterObservations = new WeakMap();
function panelFreeDrinks(panel) {
  if (!panel) return null;
  const free = freeDrinksCount(panel);
  if (free !== null || hasFreeDrinksLabel(panel)) return free;
  const kinds = drinkButtons(panel).map(drinkKind);
  const count = drinksCount(panel);
  if (!count || kinds.includes('free')) {
    freeCounterObservations.delete(panel);
    return null;
  }
  // Some game versions omit the zero counter. Wait for a stable, fully
  // rendered panel before interpreting an omitted counter as zero.
  if (!kinds.includes('paid') && !(count.used >= Math.min(count.limit, DRINK_LIMIT) &&
      Number.isFinite(drinkEnergy(panel)) && buttons('Close', panel).length)) return null;
  const signature = `${count.used}/${count.limit}|${textOf(panel)}|${kinds.join(',')}`;
  const observation = freeCounterObservations.get(panel);
  if (!observation || observation.signature !== signature) {
    freeCounterObservations.set(panel, {signature, since: uiNow()});
    return null;
  }
  return uiNow() - observation.since >= 1000 ? 0 : null;
}

function rememberDrinks(count, free = null) {
  if (!count || (running && dailyDrinks !== null && count.used < dailyDrinks)) return;
  if (dailyDrinks !== count.used) freeDrinks = null;
  dailyDrinks = count.used;
  if (free !== null) freeDrinks = free;
  if (!running && !dailyLimitReached() && /^Daily drinks limit reached/i.test(status)) status = 'Ready.';
}

function paidLimitReached() {
  return dailyDrinks !== null && dailyDrinks >= DRINK_LIMIT;
}

function dailyLimitReached() {
  return paidLimitReached() && freeDrinks === 0;
}

function syncDailyDrinks() {
  const panel = drinkPanel();
  if (panel) {
    const count = drinksCount(panel);
    const free = panelFreeDrinks(panel);
    rememberDrinks(count, free);
    if (count && free !== null) dailyScanDone = true;
  } else {
    const popups = refillPopovers();
    if (popups.length === 1) rememberDrinks(tooltipDrinksCount(popups[0]), freeDrinksCount(popups[0]));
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
  if (dailyDrinks !== null && count.used < dailyDrinks) return {error: 'Daily drinks counter has not updated.'};
  const free = panelFreeDrinks(panel);
  rememberDrinks(count, free);
  const capped = count.used >= Math.min(count.limit, DRINK_LIMIT);
  if (capped && free === 0) return {error: 'Daily drinks limit reached.'};
  if (!drinkButtons(panel).length) return {error: 'Drinks button not found.'};
  const buy = frontDrinkButton(panel);
  if (!buy) return {error: 'Drinks button is disabled or not accessible.'};
  const kind = drinkKind(buy);
  if (free === null) return {error: 'Could not read Free drinks.'};
  if (kind === 'free' && free === 0) return {error: 'Free drink counter has not updated.'};
  if (kind === 'paid' && free > 0) return {error: 'Waiting for the free drink offer.'};
  if (kind === 'paid' && capped) return {error: 'Daily drinks limit reached.'};
  const price = drinkPrice(buy);
  if (price !== (kind === 'free' ? 0 : 125)) return {error: Number.isFinite(price) ? `Unexpected drink price: ${price} Gold.` : 'Could not read the Drinks price.'};
  const energy = drinkEnergy(panel);
  if (energy !== 20) return {error: Number.isFinite(energy) ? `Unexpected refill amount: ${energy} energy.` : 'Could not read the refill amount.'};
  if ([...panel.querySelectorAll('input[type="number"],input[type="range"],select')].some(el => visible(el) && Number(el.value) !== 1)) return {error: 'Drink quantity is not one.'};
  return {buy, kind, price, free, ...count};
}

function verifiedDrink(panel, offer) {
  const count = drinksCount(panel);
  if (!count || count.limit !== offer.limit) return null;
  const expected = offer.used + (offer.kind === 'paid' ? 1 : 0);
  if (count.used > expected) throw new Error('Unexpected drinks count. No further purchases attempted.');
  if (count.used !== expected) return null;
  const free = panelFreeDrinks(panel);
  if (offer.kind === 'paid') return {...count, free};
  if (free === offer.free - 1) return {...count, free};
  if (free !== null && free < offer.free - 1) throw new Error('Unexpected free drinks count. No further purchases attempted.');
  return null;
}

async function closeDrinkPanel(id) {
  const panel = drinkPanel();
  if (panel) {
    const close = await until(id, () => frontButton('Close', drinkPanel() || panel), 3000, 'Close button not found. Close the Drinks panel manually.', true);
    active(id);
    close.click();
  }
  await until(id, mapReady, 15000, 'Return to The Godfather map.', true);
}

async function refillEnergy(id, requiredEnergy) {
  refillEnabled(id);
  status = 'Finding the energy NPC...';
  let npc = null;
  let failures = 0;
  while (!npc) {
    refillEnabled(id);
    await until(id, mapReady, 15000, 'Waiting for the energy NPC.', true);
    npc = await findRefillNpc(() => refillEnabled(id));
    if (!npc) {
      if (!inBackground() && ++failures >= 5) throw new Error('Refill Energy NPC not found.');
      status = 'Energy NPC not found. Retrying...';
      await wait(1000);
    }
  }
  refillEnabled(id);
  status = 'Opening the energy NPC...';
  try {
    await openNpc(npc, id);
  } finally {
    mouse(npc, 'mouseout');
    mouse(npc, 'mouseleave');
  }
  await until(id, drinkPanel, 8000, 'Drinks panel not found.', true);
  let reason = 'Could not read the Drinks offer.';
  const offer = await until(id, () => {
    refillEnabled(id);
    const result = drinkOffer(drinkPanel());
    if (result.error) {
      reason = status = result.error;
      if (reason === 'Daily drinks limit reached.') return 'limit';
      return null;
    }
    return result;
  }, 10000, () => reason, true);
  if (offer === 'limit') {
    await closeDrinkPanel(id);
    throw new Error('Daily drinks limit reached (10/10).');
  }
  refillEnabled(id);
  const current = energyAvailable();
  if (!Number.isFinite(current) || !Number.isFinite(requiredEnergy) || requiredEnergy <= 0) throw new Error('Could not verify required energy. Refill cancelled.');
  if (current >= requiredEnergy) {
    await closeDrinkPanel(id);
    return;
  }
  const latest = drinkOffer(drinkPanel());
  if (latest.error || latest.buy !== offer.buy || latest.kind !== offer.kind || latest.price !== offer.price || latest.used !== offer.used || latest.limit !== offer.limit || latest.free !== offer.free) throw new Error('Refill offer changed.');
  refillEnabled(id);
  refillPending = true;
  status = latest.kind === 'free' ? `Taking one free drink (${latest.free} available)...` : 'Buying one drink for 125 Gold...';
  latest.buy.click();
  const failure = latest.kind === 'free'
    ? 'Free drink not verified. Expected one fewer free drink, unchanged daily count and +20 energy.'
    : 'Refill not verified. No further purchases attempted.';
  let confirmation = await until(id, () => {
    const panel = drinkPanel();
    const after = verifiedDrink(panel, latest);
    const energy = energyAvailable();
    if (!Number.isFinite(energy) || energy < current + 19.99) return null;
    return after || (!panel && mapReady() ? 'map' : null);
  }, 12000, failure, true);
  if (confirmation === 'map') {
    // The panel may close after purchase. A free drink cannot be verified
    // from the daily counter alone, so reopen the panel without buying again.
    const refillNpc = await findRefillNpc(() => active(id));
    if (latest.kind === 'paid' && dailyDrinks === latest.used + 1 && !paidLimitReached()) {
      confirmation = {used: dailyDrinks, limit: latest.limit, free: freeDrinks};
    } else {
      const target = refillNpc || (npc.isConnected && visible(npc) ? npc : null);
      if (!target) throw new Error(failure);
      try {
        await openNpc(target, id);
      } finally {
        mouse(target, 'mouseout');
        mouse(target, 'mouseleave');
      }
      confirmation = await until(id, () => verifiedDrink(drinkPanel(), latest), 12000, failure, true);
    }
  }
  stats.drinks++;
  refillPending = false;
  rememberDrinks(confirmation, confirmation.free ?? null);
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

function sameNpcKeys(list, current = npcs()) {
  const names = new Set(current.map(key));
  return list.length > 0 && list.length === current.length && names.size === current.length && list.every(npc => names.has(key(npc)));
}

function sameNpcs(list, current = npcs()) {
  return list.length > 0 && list.length === current.length && list.every(npc => current.includes(npc));
}

async function waitForMap(id) {
  let list = [];
  let since = 0;
  return until(id, () => {
    if (levelUpPanel() || policeWarning() || missionIntroMarker()) return 'result';
    if (scanning || !mapReady() || !Number.isFinite(energyAvailable())) {
      list = [];
      return null;
    }
    const current = npcs();
    if (!sameNpcs(list, current)) {
      list = current;
      since = uiNow();
    }
    return list.length && uiNow() - since >= 750 ? list : null;
  }, 30000, 'Map did not become ready for the next mission.', true);
}

async function autoRun(id) {
  let checkedDaily = false;
  let scanList = [];
  let failures = 0;

  async function retry(message) {
    active(id);
    if (!inBackground() && ++failures > 5) throw new Error(message);
    status = inBackground() ? `Background tab: ${message} Retrying...` : `${message} Retrying (${failures}/5)...`;
    console.warn('[Mafia XP]', status);
    await wait(1000);
    active(id);
  }

  try {
    while (running && id === runId) {
      if (!autoRefill) checkedDaily = false;
      status = 'Waiting for the map to load...';
      const ready = await waitForMap(id);
      if (ready === 'result') {
        await finishMission(id);
        scanList = [];
        continue;
      }
      if (autoRefill && !checkedDaily) {
        status = 'Checking daily drinks...';
        const refillNpc = await findRefillNpc(() => active(id));
        active(id);
        if (autoRefill && (dailyDrinks === null || paidLimitReached()) && refillNpc) {
          try {
            await openNpc(refillNpc, id);
          } finally {
            mouse(refillNpc, 'mouseout');
            mouse(refillNpc, 'mouseleave');
          }
          await until(id, drinkPanel, 8000, 'Drinks panel not found.', true);
          const snapshot = await until(id, () => {
            const panel = drinkPanel();
            const count = drinksCount(panel);
            if (!count) return null;
            const free = panelFreeDrinks(panel);
            return count.used >= DRINK_LIMIT && free === null ? null : {...count, free};
          }, 8000, 'Could not verify the free drinks count.', true);
          rememberDrinks(snapshot, snapshot.free);
          await closeDrinkPanel(id);
        }
        if (autoRefill && (dailyDrinks === null || (paidLimitReached() && freeDrinks === null))) {
          await retry('Could not read daily and free drinks.');
          continue;
        }
        checkedDaily = autoRefill;
      }
      if (autoRefill && dailyLimitReached()) throw new Error('Daily drinks limit reached (10/10).');
      let list = npcs();
      if (!mapReady() || !sameNpcKeys(ready, list)) {
        scanList = [];
        await retry('Mission map changed.');
        continue;
      }
      if (!sameNpcKeys(scanList, list)) {
        reset(0);
        scanAt = 0;
        scanList = list;
      }
      await scan(list, revision);
      active(id);
      if (await closeFamilyWar(id)) {
        scanList = [];
        continue;
      }
      if (levelUpPanel() || onPolicePage() || missionIntroMarker()) {
        await finishMission(id);
        scanList = [];
        continue;
      }
      if (!mapReady() || !sameNpcKeys(list)) {
        scanList = [];
        await retry('Mission map changed during reading.');
        continue;
      }
      list = npcs();
      scanList = list;
      const mode = optimization;
      const missing = list.filter(npc => !missionReady(npc, mode));
      if (missing.length) {
        await retry(`${MODES[mode]} mission data missing: ${missing.map(npc => key(npc).slice(6)).join(', ')}.`);
        continue;
      }
      const available = energyAvailable();
      if (!Number.isFinite(available)) {
        await retry('Could not read current energy.');
        continue;
      }
      const npc = bestNpc(list, mode);
      if (!npc) {
        await retry('Could not determine the best mission.');
        continue;
      }
      const mission = missions.get(key(npc));
      if (available < mission.energy) {
        if (!autoRefill) throw new Error(`Not enough energy for ${mission.name} (${mission.energy} required). Enable Auto Refill Energy.`);
        if (refillPending) throw new Error('Previous refill was not verified. No further purchases attempted.');
        await refillEnergy(id, mission.energy);
        scanList = [];
        failures = 0;
        continue;
      }
      status = `${mission.name}: opening mission...`;
      let start;
      try {
        await openNpc(npc, id);
        start = await until(id, () => frontButton('Start'), 10000, 'Start button not found.', true);
      } catch (error) {
        active(id);
        if (mapReady()) {
          scanList = [];
          await retry(`${mission.name}: NPC mission panel did not open.`);
          continue;
        }
        throw error;
      } finally {
        mouse(npc, 'mouseout');
        mouse(npc, 'mouseleave');
      }
      const details = await until(id, () => {
        const info = missionDetails(start, mode);
        return info && Number.isFinite(info.energy) && Number.isFinite(info.xp) && Number.isFinite(info[mode]) ? info : null;
      }, 5000, 'Could not verify mission duration and values.', true);
      if (Math.abs(details.energy - mission.energy) > 0.001 || details.xp !== mission.xp || details[mode] !== mission[mode]) throw new Error('Mission values changed.');
      await until(id, () => enabled(start) && frontButton('Start') === start, 5000, 'Start is disabled.', true);
      const current = energyAvailable();
      if (!Number.isFinite(current) || details.energy > current) throw new Error('Not enough energy or current energy could not be verified.');
      active(id);
      start.click();
      const finish = Date.now() + (details.seconds + 5) * 1000;
      status = `${mission.name}: ${details.time} + 5 seconds remaining.`;
      await until(id, () => !buttons('Start').length && (buttons('Cancel').length || missionIntroMarker() || frontResultButton('Okay', document, true) || policeWarning()), 10000, 'Mission did not start.', true);
      const escaped = await waitForMission(id, finish);
      const reward = await finishMission(id, true, escaped);
      active(id);
      stats.missions++;
      if (reward) {
        stats.cash += reward.cash;
        stats.xp += reward.xp;
      }
      scanList = [];
      failures = 0;
      status = `Mission completed (${stats.missions}). Preparing the next mission...`;
      await wait(500);
    }
  } catch (error) {
    if (running && id === runId) {
      console.warn('[Mafia XP] Automation stopped:', status, error.message, {...stats, dailyDrinks, background: inBackground(), fallbackFrames});
      stop(error.message);
    }
  }
}

function tick() {
  if (running || runTask || document.hidden || scanning) return;
  syncDailyDrinks();
  if (!mapReady()) {
    idleMapReady = false;
    return;
  }
  const list = npcs();
  const current = list.map(key).sort().join('|');
  if (!idleMapReady || current !== map || !sameNpcs(idleNpcs, list)) {
    idleMapReady = true;
    idleNpcs = list;
    map = current;
    dailyScanDone = false;
    nextDailyCheckAt = 0;
    reset(150);
  }
  const open = popovers();
  if (!scanning) {
    for (const popup of open) list.some(npc => read(npc, popup));
    if (!scanAt && ((!dailyScanDone && Date.now() >= nextDailyCheckAt) || list.some(npc => !missionReady(npc)))) {
      scanAt = Date.now() + 500;
    }
    if (scanAt && Date.now() >= scanAt && !open.length) {
      scanAt = 0;
      scan(list, revision).catch(error => console.warn('[Mafia XP]', error));
    }
  }
  highlight(list);
}

document.addEventListener('pointerover', event => {
  if (!running && event.isTrusted && scanning && !readingPanel && event.target.closest?.(NPC)) reset(150);
}, true);

document.addEventListener('click', event => {
  if (!event.isTrusted) return;
  if (running) stop('Manual input detected. Stopped.');
  else if (onPage() && (readingPanel || event.target.closest?.(NPC) || popovers().length)) {
    idleScanStatus = '';
    reset(1800);
  }
}, true);

function connectBackground(id) {
  const port = chrome.runtime.connect({name: 'mafia-xp-background-v10'});
  let closed = false;
  let ready = false;
  let timer;
  let resolveReady, rejectReady;
  const connected = new Promise((resolve, reject) => {
    resolveReady = resolve;
    rejectReady = reject;
  });

  function close() {
    if (closed) return;
    closed = true;
    clearTimeout(timer);
    stopClock();
    if (!ready) rejectReady(new Error('Background session cancelled.'));
    try { port.disconnect(); } catch {}
    if (closeBackground === close) closeBackground = null;
  }

  function fail(message) {
    if (closed) return;
    if (!ready) rejectReady(new Error(message));
    else if (running && id === runId) stop(`Background session ended: ${message}`);
    close();
  }

  closeBackground = close;
  port.onDisconnect.addListener(() => {
    const error = chrome.runtime.lastError?.message;
    fail(error || 'Background service disconnected. Reload the extension and game.');
  });
  port.onMessage.addListener(message => {
    if (closed) return;
    if (message?.type === 'ready' && !ready) {
      try {
        startClock();
        backgroundTab = !!message.background;
      } catch (error) {
        fail(error.message);
        return;
      }
      ready = true;
      clearTimeout(timer);
      resolveReady();
    } else if (message?.type === 'pulse' && ready) {
      pulseClock(message.background);
    } else if (message?.type === 'error' || message?.type === 'lost') {
      fail(message.error || 'Background service reported an error.');
    }
  });
  timer = setTimeout(() => fail('Background service did not respond. Reload the extension and game.'), 15000);
  try { port.postMessage({type: 'start', runId: id}); }
  catch (error) { fail(error.message); }
  return connected;
}

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (!['status', 'toggle', 'refillOn', 'refillOff', 'optimization'].includes(message.mafiaXP)) return;
  if (message.mafiaXP === 'optimization') setOptimization(message.mode);
  if (message.refreshDrinks && !running && !runTask) {
    // Check again on opening the popup: new free drinks can be awarded even
    // after the paid limit was reached earlier in the day.
    if (dailyDrinks === null || paidLimitReached()) {
      refreshDrinksRequested = true;
      dailyScanDone = false;
      nextDailyCheckAt = 0;
      if (!scanAt) scanAt = Date.now();
    }
  }
  if (message.mafiaXP === 'refillOn') autoRefill = true;
  if (message.mafiaXP === 'refillOff') autoRefill = false;
  if (message.mafiaXP === 'toggle') {
    if (running) stop('Stopped.');
    else if (!runTask && !readingPanel && mapReady()) {
      if (autoRefill) {
        dailyDrinks = null;
        freeDrinks = null;
      }
      idleMapReady = false;
      idleScanStatus = '';
      running = true;
      const id = ++runId;
      reset(0);
      status = 'Starting...';
      runTask = (async () => {
        try {
          status = 'Enabling background mode...';
          await connectBackground(id);
          active(id);
          await wait(350);
          active(id);
          await autoRun(id);
        } catch (error) {
          if (running && id === runId) stop(`Background mode: ${error.message}`);
        } finally {
          closeBackground?.();
          runTask = null;
          tick();
        }
      })();
    } else status = 'Return to The Godfather map.';
  }
  const canStart = !runTask && !readingPanel && mapReady();
  const messageStatus = !running && idleScanStatus ? idleScanStatus : status;
  respond({protocol: PROTOCOL, running, canStart, autoRefill, optimization, dailyDrinks, freeDrinks, stats: {...stats}, status: running || canStart || readingPanel ? messageStatus : messageStatus === 'Ready.' ? 'Return to The Godfather map.' : messageStatus});
});

document.addEventListener('visibilitychange', tick);
setInterval(tick, 200);
tick();

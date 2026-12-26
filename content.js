const AUTO_HOVER = true;
const NPC = 'img[data-tutorial^="giver-"]';
const POPOVER = '.mantine-Popover-dropdown';
const BEST = 'mafia-xp-best';
const missions = new Map();

let map = '';
let scanAt = 0;
let scanning = false;
let revision = 0;

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const key = npc => npc.dataset.tutorial;
const onPage = () => location.pathname.startsWith('/game/godfather');
const normalize = text => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().replace(/[^a-z0-9]/g, '');

function visible(el) {
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 && r.right > 0 && r.bottom > 0 &&
    r.left < innerWidth && r.top < innerHeight &&
    (!el.checkVisibility || el.checkVisibility({checkOpacity: true, checkVisibilityCSS: true}));
}

function npcs() {
  return onPage() ? [...document.querySelectorAll(NPC)].filter(visible) : [];
}

function popovers() {
  return [...document.querySelectorAll(POPOVER)].filter(p =>
    visible(p) && p.textContent.includes('Complete mission'));
}

function number(text) {
  return text?.trim() ? Number(text.trim().replace(/,/g, '')) : NaN;
}

function value(popup, icon) {
  const group = popup.querySelector(`img[src*="/assets/${icon}-"]`)
    ?.closest('.mantine-Group-root');
  return number((group?.querySelector('p') || group?.parentElement?.querySelector('p'))?.textContent);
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

function reset(delay) {
  revision++;
  missions.clear();
  scanAt = Date.now() + delay;
  document.querySelectorAll(`.${BEST}`).forEach(el => el.classList.remove(BEST));
}

function highlight(list) {
  const ready = list.length && list.every(npc => missions.has(key(npc)));
  const hud = document.body.innerText.match(/\bEnergy\s*:\s*([\d,]+(?:\.\d+)?)/i);
  const available = hud ? number(hud[1]) : Infinity;
  let best = null;

  if (ready) {
    for (const npc of list) {
      const mission = missions.get(key(npc));
      if (mission.energy <= available &&
          (!best || mission.ratio > missions.get(key(best)).ratio)) best = npc;
    }
  }

  list.forEach(npc => npc.classList.toggle(BEST, npc === best));
}

async function scan(list, token) {
  scanning = true;
  try {
    for (const npc of list) {
      if (token !== revision || !npc.isConnected || !onPage()) break;
      mouse(npc, 'mouseover');
      try {
        for (let i = 0; i < 15; i++) {
          await wait(100);
          if (token !== revision) break;
          if (popovers().some(popup => read(npc, popup))) break;
          if (i === 6) mouse(npc, 'mouseenter');
        }
      } finally {
        mouse(npc, 'mouseout');
        mouse(npc, 'mouseleave');
      }
      await wait(600);
    }

    if (token === revision) {
      console.table([...missions.values()]);
      if (list.some(npc => !missions.has(key(npc)))) {
        console.warn('[Mafia XP] Missing missions. Hover over the remaining NPCs manually.');
      }
    }
  } catch (error) {
    console.warn('[Mafia XP]', error);
  } finally {
    scanning = false;
  }
}

function tick() {
  const list = npcs();
  const current = list.map(key).sort().join('|');

  if (current !== map) {
    map = current;
    reset(800);
  }
  if (!list.length) return;

  const open = popovers();
  const modal = [...document.querySelectorAll('.mantine-Modal-content')].some(visible);

  if (!scanning && scanAt && Date.now() >= scanAt &&
      (!AUTO_HOVER || (!open.length && !modal && !document.hidden))) {
    scanAt = 0;
    if (AUTO_HOVER) scan(list, revision);
  }

  if (!scanning && !scanAt) {
    for (const popup of open) list.some(npc => read(npc, popup));
  }

  highlight(list);
}

document.addEventListener('click', event => {
  if (event.isTrusted && onPage() &&
      (event.target.closest?.(NPC) || popovers().length)) reset(1800);
}, true);

setInterval(tick, 400);
tick();

const NPC = 'img[data-tutorial^="giver-"]';
const POPOVER = '.mantine-Popover-dropdown';
const BEST = 'mafia-xp-best';
const SCANNING = 'mafia-xp-scanning';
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

function visible(el, ignoreOpacity = false) {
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
  document.documentElement.classList.add(SCANNING);

  try {
    for (let i = 0; i < list.length; i++) {
      const npc = list[i];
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
      if (i < list.length - 1) await wait(60);
    }

    if (token === revision) {
      highlight(npcs());
      console.table([...missions.values()]);
      if (list.some(npc => !missions.has(key(npc)))) {
        console.warn('[Mafia XP] Missing missions. Hover over the remaining NPCs manually.');
      }
    }
  } catch (error) {
    console.warn('[Mafia XP]', error);
  } finally {
    const end = performance.now() + 400;
    while (token === revision && popovers(true).length && performance.now() < end) {
      await wait(25);
    }
    document.documentElement.classList.remove(SCANNING);
    scanning = false;
  }
}

function tick() {
  const list = npcs();
  const current = list.map(key).sort().join('|');

  if (current !== map) {
    map = current;
    reset(150);
  }
  if (!list.length) return;

  const open = popovers();
  const modal = [...document.querySelectorAll('.mantine-Modal-content')].some(el => visible(el));

  if (!scanning && scanAt && Date.now() >= scanAt && !open.length && !modal && !document.hidden) {
    scanAt = 0;
    scan(list, revision);
  }

  if (!scanning && !scanAt) {
    for (const popup of open) list.some(npc => read(npc, popup));
  }

  highlight(list);
}

document.addEventListener('pointerover', event => {
  if (event.isTrusted && scanning && event.target.closest?.(NPC)) reset(150);
}, true);

document.addEventListener('click', event => {
  if (event.isTrusted && onPage() &&
      (event.target.closest?.(NPC) || popovers().length)) reset(1800);
}, true);

setInterval(tick, 200);
tick();

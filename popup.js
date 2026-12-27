const toggle = document.querySelector('#toggle');
const on = document.querySelector('#on');
const off = document.querySelector('#off');
const status = document.querySelector('#status');
const drinks = document.querySelector('#drinks');
const dailyWarning = document.querySelector('#daily-warning');
const modes = [...document.querySelectorAll('.mode')];
let pending = 0;
let queue = Promise.resolve();
let tabId = null;
const PROTOCOL = 13;

function update(type = 'status', mode, refreshDrinks = false) {
  if (type === 'status' && pending) return;
  pending++;
  queue = queue.then(() => request(type, mode, refreshDrinks)).finally(() => pending--);
  return queue;
}

async function request(type, mode, refreshDrinks) {
  try {
    if (tabId === null) {
      const [tab] = await chrome.tabs.query({active: true, currentWindow: true});
      tabId = tab.id;
    }
    const state = await chrome.tabs.sendMessage(tabId, {mafiaXP: type, mode, refreshDrinks}, {frameId: 0});
    if (state?.protocol !== PROTOCOL || !['xp', 'cash', 'activity'].includes(state.optimization)) {
      throw new Error('Extension updated. Refresh The Godfather page to enable the new controls.');
    }
    if (type === 'optimization' && state.optimization !== mode) {
      throw new Error('Optimization change was not confirmed. Refresh the game and try again.');
    }
    toggle.textContent = state.running ? 'Stop' : 'Auto Missions';
    toggle.classList.toggle('running', state.running);
    toggle.disabled = !state.running && !state.canStart;
    on.disabled = off.disabled = false;
    for (const button of modes) {
      button.disabled = false;
      button.setAttribute('aria-pressed', String(button.dataset.mode === state.optimization));
    }
    on.setAttribute('aria-pressed', String(state.autoRefill));
    off.setAttribute('aria-pressed', String(!state.autoRefill));
    const paidLimit = state.dailyDrinks != null && state.dailyDrinks >= 10;
    const extra = paidLimit && state.freeDrinks > 0 ? `+${state.freeDrinks}` : '';
    const limitReached = paidLimit && state.freeDrinks === 0;
    drinks.textContent = `${state.dailyDrinks ?? '—'}${extra}/10`;
    drinks.classList.toggle('limit-reached', limitReached);
    dailyWarning.hidden = !paidLimit;
    dailyWarning.classList.toggle('limit-reached', limitReached);
    dailyWarning.textContent = limitReached
      ? 'You have reached your daily drinks limit (10/10).'
      : extra ? `Paid drinks limit reached. ${state.freeDrinks} free drink(s) available.`
      : 'Paid drinks limit reached. Free drinks not checked yet.';
    for (const key of ['cash', 'xp', 'missions']) {
      document.getElementById(key).textContent = (state.stats?.[key] ?? 0).toLocaleString('en-US');
    }
    status.textContent = state.status;
    status.hidden = limitReached && /^Daily drinks limit reached/i.test(state.status || '');
    if (type === 'toggle' && state.running) window.close();
  } catch (error) {
    toggle.disabled = on.disabled = off.disabled = true;
    modes.forEach(button => { button.disabled = true; });
    dailyWarning.hidden = true;
    drinks.classList.toggle('limit-reached', false);
    status.hidden = false;
    status.textContent = /^(Extension updated|Optimization change)/.test(error.message) ? error.message : 'Open or refresh The Godfather page.';
  }
}

toggle.addEventListener('click', () => update('toggle'));
on.addEventListener('click', () => update('refillOn'));
off.addEventListener('click', () => update('refillOff'));
modes.forEach(button => button.addEventListener('click', () => update('optimization', button.dataset.mode)));
update('status', undefined, true);
setInterval(() => update(), 1000);

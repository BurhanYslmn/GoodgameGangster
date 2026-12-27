const toggle = document.querySelector('#toggle');
const on = document.querySelector('#on');
const off = document.querySelector('#off');
const status = document.querySelector('#status');
const drinks = document.querySelector('#drinks');
const dailyWarning = document.querySelector('#daily-warning');
let busy = false;

async function update(type = 'status') {
  if (busy) return;
  busy = true;
  try {
    const [tab] = await chrome.tabs.query({active: true, currentWindow: true});
    const state = await chrome.tabs.sendMessage(tab.id, {mafiaXP: type});
    toggle.textContent = state.running ? 'Stop' : 'Auto Missions';
    toggle.classList.toggle('running', state.running);
    toggle.disabled = !state.running && !state.canStart;
    on.disabled = off.disabled = false;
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
  } catch {
    toggle.disabled = on.disabled = off.disabled = true;
    dailyWarning.hidden = true;
    drinks.classList.toggle('limit-reached', false);
    status.hidden = false;
    status.textContent = 'Open or refresh The Godfather page.';
  } finally {
    busy = false;
  }
}

toggle.addEventListener('click', () => update('toggle'));
on.addEventListener('click', () => update('refillOn'));
off.addEventListener('click', () => update('refillOff'));
update();
setInterval(() => update(), 1000);

const toggle = document.querySelector('#toggle');
const on = document.querySelector('#on');
const off = document.querySelector('#off');
const status = document.querySelector('#status');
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
    document.getElementById('drinks').textContent = `${state.dailyDrinks ?? '—'}/10`;
    for (const key of ['cash', 'xp', 'missions']) {
      document.getElementById(key).textContent = (state.stats?.[key] ?? 0).toLocaleString('en-US');
    }
    status.textContent = state.status;
    if (type === 'toggle' && state.running) window.close();
  } catch {
    toggle.disabled = on.disabled = off.disabled = true;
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

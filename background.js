const sessions = new Map();
const PORT = 'mafia-xp-background-v10';
const ORIGIN = 'https://mafiareborn.com';

function allowed(sender) {
  return Number.isInteger(sender?.tab?.id) && sender.frameId === 0 &&
    sender.url?.startsWith(`${ORIGIN}/`);
}

function send(port, message) {
  try { port.postMessage(message); } catch {}
}

function errorText(error) {
  return error?.message || String(error || 'Unknown error.');
}

async function startSession(session) {
  try {
    await chrome.debugger.attach(session.target, '1.3');
    session.attached = true;
  } catch (error) {
    throw new Error(`Debugger attach failed: ${errorText(error)}`);
  }
  if (session.cancelled) throw new Error('Background session cancelled.');
  try {
    await chrome.debugger.sendCommand(session.target, 'Emulation.setFocusEmulationEnabled', {enabled: true});
  } catch (error) {
    throw new Error(`Focus emulation failed: ${errorText(error)}`);
  }
  if (session.cancelled) throw new Error('Background session cancelled.');
}

// Track the actual tab/window independently of emulated document visibility.
async function refreshVisibility(session) {
  if (session.cancelled || session.checkingVisibility) return;
  session.checkingVisibility = true;
  try {
    const tab = await chrome.tabs.get(session.tabId);
    const win = await chrome.windows.get(tab.windowId);
    session.inBackground = !tab.active || !win.focused || win.state === 'minimized';
  } catch {} finally {
    session.checkingVisibility = false;
  }
}

function startClock(session) {
  let count = 0;
  session.pulseTimer = setInterval(() => {
    if (session.cancelled) return;
    if (++count % 8 === 0) refreshVisibility(session);
    send(session.port, {type: 'pulse', background: !!session.inBackground});
  }, 125);
}

function endSession(session) {
  if (session.closing) return session.closing;
  session.cancelled = true;
  clearInterval(session.pulseTimer);
  session.closing = (async () => {
    try { await session.ready; } catch {}
    if (session.attached) {
      try { await chrome.debugger.sendCommand(session.target, 'Emulation.setFocusEmulationEnabled', {enabled: false}); } catch {}
      if (session.attached) {
        try { await chrome.debugger.detach(session.target); } catch {}
      }
    }
    if (sessions.get(session.tabId) === session) sessions.delete(session.tabId);
  })();
  return session.closing;
}

function sessionLost(session, reason) {
  if (session.cancelled) return;
  send(session.port, {type: 'lost', error: reason});
  endSession(session);
}

chrome.debugger.onDetach.addListener((target, reason) => {
  const session = sessions.get(target.tabId);
  if (!session) return;
  session.attached = false;
  sessionLost(session, reason);
});

chrome.tabs.onUpdated.addListener((tabId, change) => {
  const session = sessions.get(tabId);
  if (session && change.url && !change.url.startsWith(`${ORIGIN}/`)) sessionLost(session, 'navigation');
});

chrome.tabs.onRemoved.addListener(tabId => {
  const session = sessions.get(tabId);
  if (session) endSession(session);
});

chrome.runtime.onConnect.addListener(port => {
  if (port.name !== PORT) return;
  const sender = port.sender;
  let session = null;
  let started = false;
  let disconnected = false;
  port.onDisconnect.addListener(() => {
    disconnected = true;
    if (session) endSession(session);
  });
  port.onMessage.addListener(message => {
    if (disconnected || started) return;
    started = true;
    if (!allowed(sender) || !new URL(sender.url).pathname.startsWith('/game/godfather')) {
      send(port, {type: 'error', error: 'Open and refresh The Godfather page.'});
      return;
    }
    if (message?.type !== 'start' || !Number.isSafeInteger(message.runId)) {
      send(port, {type: 'error', error: 'Invalid background request. Reload the extension and game.'});
      return;
    }
    const tabId = sender.tab.id;
    if (sessions.has(tabId)) {
      send(port, {type: 'error', error: 'Background session is already active. Stop the previous run or reload the game.'});
      return;
    }
    session = {tabId, port, target: {tabId}, attached: false, cancelled: false};
    sessions.set(tabId, session);
    session.ready = startSession(session);
    session.ready.then(async () => {
      await refreshVisibility(session);
      if (session.cancelled) return;
      send(port, {type: 'ready', background: !!session.inBackground});
      startClock(session);
    }, async error => {
      const cancelled = session.cancelled;
      await endSession(session);
      if (!cancelled && !disconnected) send(port, {type: 'error', error: errorText(error)});
    });
  });
});

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (!allowed(sender)) return;
  const ms = message?.mafiaXPWait;
  if (Number.isFinite(ms) && ms >= 0 && ms <= 5000) {
    setTimeout(() => respond({ok: true}), ms);
    return true;
  }
});

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  const ms = message.mafiaXPWait;
  if (!sender.tab || !Number.isFinite(ms) || ms < 0 || ms > 5000) return;
  setTimeout(() => respond({ok: true}), ms);
  return true;
});

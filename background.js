// Own Words v3 service worker.

const DEFAULTS = {
  voiceURI: '',
  rate: 1,
  pitch: 1,
  language: '',
  hotkeyEnabled: true,
  longPressMs: 350,
  advanceAfterInsert: true,
  spokenPunctuation: true
};

chrome.runtime.onInstalled.addListener(async () => {
  try {
    const current = await chrome.storage.sync.get(Object.keys(DEFAULTS));
    const toSet = {};
    for (const [k, v] of Object.entries(DEFAULTS)) {
      if (current[k] === undefined) toSet[k] = v;
    }
    if (Object.keys(toSet).length) await chrome.storage.sync.set(toSet);
  } catch (err) {
    console.error('Own Words: could not set defaults', err);
  }
});

// Frames other than the top one cannot draw the panel, so they pass their
// hotkey events up to the top frame of the same tab.
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg && msg.type === 'OW_TO_TOP' && sender.tab) {
    chrome.tabs.sendMessage(sender.tab.id, msg.payload, { frameId: 0 }).catch(() => {});
    sendResponse({ ok: true });
  }
  return false;
});

(() => {
  'use strict';
  const DEFAULTS = { voiceURI: '', rate: 1, pitch: 1, language: '', hotkeyEnabled: true, longPressMs: 350,
                     advanceAfterInsert: true, spokenPunctuation: true };
  const $ = (id) => document.getElementById(id);
  const msg = $('msg');
  const voiceSel = $('voice');
  const rate = $('rate');
  const langSel = $('language');
  const hotkey = $('hotkey');
  const longPress = $('longPress');
  const advance = $('advance');
  const punct = $('punct');
  const dict = $('dictionary');

  const setMsg = (t) => { msg.textContent = t; };
  const showRate = (v) => { $('rateOut').textContent = Number(v).toFixed(2) + '×'; };

  function fillVoices(selected) {
    const voices = speechSynthesis.getVoices();
    if (!voices.length) return;
    voiceSel.textContent = '';
    voiceSel.append(new Option('Best available (auto)', ''));
    voices
      .slice()
      .sort((a, b) => a.lang.localeCompare(b.lang) || a.name.localeCompare(b.name))
      .forEach((v) => voiceSel.append(new Option(`${v.name} (${v.lang})`, v.voiceURI)));
    voiceSel.value = selected || '';
    if (voiceSel.value !== (selected || '')) voiceSel.value = '';
  }

  chrome.storage.sync.get(DEFAULTS, (raw) => {
    const s = { ...DEFAULTS, ...raw };
    rate.value = s.rate;
    showRate(s.rate);
    langSel.value = s.language || '';
    hotkey.checked = !!s.hotkeyEnabled;
    longPress.value = String(s.longPressMs || 350);
    advance.checked = !!s.advanceAfterInsert;
    punct.checked = !!s.spokenPunctuation;
    fillVoices(s.voiceURI);
    speechSynthesis.onvoiceschanged = () => fillVoices(s.voiceURI);
  });
  chrome.storage.local.get({ dictionary: [] }, (r) => {
    dict.value = Array.isArray(r.dictionary) ? r.dictionary.join('\n') : '';
  });

  const save = (patch) => chrome.storage.sync.set(patch);
  voiceSel.addEventListener('change', () => save({ voiceURI: voiceSel.value }));
  rate.addEventListener('input', () => { showRate(rate.value); save({ rate: Number(rate.value) }); });
  langSel.addEventListener('change', () => save({ language: langSel.value }));
  hotkey.addEventListener('change', () => save({ hotkeyEnabled: hotkey.checked }));
  longPress.addEventListener('change', () => save({ longPressMs: Number(longPress.value) }));
  advance.addEventListener('change', () => save({ advanceAfterInsert: advance.checked }));
  punct.addEventListener('change', () => save({ spokenPunctuation: punct.checked }));
  dict.addEventListener('change', () => {
    const terms = dict.value.split('\n').map((t) => t.trim()).filter(Boolean).slice(0, 500);
    chrome.storage.local.set({ dictionary: terms });
  });

  $('testBtn').addEventListener('click', () => {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance('Own Words is ready. This is how your text will sound.');
    const v = speechSynthesis.getVoices().find((x) => x.voiceURI === voiceSel.value);
    if (v) { u.voice = v; u.lang = v.lang; }
    u.rate = Number(rate.value);
    u.volume = 1;
    speechSynthesis.speak(u);
  });

  $('openBtn').addEventListener('click', async () => {
    setMsg('');
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!tab || !tab.id || !/^https?:\/\//.test(tab.url || '')) {
        setMsg('This page does not allow extensions. Open a normal website.');
        return;
      }
      await chrome.tabs.sendMessage(tab.id, { type: 'OW_OPEN' }, { frameId: 0 });
      window.close();
    } catch (_) {
      setMsg('Reload this webpage once, then open Own Words again.');
    }
  });
})();

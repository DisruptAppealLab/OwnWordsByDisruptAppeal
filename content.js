/* Own Words v3: content script. It runs in every frame. The panel is drawn in the top frame only. */
(() => {
  'use strict';
  if (window.__owWords3) return;
  window.__owWords3 = true;

  const lib = globalThis.OwnWordsLib;
  const IS_TOP = window.top === window;
  const DEFAULTS = { voiceURI: '', rate: 1, pitch: 1, language: '', hotkeyEnabled: true, longPressMs: 350,
                     advanceAfterInsert: true, spokenPunctuation: true };
  let settings = { ...DEFAULTS };
  try {
    chrome.storage.sync.get(DEFAULTS, (s) => { settings = { ...DEFAULTS, ...s }; });
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'sync') return;
      for (const k of Object.keys(changes)) settings[k] = changes[k].newValue;
    });
  } catch (_) { /* extension reloaded; keep defaults */ }

  let dictionary = [];
  try {
    chrome.storage.local.get({ dictionary: [] }, (r) => { dictionary = Array.isArray(r.dictionary) ? r.dictionary : []; });
    chrome.storage.onChanged.addListener((c, area) => {
      if (area === 'local' && c.dictionary) dictionary = Array.isArray(c.dictionary.newValue) ? c.dictionary.newValue : [];
    });
  } catch (_) { /* ignore */ }

  /* ------------------------------------------------------------------ icons (flat line SVG) */

  const ICON = {
    speaker: '<path d="M11 5 6 9H2v6h4l5 4V5Z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M19 5a10 10 0 0 1 0 14"/>',
    pencil: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
    keyboard: '<rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10"/>',
    mic: '<path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><path d="M12 19v3"/>',
    stop: '<rect x="6" y="6" width="12" height="12" rx="2"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    page: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6"/>',
    para: '<path d="M4 6h16M4 12h10M4 18h14"/>',
    retry: '<path d="M3 12a9 9 0 1 0 9-9 9.8 9.8 0 0 0-6.7 2.7L3 8"/><path d="M3 3v5h5"/>'
  };
  const svg = (name) =>
    `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" ` +
    `stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[name]}</svg>`;

  /* ------------------------------------------------------------------ panel markup and styles */

  const CSS = `
    :host { all: initial; }
    *, *::before, *::after { box-sizing: border-box; }
    [hidden] { display: none !important; }
    .chip { position: fixed; z-index: 2147483646; display: inline-flex; align-items: center; gap: 6px; height: 32px;
      padding: 0 13px; border: 0; border-radius: 999px; background: #2563EB; color: #fff; cursor: pointer;
      font: 600 12px/1 "Segoe UI", system-ui, sans-serif; box-shadow: 0 8px 20px -4px rgba(37,99,235,.42); }
    .panel { position: fixed; right: 20px; bottom: 20px; z-index: 2147483647; width: 420px;
      max-width: calc(100vw - 40px); padding: 14px; background: #fff; color: #1B2233; border-radius: 26px;
      box-shadow: 0 18px 44px -8px rgba(20,27,41,.24), 0 0 0 1px rgba(20,27,41,.08);
      font: 14px/1.45 "Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif; }
    header { display: flex; align-items: center; gap: 10px; height: 34px; padding: 0 4px; }
    .brand { display: flex; align-items: center; gap: 8px; font-size: 12px; font-weight: 800; letter-spacing: .06em; }
    .logo { width: 14px; height: 14px; border-radius: 4px; background: #2563EB; }
    .ver { font-size: 11px; font-weight: 600; color: #5B6577; letter-spacing: 0; }
    .pill { display: none; align-items: center; gap: 8px; height: 26px; padding: 0 11px 0 9px; border-radius: 999px;
      background: #FDECEC; color: #DC2626; font-size: 12px; font-weight: 700; }
    .panel[data-view="listening"] .pill { display: inline-flex; }
    .panel[data-view="listening"] .brand { display: none; }
    .bars { display: inline-flex; align-items: center; gap: 2px; height: 12px; }
    .bars i { width: 3px; height: 4px; border-radius: 2px; background: #DC2626; animation: eq 1s ease-in-out infinite; }
    .bars i:nth-child(2) { animation-delay: .15s; }
    .bars i:nth-child(3) { animation-delay: .3s; }
    @keyframes eq { 0%, 100% { height: 4px; } 50% { height: 12px; } }
    .spacer { margin-left: auto; }
    .icon { display: grid; place-items: center; width: 28px; height: 28px; border: 0; border-radius: 8px;
      background: transparent; color: #5B6577; cursor: pointer; }
    .icon:hover { background: #F3F5F9; color: #1B2233; }
    .btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; height: 38px; padding: 0 14px;
      border-radius: 12px; border: 1px solid #E3E1DA; background: #fff; color: #1B2233; cursor: pointer;
      font: 600 13px "Segoe UI", system-ui, sans-serif; white-space: nowrap; }
    .btn:hover { background: #F6F7FA; }
    .btn.primary { background: #2563EB; border-color: #2563EB; color: #fff; }
    .btn.primary:hover { background: #1D4ED8; border-color: #1D4ED8; }
    .btn.ghost { border-color: transparent; background: transparent; color: #5B6577; }
    .btn.small { height: 30px; padding: 0 10px; font-size: 12px; }
    .btn.tab { flex-direction: row; height: 40px; }
    .btn.tab.on { background: #DCE7FF; border-color: #B9CFFF; color: #1E40AF; }
    .btn:disabled { opacity: .45; cursor: default; }
    .tabs { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin: 10px 0 12px; }
    .stage { min-height: 230px; display: flex; flex-direction: column; padding: 20px; border: 1px solid #E3E1DA;
      border-radius: 18px; background: #FBFBFD; }
    .excerpt { margin: 0; max-height: 220px; overflow: auto; white-space: pre-wrap;
      font: 600 24px/1.25 "Segoe UI Variable Display", "Segoe UI", system-ui, sans-serif; letter-spacing: -.01em; }
    .transcript { margin: 0; min-height: 80px; white-space: pre-wrap;
      font: 400 19px/1.5 Georgia, "Iowan Old Style", "Newsreader", serif; }
    .transcript .interim { color: #8A93A5; font-style: italic; }
    .caret { display: inline-block; width: 2px; height: 1.1em; margin-left: 2px; vertical-align: -.18em;
      background: #2563EB; animation: blink 1s steps(2) infinite; }
    @keyframes blink { 50% { opacity: 0; } }
    .hint { margin: auto 0 0; padding-top: 12px; font-size: 12px; color: #5B6577; }
    .progress { height: 4px; background: #E8ECF3; border-radius: 4px; overflow: hidden; margin-top: auto; }
    .progress i { display: block; height: 100%; width: 0; background: #2563EB; transition: width .2s; }
    .label { font-size: 12px; font-weight: 700; color: #5B6577; }
    .review { display: flex; flex-direction: column; gap: 8px; }
    textarea { width: 100%; min-height: 150px; padding: 12px 14px; border: 1px solid #E3E1DA; border-radius: 12px;
      color: #1B2233; background: #fff; resize: vertical; font: 400 17px/1.5 Georgia, "Iowan Old Style", serif; }
    textarea:focus { outline: 2px solid #2563EB; outline-offset: 1px; border-color: transparent; }
    .approval { font-size: 11px; font-weight: 700; color: #2563EB; }
    .hints { margin: 0; padding: 8px 10px; border-radius: 10px; background: #FFF4DB; color: #6B4300; font-size: 12px; }
    .orig { font-size: 12px; color: #5B6577; }
    .orig summary { cursor: pointer; font-weight: 600; }
    .orig p { margin: 6px 0 0; white-space: pre-wrap; color: #1B2233; font: 400 14px/1.5 Georgia, serif; }
    .controls { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-top: 12px; }
    .sep { width: 1px; height: 26px; background: #E3E1DA; margin: 0 2px; }
    .speed { display: none; align-items: center; gap: 10px; margin-top: 10px; font-size: 12px; color: #5B6577; }
    .panel[data-view="choose"] .speed, .panel[data-view="after"] .speed { display: flex; }
    .speed input { flex: 1; accent-color: #2563EB; }
    .speed output { min-width: 44px; text-align: right; font-variant-numeric: tabular-nums; }
    .status { min-height: 18px; margin: 8px 4px 0; font-size: 12px; color: #5B6577; text-align: center; }
    button:focus-visible { outline: 2px solid #2563EB; outline-offset: 2px; }
    @media (prefers-reduced-motion: reduce) { *, *::before, *::after { animation: none !important; transition: none !important; } }
  `;

  const MARKUP = `
    <button class="chip" data-act="chip" hidden>${svg('speaker')}<span>Read aloud</span></button>
    <section class="panel" role="dialog" aria-label="Own Words" data-view="choose" hidden>
      <header>
        <div class="brand"><span class="logo" aria-hidden="true"></span>OWN WORDS <span class="ver">3.3.0</span></div>
        <div class="pill"><span class="bars" aria-hidden="true"><i></i><i></i><i></i></span><span>Listening</span></div>
        <span class="spacer"></span>
        <button class="btn ghost small" data-act="undo" hidden>${svg('retry')}<span>Undo</span></button>
        <button class="icon" data-act="close" aria-label="Close">${svg('x')}</button>
      </header>

      <div class="tabs view" data-view="choose">
        <button class="btn tab" data-act="read-selection">${svg('speaker')}<span>Selection</span></button>
        <button class="btn tab" data-act="read-paragraph">${svg('para')}<span>Paragraph</span></button>
        <button class="btn tab" data-act="read-page">${svg('page')}<span>Whole page</span></button>
      </div>

      <div class="stage">
        <p class="excerpt" data-role="excerpt" hidden></p>
        <div class="view" data-view="speaking"><div class="progress"><i data-role="bar"></i></div></div>
        <p class="transcript view" data-view="listening" data-role="live" aria-live="polite"></p>
        <div class="review view" data-view="review">
          <div class="label">Check your words, then insert</div>
          <textarea data-role="reviewText" rows="5" aria-label="Your words (editable before insert)"></textarea>
          <div class="approval">Human approval required</div>
          <p class="hints" data-role="hints" hidden></p>
          <details class="orig"><summary>Original</summary><p data-role="orig"></p></details>
        </div>
        <div class="view" data-view="typing">
          <textarea data-role="typeText" rows="5" aria-label="Type your version"></textarea>
        </div>
        <p class="hint view" data-view="listening">Hold the tilde key (~) and speak. Let go to finish.</p>
      </div>

      <label class="speed">
        <span>Speed</span>
        <input type="range" min="0.6" max="1.6" step="0.05" data-role="rate" aria-label="Reading speed">
        <output data-role="rateOut"></output>
      </label>
      <div class="controls view" data-view="choose">
        <button class="btn primary" data-act="speak-over">${svg('mic')}<span>Speak over</span></button>
        <button class="btn ghost" data-act="done">Done</button>
      </div>
      <div class="controls view" data-view="after">
        <button class="btn primary" data-act="speak-over">${svg('mic')}<span>Speak over</span></button>
        <button class="btn" data-act="read-again">${svg('retry')}<span>Read aloud</span></button>
        <span class="sep"></span>
        <button class="btn ghost" data-act="edit">${svg('pencil')}<span>Edit</span></button>
        <button class="btn ghost" data-act="type">${svg('keyboard')}<span>Type</span></button>
        <button class="btn ghost" data-act="done">Done</button>
      </div>
      <div class="controls view" data-view="speaking">
        <button class="btn primary" data-act="stop">${svg('stop')}<span>Stop</span></button>
      </div>
      <div class="controls view" data-view="listening">
        <button class="btn primary" data-act="finish-listen" style="flex:1">${svg('stop')}<span>Finish</span></button>
      </div>
      <div class="controls view" data-view="review">
        <button class="btn primary" data-act="insert">${svg('check')}<span>Insert</span></button>
        <button class="btn" data-act="again">${svg('mic')}<span>Speak again</span></button>
        <button class="btn ghost" data-act="discard">Discard</button>
      </div>
      <div class="controls view" data-view="typing">
        <button class="btn primary" data-act="insert-typed">${svg('check')}<span>Insert</span></button>
        <button class="btn ghost" data-act="back">Back</button>
      </div>

      <p class="status" data-role="status" role="status"></p>
    </section>`;

  const ERRORS = {
    'not-allowed': 'Microphone blocked. Click the lock icon in the address bar and allow the microphone.',
    'service-not-allowed': 'Microphone blocked. Click the lock icon in the address bar and allow the microphone.',
    'audio-capture': 'No microphone found. Connect one and try again.',
    network: 'Speech recognition needs an internet connection.'
  };
  const PARA_SEL = 'p, li, h1, h2, h3, h4, h5, h6, blockquote, pre, figcaption, div[data-block="true"]';
  const BLOCK_SEL = 'p, li, h1, h2, h3, h4, h5, h6, blockquote, pre';
  const EDIT_BLOCK_SEL = 'p, li, h1, h2, h3, h4, h5, h6, blockquote, pre, div[data-block="true"]';
  const SKIP_SEL = 'nav, header, footer, aside, form, button, script, style, noscript, svg, iframe, ' +
    '[aria-hidden="true"], [role=navigation], [role=banner], [role=complementary], [role=contentinfo], ' +
    '[role=dialog], [role=alert]';

  /* ------------------------------------------------------------------ state */

  let ui = null;                // { host, shadow, panel, chip } (top frame only)
  let panelOpen = false;
  let sel = null;               // { text, target, rect, anchor } from the current selection
  let working = { target: null };
  let lastRead = '';
  let speakToken = 0;
  let heldTop = false;
  let longTimer = 0;
  let listening = false;
  let sessionOpen = false;
  let recog = null;
  let transcript = '';
  let committed = '';           // words from earlier recognition sessions in this hold
  let finishTimer = 0;
  const undoStack = [];         // recent inserts, newest last (session only)

  const q = (sel_) => ui.shadow.querySelector(sel_);
  const setView = (name) => {
    ui.shadow.querySelectorAll('.view').forEach((v) => { v.hidden = v.dataset.view !== name; });
    ui.panel.dataset.view = name;
  };
  const setStatus = (t) => { q('[data-role=status]').textContent = t; };

  const isFieldEl = (el) => !!el && (el.tagName === 'TEXTAREA' ||
    (el.tagName === 'INPUT' && /^(text|search|email|url|tel|)$/i.test(el.type || '')));

  /* ------------------------------------------------------------------ building the UI (top frame only) */

  function buildUI() {
    const host = document.createElement('div');
    host.id = 'own-words-root';
    const shadow = host.attachShadow({ mode: 'closed' });
    shadow.innerHTML = `<style>${CSS}</style>${MARKUP}`;
    document.documentElement.appendChild(host);
    ui = { host, shadow, panel: shadow.querySelector('.panel'), chip: shadow.querySelector('.chip') };

    shadow.addEventListener('click', onAct);
    shadow.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && panelOpen) closePanel();
      e.stopPropagation(); // typing in the panel must not trigger page shortcuts or the tilde hotkey
    });
    ui.chip.addEventListener('mousedown', (e) => e.preventDefault()); // keep the page selection
    q('[data-role=rate]').addEventListener('input', (e) => {
      settings.rate = Number(e.target.value);
      q('[data-role=rateOut]').textContent = settings.rate.toFixed(2) + '×';
      chrome.storage.sync.set({ rate: settings.rate }).catch?.(() => {});
    });
    setView('choose');
  }

  function showChip(rect) {
    if (!ui || !rect || (!rect.width && !rect.height)) return;
    ui.chip.style.left = Math.max(8, rect.left) + 'px';
    ui.chip.style.top = Math.max(8, rect.bottom + 6) + 'px';
    ui.chip.hidden = false;
  }
  const hideChip = () => { if (ui) ui.chip.hidden = true; };

  function openPanel() {
    panelOpen = true;
    ui.panel.hidden = false;
    hideChip();
  }

  function closePanel(stop = true) {
    if (stop) stopSpeaking();
    if (listening || sessionOpen) abortListen();
    panelOpen = false;
    ui.panel.hidden = true;
    working = { target: null };
  }

  function togglePanel() {
    if (panelOpen) closePanel();
    else showChoose();
  }

  function showChoose() {
    openPanel();
    refreshUndo();
    setView('choose');
    const hasSel = !!(sel && sel.text);
    q('[data-act=read-selection]').disabled = !hasSel;
    q('[data-act=read-selection]').classList.toggle('on', hasSel);
    setStatus(hasSel ? 'Selection ready' : 'Select text, or pick below');
    const exc = q('[data-role=excerpt]');
    exc.hidden = true;
    exc.textContent = '';
    q('[data-role=rate]').value = String(settings.rate || 1);
    q('[data-role=rateOut]').textContent = (Number(settings.rate) || 1).toFixed(2) + '×';
  }

  /* ------------------------------------------------------------------ actions */

  const ACTIONS = {
    chip: () => { if (sel) working = { target: sel.target }; showChoose(); },
    close: () => closePanel(),
    done: () => closePanel(),
    'read-selection': () => {
      if (!sel) return;
      working = { target: sel.target };
      readText(sel.text);
    },
    'read-paragraph': () => {
      const info = paragraphInfo();
      if (!info.text) { setStatus('No paragraph found here.'); return; }
      const target = info.el ? (blockTarget(info.el) || (sel ? sel.target : captureTarget())) : (sel ? sel.target : captureTarget());
      working = { target, block: info.el || null, original: info.text };
      readText(info.text);
    },
    'read-page': () => {
      const t = pageText();
      if (!t) {
        setStatus(location.hostname.includes('docs.google.com')
          ? 'Google Docs hides its text. Turn on screen reader support (Tools, Accessibility).'
          : 'No readable text on this page.');
        return;
      }
      working = { target: captureTarget() };
      readText(t);
    },
    stop: () => { stopSpeaking(); setView('after'); setStatus('Stopped.'); },
    'read-again': () => readText(lastRead),
    edit: () => doEdit(),
    'speak-over': () => startListen(),
    type: () => {
      q('[data-role=typeText]').value = lastRead || (sel && sel.text) || '';
      setView('typing');
      setStatus('Type your version, then insert.');
    },
    'insert-typed': () => doInsert(q('[data-role=typeText]').value),
    insert: () => doInsert(q('[data-role=reviewText]').value),
    again: () => startListen(),
    'finish-listen': () => stopListen(),
    discard: () => { setView('after'); setStatus('Discarded.'); },
    back: () => { setView('after'); setStatus('Okay, what next?'); },
    undo: () => undoLast()
  };

  function onAct(e) {
    const el = e.target.closest && e.target.closest('[data-act]');
    if (!el || !ACTIONS[el.dataset.act]) return;
    e.preventDefault();
    ACTIONS[el.dataset.act]();
  }

  /* ------------------------------------------------------------------ reading aloud */

  function stopSpeaking() {
    speakToken++;
    try { speechSynthesis.cancel(); } catch (_) { /* ignore */ }
  }

  function pickVoice() {
    const voices = speechSynthesis.getVoices();
    if (settings.voiceURI) {
      const v = voices.find((x) => x.voiceURI === settings.voiceURI);
      if (v) return v;
    }
    return lib.bestVoice(voices, settings.language || navigator.language || 'en-US');
  }

  function readText(text) {
    if (!text) return;
    lastRead = text;
    openPanel();
    setView('speaking');
    setStatus('Reading…');
    const exc = q('[data-role=excerpt]');
    exc.textContent = text.length > 180 ? text.slice(0, 180) + '…' : text;
    exc.hidden = false;
    speakChunks(text, () => {
      setView('after');
      setStatus('Finished.');
    });
  }

  function speakChunks(text, onDone) {
    stopSpeaking();
    const my = speakToken;
    const chunks = lib.splitSentences(text);
    const voice = pickVoice();
    let i = 0;
    const setBar = () => {
      const bar = q('[data-role=bar]');
      if (bar) bar.style.width = (chunks.length ? (i / chunks.length) * 100 : 100) + '%';
    };
    const next = () => {
      if (my !== speakToken) return;
      setBar();
      if (i >= chunks.length) { onDone(); return; }
      const u = new SpeechSynthesisUtterance(chunks[i++]);
      if (voice) { u.voice = voice; u.lang = voice.lang; }
      u.rate = Number(settings.rate) || 1;
      u.pitch = Number(settings.pitch) || 1;
      u.volume = 1;
      u.onend = next;
      u.onerror = (ev) => { if (ev.error !== 'canceled' && ev.error !== 'interrupted') next(); };
      speechSynthesis.speak(u);
    };
    setTimeout(next, 40);
  }

  /* ------------------------------------------------------------------ text sources */

  function inAdAncestor(node) {
    for (let el = node; el && el !== document.body; el = el.parentElement) {
      const tag = [el.id, el.getAttribute('class'), el.getAttribute('data-testid'), el.getAttribute('aria-label')]
        .filter(Boolean).join(' ');
      if (tag && lib.AD_RE.test(tag)) return true;
    }
    return false;
  }

  function collectBlocks(scope) {
    const blocks = [];
    for (const n of scope.querySelectorAll('p, h1, h2, h3, h4, h5, h6, li, blockquote, pre, td, dd, figcaption')) {
      if (n.closest(SKIP_SEL)) continue;
      if (ui && ui.host.contains(n)) continue;
      if (n.querySelector(BLOCK_SEL)) continue; // keep the innermost block only
      if (inAdAncestor(n)) continue;
      blocks.push(n.innerText || n.textContent || '');
    }
    return lib.joinBlocks(blocks, 40000);
  }

  // Whole readable text of the page: the article or main region when there is one, else the body.
  function pageText() {
    const main = document.querySelector('article, main, [role=main]');
    if (main) {
      const t = collectBlocks(main);
      if (lib.wordCount(t) >= 25) return t;
    }
    return collectBlocks(document.body);
  }

  function paragraphInfo() {
    if (sel && sel.target && sel.target.kind === 'field') {
      return { text: lib.collapse(sel.target.el.value), el: null };
    }
    const node = (sel && sel.anchor) || document.activeElement;
    if (isFieldEl(node)) return { text: lib.collapse(node.value), el: null };
    const el = node && (node.nodeType === 1 ? node : node.parentElement);
    const block = el && el.closest && el.closest(EDIT_BLOCK_SEL);
    if (!block) return { text: '', el: null };
    return { text: lib.collapse(block.innerText || block.textContent), el: block };
  }

  function readSelection() {
    const ae = document.activeElement;
    if (isFieldEl(ae) && ae.selectionStart !== null && ae.selectionEnd > ae.selectionStart) {
      const text = ae.value.slice(ae.selectionStart, ae.selectionEnd).trim();
      if (text.length < 2) return null;
      return {
        text,
        target: { kind: 'field', el: ae, start: ae.selectionStart, end: ae.selectionEnd },
        rect: ae.getBoundingClientRect(),
        anchor: ae
      };
    }
    const s = window.getSelection();
    if (!s || s.rangeCount === 0) return null;
    const text = s.toString().trim();
    if (text.length < 2) return null;
    const range = s.getRangeAt(0);
    const anchorEl = s.anchorNode && (s.anchorNode.nodeType === 1 ? s.anchorNode : s.anchorNode.parentElement);
    const ce = anchorEl && anchorEl.closest && anchorEl.closest('[contenteditable]:not([contenteditable="false"])');
    return {
      text,
      target: ce ? { kind: 'ce', el: ce, range: range.cloneRange() } : null,
      rect: range.getBoundingClientRect(),
      anchor: anchorEl
    };
  }

  let selTimer = 0;
  function updateSelection() {
    if (!ui) return;
    const info = readSelection();
    if (info) {
      sel = info;
      if (!panelOpen) showChip(info.rect);
    } else if (!panelOpen) {
      sel = null;
      hideChip();
    }
  }

  /* ------------------------------------------------------------------ writing back into the page */

  function captureTarget() {
    const ae = document.activeElement;
    if (isFieldEl(ae)) return { kind: 'field', el: ae, start: ae.selectionStart, end: ae.selectionEnd };
    if (ae && ae.isContentEditable) {
      const s = window.getSelection();
      let range = s && s.rangeCount ? s.getRangeAt(0).cloneRange() : null;
      if (!range) { range = document.createRange(); range.selectNodeContents(ae); range.collapse(false); }
      return { kind: 'ce', el: ae, range };
    }
    return null;
  }

  function copyText(text) {
    if (!text) return;
    navigator.clipboard.writeText(text).catch(() => {
      const t = document.createElement('textarea');
      t.value = text;
      t.style.position = 'fixed';
      t.style.opacity = '0';
      document.body.appendChild(t);
      t.select();
      try { document.execCommand('copy'); } catch (_) { /* ignore */ }
      t.remove();
    });
  }

  function focusTarget(t) {
    if (!t || !t.el || !t.el.isConnected) return false;
    t.el.focus({ preventScroll: true });
    if (t.kind === 'field') {
      t.el.setSelectionRange(t.start, t.end);
    } else {
      const s = window.getSelection();
      s.removeAllRanges();
      s.addRange(t.range);
    }
    return true;
  }

  function insertText(t, text) {
    if (!focusTarget(t)) return false;
    if (t.kind === 'field') {
      // Add a space when the new words follow a word with no space in between.
      const before = t.el.value.slice(0, t.start);
      const gap = before.length && !/\s$/.test(before) && !/^[.,;:!?)\]]/.test(text) ? ' ' : '';
      t.el.setRangeText(gap + text, t.start, t.end, 'end');
      t.el.dispatchEvent(new Event('input', { bubbles: true }));
      t.el.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    }
    return document.execCommand('insertText', false, text);
  }

  function editableRoot(el) {
    return el && el.closest ? el.closest('[contenteditable]:not([contenteditable="false"])') : null;
  }

  // Paragraph-sized blocks under a root: innermost only, skipping navigation and adverts.
  function paraBlocks(root) {
    const out = [];
    for (const n of root.querySelectorAll(EDIT_BLOCK_SEL)) {
      if (n.closest(SKIP_SEL) || inAdAncestor(n)) continue;
      if (n.querySelector(EDIT_BLOCK_SEL)) continue;
      if (lib.wordCount(n.innerText || n.textContent) < 3) continue;
      out.push(n);
    }
    return out;
  }

  // A target that replaces a whole paragraph (only possible inside an editor).
  function blockTarget(block) {
    const ed = editableRoot(block);
    if (!ed) return null;
    const range = document.createRange();
    range.selectNodeContents(block);
    return { kind: 'ce', el: ed, range };
  }

  function nextBlock(block) {
    const blocks = paraBlocks(editableRoot(block) || document.body);
    const i = blocks.indexOf(block);
    return i >= 0 ? (blocks[i + 1] || null) : null;
  }

  function snapshot(t) {
    if (!t) return null;
    if (t.kind === 'field') {
      return { kind: 'field', el: t.el, value: t.el.value, original: t.el.value.slice(t.start, t.end) };
    }
    return { kind: 'ce', original: t.range ? t.range.toString() : '' };
  }

  function pushUndo(entry) {
    undoStack.push(entry);
    if (undoStack.length > 10) undoStack.shift();
    refreshUndo();
  }

  function refreshUndo() {
    if (ui) q('[data-act=undo]').hidden = undoStack.length === 0;
  }

  // Put the original back. Text boxes are restored exactly if they have not changed since.
  // Rich-text editors cannot be restored safely, so the original goes to the clipboard.
  function undoLast() {
    const entry = undoStack.pop();
    refreshUndo();
    if (!entry) { setStatus('Nothing to undo.'); return; }
    if (entry.kind === 'field') {
      if (entry.el.isConnected && entry.el.value === entry.after) {
        entry.el.value = entry.before;
        entry.el.dispatchEvent(new Event('input', { bubbles: true }));
        setStatus('Undone. Your original is back.');
        return;
      }
      copyText(entry.original);
      setStatus('The text changed since. Original copied; paste it in.');
      return;
    }
    copyText(entry.original);
    setStatus('Original copied. Select the new text and paste over it.');
  }

  function advanceTo(block) {
    const text = lib.collapse(block.innerText || block.textContent);
    working = { target: blockTarget(block), block, original: text };
    readText(text);
  }

  function doInsert(raw) {
    const text = (raw || '').trim();
    if (!text) { setStatus('Nothing to insert.'); return; }
    const t = working.target;
    const before = snapshot(t);
    if (!insertText(t, text)) {
      copyText(text);
      setStatus('Copied. Click into your text and press Ctrl+V.');
      return;
    }
    if (before && before.kind === 'field') {
      pushUndo({ kind: 'field', el: before.el, before: before.value, after: before.el.value, original: before.original });
    } else if (before) {
      pushUndo({ kind: 'ce', original: before.original });
    }
    const block = working.block;
    const next = block && settings.advanceAfterInsert ? nextBlock(block) : null;
    if (next) { advanceTo(next); return; }
    const msg = block && settings.advanceAfterInsert ? 'Inserted. No more paragraphs here.' : 'Inserted.';
    working = { target: null };
    showChoose();
    setStatus(msg);
  }

  function doEdit() {
    const target = working.target;
    if (focusTarget(target)) {
      closePanel();
      return;
    }
    copyText(lastRead);
    closePanel(false);
    setStatus('Copied. Click into your text and press Ctrl+V.');
  }

  /* ------------------------------------------------------------------ speak over (speech recognition) */

  function renderLive(seg) {
    const el = q('[data-role=live]');
    el.textContent = '';
    const settled = document.createElement('span');
    settled.textContent = lib.joinSegments(committed, seg.final);
    const interim = document.createElement('span');
    interim.className = 'interim';
    interim.textContent = (settled.textContent && seg.interim ? ' ' : '') + seg.interim;
    const caret = document.createElement('span');
    caret.className = 'caret';
    el.append(settled, interim, caret);
  }


  function startListen() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    openPanel();
    if (!SR) {
      setView('after');
      setStatus('Speech needs Chrome or Edge.');
      return;
    }
    if (listening) return;
    stopSpeaking();
    if (!working.target) working.target = captureTarget();
    transcript = '';
    committed = '';
    q('[data-role=excerpt]').hidden = true;
    setView('listening');
    setStatus('Listening');
    renderLive({ final: '', interim: '' });

    listening = true;
    sessionOpen = true;
    recog = new SR();
    recog.lang = lib.recognitionLanguage(settings.language, navigator.language);
    recog.continuous = true;
    recog.interimResults = true;
    recog.onresult = (e) => {
      const seg = lib.resultsText(e.results);
      transcript = lib.joinSegments(committed, lib.joinSegments(seg.final, seg.interim));
      renderLive(seg);
    };
    recog.onerror = (e) => {
      if (e.error === 'no-speech' || e.error === 'aborted') return;
      listening = false;
      sessionOpen = false;
      setView('after');
      setStatus(ERRORS[e.error] || 'Speech error: ' + e.error);
    };
    recog.onend = () => {
      if (!sessionOpen) return;
      if (listening && heldTop) { // Chrome ends sessions by itself; keep going while the key is held
        committed = transcript;   // keep everything said so far; the new session adds to it
        try { recog.start(); } catch (_) { finishListen(); }
        return;
      }
      finishListen();
    };
    try {
      recog.start();
    } catch (_) {
      listening = false;
      sessionOpen = false;
      setView('after');
      setStatus('Could not start the microphone.');
    }
  }

  function stopListen() {
    if (!listening) return;
    listening = false;
    try { recog.stop(); } catch (_) { /* ignore */ }
    clearTimeout(finishTimer);
    finishTimer = setTimeout(finishListen, 1500); // in case the end event never arrives
  }

  function abortListen() {
    listening = false;
    sessionOpen = false;
    clearTimeout(finishTimer);
    try { recog && recog.abort(); } catch (_) { /* ignore */ }
  }

  function finishListen() {
    if (!sessionOpen) return;
    sessionOpen = false;
    listening = false;
    clearTimeout(finishTimer);
    const cleaned = lib.cleanTranscript(transcript, { spokenPunctuation: settings.spokenPunctuation, endPeriod: false });
    if (!cleaned) {
      setView('after');
      setStatus('Nothing heard. Try again.');
      return;
    }
    q('[data-role=reviewText]').value = cleaned;
    q('[data-role=orig]').textContent = lastRead || '';
    const hints = lib.dictionaryHints(cleaned, dictionary);
    const hintEl = q('[data-role=hints]');
    hintEl.textContent = hints.map((h) => '"' + h.heard + '" may be "' + h.suggest + '"').join('   ');
    hintEl.hidden = hints.length === 0;
    setView('review');
    setStatus('Check your words, then insert.');
    q('[data-role=reviewText]').focus({ preventScroll: true });
  }

  /* ------------------------------------------------------------------ the tilde (~) hotkey, in every frame */

  function handleHotkey(phase) {
    if (phase === 'down') {
      if (heldTop) return;
      heldTop = true;
      clearTimeout(longTimer);
      longTimer = setTimeout(() => { if (heldTop) startListen(); }, Number(settings.longPressMs) || 350);
    } else if (phase === 'up') {
      if (!heldTop) return;
      heldTop = false;
      clearTimeout(longTimer);
      if (listening) stopListen();
      else togglePanel();
    }
  }

  function sendHotkey(phase) {
    if (IS_TOP) handleHotkey(phase);
    else chrome.runtime.sendMessage({ type: 'OW_TO_TOP', payload: { type: 'OW_HOTKEY', phase } }).catch(() => {});
  }

  const isOwnPanelEvent = (e) => !!ui && e.composedPath().includes(ui.host);

  // Plain tilde key (no Shift). Shift+tilde still types a tilde.
  document.addEventListener('keydown', (e) => {
    if (e.code !== 'Backquote' || e.shiftKey || e.ctrlKey || e.altKey || e.metaKey) return;
    if (!settings.hotkeyEnabled || isOwnPanelEvent(e)) return;
    e.preventDefault();
    if (e.repeat) return;
    sendHotkey('down');
  }, true);

  document.addEventListener('keyup', (e) => {
    if (e.code !== 'Backquote' || !settings.hotkeyEnabled || isOwnPanelEvent(e)) return;
    e.preventDefault();
    sendHotkey('up');
  }, true);

  /* ------------------------------------------------------------------ selection tracking */

  document.addEventListener('selectionchange', () => {
    clearTimeout(selTimer);
    selTimer = setTimeout(updateSelection, 120);
  });

  /* ------------------------------------------------------------------ messages from the popup and other frames */

  if (IS_TOP) {
    chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
      if (!msg) return false;
      if (msg.type === 'OW_HOTKEY') { handleHotkey(msg.phase); return false; }
      if (msg.type === 'OW_OPEN') { showChoose(); sendResponse({ ok: true }); return false; }
      return false;
    });

    const start = () => {
      buildUI();
      updateSelection();
      try { speechSynthesis.getVoices(); } catch (_) { /* ignore */ }
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
    else start();
  }
})();

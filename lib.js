/* Own Words: pure helpers. No DOM access, so they can be tested in Node. */
(function (root) {
  'use strict';

  // Words before a command word that mean the word is being used literally
  // ("a long period of time", "the colon cancer study", "this new line of work").
  const LITERAL_BEFORE = 'a|an|the|this|that|these|those|long|short|whole|entire|my|your|his|her|our|their|about|during|for|per';
  const literalGuard = `(?<!\\b(?:${LITERAL_BEFORE})\\s+)`;
  const cmd = (words) => new RegExp(`\\s*${literalGuard}\\b(?:${words})\\b`, 'gi');

  const PUNCTUATION_COMMANDS = [
    [cmd('question mark'), '?'],
    [cmd('exclamation mark|exclamation point'), '!'],
    [cmd('full stop|period'), '.'],
    [cmd('semicolon'), ';'],
    [cmd('colon'), ':'],
    [cmd('comma'), ',']
  ];
  const NEW_PARAGRAPH = new RegExp(`\\s*${literalGuard}\\bnew paragraph\\b\\s*`, 'gi');
  const NEW_LINE = new RegExp(`\\s*${literalGuard}\\bnew line\\b\\s*`, 'gi');
  const OPEN_QUOTE = /\bopen quotation marks?\b\s*/gi;
  const CLOSE_QUOTE = /\s*\bclose quotation marks?\b/gi;
  const PARA_MARK = '\u0001';
  const LINE_MARK = '\u0002';

  // Matches class/id/label tokens that usually mark advertising or sponsored blocks.
  const AD_RE = /(^|[\s_-])(ad|ads|advert|advertisement|advertising|sponsor|sponsored|promo|promoted|banner|cookie|cookies|newsletter|outbrain|taboola)([\s_-]|$)|placement/i;

  function collapse(text) {
    return String(text || '').replace(/\s+/g, ' ').trim();
  }

  function wordCount(text) {
    const t = collapse(text);
    return t ? t.split(' ').length : 0;
  }

  // Split into sentence-sized chunks. Chrome's cloud voices cut off long utterances.
  function splitSentences(text) {
    const t = collapse(text);
    if (!t) return [];
    const parts = t.match(/[^.!?]+(?:[.!?]+["'\u201d\u2019)\]]*|$)\s*/g) || [t];
    const chunks = [];
    for (const p of parts) {
      const s = p.trim();
      if (!s) continue;
      // Merge very short fragments such as "Dr." into the next chunk.
      const last = chunks[chunks.length - 1];
      if (last !== undefined && last.length < 12 && !/[?!]$/.test(last)) {
        chunks[chunks.length - 1] = last + ' ' + s;
      } else {
        chunks.push(s);
      }
    }
    return chunks;
  }

  /* Turn a raw speech transcript into prose.
     With spokenPunctuation on:
       "comma", "period"/"full stop", "question mark", "exclamation mark/point", "semicolon", "colon"
       become marks; "new paragraph" and "new line" become breaks; "open/close quotation marks"
       become curly quotes. Words used literally ("a long period") are left alone. */
  function cleanTranscript(raw, opts) {
    const o = Object.assign({ spokenPunctuation: true, endPeriod: false }, opts || {});
    let t = collapse(raw);
    if (!t) return '';

    if (o.spokenPunctuation) {
      t = t.replace(NEW_PARAGRAPH, PARA_MARK);
      t = t.replace(NEW_LINE, LINE_MARK);
      t = t.replace(OPEN_QUOTE, ' \u201c');
      t = t.replace(CLOSE_QUOTE, '\u201d');
      for (const [re, mark] of PUNCTUATION_COMMANDS) t = t.replace(re, mark);
      t = t.replace(/\s+([.,;:!?\u201d])/g, '$1');
      t = t.split(PARA_MARK).join('\n\n').split(LINE_MARK).join('\n');
      t = t.replace(/[ \t]*\n[ \t]*/g, '\n');
    }

    t = t.replace(/ {2,}/g, ' ');
    t = t.replace(/\bi\b/g, 'I');
    // Capital letter at the start, after a sentence end, and at the start of a new paragraph or line.
    t = t.replace(/(^|[.!?]\s+|\n\s*)([a-z])/g, (m, a, b) => a + b.toUpperCase());

    if (o.endPeriod && !/[.!?\u2026"\u201d\u2019)\]]$/.test(t)) t += '.';
    return t.trim();
  }

  // Recognition results from one session. Interim text is still changing; final text is settled.
  function resultsText(results) {
    const finals = [];
    const interims = [];
    for (let i = 0; i < results.length; i++) {
      const r = results[i];
      const text = r && r[0] ? r[0].transcript : '';
      (r && r.isFinal ? finals : interims).push(text);
    }
    return { final: collapse(finals.join(' ')), interim: collapse(interims.join(' ')) };
  }

  // Join earlier text with new text, with a single space between them.
  function joinSegments(a, b) {
    return collapse([a, b].filter((x) => x && collapse(x)).join(' '));
  }

  // Language for recognition: the chosen setting, else the browser language, else US English.
  function recognitionLanguage(setting, browserLang) {
    return (setting && setting.trim()) || (browserLang && browserLang.trim()) || 'en-US';
  }

  // Pick the best available voice for a language: natural and online voices score highest.
  function bestVoice(voices, lang) {
    if (!voices || !voices.length) return null;
    const want = (lang || 'en-US').toLowerCase();
    const base = want.split('-')[0];
    const pool = voices.filter((v) => (v.lang || '').toLowerCase().startsWith(base));
    if (!pool.length) return voices.find((v) => v.default) || voices[0];
    const score = (v) => {
      const n = v.name || '';
      let s = 0;
      if (/natural/i.test(n)) s += 6;
      if (/online/i.test(n)) s += 4;
      if (/google/i.test(n)) s += 3;
      if (/microsoft/i.test(n)) s += 3;
      if ((v.lang || '').toLowerCase() === want) s += 2;
      if (v.localService === false) s += 1;
      return s;
    };
    return pool.slice().sort((a, b) => score(b) - score(a))[0];
  }

  // Join text blocks, drop repeats and empties, stop at a character budget.
  function joinBlocks(blocks, maxChars) {
    const seen = new Set();
    const out = [];
    let total = 0;
    for (const b of blocks) {
      const t = collapse(b);
      if (!t || seen.has(t)) continue;
      if (total + t.length > maxChars) break;
      seen.add(t);
      out.push(t);
      total += t.length;
    }
    return out.join('\n\n');
  }

  // Levenshtein distance between two strings.
  function editDistance(a, b) {
    const m = a.length, n = b.length;
    let prev = Array.from({ length: n + 1 }, (_, j) => j);
    for (let i = 1; i <= m; i++) {
      const cur = [i];
      for (let j = 1; j <= n; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      }
      prev = cur;
    }
    return prev[n];
  }

  // Word error rate: word edits needed to turn the hypothesis into the reference, divided by reference length.
  function wordErrorRate(ref, hyp) {
    const norm = (s) => collapse(s).toLowerCase().replace(/[^\p{L}\p{N}'\s]+/gu, '').split(' ').filter(Boolean);
    const r = norm(ref);
    const h = norm(hyp);
    if (!r.length) return h.length ? 1 : 0;
    let prev = Array.from({ length: h.length + 1 }, (_, j) => j);
    for (let i = 1; i <= r.length; i++) {
      const cur = [i];
      for (let j = 1; j <= h.length; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (r[i - 1] === h[j - 1] ? 0 : 1));
      }
      prev = cur;
    }
    return prev[h.length] / r.length;
  }

  // Personal dictionary: suggest a term when a spoken word is close to it but not the same.
  // Suggestions only. Nothing is changed automatically.
  function dictionaryHints(text, terms) {
    const list = (terms || []).map((t) => collapse(t)).filter((t) => t.length >= 4);
    const hints = [];
    const seen = new Set();
    for (const raw of collapse(text).split(' ')) {
      const w = raw.replace(/[^\p{L}]/gu, '');
      if (w.length < 4) continue;
      const lw = w.toLowerCase();
      if (list.some((t) => t.toLowerCase() === lw)) continue;
      let best = null;
      let bestD = Infinity;
      for (const t of list) {
        const d = editDistance(lw, t.toLowerCase());
        const allowed = t.length >= 7 ? 2 : 1;
        if (d <= allowed && d < bestD) { best = t; bestD = d; }
      }
      if (best && !seen.has(lw)) {
        seen.add(lw);
        hints.push({ heard: w, suggest: best });
      }
    }
    return hints;
  }

  // Blocks of text: collapse whitespace, drop repeats, budget.
  const lib = {
    AD_RE, collapse, wordCount, splitSentences, cleanTranscript, resultsText, joinSegments,
    recognitionLanguage, bestVoice, joinBlocks, editDistance, wordErrorRate, dictionaryHints
  };
  root.OwnWordsLib = lib;
  if (typeof module !== 'undefined' && module.exports) module.exports = lib;
})(typeof globalThis !== 'undefined' ? globalThis : this);

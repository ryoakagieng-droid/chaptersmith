/* ===================================================
   ChapterSmith — app.js
   =================================================== */

'use strict';

// ---- State ----------------------------------------------------------------

const state = {
  cues: [],
  chapters: [],
  videoTitle: '',
  descManualEdit: false,
  thumb: { img: null, text: '', size: 72, color: 'white', pos: 'center' },
};

// ---- Parsing --------------------------------------------------------------

/**
 * Convert SRT timestamp string "HH:MM:SS,mmm" to seconds.
 * @param {string} ts
 * @returns {number}
 */
function srtTimeToSeconds(ts) {
  // Accept both comma and period as millisecond separator
  const m = ts.match(/(\d{2}):(\d{2}):(\d{2})[,.](\d{3})/);
  if (!m) return 0;
  return parseInt(m[1], 10) * 3600
       + parseInt(m[2], 10) * 60
       + parseInt(m[3], 10)
       + parseInt(m[4], 10) / 1000;
}

/**
 * Parse SRT content into cues.
 * @param {string} text
 * @returns {{ start: number, end: number, text: string }[]}
 */
function parseSRT(text) {
  // Normalise line endings
  const normalised = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  // Split into blocks on blank lines
  const blocks = normalised.split(/\n{2,}/);
  const SRT_TS = /(\d{2}:\d{2}:\d{2}[,.]\d{3})\s*-->\s*(\d{2}:\d{2}:\d{2}[,.]\d{3})/;
  const cues = [];

  for (const block of blocks) {
    const lines = block.trim().split('\n');
    let tsLine = -1;
    for (let i = 0; i < lines.length; i++) {
      if (SRT_TS.test(lines[i])) { tsLine = i; break; }
    }
    if (tsLine === -1) continue; // no timestamp → skip

    const match = lines[tsLine].match(SRT_TS);
    const start = srtTimeToSeconds(match[1]);
    const end   = srtTimeToSeconds(match[2]);
    // All lines after the timestamp line are cue text
    const textLines = lines.slice(tsLine + 1).filter(l => l.trim() !== '');
    if (textLines.length === 0) continue;

    cues.push({ start, end, text: textLines.join(' ').trim() });
  }

  return cues;
}

/**
 * Parse plain-text content into cues by distributing duration proportionally.
 * @param {string} text
 * @param {number} durationSec
 * @returns {{ start: number, end: number, text: string }[]}
 */
function parsePlainText(text, durationSec) {
  const normalised = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();

  // Split on sentence enders or newlines
  const rawUnits = normalised
    .split(/(?<=[.!?])\s+|\n+/)
    .map(u => u.trim())
    .filter(u => u.length > 0);

  if (rawUnits.length === 0) return [];

  const totalChars = rawUnits.reduce((s, u) => s + u.length, 0);
  if (totalChars === 0) return [];

  const cues = [];
  let cursor = 0;

  for (const unit of rawUnits) {
    const dur = durationSec * (unit.length / totalChars);
    cues.push({ start: cursor, end: cursor + dur, text: unit });
    cursor += dur;
  }

  return cues;
}

/**
 * Detect format and parse; dispatcher.
 * @param {string} text
 * @param {number} durationSec  — only used for plain-text mode
 * @returns {{ start: number, end: number, text: string }[]}
 */
function parseTranscript(text, durationSec) {
  if (/-->/.test(text)) {
    return parseSRT(text);
  }
  return parsePlainText(text, durationSec);
}

// ---- Segmentation ---------------------------------------------------------

const GAP    = 2.5;   // seconds
const TARGET = 45;    // seconds
const MIN    = 20;    // seconds
const MAX    = 90;    // seconds

const TRANSITION_PHRASES = [
  'next', "now let's", 'now let', 'moving on', 'after that',
  'and then', 'finally', 'later', 'back home', 'back at',
];

/**
 * @param {string} text
 * @returns {boolean}
 */
function startsWithTransition(text) {
  const lc = text.toLowerCase().trim();
  return TRANSITION_PHRASES.some(p => lc.startsWith(p));
}

/**
 * Group cues into chapters using gap / target / transition heuristics.
 * @param {{ start: number, end: number, text: string }[]} cues
 * @returns {{ start: number, end: number, cueFrom: number, cueTo: number, title: string, candidates: string[] }[]}
 */
function segmentChapters(cues) {
  if (cues.length === 0) return [];

  // Build raw chapter boundaries (cue indices where a new chapter starts)
  const boundaries = [0];

  for (let i = 1; i < cues.length; i++) {
    const prev  = cues[i - 1];
    const curr  = cues[i];
    const chStart = cues[boundaries[boundaries.length - 1]].start;
    const chDur   = prev.end - chStart;

    if (
      curr.start - prev.end >= GAP    ||
      chDur >= TARGET                 ||
      startsWithTransition(curr.text)
    ) {
      boundaries.push(i);
    }
  }

  // Build initial chapter objects
  let chapters = boundaries.map((from, idx) => {
    const to   = idx + 1 < boundaries.length ? boundaries[idx + 1] - 1 : cues.length - 1;
    const slice = cues.slice(from, to + 1);
    const start = slice[0].start;
    const end   = slice[slice.length - 1].end;
    return { start, end, cueFrom: from, cueTo: to, title: '', candidates: [] };
  });

  // Post-pass 1: merge chapters shorter than MIN into predecessor
  let merged = true;
  while (merged) {
    merged = false;
    for (let i = 1; i < chapters.length; i++) {
      const dur = chapters[i].end - chapters[i].start;
      if (dur < MIN) {
        chapters[i - 1].end    = chapters[i].end;
        chapters[i - 1].cueTo  = chapters[i].cueTo;
        chapters.splice(i, 1);
        merged = true;
        break;
      }
    }
  }

  // Post-pass 2: force-split chapters longer than MAX
  let splitDone = false;
  while (!splitDone) {
    splitDone = true;
    for (let i = 0; i < chapters.length; i++) {
      const ch  = chapters[i];
      const dur = ch.end - ch.start;
      if (dur > MAX) {
        // Find first cue end past ch.start + MAX
        let splitAt = -1;
        for (let c = ch.cueFrom; c <= ch.cueTo; c++) {
          if (cues[c].end - ch.start > MAX) {
            splitAt = c;
            break;
          }
        }
        if (splitAt === -1 || splitAt > ch.cueTo) {
          splitAt = Math.floor((ch.cueFrom + ch.cueTo) / 2);
        }
        if (splitAt === ch.cueFrom) splitAt = ch.cueFrom + 1; // ensure progress
        if (splitAt > ch.cueTo) break; // can't split further

        const newCh = {
          start:   cues[splitAt].start,
          end:     ch.end,
          cueFrom: splitAt,
          cueTo:   ch.cueTo,
          title:   '',
          candidates: [],
        };
        ch.end   = cues[splitAt - 1].end;
        ch.cueTo = splitAt - 1;
        chapters.splice(i + 1, 0, newCh);
        splitDone = false;
        break;
      }
    }
  }

  // Fix first chapter start to 0
  if (chapters.length > 0) chapters[0].start = 0;

  // Assert strictly increasing starts (nudge if collision)
  for (let i = 1; i < chapters.length; i++) {
    if (chapters[i].start <= chapters[i - 1].start) {
      chapters[i].start = chapters[i - 1].start + 1;
    }
  }

  // Generate titles
  chapters.forEach((ch, idx) => {
    const chCues = cues.slice(ch.cueFrom, ch.cueTo + 1);
    const candidates = titleCandidates(chCues.map(c => c.text).join(' '), idx + 1);
    ch.candidates = candidates;
    ch.title = candidates[0] || `Chapter ${idx + 1}`;
  });

  return chapters;
}

// ---- Title heuristics -----------------------------------------------------

const STOP_WORDS = new Set([
  'the','a','an','and','of','to','in','is','it','i','we','you','so','but',
  'on','at','by','or','if','as','be','do','am','are','was','were','has',
  'have','had','this','that','with','for','from','not','no','my','me','he',
  'she','they','them','their','its','our','your','his','her','up','out',
  'all','just','been','will','can','would','could','should','may','about',
  // vlog fillers
  'yeah','okay','ok','like','really','very','quite','actually','basically',
  'literally','honestly','right','well','good','got','get','got','go','going',
  'went','come','came','here','there','now','then','when','where','what',
  'who','which','how','too','also','more','some','any','one','two','three',
  'into','over','after','before','while','still','already','even',
]);

/** Common English verbs whose gerund form makes a good title */
const GERUND_VERBS = new Set([
  'make','making','walk','walking','fish','fishing','eat','eating','cook',
  'cooking','visit','visiting','explore','exploring','climb','climbing',
  'swim','swimming','drive','driving','ride','riding','fly','flying',
  'film','filming','shoot','shooting','edit','editing','build','building',
  'grow','growing','find','finding','try','trying','start','starting',
  'spend','spending','show','showing','take','taking','use','using',
]);

function gerundOf(verb) {
  if (verb.endsWith('e') && !verb.endsWith('ee')) return verb.slice(0, -1) + 'ing';
  return verb + 'ing';
}

/**
 * Tokenize text into lowercase words.
 */
function tokenize(text) {
  return text
    .replace(/[^a-zA-Z0-9\s'-]/g, ' ')
    .split(/\s+/)
    .filter(w => w.length > 1);
}

/**
 * Title-case a string.
 * Capitalises the first letter of each word; lowercases everything else.
 * Does not capitalise letters that follow an apostrophe (so "it's" → "It's").
 */
function toTitleCase(str) {
  return str.toLowerCase().replace(/(?:^|\s)\S/g, c => c.toUpperCase());
}

/**
 * Generate up to 3 title candidates for a chapter's text.
 * @param {string} text
 * @param {number} n  — chapter number (1-based), used for fallback
 * @returns {string[]}
 */
function titleCandidates(text, n) {
  const tokens = tokenize(text);
  const contentWords = tokens.filter(w => !STOP_WORDS.has(w.toLowerCase()));

  // Frequency map
  const freq = {};
  for (const w of contentWords) {
    const lc = w.toLowerCase();
    freq[lc] = (freq[lc] || 0) + 1;
  }
  // Sort by frequency then by first occurrence
  const sorted = Object.entries(freq)
    .sort((a, b) => b[1] - a[1] || contentWords.findIndex(w => w.toLowerCase() === a[0])
                                 - contentWords.findIndex(w => w.toLowerCase() === b[0]));
  const topKeywords = sorted.slice(0, 4).map(([w]) => w);

  // Candidate A: first sentence trimmed to 5-7 words, title-cased
  const firstSentence = text.trim().split(/[.!?]/)[0] || '';
  const fWords = tokenize(firstSentence).slice(0, 7);
  const candidateA = fWords.length > 1 ? toTitleCase(fWords.join(' ')) : '';

  // Candidate B: top keywords joined (max 4)
  const candidateB = topKeywords.length > 0
    ? toTitleCase(topKeywords.slice(0, 4).join(' '))
    : '';

  // Candidate C: template or gerund
  let candidateC = '';
  if (topKeywords.length > 0) {
    const topWord = topKeywords[0];
    if (GERUND_VERBS.has(topWord)) {
      candidateC = toTitleCase(gerundOf(topWord) + (topKeywords[1] ? ` ${topKeywords[1]}` : ''));
    } else {
      candidateC = `About ${toTitleCase(topKeywords[0])}`;
    }
  }

  // Deduplicate
  const seen = new Set();
  const result = [];
  for (const c of [candidateA, candidateB, candidateC]) {
    const norm = c.trim();
    if (norm && !seen.has(norm.toLowerCase())) {
      seen.add(norm.toLowerCase());
      result.push(norm);
    }
  }

  if (result.length < 2) {
    result.push(`Chapter ${n}`);
  }

  return result.slice(0, 3);
}

/**
 * Generate 3 video title candidates from full transcript cues.
 * @param {{ start: number, end: number, text: string }[]} cues
 * @returns {string[]}
 */
function suggestVideoTitles(cues) {
  if (cues.length === 0) return [];
  const fullText = cues.map(c => c.text).join(' ');
  const tokens   = tokenize(fullText);

  // Find capitalized non-sentence-initial words (place candidates)
  const words = fullText.match(/\b[A-Z][a-z]+\b/g) || [];
  const capFreq = {};
  for (const w of words) {
    capFreq[w] = (capFreq[w] || 0) + 1;
  }
  // Remove sentence starters (first word of each sentence)
  const sentenceStarters = new Set(
    fullText.split(/[.!?]\s+/).map(s => tokenize(s)[0]).filter(Boolean).map(w => w.toLowerCase())
  );
  const placeCandidate = Object.entries(capFreq)
    .filter(([w]) => !sentenceStarters.has(w.toLowerCase()) && !STOP_WORDS.has(w.toLowerCase()))
    .sort((a, b) => b[1] - a[1])[0]?.[0];

  const contentWords = tokens.filter(w => !STOP_WORDS.has(w.toLowerCase()));
  const freq = {};
  for (const w of contentWords) {
    const lc = w.toLowerCase();
    freq[lc] = (freq[lc] || 0) + 1;
  }
  const topKW = Object.entries(freq).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([w]) => w);

  const t1 = `A Morning in ${toTitleCase(placeCandidate || topKW[0] || 'Here')}`;
  const kTriple = topKW.slice(0, 3);
  const t2 = kTriple.length >= 2
    ? toTitleCase(kTriple.slice(0, -1).join(', ') + ' & ' + kTriple[kTriple.length - 1])
    : toTitleCase(kTriple.join(' '));
  const firstChTitle = state.chapters.length > 0 ? state.chapters[0].title : (topKW[0] ? toTitleCase(topKW[0]) : 'Daily Vlog');
  const t3 = `${firstChTitle} | Daily Vlog`;

  // Deduplicate
  const seen = new Set();
  return [t1, t2, t3].filter(t => {
    if (!t || seen.has(t.toLowerCase())) return false;
    seen.add(t.toLowerCase());
    return true;
  });
}

// ---- Time formatting ------------------------------------------------------

/**
 * @param {number} totalSeconds
 * @returns {string}  M:SS or H:MM:SS
 */
function formatTime(totalSeconds) {
  const s = Math.floor(totalSeconds);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
  }
  return `${m}:${String(sec).padStart(2, '0')}`;
}

// ---- Description builder --------------------------------------------------

/**
 * Build the YouTube description string.
 * @returns {string}
 */
function buildDescription() {
  const intro  = document.getElementById('desc-intro').value.trim()
              || (state.videoTitle || 'Daily vlog — chapters below.');
  const footer = document.getElementById('desc-footer').value.trim();

  const lines = [intro, ''];
  for (const ch of state.chapters) {
    lines.push(`${formatTime(ch.start)} ${ch.title}`);
  }
  if (footer) {
    lines.push('', footer);
  }
  return lines.join('\n');
}

/**
 * Re-render description textarea (unless user manually edited and no chapter change).
 */
function renderDescription(forcedByChapterChange = false) {
  const textarea = document.getElementById('desc-textarea');
  const caption  = document.getElementById('desc-caption');

  if (forcedByChapterChange) {
    state.descManualEdit = false;
  }

  if (!state.descManualEdit) {
    textarea.value = buildDescription();
    textarea.readOnly = false;
  }

  if (state.chapters.length > 0) {
    caption.textContent = state.descManualEdit
      ? 'Manual edits active — chapter changes will overwrite.'
      : 'Auto-generated. Regenerates when chapters change; manual edits are kept until the next chapter change.';
  } else {
    caption.textContent = 'Generate chapters to build the description.';
  }
}

// ---- Thumbnail canvas -----------------------------------------------------

const CANVAS_W = 1280;
const CANVAS_H = 720;

/**
 * Draw the thumbnail canvas.
 */
function drawThumbnail() {
  const canvas = document.getElementById('thumb-canvas');
  const ctx    = canvas.getContext('2d');
  const { img, text, size, color, pos } = state.thumb;

  ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);

  // Background
  if (img) {
    // Cover-fit: scale so image fills canvas, center crop
    const scale = Math.max(CANVAS_W / img.naturalWidth, CANVAS_H / img.naturalHeight);
    const sw    = img.naturalWidth  * scale;
    const sh    = img.naturalHeight * scale;
    const sx    = (CANVAS_W - sw) / 2;
    const sy    = (CANVAS_H - sh) / 2;
    ctx.drawImage(img, sx, sy, sw, sh);
  } else {
    // Placeholder gradient
    const grad = ctx.createLinearGradient(0, 0, CANVAS_W, CANVAS_H);
    grad.addColorStop(0, '#1a1d27');
    grad.addColorStop(1, '#252836');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    ctx.fillStyle = '#3d4258';
    ctx.font = 'bold 28px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Upload an image to use as background', CANVAS_W / 2, CANVAS_H / 2 + 50);
  }

  if (!text || !text.trim()) return;

  // Word-wrap overlay text
  ctx.font = `bold ${size}px Arial, sans-serif`;
  const maxWidth  = 1180;
  const lineHeight = size * 1.15;
  const words     = text.trim().split(/\s+/);
  const textLines = [];
  let current = '';

  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && current) {
      textLines.push(current);
      current = word;
    } else {
      current = test;
    }
  }
  if (current) textLines.push(current);

  const totalHeight = textLines.length * lineHeight;

  // Vertical anchor
  let baseY;
  if (pos === 'top') {
    baseY = 40 + size;
  } else if (pos === 'bottom') {
    baseY = CANVAS_H - 40 - totalHeight + size;
  } else { // center
    baseY = (CANVAS_H - totalHeight) / 2 + size;
  }

  ctx.textAlign    = 'center';
  ctx.textBaseline = 'alphabetic';

  textLines.forEach((line, i) => {
    const y = baseY + i * lineHeight;
    // Stroke
    ctx.lineWidth   = size / 8;
    ctx.strokeStyle = 'rgba(0,0,0,0.85)';
    ctx.lineJoin    = 'round';
    ctx.strokeText(line, CANVAS_W / 2, y);
    // Shadow
    ctx.shadowColor   = 'rgba(0,0,0,0.6)';
    ctx.shadowBlur    = size / 4;
    ctx.shadowOffsetX = 2;
    ctx.shadowOffsetY = 2;
    // Fill
    ctx.fillStyle = color;
    ctx.fillText(line, CANVAS_W / 2, y);
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur  = 0;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 0;
  });
}

// ---- Chapter rendering ----------------------------------------------------

/**
 * Render the chapters panel.
 */
function renderChapters() {
  const list = document.getElementById('chapters-list');
  list.innerHTML = '';

  state.chapters.forEach((ch, idx) => {
    const row = document.createElement('div');
    row.className = 'chapter-row';
    row.dataset.idx = idx;

    // Time cell
    const timeEl = document.createElement('span');
    timeEl.className = 'chapter-time';
    timeEl.textContent = formatTime(ch.start);

    // Inner (title + chips)
    const inner = document.createElement('div');
    inner.className = 'chapter-row-inner';

    const titleInput = document.createElement('input');
    titleInput.type  = 'text';
    titleInput.className = 'chapter-title-input';
    titleInput.value = ch.title;
    titleInput.addEventListener('input', () => {
      state.chapters[idx].title = titleInput.value;
      renderDescription(true);
    });

    const chipsEl = document.createElement('div');
    chipsEl.className = 'chapter-chips';
    ch.candidates.forEach(cand => {
      const chip = document.createElement('button');
      chip.className = 'chip' + (cand === ch.title ? ' active' : '');
      chip.textContent = cand;
      chip.type = 'button';
      chip.addEventListener('click', () => {
        state.chapters[idx].title = cand;
        titleInput.value = cand;
        // Update active state
        chipsEl.querySelectorAll('.chip').forEach(c => c.classList.remove('active'));
        chip.classList.add('active');
        renderDescription(true);
      });
      chipsEl.appendChild(chip);
    });

    inner.appendChild(titleInput);
    inner.appendChild(chipsEl);

    // Actions
    const actions = document.createElement('div');
    actions.className = 'chapter-actions';

    const mergeBtn = document.createElement('button');
    mergeBtn.className = 'btn-merge';
    mergeBtn.type = 'button';
    mergeBtn.textContent = '↑ Merge';
    mergeBtn.disabled = idx === 0;
    mergeBtn.addEventListener('click', () => mergeChapter(idx));

    const delBtn = document.createElement('button');
    delBtn.className = 'btn-delete';
    delBtn.type = 'button';
    delBtn.textContent = '✕ Delete';
    delBtn.disabled = idx === 0;
    delBtn.addEventListener('click', () => deleteChapter(idx));

    actions.appendChild(mergeBtn);
    actions.appendChild(delBtn);

    row.appendChild(timeEl);
    row.appendChild(inner);
    row.appendChild(actions);

    list.appendChild(row);
  });

  // Video title chips
  renderVideoTitleChips();

  // Update description
  renderDescription(true);
}

function mergeChapter(idx) {
  if (idx === 0) return;
  const prev = state.chapters[idx - 1];
  const curr = state.chapters[idx];
  prev.end    = curr.end;
  prev.cueTo  = curr.cueTo;
  state.chapters.splice(idx, 1);
  renderChapters();
}

function deleteChapter(idx) {
  if (idx === 0) return;
  const prev = state.chapters[idx - 1];
  const curr = state.chapters[idx];
  prev.end    = curr.end;
  prev.cueTo  = curr.cueTo;
  state.chapters.splice(idx, 1);
  renderChapters();
}

function renderVideoTitleChips() {
  const chips = document.getElementById('video-title-chips');
  chips.innerHTML = '';

  const titles = suggestVideoTitles(state.cues);
  titles.forEach(t => {
    const chip = document.createElement('button');
    chip.className = 'chip' + (t === state.videoTitle ? ' active' : '');
    chip.textContent = t;
    chip.type = 'button';
    chip.addEventListener('click', () => {
      state.videoTitle = t;
      // Offer to copy to thumbnail
      const thumbText = document.getElementById('thumb-text');
      if (!thumbText.value || confirm(`Use "${t}" as thumbnail text?`)) {
        thumbText.value = t;
        state.thumb.text = t;
        drawThumbnail();
      }
      // Update active chips
      chips.querySelectorAll('.chip').forEach(c => c.classList.remove('active'));
      chip.classList.add('active');
      renderDescription(false);
    });
    chips.appendChild(chip);
  });
}

// ---- Panel 1: Transcript wiring -------------------------------------------

function parseDuration(val) {
  const parts = val.trim().split(':');
  if (parts.length === 2) {
    return parseInt(parts[0], 10) * 60 + parseFloat(parts[1]);
  } else if (parts.length === 1) {
    return parseFloat(parts[0]);
  }
  return 0;
}

function setStatus(msg, type = 'ok') {
  const el = document.getElementById('transcript-status');
  el.textContent = msg;
  el.className = `status ${type}`;
}

function handleTranscript(text) {
  const durationVal = document.getElementById('duration-input').value;
  const durationSec = parseDuration(durationVal);

  let cues;
  try {
    cues = parseTranscript(text, durationSec);
  } catch (e) {
    setStatus(`Parse error: ${e.message}`, 'err');
    return;
  }

  if (cues.length === 0) {
    setStatus('Could not find any cues. Check the format or try pasting different content.', 'err');
    return;
  }

  state.cues    = cues;
  const totalDur = cues[cues.length - 1].end;
  setStatus(`✓ ${cues.length} cues · total ${formatTime(totalDur)}`, 'ok');
}

function generate() {
  if (state.cues.length === 0) {
    setStatus('Load a transcript first.', 'err');
    return;
  }
  state.chapters = segmentChapters(state.cues);
  if (state.chapters.length === 0) {
    setStatus('Could not generate chapters. The transcript may be too short.', 'err');
    return;
  }
  renderChapters();
}

// ---- Clipboard / download helpers ----------------------------------------

async function copyToClipboard(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Fallback: select textarea
    const ta = document.getElementById('desc-textarea');
    ta.select();
    document.execCommand('copy');
    return false;
  }
}

function downloadText(filename, content) {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.href     = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

// ---- Boot -----------------------------------------------------------------

document.addEventListener('DOMContentLoaded', () => {

  // --- Panel 1 wiring ---

  // File input
  const fileInput = document.getElementById('file-input');
  fileInput.addEventListener('change', () => {
    const file = fileInput.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = e => {
      const text = e.target.result;
      document.getElementById('transcript-textarea').value = text;
      handleTranscript(text);
    };
    reader.readAsText(file, 'UTF-8');
    fileInput.value = '';
  });

  // Load sample
  document.getElementById('btn-sample').addEventListener('click', async () => {
    try {
      const res = await fetch('samples/sample-transcript.srt');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const text = await res.text();
      document.getElementById('transcript-textarea').value = text;
      handleTranscript(text);
    } catch (e) {
      setStatus(
        'Could not fetch the sample. Serve the folder over HTTP (e.g. npx serve .) or paste the sample content manually.',
        'err'
      );
    }
  });

  // Paste textarea: parse on blur (or when Generate is clicked)
  document.getElementById('transcript-textarea').addEventListener('blur', () => {
    const text = document.getElementById('transcript-textarea').value.trim();
    if (text) handleTranscript(text);
  });

  // Generate button
  document.getElementById('btn-generate').addEventListener('click', () => {
    // Re-parse in case user typed directly
    const text = document.getElementById('transcript-textarea').value.trim();
    if (text) handleTranscript(text);
    generate();
  });

  // --- Panel 3 wiring ---

  // Intro / footer changes → rebuild description
  document.getElementById('desc-intro').addEventListener('input', () => {
    if (!state.descManualEdit) renderDescription(false);
  });
  document.getElementById('desc-footer').addEventListener('input', () => {
    if (!state.descManualEdit) renderDescription(false);
  });

  // Manual edits in textarea
  document.getElementById('desc-textarea').addEventListener('input', () => {
    state.descManualEdit = true;
    renderDescription(false);
  });

  // Copy button
  document.getElementById('btn-copy').addEventListener('click', async () => {
    const text = document.getElementById('desc-textarea').value;
    const ok   = await copyToClipboard(text);
    const btn  = document.getElementById('btn-copy');
    const original = btn.textContent;
    btn.textContent = ok ? '✓ Copied!' : '✓ Selected (Ctrl+C to copy)';
    setTimeout(() => { btn.textContent = original; }, 2000);
  });

  // Download .txt
  document.getElementById('btn-download-txt').addEventListener('click', () => {
    downloadText('description.txt', document.getElementById('desc-textarea').value);
  });

  // --- Panel 4 wiring ---

  // Image upload
  const thumbImgInput = document.getElementById('thumb-img-input');
  thumbImgInput.addEventListener('change', () => {
    const file = thumbImgInput.files[0];
    if (!file || !file.type.startsWith('image/')) {
      thumbImgInput.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = e => {
      const img = new Image();
      img.onload = () => {
        state.thumb.img = img;
        drawThumbnail();
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
    thumbImgInput.value = '';
  });

  // Text input
  const thumbTextEl = document.getElementById('thumb-text');
  thumbTextEl.addEventListener('input', () => {
    state.thumb.text = thumbTextEl.value;
    drawThumbnail();
  });

  // Size slider
  const thumbSizeEl      = document.getElementById('thumb-size');
  const thumbSizeLabelEl = document.getElementById('thumb-size-label');
  thumbSizeEl.addEventListener('input', () => {
    state.thumb.size = parseInt(thumbSizeEl.value, 10);
    thumbSizeLabelEl.textContent = thumbSizeEl.value;
    drawThumbnail();
  });

  // Color select
  document.getElementById('thumb-color').addEventListener('change', e => {
    state.thumb.color = e.target.value;
    drawThumbnail();
  });

  // Position select
  document.getElementById('thumb-pos').addEventListener('change', e => {
    state.thumb.pos = e.target.value;
    drawThumbnail();
  });

  // Download PNG
  document.getElementById('btn-download-png').addEventListener('click', () => {
    const canvas = document.getElementById('thumb-canvas');
    canvas.toBlob(blob => {
      const url = URL.createObjectURL(blob);
      const a   = document.createElement('a');
      a.href     = url;
      a.download = 'thumbnail.png';
      a.click();
      URL.revokeObjectURL(url);
    }, 'image/png');
  });

  // Initial thumbnail draw (placeholder)
  drawThumbnail();
});

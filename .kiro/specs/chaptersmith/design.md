# Design Document — ChapterSmith

## Overview

One static page, three files (`index.html`, `styles.css`, `app.js`), zero
dependencies. The page is a vertical pipeline of four panels that mirror the
creator's workflow; each panel unlocks value from the previous one, but the
thumbnail studio also works standalone.

```
┌────────────────────────────────────────────────┐
│ Header: ChapterSmith — tagline                  │
├────────────────────────────────────────────────┤
│ 1 · Transcript                                │
│   [Load file] [Load sample]  cues: n · dur m:ss │
│   [ textarea: paste transcript .............. ] │
│   plain-text mode: video length [mm:ss]         │
│   [ Generate chapters ]                         │
├────────────────────────────────────────────────┤
│ 2 · Chapters            video title candidates  │
│   0:00 [title........] (chip)(chip) [↑merge][x] │
│   0:47 [title........] (chip)(chip) [↑merge][x] │
│   ...                                           │
├────────────────────────────────────────────────┤
│ 3 · YouTube description                         │
│   [ textarea: generated description ....... ]   │
│   [ Copy ] [ Download .txt ]                    │
├────────────────────────────────────────────────┤
│ 4 · Thumbnail studio                            │
│   [Upload image] text [........] size [slider]  │
│   color (white/yellow/black) pos (top/mid/bot)  │
│   [ canvas 1280×720, scaled to fit ]            │
│   [ Download PNG ]                              │
└────────────────────────────────────────────────┘
```

## Data flow

```
raw text ──▶ parseTranscript() ──▶ Cue[] {start, end, text}
                                        │
                                        ▼
                              segmentChapters() ──▶ Chapter[]
                              {start, cueFrom, cueTo, title, candidates[]}
                                        │
                    ┌───────────────────┼───────────────────┐
                    ▼                   ▼                     ▼
             renderChapters()   buildDescription()    suggestVideoTitles()
             (panel 2 rows)     (panel 3 textarea)    (chips above panel 2)

image file ──▶ HTMLImageElement ──▶ drawThumbnail() ──▶ canvas ──▶ PNG blob
```

All state lives in one `state` object in `app.js`:
`{ cues, chapters, videoTitle, thumb: { img, text, size, color, pos } }`.
Every mutation calls the relevant render function; there is no framework
and no persistence.

## Parsing design

### SRT
Split on blank lines; for each block, find the line matching
`/(\d{2}):(\d{2}):(\d{2})[,.](\d{3})\s*-->\s*(\d{2}):(\d{2}):(\d{2})[,.](\d{3})/`,
convert to seconds, join the remaining lines with a space. Blocks without a
timestamp line are skipped.

### Plain text
Split into units by sentence enders (`. ! ?`) or newlines. Given the
user-entered total duration `D`, each unit's duration is
`D × (unitChars / totalChars)`; starts accumulate. This gives plausible
timestamps without any audio analysis.

## Segmentation heuristics (segmentChapters)

Constants: `GAP = 2.5s`, `TARGET = 45s`, `MIN = 20s`, `MAX = 90s`.

Walk cues in order, accumulating into the current chapter. Start a new
chapter at cue *i* when any trigger fires:

1. **Gap**: `cue[i].start - cue[i-1].end >= GAP` (a pause = a scene beat).
2. **Length**: current chapter duration `>= TARGET`.
3. **Transition phrase**: cue text (lowercased, trimmed) starts with one of
   `next`, `now let's`, `now let`, `moving on`, `after that`, `and then`,
   `finally`, `later`, `back home`, `back at`.

Post-pass: merge any chapter shorter than `MIN` into its predecessor;
force-split any chapter longer than `MAX` at the first cue end past `MAX`.
Finally, rewrite the first chapter's start to `0` and assert strictly
increasing starts (nudge by +1s if a collision ever occurs).

## Title heuristics

Stop-word list: common English function words (the, a, an, and, of, to,
in, is, it, I, we, you, so, but, ... ~60 words) plus vlog fillers
(yeah, okay, like, just, really).

For a chapter's text:
- **Keywords**: tokenize, drop stop-words, count frequencies, keep the
  top 3 content words (ties broken by first occurrence).
- **Candidate A (phrase)**: the first sentence, trimmed to its first
  5–7 words, trailing punctuation removed, title-cased.
- **Candidate B (keyword)**: top keywords joined naturally, e.g.
  "Sunrise Over The Bay" — capitalize each keyword, join with spaces
  (max 4 words).
- **Candidate C (template)**: `"About " + top keyword phrase`, or the
  gerund form when the first content word is a verb in the built-in
  verb list (e.g. "Making", "Walking", "Fishing") → `"Making Breakfast"`.

Deduplicate candidates; if fewer than 2 survive, fall back to
`"Chapter N"`. Default title = Candidate A.

### Video title candidates (suggestVideoTitles)
From the whole transcript's top keywords and place-like capitalized words:
1. `"A Morning in {Place}"` style: template with the most frequent
   capitalized non-sentence-initial word (place candidate), else keyword.
2. Keyword trio: `"{K1}, {K2} & {K3}"` title-cased.
3. First chapter's Candidate A + " | Daily Vlog" suffix variant.
These are deliberately simple templates; the UI labels them "ideas".

## Description builder

```
{intro line, default: video title or "Daily vlog — chapters below."}

0:00 {chapter 1 title}
0:47 {chapter 2 title}
...

{footer, default: "Filmed on Tokunoshima, Japan."}  ← editable defaults
```

`formatTime(s)`: `M:SS` if < 3600s else `H:MM:SS`. The textarea is
regenerated on chapter changes; a caption under it states that manual
edits are overwritten when chapters change (honest UI, per requirements).

## Thumbnail canvas design

- Canvas is fixed at 1280×720 (YouTube thumbnail size); CSS scales it to
  the panel width.
- `drawThumbnail()`: clear → draw image cover-fit (compute scale =
  max(1280/iw, 720/ih), center crop) → if no image, fill with a dark
  gradient placeholder and a hint text.
- Overlay text: `ctx.font = bold {size}px Arial, sans-serif`, word-wrap to
  max width 1180px, line height 1.15, `lineWidth = size/8` dark stroke
  plus shadow for legibility, fill with the selected color. Vertical
  anchor per position control (top: y=40; center: middle; bottom:
  baseline near 680).
- Redraw on every control input; keep the decoded image in `state.thumb.img`
  so redraws never re-read the file.
- Export: `canvas.toBlob` → download `thumbnail.png`.

## Error handling

- Unparseable transcript → inline error text in panel 1, state unchanged.
- Sample fetch failure (e.g. opened via file://) → error message telling
  the user to serve over http or paste the sample content manually.
- Clipboard failure → fallback: select textarea content and instruct
  Ctrl/Cmd+C.
- Non-image upload in the thumbnail studio → ignore and show a hint.

## Testing (manual checklist)

1. Load sample → cues/duration shown → Generate → chapters start at 0:00,
   increasing, count between 3 and 8.
2. Rename a chapter → description updates.
3. Merge/delete a chapter → no timestamp collisions.
4. Copy → paste into a text editor to verify format.
5. Upload any photo → text renders; change size/color/position → redraws;
   Download PNG → file is 1280×720.
6. Resize browser to ~360px → all panels usable.

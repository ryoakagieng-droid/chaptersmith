# Implementation Plan — ChapterSmith

Work top to bottom, one task at a time. Do not start a later task until the
current one runs without console errors. Do not add anything that is not
listed here. Requirements references are to `requirements.md` in this folder.

- [x] 1. Create the static skeleton
  - Create `index.html` with the four panels from design.md (Transcript /
    Chapters / Description / Thumbnail studio), header, and footer.
  - Create empty `styles.css` and `app.js`, linked from `index.html`.
  - Add the MIT `LICENSE` file and a short `README.md` (title, one-line
    description, "open index.html or serve statically").
  - _Requirements: 9.1_

- [x] 2. Style the page
  - Implement `styles.css`: single-column layout, panel cards, buttons,
    textarea sizing, chapter row layout, canvas scaling to panel width,
    ~360px usability, visible focus states.
  - _Requirements: 9.3_

- [x] 3. Implement transcript parsing in `app.js`
  - `parseSRT(text)` → cues; `parsePlainText(text, durationSec)` → cues;
    `parseTranscript(text, durationSec)` dispatcher that detects SRT by
    the `-->` timestamp pattern.
  - Handle `\r\n`, blank lines, and cue index numbers per design.
  - _Requirements: 1.4, 2.1, 2.2, 2.3, 2.4_

- [x] 4. Wire panel 1 (input)
  - File input (.srt/.txt), paste textarea, "Load sample transcript"
    (fetch `samples/sample-transcript.srt`), plain-text duration field,
    "Generate chapters" button.
  - On success show cue count and total duration; on failure show the
    inline error and keep prior state.
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5_

- [x] 5. Implement segmentation and titles
  - `segmentChapters(cues)` with the GAP/TARGET/MIN/MAX rules and
    transition-phrase list from design.md; first chapter forced to 0.
  - `titleCandidates(chapterText)` (stop-words, keyword frequency,
    Candidates A/B/C, `Chapter N` fallback) and
    `suggestVideoTitles(cues)` (3 templates).
  - _Requirements: 3.1–3.5, 4.1, 4.2, 6.1_

- [x] 6. Render and edit chapters (panel 2)
  - Render rows: timestamp, title input, candidate chips (click to apply),
    Merge-up and Delete buttons (Delete disabled on the first chapter).
  - Video title candidate chips above the list; "use in thumbnail" action
    copies the selected title into the thumbnail text field.
  - Every edit re-renders the description (task 7).
  - _Requirements: 4.3, 4.4, 5.1, 5.2, 5.3, 5.4, 6.2_

- [x] 7. Implement the description builder (panel 3)
  - `buildDescription()` per design (intro line, blank line, `M:SS Title`
    lines, footer), `formatTime()` for `M:SS` / `H:MM:SS`.
  - Textarea preview with the "regenerated on chapter edits" caption.
  - Copy button (Clipboard API + selection fallback, with confirmation
    text) and Download .txt (`description.txt` via Blob).
  - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5_

- [x] 8. Implement the thumbnail studio (panel 4)
  - Canvas fixed at 1280×720; image upload → cover-fit draw; placeholder
    gradient + hint when no image is loaded.
  - Controls: text input, size slider, color (white/yellow/black),
    position (top/center/bottom); redraw on every change with stroke +
    shadow per design.
  - Download PNG button exporting `thumbnail.png` at 1280×720.
  - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5_

- [x] 9. Run the manual test checklist
  - Execute all six checks in design.md ("Testing") against the sample
    transcript and one real photo; fix only what fails, in place.
  - _Requirements: all_

- [x] 10. Finalize the repository for submission
  - Confirm `.kiro/` is at the repo root and NOT in `.gitignore`.
  - Update `README.md`: what it does, how to run, a short "Built with
    Kiro" section (steering files + this spec), and the live URL
    placeholder.
  - _Requirements: 9.1, 9.2_

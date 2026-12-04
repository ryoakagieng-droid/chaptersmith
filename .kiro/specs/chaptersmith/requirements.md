# Requirements Document — ChapterSmith

## Introduction

ChapterSmith is a single-page, client-side-only web app for solo vlog
creators. It turns a video transcript (SRT or plain text) into YouTube-ready
chapters and a formatted description, and provides a small canvas-based
thumbnail text studio. It is built with Kiro (spec-driven development) for
Kiroween 2026, category **Frankenstein**: subtitle parsing, text heuristics,
canvas compositing, and clipboard/file export stitched into one workflow.
No backend, no external APIs, no API keys; it must run from static hosting
(GitHub Pages).

## Glossary

- **Cue**: one subtitle unit (start time, end time, text) parsed from SRT,
  or one synthesized unit in plain-text mode.
- **Chapter**: a group of consecutive cues with a start time and a title.
- **Segmentation**: the rule-based process that groups cues into chapters.
- **Description**: the YouTube-formatted text block (intro line, chapter
  list with timestamps, optional footer).
- **Thumbnail Studio**: the canvas area where an uploaded image and overlay
  text are composited and exported as a 1280×720 PNG.

## Requirements

### Requirement 1: Transcript input

**User story:** As a vlog creator, I want to load my transcript by file,
paste, or a bundled sample, so that I can start without any setup.

#### Acceptance Criteria

1. WHEN the user selects a `.srt` or `.txt` file, THE SYSTEM SHALL read it
   as UTF-8 text and parse it according to its format.
2. WHEN the user pastes text into the transcript textarea and confirms,
   THE SYSTEM SHALL parse the pasted content.
3. WHEN the user clicks "Load sample transcript", THE SYSTEM SHALL fetch
   `samples/sample-transcript.srt` by relative path and parse it.
4. IF the content cannot be parsed into at least one cue, THEN THE SYSTEM
   SHALL show a plain-language error message and leave previous results
   untouched.
5. WHEN parsing succeeds, THE SYSTEM SHALL display the number of cues and
   the total duration.

### Requirement 2: SRT and plain-text parsing

**User story:** As a creator, I want both subtitle files and raw transcripts
to work, so that I can use whatever my editing tools export.

#### Acceptance Criteria

1. WHEN the content contains SRT timestamp lines
   (`HH:MM:SS,mmm --> HH:MM:SS,mmm`), THE SYSTEM SHALL parse each block
   into a cue with start/end in seconds and its text lines joined by a
   space.
2. WHEN the content has no SRT timestamps, THE SYSTEM SHALL treat it as
   plain text: split it into sentences/lines, and distribute the
   user-entered video duration (mm:ss) across units proportionally to
   character count.
3. THE SYSTEM SHALL ignore empty lines and SRT cue index numbers.
4. THE SYSTEM SHALL tolerate `\r\n` line endings and leading/trailing
   whitespace.

### Requirement 3: Chapter segmentation

**User story:** As a creator, I want chapters proposed automatically, so
that I only review and rename instead of scrubbing a timeline.

#### Acceptance Criteria

1. WHEN chapters are generated, THE SYSTEM SHALL start a new chapter when
   any of these triggers fires: (a) a silence gap between consecutive cues
   of at least 2.5 seconds, (b) the current chapter reaching the target
   length (default 45s) at a cue boundary, or (c) a cue starting with a
   transition phrase (e.g. "next", "now let's", "moving on", "after that",
   "finally", "and then").
2. THE SYSTEM SHALL enforce a minimum chapter length of 20 seconds by
   merging a too-short chapter into the previous one (except the first).
3. THE SYSTEM SHALL cap chapters at 90 seconds by forcing a boundary at
   the next cue end after 90 seconds.
4. THE SYSTEM SHALL set the first chapter's start to 0:00 regardless of
   the first cue's start time.
5. THE SYSTEM SHALL guarantee chapter start times are strictly increasing.

### Requirement 4: Chapter title candidates

**User story:** As a creator, I want a few title options per chapter, so
that I can pick one quickly instead of writing from scratch.

#### Acceptance Criteria

1. WHEN a chapter is created, THE SYSTEM SHALL generate up to 3 title
   candidates from that chapter's cue text using keyword heuristics
   (stop-word removal, content-word frequency, first-sentence phrase).
2. THE SYSTEM SHALL use the first candidate as the chapter's default title.
3. WHEN the user clicks a candidate, THE SYSTEM SHALL set it as the
   chapter title and update the description preview.
4. THE SYSTEM SHALL let the user edit any chapter title as free text.

### Requirement 5: Chapter list editing

**User story:** As a creator, I want to fix the automatic chapters, so the
final list matches my video.

#### Acceptance Criteria

1. THE SYSTEM SHALL render each chapter as a row: timestamp, editable
   title, candidate chips, and Merge-up / Delete buttons.
2. WHEN the user merges a chapter up, THE SYSTEM SHALL combine its cues
   and time range into the previous chapter and keep the previous title.
3. WHEN the user deletes a chapter, THE SYSTEM SHALL extend the previous
   chapter's range over the deleted one (deleting the first chapter is not
   allowed).
4. WHEN any edit occurs, THE SYSTEM SHALL re-render the description
   preview immediately.

### Requirement 6: Video title candidates

**User story:** As a creator, I want title ideas for the whole video, so I
can pick one for both YouTube and the thumbnail.

#### Acceptance Criteria

1. WHEN chapters are generated, THE SYSTEM SHALL produce 3 video title
   candidates from the transcript's top keywords and the first chapter's
   theme, using fixed templates (e.g. "A Morning in X", "X, Y, and Z",
   question form).
2. WHEN the user selects a video title candidate, THE SYSTEM SHALL offer
   to copy it into the thumbnail text field (one click).

### Requirement 7: Description builder and export

**User story:** As a creator, I want a copy-paste-ready YouTube
description, so chapters actually register on YouTube.

#### Acceptance Criteria

1. THE SYSTEM SHALL build the description as: an editable intro line,
   a blank line, one `M:SS Title` line per chapter (first line `0:00`),
   and an optional footer line.
2. THE SYSTEM SHALL format timestamps as `M:SS` under one hour and
   `H:MM:SS` above one hour.
3. THE SYSTEM SHALL show the description in an editable textarea that
   regenerates on chapter edits (manual edits are kept until the next
   chapter change, which must be indicated in the UI label).
4. WHEN the user clicks Copy, THE SYSTEM SHALL copy the description via
   the Clipboard API (with a selection fallback) and show confirmation.
5. WHEN the user clicks Download .txt, THE SYSTEM SHALL download the
   current description text as `description.txt`.

### Requirement 8: Thumbnail studio

**User story:** As a creator, I want to put big text on a frame and export
it, so I don't need to open an image editor for a simple thumbnail.

#### Acceptance Criteria

1. WHEN the user uploads an image, THE SYSTEM SHALL draw it cover-fit
   (center-cropped) onto a 1280×720 canvas.
2. THE SYSTEM SHALL render the overlay text (default: selected video
   title) in bold sans-serif, word-wrapped, with a dark stroke/shadow for
   legibility.
3. THE SYSTEM SHALL provide controls for: text content, font size
   (slider), text color (at least white / yellow / black), and vertical
   position (top / center / bottom).
4. WHEN any control changes, THE SYSTEM SHALL redraw the canvas
   immediately, keeping the uploaded image as the base layer.
5. WHEN the user clicks Download PNG, THE SYSTEM SHALL export the canvas
   as a 1280×720 PNG named `thumbnail.png`.

### Requirement 9: Static, offline-capable delivery

**User story:** As a judge or user, I want the app to just open and work
from its public URL.

#### Acceptance Criteria

1. THE SYSTEM SHALL consist only of `index.html`, `styles.css`, `app.js`,
   and the `samples/` file; opening it from static hosting (GitHub Pages)
   SHALL be sufficient — no build step, no server code.
2. THE SYSTEM SHALL make no network requests other than its own static
   files.
3. THE SYSTEM SHALL remain usable at a viewport width of about 360px.

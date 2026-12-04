# Product Steering — ChapterSmith

## What ChapterSmith is

ChapterSmith is a single-page web app that stitches together the scattered
post-production chores of a daily vlog creator into one screen:

1. Paste or load a transcript (SRT subtitles or plain text).
2. Get auto-generated chapters with title candidates.
3. Get a ready-to-paste, YouTube-formatted description (timestamps included).
4. Design a thumbnail text overlay on a canvas and export it as PNG.

It is a "Frankenstein" in the Kiroween sense: subtitle parsing, text
heuristics, canvas image compositing, and clipboard/file export — separate
technologies that normally live in separate tools — sewn into one workflow.

## Target user

- Solo daily/weekly vlog creators who edit their own videos.
- They already have a transcript (from their editor or an auto-caption tool)
  but still hand-write chapters, descriptions, and thumbnail text.
- Reference user: a creator on Tokunoshima island (Japan) who publishes a
  daily vlog and was building a personal "vlog harness" to automate exactly
  these steps.

## Problem it solves

After a video is edited, a creator still spends 20–40 minutes on:

- scrubbing the timeline to decide chapter boundaries,
- inventing chapter titles and a video title,
- formatting the description so YouTube recognizes the chapters,
- opening an image editor just to put big text on a thumbnail frame.

ChapterSmith reduces that to: load transcript → review → copy → export PNG.

## In scope (MVP — nothing beyond this)

- Transcript input: file load (.srt / .txt), paste, and a bundled sample.
- SRT parsing; plain-text mode with a user-supplied video duration.
- Rule-based chapter segmentation and chapter title candidates (client-side
  heuristics only — no AI API, no network calls).
- Video title candidates (3) derived from transcript keywords.
- Editable chapter list (rename, merge-up, delete) and an editable
  description preview in YouTube format, with Copy and Download (.txt).
- Thumbnail studio: image upload, cover-fit onto a 1280×720 canvas, big
  overlay text with size / color / position controls, PNG download.
- English UI throughout.

## Out of scope (do NOT build)

- No backend, no accounts, no analytics, no external APIs, no API keys.
- No video playback, no speech-to-text, no real AI/LLM calls.
- No data persistence beyond the current page session.
- No frameworks, no build step, no npm dependencies.

## Success criteria

- A first-time user can load the bundled sample and reach a copyable
  YouTube description in under 30 seconds.
- The first chapter starts at 0:00 and timestamps are monotonically
  increasing, so YouTube accepts the chapter list.
- The thumbnail PNG exports at exactly 1280×720.

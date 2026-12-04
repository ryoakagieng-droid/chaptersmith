# Structure Steering — ChapterSmith

## Repository layout

```
/
├── index.html                  # the whole app UI (single page)
├── styles.css                  # all styling, hand-written
├── app.js                      # all logic: parsing, chapters, canvas, export
├── samples/
│   └── sample-transcript.srt   # bundled demo transcript (Tokunoshima vlog)
├── .kiro/
│   ├── steering/
│   │   ├── product.md
│   │   ├── tech.md
│   │   └── structure.md        # this file
│   ├── specs/
│   │   └── chaptersmith/
│   │       ├── requirements.md
│   │       ├── design.md
│   │       └── tasks.md
│   └── hooks/
│       └── readme-freshness.kiro.hook   # optional agent hook (see DEVPOST)
├── README.md                   # what it is, how to run, how it was built with Kiro
└── LICENSE                     # MIT
```

## Rules

- The `.kiro` directory MUST stay at the repository root and MUST be
  committed (never add it to `.gitignore`) — it is part of the Kiroween
  submission evidence.
- Keep the app to the three files `index.html` / `styles.css` / `app.js`.
  Do not split `app.js` into modules; one file keeps the static hosting and
  review simple.
- Inside `app.js`, organize code in this order with section comments:
  1. SRT / plain-text parsing
  2. Chapter segmentation + title heuristics
  3. Description builder
  4. Thumbnail canvas
  5. UI wiring (event handlers, rendering)
- DOM ids are the contract between `index.html` and `app.js`; do not rename
  ids without updating both files in the same change.
- The sample transcript is loaded at runtime from
  `samples/sample-transcript.srt` by relative path; keep that path stable.

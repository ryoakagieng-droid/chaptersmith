# ChapterSmith

Turn your video transcript into YouTube-ready chapters, a formatted description, and a thumbnail — all in the browser with no sign-in required.

## What it does

1. **Transcript input** — load an `.srt` file, paste plain text, or use the bundled sample.
2. **Chapter generation** — rule-based segmentation by silence gaps, target length, and transition phrases.
3. **Title candidates** — keyword heuristics generate 2–3 title options per chapter; click to apply.
4. **Description builder** — produces a copy-paste-ready YouTube description (`0:00 Title` format) with one-click copy and `.txt` download.
5. **Thumbnail studio** — upload an image, overlay text with size / color / position controls, export a 1280×720 PNG.

No build step, no backend, no API keys. Pure HTML + CSS + JS.

## How to run

Open `index.html` directly in a browser **or** serve statically (required for the "Load sample" button):

```bash
npx serve .
# then open http://localhost:3000
```

For GitHub Pages: push to `main`, enable Pages from the repo settings (source: `/ (root)`).

Live URL: <!-- TODO: add GitHub Pages URL after first deploy -->

## Built with Kiro

This project was built spec-first using [Kiro](https://kiro.dev), Kiro's spec-driven development workflow.

The `.kiro/` folder at the repo root contains:

| File | Purpose |
|------|---------|
| `.kiro/specs/chaptersmith/requirements.md` | Formal acceptance criteria (9 requirements, 35 criteria) |
| `.kiro/specs/chaptersmith/design.md` | Architecture, data-flow, heuristic algorithms, canvas design, test checklist |
| `.kiro/specs/chaptersmith/tasks.md` | 10-task implementation plan executed by Kiro agent |

## License

MIT — see [LICENSE](LICENSE).

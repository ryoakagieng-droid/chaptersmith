# Tech Steering — ChapterSmith

## Hard constraints

- **Vanilla HTML / CSS / JavaScript only.** No frameworks (no React, Vue,
  Tailwind, etc.), no bundler, no build step, no npm packages.
- **Client-side only.** Every feature must run entirely in the browser.
  No server, no fetch to third-party services, no external APIs, no API keys.
  The only allowed network load is the app's own static files (and the
  bundled sample transcript, fetched by relative path from the same origin).
- **Static hosting.** The app must work when served as plain static files,
  e.g. GitHub Pages, from the repository root.
- **Single repository.** App code, the `.kiro` directory, the sample file,
  README, and LICENSE all live in this one repo.

## Implementation rules

- Use ES2020-compatible JavaScript in plain `<script>` files (no modules
  build, no transpilation). `type="module"` is allowed if it stays
  build-free.
- All parsing and heuristics are hand-written functions in `app.js`:
  SRT parsing, chapter segmentation, keyword/title heuristics, timestamp
  formatting, canvas compositing.
- Canvas work uses the standard Canvas 2D API only.
- Clipboard uses `navigator.clipboard.writeText` with a textarea-selection
  fallback.
- File downloads use `Blob` + `URL.createObjectURL` (no libraries).
- Keep functions small and pure where practical (parse → segments →
  chapters → description string), so each step can be checked in isolation.
- No global CSS frameworks; one hand-written `styles.css`. Use CSS custom
  properties for colors. Layout must remain usable at ~360px width.
- Accessibility basics: real `<button>` elements, `<label>` for inputs,
  visible focus states, sufficient contrast.

## Credit discipline (Kiro Free tier)

- Implement in as few passes as possible: follow `.kiro/specs/chaptersmith/tasks.md`
  in order, one task at a time, and do not re-generate files that already
  satisfy the spec.
- Prefer editing a single function over rewriting whole files.
- Do not add features that are not in the requirements.

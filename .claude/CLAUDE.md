# Revelado · lina-revelado-app

Desktop app (Electron, macOS) to manage the photos of Lina Nieto's portfolio and her quotes (the Cotizador). Juan
designs and develops it. It edits the content of https://linanieto.com, whose repo is `lina-nieto`
(github.com/juanmsl/lina-photography-portfolio).

- Repo: github.com/juanmsl/lina-revelado-app
- Figma: file `vgZil4fQiwJg4EKcjhsOje`, pages "Revelado", "Cotizador" and "Recursos" (components and color variables)

## Read first

- `README.md`: commands, structure, settings, what each screen does and what is next.
- `docs/decisions.md`: the decisions behind each part, by section. **Before changing a part, read its section**: accounts
  and security, publishing, deleting photos, library, project facts, services, publish review, updates, signing, photo
  detail, shot data, theme, app rail and grid zoom, Cotizador, look.
- `docs/cotizador.md`: the spec of the Cotizador (quotes).
- `docs/status.md`: what is built, how each part was checked, what was never tried with real data, open questions.
- `.claude/skills/polpo`: how to use the Polpo UI library. Use it for all UI, never another kit.

## Stack

Electron + electron-vite, React 19, TypeScript, Polpo UI, Tailwind v4. Node 24 and pnpm 11.10.0 enforced by
`engines`. ESLint with `polpo-eslint-config`. Every package is a devDependency: main and preload bundle theirs.

## Language

- Code, file names, comments, docs and commits: English.
- Everything the user sees in the app: Spanish (Colombia).

## Workflow

- Every change goes on a new branch from an up-to-date `main`. Commit as Juan:
  `git -c user.name="Juan" -c user.email="juanmsl.pk@gmail.com" commit`.
- When a piece of work is done and checked, Claude pushes its branch and opens the PR against `main` (Juan's
  standing instruction since 2026-12-07); Juan reviews and merges.
- Before handing work over: `pnpm lint`, `pnpm exec tsc -b`, `pnpm test`, `pnpm build`, and screenshots in both themes
  when the UI changes.
- Releases: never edit the version in package.json by hand. Actions → "Prepare release" (patch/minor/major) opens
  the "Release vX.Y.Z" pull request with the changelog; merging it builds and publishes the GitHub release.

## Always

- **Ask Juan before anything that touches real data**: writing to Sanity, deleting or regenerating photos, spending
  Cloudinary credits, publishing, sending an email or opening WhatsApp. `docs/status.md` lists what was never tried.
- Never print or commit secrets. They are encrypted with `safeStorage` and never cross into the window.
- Test with a throwaway `--user-data-dir` and a fake Sanity and Cloudinary. The real app data is in
  `~/Library/Application Support/lina-revelado-app/`; deleting it resets the app.
- Sanity documents are edited only from this app and written straight to published. Every write outside publishing goes
  through `mutate()`, which keeps the snapshot and the unpublished count. The shapes must match
  `lina-nieto/scripts/sanity/content.mjs`.
- The site's build fails on a project without a cover, a reference to a deleted photo, a photo without `urls`, or no
  service shown. No flow may leave Sanity like that.
- Only "Publicar" signs URLs and calls the Deploy Hook. Never sign an unwatermarked URL for a watermarked photo.
- Security: contextIsolation and sandbox on, strict CSP, external links only https and in the browser.

## Gotchas

- Polpo: its `*.Controller` inputs never mark a react-hook-form field dirty (use `useChangedFields`); Button has no
  `ghost` variant and no default `type` (it submits a form); `Input`/`InputNumber` put `className` on the `<input>`; Menu
  needs `backdrop='transparent'`; Modal ignores Escape when `closeOnClickOutside` is false (use `dialog-keys.ts`).
- Theme tokens go in `@theme static` (Polpo reads them from inline styles). Sizes use the `t-*` utilities, not
  `text-<size>`: Polpo's `cn` drops it next to a text color. Buttons use `color='primary'`, destructive ones `'alert'`.
- Pass `useScrim()` to every Modal and ConfirmationModal; the scrim never uses `--color-ink`.
- Shared code that the tests import at runtime uses `.ts` extensions.
- `exifr` is bundled and cannot load `node:fs`: give it the file's bytes, never a path.
- Checking the dev app: `electron-vite dev --remoteDebuggingPort` and CDP. Background clicks from computer use do not
  reach the window, menu accelerators do not fire over CDP, and background screenshots can catch CSS transitions halfway
  (inject `*{transition:none!important}`).

## Keeping this file current

This file loads in every session: keep it under 100 lines, with only rules that always apply. When a decision is made or
changed, update its section in `docs/decisions.md` (or `docs/cotizador.md`) in the same branch and say so in the PR; what
was built and how it was checked goes in `docs/status.md`.

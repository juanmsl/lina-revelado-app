---
name: probar-revelado
description: Try Revelado (the Electron app) with fake data - opens the built app with Sanity, Cloudinary, Resend and Vercel simulated in memory, drives its window and takes screenshots in both themes. Use it to look at any UI change in lina-revelado-app, to check a flow that writes, deletes, uploads, publishes or emails, or to reproduce a bug, before handing the work over.
---

# Probar Revelado

`pnpm try` runs the real build with everything outside it replaced, so any flow can be tried to the end: nothing reaches
Sanity, Cloudinary, Resend, Vercel or WhatsApp, and Lina's data on this Mac is not read or written. Use it instead of
`pnpm dev` with the real accounts.

## Steps

```sh
pnpm try start                         # builds and opens it (about 5 s)
pnpm try text                          # what the window says, and the names of its controls
pnpm try click "river-sunset.jpg"
pnpm try fill "Título" "Río dorado"
pnpm try click "Guardar en Sanity"
pnpm try calls sanity                  # what the app sent
pnpm try shot inspector                # a PNG per theme; open them with Read
pnpm try stop                          # always, at the end: closes it and deletes its data
```

- After changing the code: `stop` and `start` again (there is no hot reload).
- `click` and `fill` use a control's visible text, `aria-label`, label or title. With several matches they take the first
  and say so: choose with `--nth 2`. They fail if the control is disabled or covered.
- `--double` for a double click (opens 02 from a card); `key Escape`, `key k --meta`; `text '<css selector>'` for a part.
- `eval '<js>'` runs code in the window, `window.revelado` included (`await window.revelado.getQuotes()`).
- `fail sanity-writes` (or `sanity`, `cloudinary`, `vercel`, `resend`) makes a service fail; `fail none` restores it.
- `start --empty` opens it never configured; `--no-quotes` leaves the Cotizador empty; `--no-build` reuses `out/`.

Only one can be open at a time. If `start` says it is already open and this session did not open it, ask before stopping it.

## What it starts with

13 photos (one without a file in Cloudinary, one "Cambió", one without watermark, one in no project), 4 projects, 3
categories with a service each, 2 unpublished changes and the 12 seed quotes. Publishing refuses until `park-walk.jpg`, the
one without a file, is uploaded or deleted. The data is in `scripts/fake/content.mjs`:
add there what a new case needs. File dialogs answer by themselves: two drawn photos to import, and the suggested path to
save. The PDFs and the drawn photos stay in the folder that `start` prints.

## What it does not prove

- Real services: limits, permissions, times, formats that the fakes do not check. `calls refused` lists the addresses the
  app asked for that have no fake; a new service, Cloudinary call or kind of patch has to be added in `scripts/fake/`.
- The menu shortcuts (⌘1, ⌘2, ⌘N), native dialogs, the Keychain, notifications, dropping files and updates.
- Never say that something was tried with real data because it works here. `docs/status.md` keeps that list, and trying it
  for real still needs Juan's OK.

# Status

What is built, how it was checked and what has not been tried with real data. Older notes keep their original wording;
"Decisions → …" points to [`decisions.md`](decisions.md).

## Figma pages

- Figma: file `vgZil4fQiwJg4EKcjhsOje`, page "Revelado" (called "Pantallas" until December 2026; 01 Organizar, 02 Detalle de la foto, 03 Sin
  organizar, 04 Configuración, 05 Eliminar foto — confirmación, the frame "Diálogo · si la foto es portada", "01 ·
  Organizar — aviso de actualización", "03 · Nombre del archivo — estados", "06 · Publicar — revisar cambios" and
  "06 · Publicar — sin cambios"; the "— tema claro" copies of 01, 02, 04, 05, 06 and the update banner) and "Recursos" (components and the color variables "Revelado · color", with
  the modes "Cuarto oscuro" and "Cuarto claro"). Since 2026-12-16 also the page "Cotizador" (the quotes app), the
  Recursos section "Cotizador · componentes" and the component "Zoom de cuadrícula"; every window in "Revelado" has
  the app rail and no gear in the title bar. Since 2026-12-22 also "02 · Detalle de la foto — editar datos de toma"
  (and its "— tema claro" copy), "02 · Datos de toma — estados" and the component "Datos de toma" in Recursos. Checked
  on 2026-12-23: it also shows everything built until #54 (Recargar and Luz in the rail, the project facts, the
  services and their dialogs in the Cotizador, the service lines in 06).

## History

- Remote: github.com/juanmsl/lina-revelado-app. `main` has every screen (01–06) matching the Figma file, uploads,
  versions, watermark, publishing with its review dialog, packaging, deleting and moving photos, gallery order,
  EXIF on import, multi-select, new projects and categories, the "Cambió" state, the unpublished-changes count,
  automatic updates, the light theme and the photo detail page (PRs #1–#27).
- Latest release: v0.5.0 (2026-12-23), with everything merged after v0.4.0 (2026-12-10, the first one signed, notarized
  and with electron-updater): the app rail, the grid zoom, the whole Cotizador, the shot data, deleting several photos,
  the project facts and the services (#36–#55).
- Tried for real (2026-12-07, macOS, real accounts): settings, checks, library, editing, import, upload to a
  project, versions, unsigned package, deleting a photo (a test photo that was Macro's cover), moving a photo
  between projects and reordering a gallery (both projects came back identical).
- Not yet tried from the app with real data (they write to Sanity or spend credits; ask Juan first):
  regenerating versions, applying the watermark, publishing, creating a project or category, "Mover a…" with
  several photos, "Subir N a Cloudinary", the Con/Sin marca selector, uploading into a new project from 03 and
  "Solo asignar".
- EXIF: `exifr` reads the original file's bytes (bundled, it cannot load `node:fs` by itself, so never give it a
  path).
- The site's `feat/publish-urls-from-revelado` is merged into lina-nieto `main` (#56): its build uses the `urls`
  the app publishes.
- Polpo's `*.Controller` inputs never mark a react-hook-form field dirty: use `useChangedFields`, not
  `formState.isDirty`/`dirtyFields`. Theme tokens go in `@theme static` (Polpo reads them from inline styles).
- App data while testing: `~/Library/Application Support/lina-revelado-app/` (settings.json, secrets.json,
  inbox.json, snapshots.json, imports/). Deleting the folder resets the app; the secrets are then asked again.
- Light theme built (2026-12-08, `feat/light-theme`): "Cambiar tema" in the title bar, macOS appearance at start,
  light palette in `index.css`. Checked with screenshots of 01, 04 and 05 in both themes (dev app; following a
  live macOS change was not tried, it needs changing the system appearance).
- 02 · Detalle de la foto built (2026-12-08, `feat/photo-detail`; see Decisions → Photo detail). Checked in the
  dev app in both themes: a cover photo with unsaved changes, a photo without watermark, Descartar. Saving from 02
  was not tried with real data (it writes to Sanity); it uses the same `save` as the inspector.
- 06 · Publicar — revisar cambios built (2026-12-10, `feat/publish-review`, option A: local snapshots; see
  Decisions → Publish review). Checked in the dev app in both themes with fake snapshots written only to the local
  app data (Sanity untouched): every row kind, the regenerate and 05 confirmations (cancelled), and the no-changes
  state. Not tried with real data (they write to Sanity, delete or spend credits; ask Juan first): Descartar,
  Deshacer, discarding a watermark change or a new photo, and publishing from the dialog.
- Idea under discussion (2026-12-10): show the Vercel deployment's progress after "Publicar". Vercel only gives
  states (queued, building, ready, error), never a percentage; the Deploy Hook only answers with a pending job.
  Options: (1) a Vercel token in Configuración and polling its deployments API (shows errors, but the token has
  access to the whole account or team), or (2) no token: the site's build writes a small file (for example
  `/build.json` with its build time) and the app polls it until it changes, with an estimated bar (Claude's
  recommendation). Not decided yet.
- Signing and notarizing set up (2026-12-10, #29; see Decisions → Signing). Juan's secrets are in GitHub. The
  first release run (v0.4.0, release PR #30) built unsigned packages and stopped at the signature check, so nothing
  was published: electron-builder skips signing in `pull_request` events. Fixed with `CSC_FOR_PULL_REQUEST`
  (`fix/release-signing`), plus a manual run of "Publish release" on main to publish v0.4.0 without a new version.
  v0.4.0's changelog also lists #31. Updates moved to electron-updater (2026-12-10, `feat/electron-updater`; see
  Decisions → Updates). v0.4.0 was published on 2026-12-10 with both. Still to check with the next release: that v0.4.0
  updates to it through Squirrel.
- Designed 2026-12-16: the app rail (Revelado and the Cotizador in one app), the grid zoom and the Cotizador.
  Built in 5 stages, one PR each (Juan's plan, 2026-12-16; see `docs/cotizador.md` → Stages). Stage 1 (rail, global
  Ajustes, grid zoom, Cotizar skeleton) built 2026-12-16 on `feat/app-rail` (see Decisions → App rail and grid zoom).
  Checked in the dev app in both themes over the Chrome DevTools Protocol (`electron-vite dev --remoteDebuggingPort`;
  background clicks from computer use do not reach the Electron window): 01 (all photos and a project), 02, 03, 04,
  Cotizar's empty state, the zoom steps (⌘= / ⌘−, saved), switching parts and coming back to the same view, and the
  "Visualización → Cotizar" menu item. Merged as #36. Stage 2 (data, math, 01 Presupuestos, 02 Primera vez, 11
  Tarifas) built 2026-12-16 on `feat/quotes-data` (see Decisions → Cotizador data). Checked over CDP in both themes
  with the seed quotes (`pnpm seed:quotes`, local file only): list, filters by status and service, search, sort,
  inspector, empty state, Tarifas (editing, the row menu, drag to reorder, the unsaved-changes dialog, duplicating
  and deleting a service, saving) and the main-process refusal to delete a used service. Merged as #37. Stage 3 (the
  wizard 03–06, drafts) built 2026-12-16 on `feat/quote-wizard` (see `docs/cotizador.md` → Built decisions (stage
  3)). Checked over CDP in both themes: each step, creating a draft (number and counter), autosave to quotes.json,
  leaving and "Seguir editando", going back through the steps, changing the service (confirmation, activity, client
  kept), "En blanco"-style empty service, the price controls, and deleting a draft (counter kept). ⌘N itself was not
  pressed (menu accelerators do not fire over CDP); the title-bar button runs the same path. Merged as #38. Stage 4
  (the PDF 07, saving it, Enviado, 09, 10, payments, PDF texts in Tarifas) built 2026-12-16 on `feat/quote-pdf` (see
  `docs/cotizador.md` → Built decisions (stage 4)). Checked in both themes over CDP, plus computer use for the
  native save dialog (its Guardar only works with the app in front): saving a real PDF (one page, 596 × 740 pt),
  09, 10, a payment, Marcar aceptado and Volver a enviado, Editar (back to draft), Duplicar, Tarifas' PDF texts and
  the dark PDF theme. Merged as #39. Stage 5 (08 email with Resend, WhatsApp, 09 · Propuesta enviada, 12 · Datos del
  PDF, follow-up reminders, deleting a payment) built 2026-12-16 on `feat/quote-sending`, merged as #40 (see `docs/cotizador.md` →
  Built decisions (stage 5)). Checked over CDP in both themes: 12 (editing, saving, numbering forward only, the
  Conectar dialog with a bad key and with a fake `re_` key stored encrypted, then Desconectar), 08 connected and not
  (no email sent), 09 after an email (state written by hand in quotes.json), its reminder switch, 10 (Reenviar,
  reminder menu, deleting a payment) and a reminder firing at start. Not tried, on purpose (Juan tests them): a
  real email and opening WhatsApp; also not tried: clicking the notification. All 5 stages are merged.
- Editing "Datos de toma" built (2026-12-22, `feat/edit-shot-data`; see Decisions → Editing the shot data). Checked over
  CDP with a throwaway `--user-data-dir` and a fake Sanity in memory (the main process's `fetch` replaced through
  `--inspect`), so nothing real was read or written: every state (dark; Error and Editado also in light), Esc
  (box, another field, an open select), Restablecer, a failed save, `shotOriginal` written once (from 02 and from the
  inspector), both forms with unsaved changes at once, 06's values and Descartar. Not tried: saving with a real photo,
  and "Reemplazar archivo" (only its unit test; it spends credits). Ask Juan first.
- Deleting several photos built (2026-12-22, `feat/delete-several-photos`; see Decisions → Deleting several photos).
  Checked over CDP with a throwaway `--user-data-dir`, a fake Sanity (`fetch` replaced) and a fake Cloudinary
  (`https.request` replaced: the `cloudinary` package is bundled, so patching the module from outside does nothing):
  the bar with 1, 2 and 3 photos, the × down to one photo, covers of two projects, a project left empty, Esc, a failed
  transaction, a Cloudinary failure, the rows in 06 and deleting a single photo. The dialog was seen in both themes.
  Not tried with real photos: ask Juan first.
- Open questions: what the site shows for a category
  without projects; whether 03 should also add photos at the start of a gallery; the Figma items with no backing
  yet (Strict transformations and API key rows in Verificación, "Las fotos nuevas llegan con marca", the Versiones
  and Preferencias settings sections).

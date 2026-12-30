# Revelado

Desktop app (macOS) to manage the photos of Lina María Nieto Gómez's portfolio, https://linanieto.com: organize
them by category and project, edit what the site shows about them, upload them to Cloudinary with their versions
and publish the site. It has a single window: closing it quits the app.

- Design: Figma file `vgZil4fQiwJg4EKcjhsOje` ("Revelado — gestor de fotos de Lina"), page "Pantallas"; the
  quotes app (Cotizador) is on page "Cotizador" and specified in [`docs/cotizador.md`](docs/cotizador.md).
- The site: github.com/juanmsl/lina-photography-portfolio (local folder `lina-nieto`). Its content lives in Sanity
  (README → Content in Sanity there); this app is the editor of that content.

**Language convention:** code, file names, comments and docs are in English; everything the user sees in the app is
in Spanish (Colombia).

## Commands

Requires Node 24 (`.nvmrc`) and pnpm 11.10.0 (`packageManager`; `corepack enable` activates it), enforced by
`engines` and `engineStrict`.

```sh
pnpm install   # its postinstall downloads the Electron binary
pnpm dev       # the app with hot reload
pnpm build     # type check + build to out/
pnpm start     # run the built app
pnpm lint      # ESLint (polpo-eslint-config)
pnpm test      # unit tests of the quote math, the shot data, the project patches and helpers (node --test, src/**/*.test.ts)
pnpm try start    # dev only: the built app with fake data and services, to try any flow (pnpm try help)
pnpm seed:quotes  # dev only: writes 12 example quotes to the local quotes.json (--force replaces, --empty deletes)
pnpm dist      # build + package for macOS: dist/Revelado-<version>-<arch>.dmg and .zip
```

## CI and releases (GitHub Actions)

- **Checks** (`.github/workflows/checks.yml`): every pull request runs ESLint and `tsc -b`.
- **Prepare release** (`prepare-release.yml`): run it by hand from Actions → "Prepare release" → Run workflow,
  choosing `patch`, `minor` or `major`. It bumps `package.json`, adds the version's changelog (GitHub's generated
  notes: the pull requests merged since the last release) at the top of `CHANGELOG.md`, and opens the pull request
  "Release vX.Y.Z" with that changelog. It needs Settings → Actions → General → "Allow GitHub Actions to create and
  approve pull requests". That pull request is opened by the workflow's token, so Checks does not run on it; the
  workflow runs ESLint and `tsc -b` itself first.
- **Publish release** (`release.yml`): merging a `release/vX.Y.Z` pull request builds the packages on macOS
  (`pnpm dist`) and publishes the GitHub release `vX.Y.Z` with `Revelado-<version>-<arm64|x64>.dmg` and `.zip`
  and the version's section of `CHANGELOG.md` as its notes. If that run fails, fix the cause on `main` and run
  **Publish release** by hand on `main` (Run workflow): it publishes the version in `package.json` if its release
  does not exist yet. Re-running the failed run does not help, it uses the original merge commit.

**Signing:** releases are signed with the Developer ID Application certificate and notarized by Apple in
`release.yml` (hardened runtime, `notarize: true` in `electron-builder.yml`), so they open with a double click. The
workflow refuses to publish without these repository secrets (Settings → Secrets and variables → Actions; Juan
pastes them, they are never printed or committed):

| Secret | What |
| --- | --- |
| `MAC_CERT_P12_BASE64` | the **Developer ID Application** certificate (not "Apple Development") exported as `.p12`, in base64 |
| `MAC_CERT_PASSWORD` | the password of that `.p12` |
| `APPLE_API_KEY_P8` | the App Store Connect API key (`.p8`, role Developer), used by `notarytool` |
| `APPLE_API_KEY_ID` | its Key ID |
| `APPLE_API_ISSUER` | its Issuer ID |

Locally, `CSC_IDENTITY_AUTO_DISCOVERY=false pnpm dist` builds unsigned packages for testing. Versions up to v0.3.0
were not signed: the first time, open them with right click → Abrir.

**Updates** (`src/main/updater.ts`, electron-updater): the installed app looks for a newer release itself
(Configuración → Actualizaciones, "Buscar actualizaciones automáticamente", on by default: at start and every 6
hours; "Buscar ahora" any time). It reads `latest-mac.yml` of the latest release of this public repo (written by
electron-builder, uploaded by `release.yml` with the packages and their `.blockmap`), downloads
`Revelado-<version>-<arch>.zip` (only the changed blocks when it can) and checks its SHA-512. Squirrel.Mac then takes
it only if it is signed like the running app (same Developer ID team and bundle ID); only then does a strip under the
title bar offer "Reiniciar y actualizar", and otherwise it is installed when the app quits. If the app cannot write
where it is installed (opened from the disk image, or a folder owned by another user) it only offers the release
page. Only the packaged app installs updates. To try it locally, serve a folder with a `latest-mac.yml` and its zip
and start the packaged app with `REVELADO_UPDATE_URL=http://127.0.0.1:8765 /path/to/Revelado.app/Contents/MacOS/Revelado`
(Squirrel refuses an unsigned or linker-signed bundle: sign both with `codesign --force --deep -s -` and serve the
same bundle to see the whole install). v0.3.0 and earlier had a hand-made updater; it installs the first version
with electron-updater, and that version removes what it left (`.revelado-update` next to the app). The icon is `build/icon.png` (made from `build/icon.svg`).

## Stack

Electron + [electron-vite](https://electron-vite.org), React 19, TypeScript, [Polpo](https://ui.juanmsl.com) and
Tailwind CSS v4, with the palette and typefaces of the site's "Cuarto oscuro" direction.

```
src/
  main/       Node side: window, settings and Keychain, Cloudinary and Sanity
    index.ts      window (hidden-inset title bar) and IPC handlers
    menu.ts       the app menu: ⌘1 Fotos, ⌘2 Cotizar, ⌘, Ajustes, ⌘+ / ⌘− photo size
    settings.ts   settings.json + secrets.json (encrypted with safeStorage)
    cloudinary-error.ts the reason in a failure of the Cloudinary SDK, as a real Error (pure, tested)
    cloudinary.ts names shared with the site (lina/photos, lina/watermark, lina_*), checks, signed URLs
    sanity.ts     GROQ queries and mutations over HTTP, checks
    library.ts    categories, projects and photos + Cloudinary status and thumbnails; edits
    create.ts     new projects (always with a cover) and categories
    arrange.ts    moving photos between projects, covers and gallery order
    deletion.ts   deleting one or several photos from Sanity (one transaction) and Cloudinary
    project-patches.ts the Sanity patches that take photos out of their projects (pure, tested)
    inbox.ts      imported photos: web copies, upload, creation in Sanity, place in a project
    exif.ts       shot data read from the original file on import and when it is replaced
    publish.ts    versions of a photo, regeneration, publishing (signed URLs + Deploy Hook)
    snapshots.ts  snapshots.json: each changed document as it was at the last publication
    changes.ts    06 · Publicar: the changes since the last publication, Descartar and Deshacer
    quotes.ts     the Cotizador's data: quotes.json and rates.json (validated, atomic writes)
    proposal-pdf.ts the proposal PDF: renders it in a hidden window, saves it (asking where, or in the folder of
                  12 when sending), emails it with Resend, opens WhatsApp, shows it in Finder
    studio.ts     12 · Datos del PDF: the studio settings, numbering and the Resend connection
    reminders.ts  follow-up reminders: macOS notifications for quotes still Enviado
    watermark.ts  the LN watermark tile (the only implementation; the site no longer has one)
  preload/    window.revelado: the only bridge (contextIsolation and sandbox on)
  shared/     api.ts: types and IPC channels shared by both sides; quote-math.ts (the quote calculation, pure),
              quotes.ts (quote types, statuses, numbering), quote-services.ts (links the services in Sanity
              to their templates), quote-templates.ts (the built-in templates, Boda's among them),
              service.ts (the services of a category), facts.ts (the facts of a project),
              proposal.ts (what the proposal PDF says), shot.ts ("Datos de toma": validation, formats, changes)
  renderer/   the interface (index.html with a strict CSP)
    src/pages      LibraryPage (01), PhotoDetailPage (02), InboxPage (03), SettingsPage (04)
    src/quotes     the Cotizador (Cotizar in the rail): QuotesTitleBar, QuotesSidebar, QuotesApp, QuoteList and
                   QuoteInspector (01), RatesPage (11), costs/CostGroupsEditor (rubros and concepts, shared by
                   Tarifas and the wizard), wizard/ (QuoteWizard with autosave, WizardSidebar and one file per
                   step with its inspector: ServiceStep, ClientStep, CostsStep, PriceStep, PdfStep), SentPage (09),
                   QuoteDetail (10, payments), EmailDialog (08), StudioPage (12), useStudio, proposal/ (ProposalDocument, its preview and the print page)
    src/components rail/ (AppRail, with Recargar and the light switch), TitleBar, GridZoomControl, Sidebar, PhotoCard, StatusBadge, Inspector, EditForm and PhotoForm (shared by 01 and
                   02), ShotDataCard ("Datos de toma" in 02), dialogs (Dialog and its uses, PublishDialog for 06), ProgressPanel, WatermarkCard;
                   versions/ (02) and settings/ (04)
```

`scripts/seed-quotes.ts` writes example quotes for development. `scripts/try-app.mjs` opens the app with fake data and
drives its window: `scripts/fake/` replaces Sanity, Cloudinary, Resend, Vercel, the Keychain and the file dialogs, and
refuses any other address (how to use it: `.claude/skills/probar-revelado`). `docs/` holds the Cotizador's
spec (`cotizador.md`), the decisions behind each part (`decisions.md`) and what is built and checked (`status.md`).

## Settings and secrets

Configuración asks for:

- **CLOUDINARY_URL** (`cloudinary://<api_key>:<api_secret>@<cloud_name>`). Better a key made only for this app in
  Cloudinary → Settings → API Keys, so it can be revoked without touching the sites.
- **Sanity**: project ID and dataset (the same `SANITY_PROJECT_ID` as the site) and a token with *Editor* rights
  (sanity.io/manage → API → Tokens). Without the token the app can only read.

- **Deploy Hook** of Vercel (lina-photography-portfolio → Settings → Git → Deploy Hooks, branch `main`), for
  "Publicar". Anyone with its URL can deploy the site, so it is a secret too.

The Cotizador's 12 · Datos del PDF → Envío asks for a **Resend API key** to email proposals from
contacto@linanieto.com (resend.com → API Keys; better one made only for Revelado, with sending access to
linanieto.com). It is stored like the other secrets.

Secrets are encrypted with Electron's `safeStorage`, whose key macOS keeps in the Keychain ("lina-revelado-app Safe
Storage"), and saved in `~/Library/Application Support/lina-revelado-app/secrets.json`; the rest goes to
`settings.json` next to it. Secrets never reach the window: it only learns whether they are saved, plus the cloud
name and the last digits of the API key.

The Cotizador keeps its data in the same folder: `rates.json` (services, their rubros and concepts, defaults;
created with 7 built-in templates, then linked to the services in Sanity each time the library is read)
and `quotes.json` (the quotes and the per-year number counter). Both
stay on this Mac: quotes are private business data and never go to Sanity.

## What it does

The screens follow the Figma file:

- **01 · Organizar (library):** every photo, the ones without a file in Cloudinary ("Pendientes de subir"), the
  ones in no project, and the category → project tree (each category folds like an accordion with its caret; the name opens it). A project
  shows its photos in the order of its page. A double click on a photo in Cloudinary opens its detail (02). Each
  photo says whether it is in Cloudinary or "Cambió" (its watermark choice changed after its versions were made;
  kept on this computer until it is regenerated) and shows a signed thumbnail (`lina_small`/`lina_thumb`, or
  `lina_page` for photos without watermark). Search by title, file or place (⌘K), filter by status, and edit
  photo, project and category fields; they are saved straight to the published documents in Sanity. The inspector
  switches a photo between "Con marca" and "Sin marca"; a photo without a file gets "Subir archivo", one with it
  "Ver detalle".
  - **Ficha del proyecto** (inspector of a project): the facts its page shows ("Tipo", "Lugar"…), as free rows to add,
    remove and reorder. "Fotos" is read-only: the site counts it. "Nuevo proyecto" has an optional "Tipo".
  - **Selección múltiple:** the checkbox of each card, or ⌘/⇧-click. A bar at the bottom moves the selected photos
    to another project ("Mover a…") or uploads them ("Subir N a Cloudinary": asks for the file of each photo without
    one and regenerates the "Cambió" ones, after a confirmation, because it spends credits), or deletes them
    ("Eliminar", see 05). It shows from one checked photo; a plain click only opens a photo in the inspector.
  - **Nuevo proyecto / categoría:** "+ Nuevo proyecto" and the "+" next to Categorías create them in Sanity, at the
    end of the order. A project is always created with a cover photo: the site's build fails without one.
  - **Uso del plan:** Cloudinary credits this cycle and the versions stored, at the bottom of the sidebar.
  - **Ubicación** (inspector): the photo's category and project. Choosing another project and "Mover a …" takes the
    photo out of its project (gallery, preview, blue-to-color block) and adds it at the end of the new one's gallery,
    in one Sanity transaction; a photo in no project is added the same way. A project's cover cannot move until
    another photo is its cover: "Usar como portada de …" sets it.
  - **Orden del proyecto** (project view): drag the gallery photos into a new order and "Guardar orden". The rows
    keep their size (how many photos each has), so the page keeps its rhythm; only which photo goes where changes.
- **02 · Detalle de la foto:** everything about one photo, editable, plus its versions. The page scrolls.
  - Left: the preview of the chosen version (its label starts with the version's name), the file box (Original,
    public_id, Archivo) and "Datos de toma".
  - "Datos de toma": ISO, exposure, aperture, focal length, position and altitude, locked until "Editar". "Actualizar"
    saves only what changed, "Restablecer" fills the fields with the original values (saved only with "Actualizar"),
    and "Cancelar" or Esc locks without saving. An empty field removes that value; latitude and longitude go together;
    a decimal comma is fine. The edited values show their original struck through, with the pill "Editado". The
    originals live in the photo's `shotOriginal` in Sanity (the site ignores it): written on upload, or on the first
    edit for photos that were already there, and never overwritten by an edit.
  - "Datos de la foto": Ubicación (move it, "Usar como portada de …") and Marca de agua, saved right away, and the
    same "Datos para el sitio" form as the inspector (without the altitude), saved with "Guardar en Sanity" (only the changed fields; the
    footer counts the unsaved changes). Saving updates the library, so 01 shows it without reloading.
  - "Versiones": the seven named transformations: whether the photo uses each one, its size, weight and status in
    Cloudinary, and links to open or copy each signed URL. A click on a row (or Enter) shows it in the preview;
    the default is `lina_thumb`, or `lina_page` for a photo without watermark.
  - Header: "Eliminar foto", "Reemplazar archivo" (also takes the new file's shot data, as current and original
    values, unless it has no EXIF) and "Regenerar versiones" (deletes the generated ones and creates
    them again); "Copiar URLs firmadas" and "Generar" in the versions card.
- **03 · Sin organizar:** "Importar fotos" (or drop files on the window) makes a web copy of each photo, like the
  site asks for: JPEG, at most 3000 px on the long side and under 10 MB (Cloudinary's limit on the free plan),
  kept in the app's data folder (`imports/`, listed in `inbox.json`). Give each one a file name (kebab-case,
  unique), title, description and place, choose a category and a project (or "+ Crear proyecto en …", created with
  the first photo that uploads as its cover) and "Asignar y subir": the photo goes to Cloudinary as
  `lina/photos/<name>` with its versions generated right away, is created in Sanity as `photo-<key>` and is added
  at the end of the project's gallery (two per row; it becomes the cover if the project has none). A photo whose
  name already exists in Sanity is never uploaded over it. On import the app reads the original file's EXIF
  (the web copy has none): ISO, exposure, aperture, focal length, GPS position and altitude, shown as "Datos de toma"
  and saved with the photo in Sanity (`camera`, `latitude`, `longitude`, `altitude`, in the site's shapes). Progress shows in a panel at the bottom.
  "Al guardar" can upload without watermark (`lina_page` only); "Solo asignar" remembers the project on this
  computer without writing to Sanity until the photo uploads.
- **05 · Eliminar varias fotos:** "Eliminar" in the selection bar, with two or more photos (with one it is the dialog
  below). It lists them (the × takes one out of the selection without deleting it) and what goes away, asks for a new
  cover for each project that loses its own, and refuses to leave a project without photos ("Conservar la portada").
  Sanity deletes the whole selection in one transaction, or nothing; then the files go from Cloudinary one by one, and
  a failure there does not stop the rest: the progress panel lists the ones left behind.
- **05 · Eliminar foto:** "Eliminar foto" at the end of the inspector (01) and in the header of 02 opens a
  confirmation that lists what is deleted (the files in Cloudinary, the Sanity document and its place in each
  project). If the photo is a project's cover, a new cover must be chosen first. In one Sanity transaction the
  photo leaves every gallery and preview (rows left empty are dropped), the new cover is set and the document is
  deleted; only then are the original and its versions deleted in Cloudinary (`invalidate`). If that last step
  fails, the app says so: the file is orphaned but the site stays consistent.
- **Tema (Cuarto oscuro / Cuarto claro):** the app starts in the macOS appearance and follows it live. The bulb
  button of the rail, above Ajustes ("Encender la luz" / "Apagar la luz") switches rooms until the app closes (not saved).
  The main process owns the choice (`nativeTheme.themeSource`); the CSS only reads `prefers-color-scheme` (light
  palette in `index.css`). Photos and the watermark preview look the same in both; dialogs dim with the
  `--color-scrim` token (72 % / 50 %).
- **Riel de apps:** a 60 px column at the far left switches between **Fotos** (everything above and below), **Cotizar**
  (the Cotizador, quotes; see below) and,
  at the bottom, **Ajustes** (04 · Configuración, global). Shortcuts: ⌘1, ⌘2 and ⌘, (also in the menu
  "Visualización"). Each part comes back as it was left while the app is open.
- **Cotizador · Presupuestos (01):** the list of quotes with chips by status, search (client, number or service,
  ⌘K), sort (Más recientes, Fecha del evento, Mayor total) and an inspector with the event, the price, what Lina
  keeps and the activity. The sidebar counts by status and by service, and the month card shows how many quotes sent
  this month were accepted. Statuses: Borrador, Enviado, Aceptado and Vencido (an Enviado past its validity, counted
  from the day it was sent). With no quotes it shows "Todavía no hay presupuestos" (02). A draft can be opened
  again ("Seguir editando", where Lina left it) or deleted ("Eliminar borrador", after a confirmation; its number is
  never reused). A sent quote opens in 10 ("Ver el presupuesto") and its PDF can be saved again.
- **Cotizador · Nuevo presupuesto (03–06):** "Nuevo presupuesto" (title bar, 02 or ⌘N) opens a four-step wizard with
  a live summary on the right: 1 Servicio (a card per service plus "En blanco"), 2 Cliente y evento (people, contact,
  date, place, hours, delivery; guests and moments only for weddings), 3 Costos (the rubros and concepts, the same
  editor as Tarifas) and 4 Precio (imprevistos and margen sliders, rounding, discount, IVA, deposit and validity,
  with what Lina keeps). The draft gets its number when step 1 continues and is saved half a second after every
  change, so leaving with "← Presupuestos" keeps it. Changing the service of a draft asks first (it replaces the
  costs and the price). 5 PDF (07) shows the proposal as the client gets it, with its options (light or dark,
  price per concept, conditions, signature, file name); "Descargar PDF" asks where to save it (one page, A4 wide,
  as tall as needed; by default in Documentos/Lina Nieto/Propuestas) and the quote becomes Enviado.
- **Cotizador · Enviar (08, WhatsApp):** from step 5 (and "Reenviar" in 10), "Enviar por correo" emails the PDF from
  contacto@linanieto.com with Resend (Para, Asunto and Mensaje written for the client, editable); "WhatsApp" opens the
  client's chat with the message and shows the PDF in Finder to attach. Both save the PDF in the folder of 12 and
  make the quote Enviado.
- **Cotizador · Propuesta enviada (09) and detalle (10):** 09 says to whom it went (or where the PDF was saved) and
  sets a follow-up reminder a week later: a macOS notification if the client has not answered (only while the app is
  open). 10 shows the proposal, Descargar de nuevo, Reenviar, WhatsApp, Abrir la carpeta, Duplicar, Editar (back to
  draft, same number), Marcar aceptado (undo from ···), the money (anticipo pendiente/pagado, saldo, what Lina
  keeps), the payments (registered and deleted) and the activity with the coming reminder.
- **Cotizador · Datos del PDF (12):** Lina's name, email, WhatsApp and Instagram in every PDF, the default theme, the
  next quote number, the folder for PDFs, the Resend connection and the WhatsApp message, with a preview.
- **Cotizador · servicios:** "+" next to "Por servicio" in the sidebar creates a service (title, category, photo,
  description); the "···" of each one edits or deletes it. "Mostrar en el portafolio" also lists it on linanieto.com
  (/servicios and /cotizar) after publishing; without it, it is only for quotes. They are saved in Sanity.
- **Cotizador · Tarifas (11):** the services, in alphabetical order, with "Editar servicio", each with its
  rubros and concepts (add, remove, duplicate, reorder by dragging or from the "···" menu;
  quantity, unit and value) and its defaults (imprevistos, margen, anticipo, redondeo, validez), with the base cost
  and the suggested price. "Guardar cambios" saves; leaving with unsaved changes asks first. Changes only apply to
  new quotes. "EN EL PDF" holds each service's introduction and conditions, and the ··· menu gives each rubro its
  name and each concept its line in the PDF. A deleted service keeps its template (see `docs/cotizador.md`).
- **Zoom de cuadrícula:** a slider in the filters row of 01 sizes the photo cards (pequeño, medio, grande; ⌘+ / ⌘−).
  It sets the width of each card, so the grid fits as many columns as the window allows; the choice is saved.
- **04 · Configuración:** the accounts and checks (with a "Verificación" panel and the plan usage), the watermark
  and publishing.
  - **Marca de agua:** width, gap, angle and opacity of the LN tile, with a preview at 50 %. "Aplicar y regenerar"
    uploads the new `lina/watermark`, updates the named transformations and regenerates every photo's versions.
    The values applied are kept in `settings.json` (the defaults are the site's: 30 px, 300 px, −30°, 10 %).
  - **Actualizaciones:** the installed version, "Buscar actualizaciones automáticamente" and "Buscar ahora" (see
    CI and releases above).
  - **Publicar** (also in the title bar): signs every size of every photo in Cloudinary, the same URLs the site's
    build would sign, saves them in each photo's `urls` field in Sanity, and calls the Deploy Hook. The site's
    build uses those URLs (lina-nieto, build/photos-plugin.ts), so it no longer needs `CLOUDINARY_URL` once
    everything is published from here. Editing or uploading never publishes by itself: every Sanity change is
    counted until the next successful deploy, and the button shows "Publicar · N cambios" in gold.
- **Publicar en linanieto.com** (title bar and Configuración → Publicación): a review dialog before publishing.
  It lists every document changed since the last publication, grouped in Fotos, Proyectos and Categorías, field by
  field (before struck through → now). "Descartar" writes the document back to how the site shows it, at once, and
  "Deshacer" puts the change back while the dialog stays open. A new photo is discarded through the delete
  confirmation (05), the gallery that received it goes with it, a watermark change asks before regenerating the
  versions (credits), and a deleted photo cannot be discarded. "Publicar N cambios" runs the publish flow above and
  shows its progress; with nothing pending the dialog offers "Publicar de todos modos". The "before" is a local
  snapshot: the first write to a document after a publication saves it as it was in `snapshots.json` (app data
  folder); a successful deploy drops the snapshots it published.

## Next

- **Cotizador** (designed 2026-12-16; all 5 stages built): Juan tries a real email through Resend (with a key made
  for Revelado) and WhatsApp; Lina sets her real rates in Tarifas and her details in Datos del PDF. Open: a backup
  "Exportar", the LN monogram in the PDF, quotes on more than one Mac. Spec, calculation, statuses and stages in
  [`docs/cotizador.md`](docs/cotizador.md).
- Show the Vercel deployment's progress after publishing (see [`docs/status.md`](docs/status.md) for the options).
- Try deleting several real photos.
- Try "Datos de toma" with a real photo: editing it, "Restablecer" and replacing its file.
- Try 06 · Publicar with real data: discarding, undoing, discarding a watermark change (regenerates) and
  publishing from the dialog.
- Publish the first signed release (with electron-updater) and check it opens with a double click and updates from
  v0.3.0; then check the next release updates through Squirrel.

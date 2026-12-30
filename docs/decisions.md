# Decisions

What was decided for each part of Revelado and why, final unless Juan says otherwise. Read the section of the part you
are about to change. The rules that always apply are in `.claude/CLAUDE.md`; the Cotizador has its own spec in
[`cotizador.md`](cotizador.md).

## Accounts, content and security

- Cloudinary is authenticated only with CLOUDINARY_URL. Secrets (it and the Sanity token) are encrypted with
  `safeStorage` (key in the macOS Keychain) and never cross into the window.
- Content lives in Sanity; the app is its only editor (there is no Sanity Studio). It writes straight to published
  documents. Document IDs and fields match `lina-nieto/scripts/sanity/content.mjs`: category-<id>, photo-<key>,
  project-<slug>.
- Names shared with the site: originals in `lina/photos/<name>` (authenticated), watermark `lina/watermark`,
  named transformations `lina_page` (no watermark) and `lina_tiny`…`lina_view` (watermarked). Watermark is per
  photo; a photo without it only gets `lina_page`, and no unwatermarked URL is ever signed for the others.
- Version names on screen drop the `lina_` prefix (`components/versions/version-label.ts`, `versionLabel`): the app
  and Figma say page, tiny, small, thumb, large, full and view. Cloudinary, the site and the code keep the real
  names (`lina_*`), which keep Lina's transformations apart from Áureo's (`aureo_*`) in the shared account
  (gmr2pyh7). Juan's choice, 2026-12-09: a real rename would mean new transformations, regenerating every version
  and republishing.
- Security: contextIsolation and sandbox on, preload built as CommonJS, strict CSP (images only from
  res.cloudinary.com), external links open in the browser and only for https.

## Publishing URLs and uploads

- Publishing: the app signs every photo's URLs into Sanity (`urls`, same shape as the site's PhotoUrls) and calls the
  Vercel Deploy Hook (a secret). The site only serves those URLs: since 2026-12-09 lina-nieto has no Cloudinary
  scripts, dependency or CLOUDINARY_URL, and its build fails if a photo has no `urls`. Everything in Cloudinary
  (transformations, watermark, uploads, versions, signing) is this app's job, and `watermark.ts` is the only
  implementation of the tile.
- Publishing stops before writing anything when a photo has no file in Cloudinary (2026-12-30), and names it. It used to
  take away its `urls` and call the Deploy Hook: the site's build failed while the app said "Publicado".
- Uploads: web copy (JPEG, ≤ 3000 px, < 10 MB) made with Electron's nativeImage; never upload over a file name that
  already exists in Sanity.

## Deleting a photo

- Deleting a photo (Figma "05 · Eliminar foto — confirmación" and "Diálogo · si la foto es portada"):
  - Entry points: "Eliminar foto" at the end of the photo inspector (01, after a divider, alert color) and in the
    header of 02 (it replaces "Quitar de Cloudinary"). Both open the same confirmation dialog.
  - The dialog shows the thumbnail, title and file, and lists what is deleted: the original and its versions in
    Cloudinary (`lina/photos/<name>`), the photo document in Sanity, and its place in every project that uses it
    (gallery, preview, cover). It says it cannot be undone and that linanieto.com stops showing it on the next
    publication. Buttons: "Cancelar" and "Eliminar foto" (Botón variant "Peligro").
  - If the photo is the cover of a project, the dialog asks for the new cover (a select with that project's other
    photos) and "Eliminar foto" stays disabled until one is chosen: a project must never be left without a cover,
    because the site's `pnpm content` fails the build on a missing cover.
  - Order in the main process, so a failure halfway never leaves dangling references in Sanity: (1) one Sanity
    transaction that removes the photo from every project's gallery and preview rows (dropping rows left empty)
    and sets the new cover where needed, (2) delete the `photo-<key>` document, (3) delete the original and its
    derived versions in Cloudinary with `invalidate: true`. If (3) fails, report it: the file is orphaned but the
    site is consistent.
  - Photos in "03 · Sin organizar" are not deleted with this flow: "Quitar de la lista" already removes the local
    copy.
  - The portrait of the home page (`photo-lina`) cannot be deleted (2026-12-30): no document points to it, but the site's
    build needs it. "Reemplazar archivo" changes it.
  - Ask Juan before deleting a real photo while testing.

## Deleting several photos

- Deleting several photos (Figma "05 · Eliminar varias fotos — confirmación", its "— tema claro" copy and "05 · Eliminar
  varias fotos — estados"; the selection bar in every 01 window; designed and built 2026-12-22,
  `components/DeletePhotosDialog.tsx`).
  - Selection bar (`LibraryPage.tsx`): a new "Eliminar" (coral text button, `LuTrash2`, small) before "Mover a…". The
    bar now shows from **one** checked photo ("1 seleccionada"; today it needs two). A plain click only focuses a photo:
    that does not count as checked and does not show the bar. To make room, the count of versions leaves the summary
    ("2 nuevas · 1 actualizada"; the upload dialog already says it), and "Subir N a Cloudinary" is hidden, not
    disabled, when there is nothing to upload ("al día en Cloudinary" / "todas al día en Cloudinary").
  - With one checked photo, "Eliminar" opens today's `DeletePhotoDialog`. With two or more, the new dialog:
    - "¿Eliminar N fotos?" and, in serif gold, where they come from ("de Amazonas", "de Amazonas e Interiores", "de 4
      proyectos"; nothing when they are in no project).
    - The list of photos (thumbnail, title, file, gold pill "Portada" when it is a cover), about 4 rows and then it
      scrolls ("y 5 más…" in Figma only stands for that scroll). The × takes a photo out of the selection without
      deleting it; when one is left, the dialog becomes the single-photo one.
    - "Se borra": originals and versions in Cloudinary (saying how many photos have no file), the photos in Sanity,
      and their places in each project.
    - One gold box per project that loses its cover, with a select of its photos that are **not** being deleted.
      "Eliminar N fotos" stays disabled until every such project has a new cover.
    - A project that would be left without photos blocks the deletion (the site's build fails without a cover):
      "Amazonas se quedaría sin fotos, y un proyecto necesita al menos su portada. Conserva una para continuar." with
      "Conservar la portada", which takes the cover out of the selection.
    - "No se puede deshacer. linanieto.com las deja de mostrar en la próxima publicación.", "Cancelar" (initial focus)
      and "Eliminar N fotos" (Peligro).
  - Main process (`deletion.ts`; the patches are in `project-patches.ts`, pure and tested): a `deletePhotos(ids, newCovers)`, with `deletePhoto` as the case of one. Do **not**
    call `deletePhoto` in a loop: a failure halfway would leave part of the selection deleted in Sanity.
    1. Sanity, one transaction for everything: one patch per project (with `ifRevisionID`) that takes out all the
       photos, then the deletes. `patchWithout` must take a set of IDs: a row whose photos are **all** being deleted
       goes away whole, which a photo-by-photo check misses, and a new cover cannot be one of the deleted photos. If
       another document uses any of the photos, nothing is deleted and the error names them.
    2. Cloudinary, photo by photo, after Sanity: a failure does not stop the rest. The result lists the files left
       behind (`cloudinaryErrors: [{ file, message }]`).
  - Progress in the existing panel ("Borrando 2 de 3 de Cloudinary"), ending in "3 fotos eliminadas", or "3 fotos
    eliminadas de Sanity; 1 sigue en Cloudinary: …". Then the selection is cleared, and the inspector closes if it was
    showing one of them. If Sanity fails, the dialog stays open with the error and the selection is kept.
  - Each photo is its own row in 06 · Publicar ("Eliminada", cannot be discarded), as with a single deletion.
  - Tests for the pure part (patches): several photos in one row, a row left empty, a cover replaced, a cover that is
    also being deleted, a photo in two projects, a project left without photos.
  - Built as: when a project would be left empty the dialog hides "Se borra", as in Figma. Three or more projects read
    "de N proyectos", and a whole project "todas las de Amazonas". Only the middle of the dialog scrolls, so the buttons
    stay in sight with several covers. The panel shows the selection as one task (a `delete` progress without `id`).
  - Polpo's Modal does not close with Escape when `closeOnClickOutside` is false. Both delete dialogs use
    `components/dialog-keys.ts` (`useEscape`, and `focusCancel` for the initial focus); the other dialogs do not yet.
  - Ask Juan before deleting real photos while testing.

## Library (01)

- Matching Figma (`fix/match-figma`, 2026-12-07): every screen follows the Figma frames. Kept on purpose beyond
  Figma: Publicar in the title bar, Recargar in the rail, "Sin proyecto" in the sidebar, and Lugar, Altitud, Provisional,
  Datos de toma and "Guardar en Sanity" in the photo inspector.
- "Cambió": a photo whose watermark choice changed after its versions were made. Kept on this computer only
  (settings.json `changed`, photo IDs), set when the inspector's Con/Sin marca changes, cleared when the photo is
  regenerated or gets a new file. Not shared with the site.
- Multi-select in 01: checkbox or ⌘/⇧-click (deleting the selection: see Deleting several photos). The bar's "Subir N a Cloudinary" asks for the file of each photo
  without one and regenerates the "Cambió" ones, after a confirmation (it spends credits).
- New projects and categories are created from the app (project-<slug>, category-<key>, at the end of the order). A
  project needs a subtitle (2026-12-30): its page on the site fails without one.
  The site's build fails on a project without cover, so a project is only created with a photo: from the library it
  asks for the cover; from 03 it is created when its first photo uploads. "Solo asignar" in 03 only remembers the
  project on the inbox item (inbox.json): nothing is written to Sanity before uploading.

## Project facts

- Ficha del proyecto (2026-12-22, `shared/facts.ts`, `components/ProjectFacts.tsx`; Figma "01 · Organizar —
  inspector de proyecto", "01 · Ficha del proyecto — estados" and "01 · Organizar — nuevo proyecto"): the project
  inspector edits Sanity's `facts` as free rows (label and value; add, remove, reorder), and "Nuevo proyecto" asks
  for an optional "Tipo". "Fotos" is never stored: the site counts it, so the row is read-only and the label is
  refused, as are repeated labels and empty rows. In 06 each fact is its own line ("Ficha · Tipo").

## Services

- Services (2026-12-23, `shared/service.ts`, `quotes/ServiceDialog.tsx`; Figma "Diálogo · Nuevo servicio",
  "Diálogo · Editar servicio", "Diálogo · Eliminar el servicio" and "Barra lateral · Por servicio — estados"): managed in the Cotizador, not
  in the category inspector any more (Juan's choice). "+" next to POR SERVICIO creates one; the "···" of each row (on
  hover) and "Editar servicio" in Tarifas edit it; it can be deleted. Fields: title, category, photo
  (any of the library, its category's first), description and "Mostrar en el portafolio" (off for a new one).
  The Cotizador uses every service; the switch only decides whether linanieto.com shows it (/servicios and /cotizar,
  after publishing), and the sidebar marks the hidden ones with a crossed-out eye.
  - Sanity: they stay in each category's `services: [{ _key, enabled, title, description, photo }]` (`enabled` is the
    switch), so the site needed no change. Before 2026-12-22 a category had only one, in `service`: it is still read
    (as the key `main`) and moves to the list the first time the category's services are saved.
  - Titles never repeat; the description and the photo are only required to show it. At least one stays on the site,
    because its build fails otherwise. The photo of one on the site cannot be deleted; a hidden one loses it.
  - Changing the category moves it in one transaction (`EditTarget` `service`) and keeps its template: `serviceIdentity`
    is the same in both. "Descartar" in 06 discards both categories together.
  - The site lists them alphabetically, like the Cotizador (Juan, 2026-12-23), so the order of the list means nothing.
  - Used with real data: Juan added Boda to Personas (2026-12-22, with the previous interface).

## Publish review

- Publishing stays manual: only "Publicar" signs the URLs and calls the Deploy Hook. Every Sanity write outside
  publishing records the document ID in settings.json `unpublished`, and the button turns gold with
  "Publicar · N cambios". A successful deploy clears the IDs that were pending when it started.
- Publish review (Figma "06 · Publicar — revisar cambios" and "06 · Publicar — sin cambios", designed 2026-12-09,
  built 2026-12-10 in `src/main/changes.ts`, `src/main/snapshots.ts` and `components/PublishDialog.tsx`). "Publicar" (title bar and
  Configuración → Publicación) no longer publishes at once: it opens a dialog that lists every change since the last publication, lets Juan or Lina discard any of them, and only then publishes.
  - Header: globe icon in a tile, "Publicar en linanieto.com" plus the count in serif gold ("6 cambios"), the line
    "Revisa lo que cambia en el sitio. Si descartas un cambio, vuelve a como está hoy en linanieto.com." and a mono
    summary ("4 fotos · 2 proyectos · 1 categoría · desde la publicación del 7 dic, 9:41 p. m.").
  - List: one row per Sanity document in `unpublished`, grouped in FOTOS, PROYECTOS, CATEGORÍAS. Each row: thumbnail
    (photos, project cover) or icon tile, title, file or route in mono, a pill for the kind of change, and one line
    per changed field: label, the value at the last publication struck through and muted, "→", the current value.
    Long values (descriptions) are shortened; gallery order is summarized ("3 fotos cambiaron de lugar").
    Pills: Editada, Orden y portada, Galería (prussian), Nueva (moss), Marca de agua (gold), Eliminada (coral),
    Descartado (muted).
  - "Descartar" (text button, undo icon) writes the document back to how it was at the last publication, at once,
    and refreshes the library; the row stays dimmed as "Descartado" with "Deshacer" (re-applies the change) while
    the dialog is open. The count and the publish button follow ("Publicar 6 cambios"). Cases:
    - New photo: "Descartar…" opens the 05 delete confirmation (discarding it means deleting it: Sanity and
      Cloudinary). The galleries that received it say "Va con la foto nueva" and have no button of their own.
    - Watermark change: a gold note says discarding goes back and regenerates its versions (spends credits); ask
      before regenerating, as everywhere.
    - Deleted photo: no button; "No se puede descartar: el archivo ya se borró de Cloudinary. Sale del sitio al
      publicar."
    - New project or category: discarding deletes it (a project's photos go back to where they were).
  - Footer: globe icon and "Al publicar, Revelado firma las URLs de las 29 fotos y Vercel construye linanieto.com
    (unos 2 minutos).", "Cancelar" (text) and "Publicar N cambios" (accent solid, upload icon). Esc or Cancelar
    close without publishing; what was discarded stays discarded. While publishing, the dialog shows the existing
    progress and closes when the deploy hook answers.
  - No changes: the same dialog without the list, "sin cambios", the line "linanieto.com ya muestra todo lo que hay
    en Sanity. Puedes publicar de todos modos para volver a firmar las URLs de las fotos (por ejemplo, después de
    cambiar la marca de agua).", the last publication in mono and "Publicar de todos modos" (outlined).
  - Max height: the window minus 80 px; the list scrolls, header and footer stay. Check both themes.
  - **Chosen (Juan, 2026-12-10): option A, local snapshot.** Built as: `mutate()` in sanity.ts saves the touched
    documents that have no snapshot yet (one GROQ fetch, before the write) in `snapshots.json`; documents already
    pending without a snapshot (changed before this existed) show "Revelado no guardó cómo estaba" and cannot be
    discarded. `untracked` writes (Descartar/Deshacer) skip both the snapshot and `unpublished`. Opening the dialog
    diffs snapshot vs. published document (ignoring `_rev`, timestamps, `urls`, `key`; gallery and preview rows
    compared by photo order) and drops the IDs that ended up identical. Discard is refused when "before" points at a
    photo that no longer exists or when the file was replaced (width/height changed). A watermark change still
    marked "Cambió" goes back without regenerating; otherwise it regenerates after a confirmation. A new category
    used by a project cannot be discarded until that project is. "Deshacer" lives in memory in the main process
    and is forgotten when the dialog opens again or the site is published. settings.json gains
    `lastPublishDeployed` (null for publications made before it existed). The options were (`unpublished` alone only
    keeps document IDs, not enough to show "antes → ahora" or to discard):
    - **A · Local snapshot (Claude's recommendation).** The first time the app writes a document after a
      publication, it saves that document as it was (fetched just before the write) in the app's data folder (for
      example `snapshots.json`, keyed by document ID; a created document is saved as "did not exist", a deleted one
      keeps its last state). The dialog diffs snapshot vs. current; "Descartar" writes the snapshot back (or deletes
      a created document) and drops the ID from `unpublished`; a successful deploy clears the snapshots it covered.
      Pros: simple, no new permissions, works offline, fast. Cons: only sees changes made from this app on this Mac
      (fine while Revelado is the only editor); a snapshot lost with the app data means that document shows as
      "changed, previous version unknown" with discard disabled.
    - **B · Sanity History API.** Store only the time of the last successful publication; for each ID in
      `unpublished`, fetch the document as it was then (`GET /v<api>/data/history/<dataset>/documents/<ids>?time=<iso>`)
      and diff with the current one. "Descartar" writes that revision back. Pros: nothing extra stored locally, sees
      any change to those documents. Cons: needs the token to have history access (check the plan and token role),
      depends on the network, slower with many documents, and history retention depends on the Sanity plan.
    - Either way: the diff and discard logic lives in the main process (`src/main/publish.ts` or a new
      `src/main/changes.ts`); the renderer only gets a list of `{ id, kind, title, file, fields: [{ label, before,
      after }], discard: 'yes' | 'delete' | 'regenerate' | 'no', reason? }`.

## Updates

- Updates come from this repo's GitHub releases (public, no token) with electron-updater (since 2026-12-10,
  `feat/electron-updater`; a bundled devDependency like the rest). `electron-builder.yml` has `publish: github`, so
  `pnpm dist` writes `app-update.yml` into the app and `dist/latest-mac.yml`; `release.yml` uploads it with the zips
  and blockmaps. `autoDownload` is off: the app first checks it can write where it is installed, else it only offers
  the release page. Gotcha: electron-updater emits `update-downloaded` before Squirrel.Mac has verified the bundle,
  so the state becomes "ready" only on Electron's own `autoUpdater` `update-downloaded`; a Squirrel rejection arrives
  as `error` while still "downloading". Squirrel checks the new bundle against the running app's designated
  requirement (Developer ID team + bundle ID), so the hand-made SHA-256/Team ID checks are gone. Tested locally on
  2026-12-10 with the packaged app and a local `latest-mac.yml` feed (`REVELADO_UPDATE_URL`): check, download,
  Squirrel rejecting a linker-signed bundle (shown as an error), and with an ad-hoc sealed copy served as its own
  update the whole install (quit, ShipIt swap, relaunch). Not tried yet with real signed releases. Transition: the
  hand-made updater of v0.3.0 and earlier still finds `Revelado-<version>-<arch>.zip` and installs the first
  electron-updater version, which deletes its leftovers (`.revelado-update` next to the app, `userData/updates`)
  with `/bin/rm -rf` (Electron's `fs` treats `app.asar` as a folder).

## Signing and packaging

- Signing (2026-12-10): releases are signed with Juan's Developer ID Application certificate and notarized with an
  App Store Connect API key, in `release.yml` only. Secrets in GitHub Actions: `MAC_CERT_P12_BASE64`,
  `MAC_CERT_PASSWORD`, `APPLE_API_KEY_P8`, `APPLE_API_KEY_ID`, `APPLE_API_ISSUER`; Juan pastes them, Claude never
  reads them. The `.p8` is written to `$RUNNER_TEMP` (mode 600) only for the build step. The workflow fails if any
  secret is missing (never an unsigned release again, since a signed app refuses unsigned updates) and checks
  `codesign`, `spctl` and `stapler` before publishing. `electron-builder.yml`: `hardenedRuntime: true`,
  `notarize: true`, electron-builder's default entitlements. Gotcha: electron-builder skips signing when it sees a
  pull request (`GITHUB_HEAD_REF`), and release.yml runs on the merged release PR's `closed` event, so the build step
  sets `CSC_FOR_PULL_REQUEST: 'true'` (safe: only merged `release/v*` PRs of this repo, or a manual run on main).
  Second gotcha (2026-12-10, manual run of v0.4.0): the `.p12` held an "Apple Development" certificate;
  electron-builder signed with it and notarization refused every binary ("not signed with a valid Developer ID
  certificate"). "Check the signing secrets" now imports the `.p12` into a throwaway keychain and fails early unless
  it has a "Developer ID Application" identity.
- Packaging: every package is a devDependency and main/preload bundle their deps, so the app ships no node_modules.

## Photo detail

- Nothing stays loading after a failure (2026-12-30). When Cloudinary cannot be read, the preview says so and offers
  "Reintentar", and the versions table says it too. In the progress panel every task ends in "Lista" or "Error"
  (`tracked` in `src/main/index.ts`), and regenerating every photo is one task that lists the ones that failed.
- Photo detail (Figma "02 · Detalle de la foto", designed and built 2026-12-08, `pages/PhotoDetailPage.tsx`). 02
  stops being only the versions of a photo and becomes its detail page: everything about the photo, editable, plus
  its versions.
  - Header unchanged: route, title with the place in serif, status pill and "Subida el … · N de 7 versiones
    listas", and "Eliminar foto", "Reemplazar archivo", "Regenerar versiones".
  - Left column (400 px): the preview, the file box (Original, public_id, Archivo) and a new "Datos de toma" box
    (the same facts as `ShotFacts`: ISO, Exposición, Apertura, Distancia focal, Posición, Altitud).
  - Right column: a new card "Datos de la foto" (serif "lo que muestra linanieto.com", `Sanity · photo-<key>` on the
    right) above the existing "Versiones" card. Two columns inside the card:
    - Ubicación (Categoría, Proyecto, "Usar como portada de …": reuse `PhotoPlace`) and Marca de agua (the Con/Sin
      marca `Segmented` and its "Cambió" note).
    - Datos para el sitio: Título, Descripción (alt), Lugar (the altitude moved to "Datos de toma"), "Foto provisional" (the same fields and
      rules as the inspector's `EditForm`).
    - Footer: gold dot with "N cambios sin guardar" (only when dirty), "Descartar" (text) and "Guardar en Sanity"
      (primary solid, check icon), disabled while nothing changed. Same save path as the inspector (changed fields
      only, `useChangedFields`).
  - No version tabs over the preview any more (they repeated the table and "Original" showed no image): remove the
    tab list and `FEATURED` from `components/versions/VersionPreview.tsx`. A click on a table row chooses what the
    preview shows (the row stays highlighted); the default is `lina_thumb`, or `lina_page` for a photo without
    watermark. The label over the preview starts with that version's name: "lina_thumb · marca de agua · 40 % ·
    mosaico −30°".
  - Share the photo form between the inspector (01) and 02 instead of duplicating it; both stay editable. Built as
    `EditForm` (layouts `stack` and `card`; the card's `aside` sits outside the <form>, because Polpo's Button has no
    default `type` and would submit it), `PhotoForm` (the "Datos para el sitio" fields) and `WatermarkChoice`.
    `PhotoPlace` takes `stacked` for 02. In 01 the
    inspector button "Ver versiones" becomes "Ver detalle", and the photo card's double click opens 02 · Detalle de
    la foto (only photos in Cloudinary, as now).
  - The page scrolls (the Figma frame is 1217 px tall). Check it in both themes, and check that saving in 02 updates
    the library and the inspector without reloading.

## Editing the shot data

- Editing the shot data (Figma component "Datos de toma" in Recursos, "02 · Datos de toma — estados" and "02 · Detalle
  de la foto — editar datos de toma"; designed and built 2026-12-22, `src/shared/shot.ts` and
  `components/ShotDataCard.tsx`). The "Datos de toma" box of 02 can be
  edited, but it is **locked by default** and locks again when another photo opens. The inspector (01) keeps showing
  the data read-only, and 03 does not change.
  - States (component variants):
    - Bloqueado: a muted lock before the "Datos de toma" eyebrow, the rows as today, and "Editar" (outlined, small,
      `LuLockOpen`) on the right of the header.
    - Editando: gold open lock, no "Editar". Fields: ISO, Exposición (s), Apertura (f/), Distancia focal (mm);
      Latitud (°), Minutos, Hemisferio (N/S); Longitud (°), Minutos, Hemisferio (E/O); Altitud (m). Under each field
      that differs from the original, "Original: 400" (mono, muted). The note "Solo cambia lo que muestra
      linanieto.com. El archivo original no se modifica." Footer: "Restablecer" (outlined, `LuUndo2`) on the left,
      "Cancelar" (text) and "Actualizar" (primary solid) on the right.
    - Error: coral border and message under the field ("Usa 1/250 o 2,5"); "Actualizar" disabled.
    - Editado: locked, gold pill "Editado", and each changed row as original struck through → current value.
    - Sin datos: "Esta foto no trae datos de cámara. Con «Editar» puedes escribirlos."
  - Buttons: "Actualizar" saves to Sanity (changed fields only) and locks; it is disabled while
    nothing changed. "Restablecer" only fills the fields with the original values, still unsaved, so "Cancelar"
    undoes it; it is disabled when the fields already match the original. "Cancelar" and Esc lock without saving.
  - **The original has to be stored: today it is not.** The EXIF is read once, on import (`readShotData` in `exif.ts`);
    the web copy uploaded to Cloudinary carries none, and the values live only in the photo's `camera`, `latitude`,
    `longitude` and `altitude`. Add to the Sanity photo `shotOriginal: { camera?, latitude?, longitude?, altitude? }`:
    - New photos: written on upload in `inbox.ts`, together with the current values (`{}` when the file has no EXIF).
    - Photos already in Sanity have no `shotOriginal`: the main process fills it from the document's current values in
      the same mutation as the first edit of any of those four fields, whichever form it comes from (the inspector
      edits the altitude too). For them "original" means what Sanity had before that first edit.
    - Never overwrite it when editing. "Editado" is computed by comparing the current values with it, not stored.
    - The site ignores the field (its query in `lina-nieto/scripts/sanity/content.mjs` lists the fields it reads), so
      lina-nieto needs no code change. Add it to `library.ts`'s query and to the `Photo` type.
  - Formats must stay the site's: `exposure` is text without unit ("1/250", "2.5"), `aperture` a number, `focalLength`
    and `iso` whole numbers, coordinates `{ degrees, minutes, hemisphere }`, `altitude` text with the unit ("80m", also
    negative). Accept a decimal comma. An empty field removes that value (unset, not an empty string); latitude and
    longitude go together, both or neither. Ranges: latitude 0–90°, longitude 0–180°, minutes 0–59.
  - The altitude is edited here in 02, so it leaves the "Datos para el sitio" form there (Lugar takes the full width);
    the inspector's form keeps it. `PhotoForm` is shared: hide it only in the `card` layout.
  - It is its own form, apart from "Datos de la foto": saving one must not send or reset the other's unsaved changes.
    Leaving 02 with unsaved shot data behaves like leaving it with unsaved photo data does today.
  - Publish review (06): the change counts as "Editada". In `changes.ts` ignore `shotOriginal` when comparing, and show
    the real values ("ISO 400 → ISO 200", "4° 14′ S · 69° 58′ O") instead of "con datos" and "con posición".
    "Descartar" already restores the whole document.
  - "Reemplazar archivo" reads the new file's EXIF (Juan, 2026-12-22): its values become both the current ones and
    `shotOriginal`, what it does not bring is removed, and manual edits are lost (`takeShot`). A file with no shot data
    at all (an export without EXIF) leaves the photo's as they were. "Subir archivo" (the first upload of a photo
    already in Sanity) does not touch them.
  - Built as: the form keeps texts in plain state, not react-hook-form, because "changed" must compare values and not
    how they are written ("5.6" = "5,6", "80m" = "80"): `differentFields`, `shotErrors` and `shotPatch` in `shot.ts`
    (tested), not `useChangedFields`. Errors show when leaving a field; the position's six fields, when leaving both
    rows. Decimals take one or two digits (altitude one), so "1.600" is refused instead of read as 1.6. An old free-text
    altitude does not block saving the rest. `null` in a patch removes the field, and `patch()` writes `shotOriginal`
    with `setIfMissing`. 06 compares objects ignoring the order of their keys.
  - Ask Juan before saving with a real photo. Check every state in both themes.

## Theme

- Theme (designed and built 2026-12-08). Figma: the variable mode "Cuarto claro", the component
  "Cambiar tema" (Recursos) in every title bar, and the light copies of 01, 04 and 05.
  - Control: a rail button just above Ajustes (see App rail and grid zoom; until 2026-12-22, an icon button in the
    title bar). Dark shows the bulb off, aria-label and Tooltip "Encender la luz"; light shows it on, "Apagar la luz";
    `aria-pressed` is true in light. Same wording and icons as the site's light switch (react-icons
    `LuLightbulbOff`, `LuLightbulb`).
  - The app always starts in the macOS appearance (Juan's choice, 2026-12-08; unlike the site, which starts dark),
    and follows it live if macOS changes while it is open. The button overrides it for the rest of that session;
    the choice is not saved, so the next start follows macOS again.
  - Mechanism: `nativeTheme.themeSource` is the single source. It starts as `'system'`; the button asks the main
    process over IPC to set it to `'light'` or `'dark'`. Chromium then updates `prefers-color-scheme` by itself, so
    the CSS only needs the media query (no `data-theme`, no flash on start, native menus and dialogs match). The
    main process sets the window `backgroundColor` (`#0a0a0b` / `#f2efea`) from `nativeTheme.shouldUseDarkColors`
    when creating it and on `nativeTheme`'s `updated` event, and the renderer reads the current theme for the icon
    and `aria-pressed` with `matchMedia('(prefers-color-scheme: light)')`.
  - CSS: keep `@theme static` for dark and add `@media (prefers-color-scheme: light) { :root { … } }` overriding the
    palette and every Polpo
    token that is a literal hex (the primary scale, primary-foreground, info, alert, alert-foreground), with the
    same values as lina-nieto's `src/index.css` light theme where they overlap. Light values (Figma "Cuarto claro"): ink `#f2efea`, charcoal `#e7e2da`,
    raised `#ddd7ce`, graphite `#d3ccc1`, bone `#0a0a0b`, ash `#55555b`, smoke `#7c7c82`, gold `#8f6a28`,
    prussian `#3e6f9e`, moss `#4a7a46`, coral `#b4503d`; primary → `#0a0a0b` with foreground `#f2efea`;
    alert-foreground `#f2efea`. The darker gold, coral, blue and green keep the contrast on light paper.
  - The scrim behind dialogs is its own token (Figma `overlay/scrim`): `#0a0a0b` at 72 % in dark and 50 % in
    light. It stays dark in both themes, so it must not use `--color-ink`. Built as `--color-scrim` plus `useScrim()`
    (theme.ts), passed to every Modal/ConfirmationModal: Polpo's backdrop takes its opacity as a number.
  - Built extras: in light, Tailwind's gray scale (Polpo's disabled buttons, switches, tooltips) is remapped to warm
    grays and `--color-accent-foreground` is paper (gold buttons with light text, as in Figma). The watermark
    preview uses `--color-photo-ink`/`--color-photo-gold`, which never change. `toggleTheme()` crossfades with a
    view transition (180 ms) unless prefers-reduced-motion.
  - Chips and checkboxes over photos (`bg-ink/80`, `bg-ink/55`) follow the theme, as in the Figma light frames.
    Photos and the watermark preview never change. The macOS traffic lights are native (`hiddenInset`).
  - Switch instantly; at most a short crossfade with a view transition, skipped with prefers-reduced-motion.
  - Check every screen and dialog in both themes before handing it over (screenshots of each).

## App rail and grid zoom

- App rail and grid zoom (Figma, designed 2026-12-16; Juan chose option B in "Pantallas" → "Propuesta · Cotizador
  dentro de Revelado"). Revelado and the Cotizador (`docs/cotizador.md`) are one app with two parts.
  - Rail (component "Riel de apps", Activa = Revelado / Cotizador / Ajustes): a 60 px column at the far left of
    every screen, before the sidebar; `bg/base` with a right border. Buttons of 48 px: icon (18 px) over a 9 px
    Geist Mono label: "Fotos" (icono/images), "Cotizar" (icono/presupuesto) and, at the bottom, "Ajustes"
    (icono/settings). Active: `bg/raised` fill, gold icon, primary label; the rest muted. Each part keeps its own
    sidebar and title bar.
  - Built (2026-12-16, `components/rail/AppRail.tsx`, `QuoteIcon.tsx` for icono/presupuesto). Juan confirmed:
    - Shortcuts ⌘1 Fotos, ⌘2 Cotizar, ⌘, Ajustes, in an app menu of its own (`src/main/menu.ts`, which replaces
      Electron's default: no page zoom). The menu sends `MenuCommand`s to the window (`onMenuCommand`).
    - Switching parts comes back to the same view: Fotos stays mounted (hidden) while Cotizar or Ajustes shows, so
      its view, detail, search, filters and selection survive; only while the app is open (it starts in Fotos).
      Ajustes again (rail or ⌘,) goes back to the app it was opened from.
    - Without Sanity configured, Fotos shows Configuración with Ajustes active; Cotizar works without it.
    - Banners (update, notices, library warnings) stay full width under the title bar, above the rail, as in Figma's
      "01 · Organizar — aviso de actualización".
    - Cotizar is a skeleton until stage 2 (`src/renderer/src/quotes/`): its title bar, the sidebar with every count
      at 0 and no month card, and 02's empty state; search, "Nuevo presupuesto", "Revisar mis tarifas", "Crear el
      primer presupuesto" and the sidebar items are disabled (Polpo's disabled look, like the rest of the app).
  - The gear leaves the title bar of every screen (Revelado and Cotizador); "Cambiar tema" was the last
    control there until 2026-12-22, when Juan moved it to the rail, just above Ajustes (label "Luz"). "Recargar" (read Sanity and Cloudinary again) moved there too, above Luz; it is
    disabled outside Fotos. 04 · Configuración opens from the rail's "Ajustes" (active there) and is global.
    Its "Volver a la biblioteca" is gone (Juan, 2026-12-16). The Cotizador's
    "Datos del PDF" stayed in the Cotizador's sidebar (stage 5).
  - Grid: the rail takes 60 px, so the photo cards shrink to keep 4 columns in 714 px: 162 px wide, thumbnail 190 px
    tall (same proportion as before, 171 × 200), 16 px between columns and 18 px between rows. Applies to every grid
    (01, 03, 05, 06); the component "Tarjeta de foto" in Recursos was not resized, only the instances.
  - Zoom (component "Zoom de cuadrícula"): in the Filtros row, before "Orden del proyecto" (a 1 px divider between
    them): small images icon, a slider (gold fill, primary knob, `bg/raised` track), large images icon. Three steps;
    ⌘+ / ⌘−. Thumbnails keep the 162:190 proportion at every step.
  - Built (2026-12-16): **the zoom sets the card width in px, not the number of columns** (Juan's call, so the grid
    stays responsive at every window size): `GRID_CARD_WIDTH` in `src/shared/api.ts`, small 128, medium 162 (the
    default), large 224. The grid (`photo-grid` utility in index.css) fits as many columns as there is room for:
    at 1440 px that is 5, 4 and 3 like Figma (Figma's 130 and 227 do not fit with the scrollbar, about 705 px of
    grid). The step is saved in settings.json (`gridZoom`: small/medium/large) and shared through
    `GridZoomContext`; it applies to every grid, 03 and "Orden del proyecto" included. 03 has no Filtros row, so
    it follows the step chosen elsewhere. The zoom shows in every library view, not only a project's. ⌘+ / ⌘=
    / ⌘− are handled by the window (a menu accelerator cannot cover both + and =), only while Fotos is on screen;
    the menu items only show the shortcut. The slider is Polpo's `Slider`, restyled in index.css (`.grid-zoom`).

## Cotizador

- Cotizador data (stage 2, 2026-12-16; details in `docs/cotizador.md` → Built decisions): local `quotes.json` and
  `rates.json` (main process `src/main/quotes.ts`, validated, atomic); numbers `<year>-<NNN>` from a never-reused
  per-year counter; Vencido computed on read (only Enviado, from `sentAt`); 7 built-in templates (since 2026-12-22 the
  services come from Sanity, see Cotizador services), Boda with the example one; client = list of
  people; the math in `src/shared/quote-math.ts` with `node --test` tests (`pnpm test`,
  also in CI). Polpo gotchas found: Button has no `ghost` variant; `Input`/`InputNumber` put `className` on the
  `<input>`, so wrap them to style the field; Menu needs `backdrop='transparent'` to avoid blurring the page.
- Cotizador services (2026-12-22): they are the services in Sanity, with their photo on the cards; `rates.json` only
  keeps their templates and never drops one that was deleted. Details in `docs/cotizador.md` → Services from Sanity.
- Wizard (stage 3, 2026-12-16): drafts are created at step 1's "Continuar" and autosaved 500 ms after each change
  (flushed on leaving); the save response never overwrites local state, so typing is not clobbered. `saveQuote`
  only accepts drafts. Each step file exports its body and its inspector. Details in `docs/cotizador.md`.
- Sending (stage 5, 2026-12-16): email through Resend from contacto@linanieto.com with a key pasted in 12 (secret
  `resendApiKey`, safeStorage, never back to the window); Reply-To and BCC to Lina's email. WhatsApp via `wa.me` plus
  the PDF shown in Finder; it counts as sent. Sending saves the PDF without asking in the folder of 12. Reminders are
  Electron notifications from the main process (start, every 15 min, wake), once per quote. 12 · Datos del PDF lives
  in the Cotizador's sidebar (settings.json `studio`), not in Ajustes; validity stays in Tarifas. Polpo's Switch
  needs `index.css` for `color='accent'`.
- Proposal PDF (stage 4, 2026-12-16): one page, A4 width, height of the content, made with `printToPDF` from a hidden
  window that loads the renderer with `?proposal=<id>`; always asks where to save (Juan). Shared code imported at
  runtime by tests uses `.ts` extensions (`proposal.ts`). Screenshots of the dev window over CDP while it is in the
  background can catch CSS transitions halfway: inject `*{transition:none!important}` first.

## Look

- Look: Cuarto oscuro and Cuarto claro, following macOS. Sizes in the UI use the `t-*` utilities, not `text-<size>`, because Polpo's `cn`
  drops `text-<size>` next to a text color. Buttons use `color='primary'` (bone): Polpo's default gray is invisible
  on this background. Destructive actions use the Figma Botón variant "Peligro": coral fill with ink text
  (Polpo `color='alert'`), and a text button in coral when it only opens a confirmation.

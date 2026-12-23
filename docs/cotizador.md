# Cotizador — quotes inside Revelado

Designed 2026-12-16; being built in stages (see Stages). This is the spec to build it from. Figma: file `vgZil4fQiwJg4EKcjhsOje`,
page **"Cotizador"** (screens) and page **"Recursos"**, section **"Cotizador · componentes"** (components). The
decision about how it lives inside Revelado is in page "Pantallas", section "Propuesta · Cotizador dentro de
Revelado (elegida: B · riel de apps …)".

The Cotizador lets Lina pick the kind of session she is quoting (a wedding, a portrait…), fill in the client and
event, adjust costs and price, and get a PDF to download or send. It is a second app inside Revelado, reached from
the app rail.

## Decisions

- **One app, two parts, an app rail (option B, Juan, 2026-12-16).** A 60 px column at the far left of the window:
  "Fotos" (Revelado), "Cotizar" (Cotizador) and, at the bottom, "Ajustes" (global). Discarded: A, a
  "Revelado | Cotizador" switcher in the title bar; C, quotes as one more section of Revelado's sidebar.
- **Configuración moves to the rail.** The gear leaves the title bar of every screen; 04 · Configuración is opened
  from the rail's "Ajustes" (shown active there) and is global. Each app keeps its own title bar: Revelado's (search,
  Cloudinary, Importar fotos, Publicar/Recargar, theme) and the Cotizador's (brand "Cotizador" + serif "presupuestos
  de Lina", "Buscar por cliente o número…", "Nuevo presupuesto", theme).
- **Same look as Revelado.** Only the "Revelado · color" variables (both modes), Revelado's typefaces (Bricolage
  Grotesque ExtraBold, Instrument Serif Italic, Hanken Grotesk, Geist Mono) and its components (Botón, Campo,
  Interruptor). Every screen has a "— tema claro" copy; nothing needed but the variable mode.
- **The PDF for the client never shows internal numbers**: no costs, no contingency, no margin. It shows what is
  included, the price, the payments, the conditions and a place to sign.
- Service cards show the service's photo from Sanity (Juan, 2026-12-22; they were colour gradients).

## Layout

Every Cotizador screen has Revelado's four columns: rail · sidebar (260 px) · content · inspector (340 px, live
summary or the selected quote). Actions sit in a bar at the bottom of the content, like Revelado's selection bar.

- **Sidebar, normal:** PRESUPUESTOS (Todos, Borradores, Enviados, Aceptados, Vencidos, with counts and a status
  dot), POR SERVICIO (Boda, Retrato, Producto, Arquitectura, Moda…), NEGOCIO (Tarifas, Datos del PDF), and a card at
  the bottom with the month ("Diciembre · 50 % cerrados · 4 enviados · 2 aceptados · $ 18.600.000 aceptados").
- **Sidebar, while creating a quote:** "← Presupuestos", NUEVO PRESUPUESTO and the five steps in a vertical list
  (component "Paso de presupuesto": Hecho / Actual / Pendiente). A done step shows what was chosen ("Boda", "Ana &
  Luis · 18 abr 2027", "Costo $ 9.435.000", "$ 12.900.000"). At the bottom, "Borrador 2026-014 · Guardado hace un
  momento. Puedes salir y seguir después."

## Screens (page "Cotizador")

| Frame | What |
| --- | --- |
| 01 · Presupuestos | List: title with count, summary line, filter chips, "Más recientes", table (N.º, client and service, event date, total, status). The inspector shows the selected quote: event, price (precio, costo total, te quedan, anticipo), activity, "Seguir editando", "Descargar PDF". |
| 02 · Presupuestos — primera vez | Empty state: "Todavía no hay presupuestos / empieza por el tipo de sesión", "Revisar mis tarifas", "Crear el primer presupuesto". |
| 03 · 1 Servicio | A card with its photo per service (template with N concepts and base price) and "En blanco". Inspector: the template's rubros and base/suggested price, "Editar la plantilla en Tarifas". |
| 04 · 2 Cliente y evento | Nombres, correo, WhatsApp, cómo llegaron; fecha, lugar, horas de cobertura, invitados, entrega; "Momentos que se cubren" chips. Inspector: summary and estimated price. |
| 05 · 3 Costos | Rubros (number, serif title, subtotal) with editable rows (component "Fila de costo": concept + detail, quantity stepper, unit, unit value, subtotal, menu), "+ Agregar concepto" per rubro. Inspector: cost per rubro, costo directo, "Agregar rubro". |
| 06 · 4 Precio | Imprevistos and Margen (slider + value + amount), Redondear (No / 50.000 / 100.000 / 500.000), Descuento, Cobrar IVA (19 %, off), Anticipo (30 / 50 / 100 %), Validez (15 / 30 / 60 días). Inspector: the calculation, price for the client, payments, and "Te quedan $ … · N % del precio después de costos. Solo lo ves tú." |
| 07 · 5 PDF | Preview of the PDF; options: Tema (Cuarto claro / Cuarto oscuro), Precio por concepto (off), Condiciones (on), Espacio para firmar (on), Nombre del archivo; a note that the PDF never shows costs or margin. Bar: file name and size, "WhatsApp", "Enviar por correo", "Descargar PDF". |
| 08 · Enviar por correo | Dialog over 07: Para, Asunto, Mensaje, the attachment, "Cancelar" / "Enviar propuesta". Sent from contacto@linanieto.com. |
| 09 · Propuesta enviada | Confirmation: to whom and when, where the PDF was saved, status Enviado, expiry, "Recordarme hacer seguimiento el 23 dic…" switch, "Abrir la carpeta", "Ver el presupuesto", "Volver a presupuestos". |
| 10 · Presupuesto 2026-014 — detalle | Header with status pill, "Duplicar", "Editar", "Marcar aceptado"; the PDF as sent with "Descargar de nuevo", "Reenviar", "Abrir la carpeta". Inspector: money (precio, anticipo pendiente, saldo, te quedan), "Registrar un pago", activity timeline. |
| 11 · Tarifas | Service chips; the selected service's rubros and concepts with default quantities and values (same "Fila de costo"). Inspector: default Imprevistos, Margen, Anticipo, Redondeo, Validez; base and suggested price, and "Editar servicio". Changes apply only to new quotes. |
| Diálogo · Nuevo servicio, Editar servicio, Eliminar el servicio | Creating, editing and deleting a service, from the sidebar or Tarifas (see Services from Sanity). "Barra lateral · Por servicio — estados" has the states of the sidebar rows and "Servicios · otros textos de los diálogos" the other messages. |
| 12 · Datos del PDF | Tus datos (name in the PDF, email, WhatsApp, Instagram), El PDF (default theme, numbering, save folder, default validity), Envío (send-from address "Conectado", WhatsApp message switch). Inspector: small preview of the PDF. |
| PDF · Propuesta para la pareja (Cuarto claro) | 1240 × 1754 (A4). Header "Lina Nieto · FOTOGRAFÍA" + number and dates; "Propuesta / para la boda de Ana & Luis"; intro; facts (fecha, lugar, cobertura, entrega); "Qué incluye" (rubros in plain words, no prices); "Inversión total" with anticipo and saldo; conditions; signature lines; footer with contact. Built with the variables in mode "Cuarto claro". |

## Components (Recursos → "Cotizador · componentes")

Riel de apps (Activa = Revelado / Cotizador / Ajustes), Barra de título · Cotizador, Paso de presupuesto (Hecho /
Actual / Pendiente; Número, Nombre, Detalle), Estado de presupuesto (Borrador, Enviado, Aceptado, Vencido), Chip
(Activo / Inactivo), Elemento de navegación (Normal / Activo; Texto, Conteo, Con punto), Tarjeta de servicio
(Seleccionada No / Sí), Fila de costo, Fila de presupuesto (Seleccionada No / Sí), icono/presupuesto. Also new for
Revelado: Zoom de cuadrícula.

## Calculation

All money in COP, whole pesos, shown as `$ 12.900.000`.

```
subtotal(concept)   = quantity × unit value
rubro               = Σ subtotal of its concepts
costo directo       = Σ rubros
imprevistos         = round(costo directo × imprevistos %)
costo total         = costo directo + imprevistos
margen              = round(costo total × margen %)
precio sin redondeo = costo total + margen − descuento
precio              = ceil(precio sin redondeo / paso) × paso      (paso: none, 50.000, 100.000, 500.000)
redondeo            = precio − precio sin redondeo
IVA (if on)         = round(precio × 19 %), added on top and shown in the PDF
anticipo            = precio × anticipo %, saldo = precio − anticipo
te quedan           = margen + redondeo − descuento   (shown as % of the price)
```

Example (the Boda template): costo directo 9.435.000, imprevistos 5 % 471.750, costo total 9.906.750, margen 30 %
2.972.025, redondeo a 100.000 → 12.900.000 (redondeo 21.225), anticipo 50 % 6.450.000, te quedan 2.993.250 (23 %).
Keep this math in one pure module (for example `src/shared/quote-math.ts`) used by the renderer (live totals) and
the main process (PDF).

## Statuses

- **Borrador** while being created or edited (saved on every change; leaving the wizard keeps it).
- **Enviado** when its PDF is downloaded or sent.
- **Aceptado** by hand ("Marcar aceptado").
- **Vencido** when the validity passes without being accepted.

Numbering: `<year>-<NNN>` (`2026-014`), sequential per year; the prefix pattern is set in Datos del PDF.

## Service templates (Tarifas)

Each service has rubros → concepts (name, detail, default quantity, unit, unit value) and its defaults (imprevistos,
margen, anticipo, redondeo, validez). A new quote copies the template; later changes to Tarifas never touch existing
quotes. The Boda template in Figma: Equipo humano (fotógrafa principal 10 h × 180.000, segundo fotógrafo 8 h ×
120.000, asistente de iluminación 8 h × 60.000), Preproducción (reunión 150.000, visita técnica 250.000, sesión
preboda 900.000), Logística (transporte 2 × 180.000, alimentación 3 × 45.000, hospedaje 0 × 220.000), Equipo y
respaldo (alquiler 350.000, desgaste 200.000, respaldo 80.000), Postproducción (edición 500 × 3.000, retoque 30 ×
15.000, galería 120.000), Entregables (álbum 1.200.000, impresiones 10 × 35.000, caja con USB 150.000). **These
values are examples, not Lina's rates:** she has to set the real ones. The other services have no concepts yet.

## Implementation (proposed before stage 1; all built, see the Built decisions for what changed)

- **Storage:** local, like the rest of the app data: `quotes.json` and `rates.json` in
  `~/Library/Application Support/lina-revelado-app/`, saved PDFs in the folder chosen in Datos del PDF (default
  `~/Documents/Lina Nieto/Propuestas`). Quotes are private business data, so they do not go to Sanity. The design
  says "Guardado en este equipo"; a backup "Exportar" is still an open question.
- **PDF:** rendered in the main process with Electron's `webContents.printToPDF` from a hidden window that loads a
  print page of the renderer (same React, fonts bundled), one page A4 wide and as tall as its content (stage 4), no
  new dependencies. Both themes come from the same CSS variables.
- **Email (built in stage 5):** send through Resend from `contacto@linanieto.com` (the same domain the site's quote form uses) with the
  PDF attached. Needs a new secret (Resend API key, pasted in 12 · Datos del PDF, not Ajustes), kept like the others (`safeStorage`) and never sent
  to the window. Alternative without a secret: open the Mail app with a `mailto:` draft and reveal the PDF in Finder
  (mailto cannot attach files).
- **WhatsApp:** `shell.openExternal('https://wa.me/<number>?text=<message>')` and reveal the PDF in Finder to attach
  it by hand (WhatsApp cannot receive a file from a link).
- **Follow-up reminder:** a macOS notification (Electron `Notification`) on the chosen date if the app is open, and
  the quote shows it in its activity.
- **Shortcuts:** ⌘1 Fotos, ⌘2 Cotizar, ⌘, Ajustes (confirmed and built in stage 1).

## Stages

Juan's plan (2026-12-16): one PR per stage, each started only after the previous one is merged, with the stage's
open questions asked first.

1. **Built (2026-12-16, `feat/app-rail`, merged as #36).** App rail, global Ajustes, gear out of the title bar, grid zoom in
   Revelado (see `.claude/CLAUDE.md` → Decisions → App rail and grid zoom), and Cotizar as a skeleton: its title
   bar, its sidebar (counts at 0, no month card) and 02's empty state, with every action disabled
   (`src/renderer/src/quotes/`).
2. **Built (2026-12-16, `feat/quotes-data`, merged as #37).** Data layer in the main process (`src/main/quotes.ts`: `quotes.json`
   and `rates.json`), the math module (`src/shared/quote-math.ts`, tested with the Boda example), types, statuses and
   numbering (`src/shared/quotes.ts`), the 7 services (`src/shared/quote-templates.ts`), and the screens 01 · Presupuestos,
   02 · Primera vez and 11 · Tarifas. "Nuevo presupuesto", "Seguir editando", "Descargar PDF" and "Crear el primer
   presupuesto" stay disabled until stages 3–4. See Built decisions (stage 2) below.
3. **Built (2026-12-16, `feat/quote-wizard`, merged as #38).** The wizard 03–06 with the live inspector
   (`src/renderer/src/quotes/wizard/`), drafts created, saved, reopened and deleted through the main process
   (`createQuote`, `saveQuote`, `deleteQuote`), ⌘N. See Built decisions (stage 3) below.
4. **Built (2026-12-16, `feat/quote-pdf`, merged as #39).** Step 5 · PDF (07) with a live preview and its options, the proposal
   document (`quotes/proposal/`), saving it with a native dialog (`src/main/proposal-pdf.ts`), Enviado, 09 · PDF
   listo, 10 · detalle (Marcar aceptado, Editar, Duplicar, payments, activity) and the PDF texts in Tarifas. See
   Built decisions (stage 4) below.
5. **Built (2026-12-16, `feat/quote-sending`, merged as #40).** 08 · Enviar por correo (Resend), WhatsApp, 09 · Propuesta enviada,
   12 · Datos del PDF, the follow-up reminders and deleting a payment. See Built decisions (stage 5) below.

## Built decisions (stage 2, Juan, 2026-12-16)

- **Storage:** `quotes.json` (`{ quotes, counters }`) and `rates.json` (`{ services }`) in the app data folder,
  written atomically (temp file + rename, mode 600). The main process validates what it saves.
- **Numbering:** `counters` keeps the last number per year (`{"2026": 14}`); the year is the quote's creation year
  and a number is never reused, even after deleting a quote.
- **Statuses:** stored as draft, sent or accepted; **Vencido is computed on read**: only an Enviado expires, when
  `sentAt + validez` has passed. Drafts never expire.
- **Services** (until 2026-12-22, see Services from Sanity)**:** all 7 exist from the start (Boda, Retrato, Moda, Producto, Arquitectura, Paisaje, Naturaleza), each
  with its card gradient and shown in the sidebar with its count. Boda has the template above; the others are empty
  with Boda's defaults (5 %, 30 %, 50 %, a 100.000, 30 días). A service can be renamed, duplicated ("X (copia)") or
  deleted when no quote uses it (the main process refuses otherwise). A quote keeps its service's name, so renaming
  never changes existing quotes.
- **Client:** a list of people `{ firstName, lastName }`. The list shows full names ("Ana Gómez & Luis Pardo"), the
  inspector first names ("Ana & Luis"); a company is one entry with no last name.
- **Month card:** quotes sent this month (accepted later included); "cerrados" = accepted ÷ sent, and the amount is
  the sum of the accepted ones.
- **Sort:** Más recientes (last change), Fecha del evento, Mayor total.
- **Tarifas:** edits a draft of every service; "Guardar cambios" saves all of it, "Descartar" drops it, and leaving
  with changes asks (Seguir editando / Descartar / Guardar). The rubro and concept editor
  (`quotes/costs/CostGroupsEditor.tsx`) is shared with the wizard's Costos step.
- **Discount** is subtracted before rounding, as in Calculation.
- **Tests:** `pnpm test` (`node --test`, also in the Checks workflow). **Seed:** `pnpm seed:quotes` writes 12
  example quotes to the local `quotes.json` (dev only).

## Built decisions (stage 3, Juan, 2026-12-16)

- **When the draft is born:** at step 1's "Continuar", with its number and the activity "Creado con la plantilla X"
  (or "Creado en blanco"). "Cancelar" before that leaves nothing.
- **Saving:** every change is saved 500 ms later (and at once when leaving the wizard); the sidebar says "Borrador
  2026-015 · Guardado hace un momento". The main process only saves drafts and keeps the number, creation date and
  status; it stores `step` and `reached` so "Seguir editando" opens where Lina left off (older drafts open at Precio).
- **Deleting:** "Eliminar borrador" in 01's inspector, drafts only, after a confirmation; the number is never reused.
  "Seguir editando" works for drafts only; editing an Enviado is stage 4.
- **Service step:** a card with its photo per service (an empty one says "Sin conceptos") plus "En blanco"
  (no rubros, Boda's defaults, saved as "Sin plantilla", dashed box). Changing the service of an existing draft
  asks first and replaces its costs and price (activity "Cambió a la plantilla X"); client and event stay.
- **Client step:** one row per person (Nombre, Apellido; "+ Agregar persona", up to 6). Only one name is required to
  continue; email, WhatsApp, date and place are optional (no date shows "Sin fecha" in the list). Boda (or a service
  named "… boda …") says "LA PAREJA", "Fecha de la boda" and asks guests and the moments (Preparativos, Ceremonia,
  Retratos de pareja, Recepción, Fiesta, Día después); other services say "EL CLIENTE" and "Fecha de la sesión".
  Cómo llegaron: Instagram, Recomendación, linanieto.com, WhatsApp, Otro. Entrega: 2, 4, 6, 8 or 12 semanas.
  Coverage hours never change concept quantities.
- **Price step:** Imprevistos 0–30 % and Margen 0–100 % (slider, step 1, plus an editable box); rounding, deposit
  and validity use the Tarifas options. "la pareja" or "el cliente" follows the number of people.
- **Navigation:** "Continuar" advances; a done step in the sidebar goes back to it; "← Presupuestos" leaves and keeps
  the draft. (Step 5 · PDF came in stage 4.)

## Built decisions (stage 4, Juan, 2026-12-16)

- **The PDF:** one page only, A4 width (8.27 in), as tall as its content; never split into A4 pages (Juan). Made in
  the main process: a hidden window loads the renderer with `?proposal=<id>` (`ProposalPrint`), waits for the fonts
  and for `body[data-proposal=ready]`, measures the document (laid out at 1240 px) and calls `printToPDF` with that
  page size and no margins. The same `ProposalDocument` is the preview in 07 and 10, scaled to fit.
- **Saving:** "Descargar PDF" always asks where to save (native dialog, Juan). It opens in the folder of the last PDF
  of that quote, else `~/Documents/Lina Nieto/Propuestas` (created if missing). The quote remembers the path
  (`pdfPath`); "Abrir la carpeta" shows the file in Finder.
- **Qué incluye:** each rubro has a "Nombre para el PDF" (`clientName`, falls back to the rubro's name) and each
  concept a "Texto para el PDF" (`clientText`, `{n}` is the quantity). A concept with no text or quantity 0 is left
  out, and so is a rubro with no lines left; the editor marks hidden concepts with a crossed eye. Both are edited
  from the ··· menu of Tarifas and of step Costos. Boda ships with texts from Figma.
- **Intro and conditions:** per service in Tarifas ("EN EL PDF": Introducción, Condiciones one per line), copied to
  the quote when it is created; not editable in 07. The PDF adds "Los valores no incluyen IVA." (or "incluyen")
  itself.
- **07 options** (saved per quote, `pdf`): Tema (Cuarto claro / oscuro), Precio por concepto (the price split in
  proportion to each concept's cost, adding up exactly), Condiciones, Espacio para firmar, Nombre del archivo
  (default `Propuesta-2026-014-Ana-y-Luis.pdf`). The bar says "A4 · 1 página". IVA and discount show in "Inversión
  total"; the deposit stays on the price before IVA, and the payments line says ", más IVA" when it applies.
- **Studio data** (name, signer, email contacto@linanieto.com, Instagram, place) were fixed in `shared/proposal.ts`;
  since stage 5 they come from 12 · Datos del PDF.
- **Enviado:** saving the PDF of a draft makes it Enviado (`sentAt`, step 5, activity "PDF descargado"); the expiry
  counts from then. Saving again ("Descargar PDF" in 01, "Descargar de nuevo" in 10) only adds "PDF descargado de
  nuevo".
- **09 · PDF listo** (no email yet): "PDF listo / para Ana & Luis", where it was saved, size, when, status and expiry;
  Abrir la carpeta, Ver el presupuesto, Volver a presupuestos. WhatsApp, Enviar por correo and Reenviar are shown
  disabled until stage 5 (now 09 · Propuesta enviada, see stage 5).
- **10 · detalle:** opened from 01's inspector ("Ver el presupuesto", non-drafts) or from 09. Duplicar (new draft
  and number, everything but status, dates, payments and activity; "Duplicado de 2026-014"; opens at step 2),
  Editar (asks, back to Borrador with the same number, opens at step 5, "Volvió a borrador"), Marcar aceptado
  (also from Vencido; undone with "Volver a enviado" in the ··· menu).
- **Payments:** "Registrar un pago" (amount, date, note; suggests the deposit, then the balance) stored on the quote
  (`payments`) and in the activity. Dinero shows Anticipo · pendiente/pagado (paid ≥ deposit), Pagado, Saldo and Te
  quedan. Payments go to the deposit first.
- **Activity in 10:** the coming "Vence la propuesta" with a hollow dot, then what happened, newest first.
- **Testing note:** the save dialog only accepts Guardar with the app in front; it was tried with computer use.
  Screenshots of a background window can catch CSS transitions halfway.

## Built decisions (stage 5, Juan, 2026-12-16)

- **Email (08):** sent with Resend from `Lina Nieto <contacto@linanieto.com>` (the domain the site's quote form
  already uses), the PDF attached, Reply-To and a hidden copy (BCC) to the email of 12 · Tus datos. The key is a new
  secret (`resendApiKey` in secrets.json, `safeStorage`): pasted in 12 → Envío → "Conectar" (Polpo `InputPassword`,
  must start with `re_`), never sent back to the window, which only learns "Conectado"; "Conectado" opens
  "Desconectar". Better a key made only for Revelado, limited to sending from linanieto.com. Without a key,
  08 still opens and offers "Ir a Datos del PDF". Para, Asunto and Mensaje are written from the quote and editable:
  subject "Propuesta para su boda · Lina Nieto" ("tu sesión de retrato", "su sesión de moda"…), message as in Figma,
  plural or singular by the number of people, with the event day and the first name of "Nombre en el PDF". The
  dialog reads 12 again each time it opens.
- **The PDF when sending:** email and WhatsApp print it again and save it, without asking, in the folder of 12
  (replacing one of the same name); "Descargar PDF" still asks where (stage 4).
- **WhatsApp:** saves the PDF, opens `wa.me/<number>?text=<message>` (the same message as the email; 10-digit numbers
  starting with 3 get Colombia's 57; no number opens WhatsApp to choose the chat) and shows the PDF in Finder to
  attach it by hand. It counts as sent: a draft becomes Enviado, with "Enviado por WhatsApp a <número>" in the
  activity, and 09 shows. With "Mensaje de WhatsApp" off in 12, WhatsApp opens without text.
- **09:** "Propuesta enviada / a Ana & Luis" after email or WhatsApp, with "Enviada a"; "PDF listo / para …" after a
  download (stage 4). The quote stores how it last left (`sentVia`, `sentTo`). Card 520 px as in Figma.
- **Reenviar (10):** opens 08 again; sending again adds "Reenviado por correo a …" and keeps the first `sentAt`. 10
  also has WhatsApp next to Reenviar.
- **Reminders:** sending or downloading a draft sets `followUp` to 7 days later (`FOLLOW_UP_DAYS`), on by default.
  09's switch "Recordarme hacer seguimiento el 23 dic si no han respondido" turns it off or on; turned on again after
  that day passed, it is for tomorrow. In 10 it shows as a coming "Hacer seguimiento · 23 dic" whose ··· removes it,
  and "Recordarme hacer seguimiento" next to Actividad turns it back on. The main process (`src/main/reminders.ts`)
  looks at start, every 15 minutes and on wake: a quote still Enviado whose day has come gets a macOS notification
  ("Hacer seguimiento · Ana & Luis"), "Recordatorio de seguimiento" in its activity and is never reminded again; a
  click on the notification opens it in 10. Only while the app is open; a day passed while closed shows at the
  next start. Back to Borrador clears it.
- **12 · Datos del PDF** (sidebar → Negocio, not Ajustes; settings.json `studio`): Nombre en el PDF (the signature),
  Correo, WhatsApp and Instagram (the PDF footer is now web · correo · WhatsApp · Instagram, skipping what is empty;
  web, "Fotografía", "Fotógrafa" and the place line stay fixed), Tema por defecto (new quotes), Numeración
  (`2026-### · sigue el 015`: only the next number of this year can change, and only forward; skipped numbers are
  never given out), Carpeta de guardado (native folder picker; default `~/Documents/Lina Nieto/Propuestas`), Envío
  (the Resend connection and "Mensaje de WhatsApp"). Figma's "Validez por defecto" was left out: validity stays per
  service in Tarifas. Changes are a draft until "Guardar cambios" (with Descartar; leaving asks). "Así se ve" shows
  the latest quote with the edited data, or a Boda example. Every PDF uses the current data, old ones re-downloaded
  too.
- **Deleting a payment:** each payment is listed under Dinero → Pagos with a ··· "Borrar pago…", confirmed in a
  dialog; the activity notes "Pago de $ … borrado". Payments are still kept when a quote goes back to Borrador.
- **Switch:** Polpo's Switch has no accent colour; `index.css` makes `color='accent'` gold when on, which also fixes
  07's switches.
- **Not tried (Juan tests them):** a real email through Resend and opening WhatsApp. The notification click was not
  tried either (the reminder itself was: it fired at start and was noted in the activity).

## Open questions

- The real rates and the concepts of the other services (Lina).
- A backup "Exportar" in Ajustes is mentioned under Storage but is in no stage yet.
- The PDF has no logo yet: the LN monogram lives in the portfolio's Figma file.
- Quotes on more than one Mac (today everything is local).

## Earlier versions

The first design (portfolio Figma `w3WthJXOQOkFUEW9wKw6Gy`, page "App · Cotizador", as a standalone app) and the
internal cost template for a wedding (same file, page "Plantillas · Presupuestos") are kept for reference; the
Revelado file is the one to build from.

## Services from Sanity (Juan, 2026-12-22)

- The services are the ones in Sanity (`services` of each category; a category can have several). Since 2026-12-23 they
  are created, edited and deleted here (sidebar and Tarifas, `quotes/ServiceDialog.tsx`), and `enabled` ("Mostrar en el
  portafolio") only decides whether the site shows them: a hidden one works the same for quotes.
  `src/shared/quote-services.ts` (tested) links each one to its template in `rates.json` by `categoryId` and
  `serviceKey`.
- Creating, editing and deleting need the library read from Sanity; without it the "+" is disabled.
- Each reading of the library updates `rates.json` (`syncRates`), so the last services stay when Sanity cannot be
  read. Until the first reading, or with none in Sanity, the ones stored are used.
- A service without a template takes over one that no service of Sanity has: the first of a category, the built-in
  one it replaces (landscape → paisaje, architecture → arquitectura, people → retrato, fashion → moda, product →
  producto); any other, one with its name ("Bodas" → Boda). It keeps its ID, so its quotes stay with it. Otherwise it
  starts empty.
- A deleted service stays in `rates.json` with `offered: false`: it leaves the new-quote cards and Tarifas, and shows
  in the sidebar only while it has quotes, which keep working ("Volver a crear el servicio" in its "···"). Making it
  again with the same name brings its template back, as Boda did when Juan added it to Personas (2026-12-22).
- Every list of the Cotizador (new-quote cards, sidebar, Tarifas) shows them alphabetically (Juan, 2026-12-23), with
  "En blanco" last. The site does the same (`byName`, only for showing: `rates.json` is not sorted).
- The photo is the library's preview. Without one (no Cloudinary, offline, deleted) the box shows a muted icon.

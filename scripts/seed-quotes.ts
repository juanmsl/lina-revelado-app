/**
 * Development only: writes twelve example quotes (the ones in Figma 01 · Presupuestos) to this computer's
 * quotes.json, to look at the list and the inspector before the wizard exists. Never bundled with the app and
 * never touches Sanity or rates.json.
 *
 *   pnpm seed:quotes            # refuses if quotes.json already exists
 *   pnpm seed:quotes --force    # replaces it
 *   pnpm seed:quotes --empty    # deletes it (02 · Primera vez)
 */
/* eslint-disable no-console */
import { existsSync } from 'node:fs';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';

import { BODA_GROUPS, DEFAULT_SERVICES } from '../src/shared/quote-templates.ts';
import {
  DEFAULT_PDF_OPTIONS,
  pricingFromDefaults,
  type CostGroup,
  type Person,
  type Quote,
  type StoredStatus,
} from '../src/shared/quotes.ts';

// try-app.mjs points it at its throwaway folder.
const folder = process.env.REVELADO_DATA_DIR ?? join(homedir(), 'Library', 'Application Support', 'lina-revelado-app');
const file = join(folder, 'quotes.json');
const args = new Set(process.argv.slice(2));

if (args.has('--empty')) {
  await rm(file, { force: true });
  console.log(`Deleted ${file}`);
  process.exit(0);
}

if (existsSync(file) && !args.has('--force')) {
  console.error(`${file} already exists. Use --force to replace it.`);
  process.exit(1);
}

const copy = (groups: Array<CostGroup>, change: Record<string, number> = {}): Array<CostGroup> =>
  groups.map(group => ({
    ...group,
    id: crypto.randomUUID(),
    concepts: group.concepts.map(concept => ({
      ...concept,
      id: crypto.randomUUID(),
      quantity: change[concept.name] ?? concept.quantity,
    })),
  }));

/** A small template for the services without one yet: session, editing and delivery. */
const simple = (session: number, photos: number, delivery: number): Array<CostGroup> => [
  {
    id: crypto.randomUUID(),
    name: 'Sesión',
    concepts: [
      {
        id: crypto.randomUUID(),
        name: 'Fotografía',
        detail: 'Por hora',
        quantity: 1,
        unit: 'horas',
        unitValue: session,
      },
    ],
  },
  {
    id: crypto.randomUUID(),
    name: 'Postproducción',
    concepts: [
      {
        id: crypto.randomUUID(),
        name: 'Edición',
        detail: 'Por foto',
        quantity: photos,
        unit: 'fotos',
        unitValue: 8_000,
      },
    ],
  },
  {
    id: crypto.randomUUID(),
    name: 'Entregables',
    concepts: [
      {
        id: crypto.randomUUID(),
        name: 'Galería en línea',
        detail: 'Descarga en alta',
        quantity: 1,
        unit: 'galería',
        unitValue: delivery,
      },
    ],
  },
];

const people = (...names: Array<string>): Array<Person> =>
  names.map(name => {
    const [firstName, ...rest] = name.split(' ');

    return { firstName, lastName: rest.join(' ') };
  });

const company = (name: string): Array<Person> => [{ firstName: name, lastName: '' }];

type Seed = {
  count: number;
  serviceId: string;
  client: Array<Person>;
  date: string;
  place: string;
  hours: number | null;
  weeks: number | null;
  groups: Array<CostGroup>;
  status: StoredStatus;
  created: string;
  updated: string;
  sent?: string;
  validity?: number;
};

const SEEDS: Array<Seed> = [
  {
    count: 14,
    serviceId: 'boda',
    client: people('Ana Gómez', 'Luis Pardo'),
    date: '2027-04-18',
    place: 'Hacienda en La Calera',
    hours: 10,
    weeks: 8,
    groups: copy(BODA_GROUPS),
    status: 'draft',
    created: '2026-12-16T16:05:00-05:00',
    updated: '2026-12-16T16:20:00-05:00',
  },
  {
    count: 13,
    serviceId: 'retrato',
    client: people('Valentina Ruiz'),
    date: '2027-01-10',
    place: 'Parque de la 93',
    hours: 2,
    weeks: 2,
    groups: simple(300_000, 40, 80_000),
    status: 'sent',
    created: '2026-12-09T10:00:00-05:00',
    updated: '2026-12-10T11:30:00-05:00',
    sent: '2026-12-10T11:30:00-05:00',
  },
  {
    count: 12,
    serviceId: 'producto',
    client: company('Café Altura'),
    date: '2027-01-15',
    place: 'Estudio',
    hours: 4,
    weeks: 2,
    groups: simple(900_000, 60, 300_000),
    status: 'accepted',
    created: '2026-12-02T09:00:00-05:00',
    updated: '2026-12-08T15:00:00-05:00',
    sent: '2026-12-03T09:00:00-05:00',
  },
  {
    count: 11,
    serviceId: 'boda',
    client: people('Mariana Rojas', 'Felipe Castro'),
    date: '2027-03-06',
    place: 'Club El Nogal',
    hours: 12,
    weeks: 8,
    groups: copy(BODA_GROUPS, { 'Fotógrafa principal': 12, 'Segundo fotógrafo': 10, 'Álbum impreso': 2 }),
    status: 'sent',
    created: '2026-12-01T14:00:00-05:00',
    updated: '2026-12-05T17:10:00-05:00',
    sent: '2026-12-05T17:10:00-05:00',
  },
  {
    count: 10,
    serviceId: 'arquitectura',
    client: company('Estudio Taller Norte'),
    date: '2026-12-20',
    place: 'Casa en Chía',
    hours: 6,
    weeks: 3,
    groups: simple(1_400_000, 50, 450_000),
    status: 'accepted',
    created: '2026-11-28T10:00:00-05:00',
    updated: '2026-12-04T12:00:00-05:00',
    sent: '2026-12-01T10:00:00-05:00',
  },
  {
    count: 9,
    serviceId: 'moda',
    client: people('Laura Méndez'),
    date: '2026-12-02',
    place: 'Usaquén',
    hours: 3,
    weeks: 2,
    groups: simple(700_000, 60, 150_000),
    status: 'sent',
    created: '2026-10-18T10:00:00-05:00',
    updated: '2026-10-20T10:00:00-05:00',
    sent: '2026-10-20T10:00:00-05:00',
  },
  {
    count: 8,
    serviceId: 'boda',
    client: people('Carolina Díaz', 'Andrés Mejía'),
    date: '2027-02-14',
    place: 'Finca en Sopó',
    hours: 8,
    weeks: 8,
    groups: copy(BODA_GROUPS, { 'Fotógrafa principal': 8, 'Sesión preboda': 0 }),
    status: 'draft',
    created: '2026-11-20T09:00:00-05:00',
    updated: '2026-11-22T18:00:00-05:00',
  },
  {
    count: 7,
    serviceId: 'arquitectura',
    client: company('Hotel Montaña'),
    date: '2026-11-30',
    place: 'Villa de Leyva',
    hours: 8,
    weeks: 3,
    groups: simple(2_000_000, 60, 400_000),
    status: 'accepted',
    created: '2026-11-02T09:00:00-05:00',
    updated: '2026-11-12T09:00:00-05:00',
    sent: '2026-11-05T09:00:00-05:00',
  },
  {
    count: 6,
    serviceId: 'retrato',
    client: people('Sofía Herrera'),
    date: '2027-01-22',
    place: 'Estudio',
    hours: 1,
    weeks: 2,
    groups: simple(350_000, 25, 80_000),
    status: 'sent',
    created: '2026-12-11T09:00:00-05:00',
    updated: '2026-12-12T09:00:00-05:00',
    sent: '2026-12-12T09:00:00-05:00',
  },
  {
    count: 5,
    serviceId: 'boda',
    client: people('Juliana Pérez', 'Mateo Gil'),
    date: '2027-05-29',
    place: 'Hacienda Fagua',
    hours: 10,
    weeks: 8,
    groups: copy(BODA_GROUPS),
    status: 'sent',
    created: '2026-11-24T09:00:00-05:00',
    updated: '2026-11-25T09:00:00-05:00',
    sent: '2026-11-25T09:00:00-05:00',
  },
  {
    count: 4,
    serviceId: 'producto',
    client: company('Marca Selva'),
    date: '2027-02-03',
    place: 'Estudio',
    hours: 3,
    weeks: 2,
    groups: simple(600_000, 30, 200_000),
    status: 'draft',
    created: '2026-11-15T09:00:00-05:00',
    updated: '2026-11-15T09:30:00-05:00',
  },
  {
    count: 3,
    serviceId: 'retrato',
    client: people('Daniela Ortiz'),
    date: '2026-11-08',
    place: 'Parque Simón Bolívar',
    hours: 2,
    weeks: 2,
    groups: simple(300_000, 30, 80_000),
    status: 'accepted',
    created: '2026-10-25T09:00:00-05:00',
    updated: '2026-10-30T09:00:00-05:00',
    sent: '2026-10-26T09:00:00-05:00',
  },
];

const iso = (value: string) => new Date(value).toISOString();

const quotes: Array<Quote> = SEEDS.map(seed => {
  const service = DEFAULT_SERVICES.find(s => s.id === seed.serviceId)!;
  const activity = [{ at: iso(seed.created), text: `Creado con la plantilla ${service.name}` }];

  if (seed.sent) activity.push({ at: iso(seed.sent), text: 'Enviado' });

  if (seed.status === 'accepted') activity.push({ at: iso(seed.updated), text: 'Marcado como aceptado' });

  return {
    id: crypto.randomUUID(),
    number: `2026-${String(seed.count).padStart(3, '0')}`,
    serviceId: service.id,
    serviceName: service.name,
    client: { people: seed.client, email: '', whatsapp: '', source: '' },
    event: {
      date: seed.date,
      place: seed.place,
      coverageHours: seed.hours,
      guests: null,
      deliveryWeeks: seed.weeks,
      moments: [],
    },
    groups: seed.groups,
    pricing: { ...pricingFromDefaults(service.defaults), validityDays: seed.validity ?? 30 },
    status: seed.status,
    createdAt: iso(seed.created),
    updatedAt: iso(seed.updated),
    sentAt: seed.sent ? iso(seed.sent) : null,
    acceptedAt: seed.status === 'accepted' ? iso(seed.updated) : null,
    activity,
    intro: service.intro,
    conditions: [...service.conditions],
    pdf: { ...DEFAULT_PDF_OPTIONS },
    pdfPath: null,
    payments: [],
    sentVia: seed.sent ? ('download' as const) : null,
    sentTo: '',
    followUp: null,
    followUpDone: false,
  };
});

await mkdir(join(file, '..'), { recursive: true });
await writeFile(file, `${JSON.stringify({ counters: { 2026: 14 }, quotes }, null, 2)}\n`, { mode: 0o600 });
console.log(`Wrote ${quotes.length} example quotes to ${file}`);

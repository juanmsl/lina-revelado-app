/**
 * The services Tarifas starts with (rates.json is written from these the first time). Boda carries the example
 * template of docs/cotizador.md; the others start empty. **The values are examples, not Lina's rates:** she sets
 * the real ones in Tarifas.
 */
import type { CostConcept, CostGroup, ServiceDefaults, ServiceRates } from './quotes';

const concept = (
  id: string,
  name: string,
  detail: string,
  quantity: number,
  unit: string,
  unitValue: number,
  clientText = '',
): CostConcept => ({ id, name, detail, quantity, unit, unitValue, clientText });

export const BODA_GROUPS: Array<CostGroup> = [
  {
    id: 'boda-team',
    clientName: 'Equipo',
    name: 'Equipo humano',
    concepts: [
      concept(
        'boda-team-1',
        'Fotógrafa principal',
        'Por hora de cobertura',
        10,
        'horas',
        180_000,
        'Fotógrafa principal durante {n} horas',
      ),
      concept(
        'boda-team-2',
        'Segundo fotógrafo',
        'Por hora',
        8,
        'horas',
        120_000,
        'Segundo fotógrafo durante {n} horas',
      ),
      concept('boda-team-3', 'Asistente de iluminación', 'Por hora', 8, 'horas', 60_000, 'Asistente de iluminación'),
    ],
  },
  {
    id: 'boda-pre',
    clientName: 'Antes de la boda',
    name: 'Preproducción',
    concepts: [
      concept(
        'boda-pre-1',
        'Reunión de planeación',
        'Guion del día y horarios',
        1,
        'reunión',
        150_000,
        'Reunión para planear el día',
      ),
      concept('boda-pre-2', 'Visita técnica', 'Luz, rutas y puntos', 1, 'visita', 250_000, 'Visita a las locaciones'),
      concept(
        'boda-pre-3',
        'Sesión preboda',
        '2 horas en una locación',
        1,
        'sesión',
        900_000,
        'Sesión preboda de 2 horas',
      ),
    ],
  },
  {
    id: 'boda-logistics',
    clientName: 'Logística',
    name: 'Logística',
    concepts: [
      concept(
        'boda-logistics-1',
        'Transporte del equipo',
        'Ida y regreso',
        2,
        'trayectos',
        180_000,
        'Transporte del equipo',
      ),
      concept(
        'boda-logistics-2',
        'Alimentación del equipo',
        'Por persona',
        3,
        'personas',
        45_000,
        'Alimentación del equipo',
      ),
      concept('boda-logistics-3', 'Hospedaje', 'Solo fuera de Bogotá', 0, 'noches', 220_000, 'Hospedaje del equipo'),
    ],
  },
  {
    id: 'boda-gear',
    clientName: 'Respaldo',
    name: 'Equipo y respaldo',
    concepts: [
      concept('boda-gear-1', 'Alquiler de equipo', 'Lentes y luces adicionales', 1, 'día', 350_000),
      concept('boda-gear-2', 'Desgaste del equipo', 'Cámaras, lentes y baterías', 1, 'boda', 200_000),
      concept(
        'boda-gear-3',
        'Respaldo de archivos',
        'Dos copias en discos',
        1,
        'boda',
        80_000,
        'Respaldo de todo por un año',
      ),
    ],
  },
  {
    id: 'boda-post',
    clientName: 'Edición',
    name: 'Postproducción',
    concepts: [
      concept(
        'boda-post-1',
        'Selección y edición',
        'Por foto entregada',
        500,
        'fotos',
        3_000,
        '{n} fotos editadas en color',
      ),
      concept('boda-post-2', 'Retoque avanzado', 'Por foto', 30, 'fotos', 15_000, '{n} fotos con retoque avanzado'),
      concept('boda-post-3', 'Galería privada en línea', 'Por boda', 1, 'galería', 120_000, 'Galería privada en línea'),
    ],
  },
  {
    id: 'boda-deliverables',
    clientName: 'Impresos',
    name: 'Entregables',
    concepts: [
      concept(
        'boda-deliverables-1',
        'Álbum impreso',
        '30 × 30 cm, 40 páginas',
        1,
        'álbum',
        1_200_000,
        'Álbum de 30 × 30 cm, 40 páginas',
      ),
      concept(
        'boda-deliverables-2',
        'Impresiones fine art',
        '20 × 30 cm',
        10,
        'impresiones',
        35_000,
        '{n} impresiones fine art de 20 × 30 cm',
      ),
      concept(
        'boda-deliverables-3',
        'Caja con USB',
        'Con las fotos en alta',
        1,
        'caja',
        150_000,
        'Caja con memoria USB',
      ),
    ],
  },
];

/** Figma 11 · Tarifas: 5 %, 30 %, 50 %, to 100.000, 30 days. */
export const DEFAULT_SERVICE_DEFAULTS: ServiceDefaults = {
  contingencyPct: 5,
  marginPct: 30,
  depositPct: 50,
  roundingStep: 100_000,
  validityDays: 30,
};

/** The PDF's opening paragraph and conditions of a wedding (Figma "PDF · Propuesta para la pareja"). */
export const BODA_INTRO =
  'Gracias por pensar en mí para su boda. Esta es mi propuesta para acompañarlos todo el día, desde los ' +
  'preparativos hasta la fiesta, y entregarles fotos que puedan volver a mirar en muchos años.';

export const BODA_CONDITIONS = [
  'La fecha queda reservada al recibir el anticipo.',
  'Horas extra: $ 300.000 por hora, acordadas el mismo día.',
  'Fuera de Bogotá, transporte y hospedaje van aparte.',
];

/** The other services start with these until Lina writes their own in Tarifas. */
export const SESSION_INTRO =
  'Gracias por pensar en mí para esta sesión. Esta es mi propuesta: lo que incluye, la inversión y las condiciones.';

export const SESSION_CONDITIONS = ['La fecha queda reservada al recibir el anticipo.'];

/** A service with the default values and texts, and no concepts unless given. */
export const newService = (id: string, name: string, groups: Array<CostGroup> = []): ServiceRates => ({
  id,
  name,
  offered: true,
  groups,
  defaults: { ...DEFAULT_SERVICE_DEFAULTS },
  intro: id === 'boda' ? BODA_INTRO : SESSION_INTRO,
  conditions: [...(id === 'boda' ? BODA_CONDITIONS : SESSION_CONDITIONS)],
});

/** In the order of Figma 03 and 11. Used until Sanity's services are read for the first time (quote-services.ts). */
export const DEFAULT_SERVICES: Array<ServiceRates> = [
  newService('boda', 'Boda', BODA_GROUPS),
  newService('retrato', 'Retrato'),
  newService('moda', 'Moda'),
  newService('producto', 'Producto'),
  newService('arquitectura', 'Arquitectura'),
  newService('paisaje', 'Paisaje'),
  newService('naturaleza', 'Naturaleza'),
];

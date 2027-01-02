import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import {
  defaultFileName,
  fillText,
  formatLongDate,
  pdfFileName,
  proposalConditions,
  proposalFacts,
  proposalMoney,
  proposalSections,
  proposalMessage,
  proposalSigner,
  proposalSubject,
  proposalSubtitle,
  shareOfPrice,
  studioFooter,
  whatsappNumber,
} from './proposal.ts';
import { BODA_CONDITIONS, BODA_GROUPS, DEFAULT_SERVICE_DEFAULTS } from './quote-templates.ts';
import { DEFAULT_PDF_OPTIONS, pricingFromDefaults } from './quotes.ts';

const couple = {
  people: [
    { firstName: 'Ana', lastName: 'Gómez' },
    { firstName: 'Luis', lastName: 'Pardo' },
  ],
  email: '',
  whatsapp: '',
  source: '',
};

const boda = {
  number: '2026-014',
  serviceId: 'boda',
  serviceName: 'Boda',
  client: couple,
  groups: BODA_GROUPS,
  pricing: pricingFromDefaults(DEFAULT_SERVICE_DEFAULTS),
  conditions: BODA_CONDITIONS,
  pdf: DEFAULT_PDF_OPTIONS,
};

describe('Qué incluye', () => {
  test('uses the names and texts for the client and skips what has none', () => {
    const sections = proposalSections(boda, false);

    assert.deepEqual(
      sections.map(s => s.title),
      ['Equipo', 'Antes de la boda', 'Logística', 'Respaldo', 'Edición', 'Impresos'],
    );
    assert.deepEqual(
      sections[0].items.map(i => i.text),
      ['Fotógrafa principal durante 10 horas', 'Segundo fotógrafo durante 8 horas', 'Asistente de iluminación'],
    );
    // Hospedaje has 0 nights; Alquiler and Desgaste have no text for the client.
    assert.deepEqual(
      sections[2].items.map(i => i.text),
      ['Transporte del equipo', 'Alimentación del equipo'],
    );
    assert.deepEqual(
      sections[3].items.map(i => i.text),
      ['Respaldo de todo por un año'],
    );
    assert.equal(sections[3].number, '04');
    assert.ok(sections.every(s => s.items.every(i => i.price === null)));
  });

  test('a rubro without a name for the client keeps its own', () => {
    const groups = [{ ...BODA_GROUPS[0], clientName: '' }];

    assert.equal(proposalSections({ ...boda, groups }, false)[0].title, 'Equipo humano');
  });

  test('prices per concept add up to the price and never show costs', () => {
    const items = proposalSections({ ...boda, pricing: { ...boda.pricing, discount: 400_000 } }, true).flatMap(
      s => s.items,
    );
    const sum = items.reduce((total, item) => total + (item.price ?? 0), 0);

    // 12.500.000 after the discount, so the lines add up to 12.900.000 before it.
    assert.equal(sum, 12_900_000);
    assert.ok(items.every(item => item.price !== null && item.price % 1000 === 0));
    assert.notEqual(items[0].price, 1_800_000);
  });
});

test('shareOfPrice', () => {
  assert.deepEqual(shareOfPrice([1, 1, 1], 100_000), [34_000, 33_000, 33_000]);
  assert.deepEqual(shareOfPrice([0, 0], 1_001), [501, 500]);
  assert.deepEqual(shareOfPrice([], 5), []);
});

test('texts of the PDF', () => {
  assert.equal(fillText('{n} fotos editadas', 1500), '1.500 fotos editadas');
  assert.equal(formatLongDate('2027-04-18'), 'Domingo 18 abr 2027');
  assert.equal(proposalSubtitle(boda), 'para la boda de Ana & Luis');
  assert.equal(
    proposalSubtitle({
      ...boda,
      serviceId: 'producto',
      serviceName: 'Producto',
      client: { ...couple, people: [{ firstName: 'Café Altura', lastName: '' }] },
    }),
    'para Café Altura',
  );
  assert.deepEqual(
    proposalFacts({
      event: { date: null, place: 'Hacienda', coverageHours: 10, guests: 120, deliveryWeeks: null, moments: [] },
    }),
    [
      { label: 'Lugar', value: 'Hacienda' },
      { label: 'Cobertura', value: '10 horas' },
    ],
  );
  assert.deepEqual(proposalSigner(boda), { name: 'Ana Gómez & Luis Pardo', caption: 'Aceptamos la propuesta · fecha' });
  assert.equal(proposalConditions(boda).at(-1), 'Los valores no incluyen IVA.');
});

test('money in the PDF', () => {
  assert.deepEqual(proposalMoney(boda), {
    total: 12_900_000,
    breakdown: '',
    payments: 'Anticipo para reservar la fecha: $ 6.450.000 · Saldo una semana antes: $ 6.450.000',
  });

  const withVat = proposalMoney({ ...boda, pricing: { ...boda.pricing, vat: true } });

  assert.equal(withVat.total, 15_351_000);
  assert.equal(withVat.breakdown, 'Subtotal: $ 12.900.000 · IVA (19 %): $ 2.451.000');
});

test('file names', () => {
  assert.equal(defaultFileName(boda), 'Propuesta-2026-014-Ana-y-Luis.pdf');
  assert.equal(
    defaultFileName({ ...boda, client: { ...couple, people: [{ firstName: 'Valentina', lastName: 'Ruiz Peña' }] } }),
    'Propuesta-2026-014-Valentina-Ruiz-Pena.pdf',
  );
  assert.equal(pdfFileName({ ...boda, pdf: { ...DEFAULT_PDF_OPTIONS, fileName: 'Boda/Ana' } }), 'Boda-Ana.pdf');
});

test('email and WhatsApp texts', () => {
  const event = { date: null, place: '', coverageHours: null, guests: null, deliveryWeeks: null, moments: [] };
  const lina = { name: 'Lina María Nieto Gómez' };

  assert.equal(proposalSubject(boda), 'Propuesta para su boda · Lina Nieto');
  assert.equal(
    proposalMessage({ ...boda, event: { ...event, date: '2027-04-18' } }, lina),
    'Hola, Ana y Luis: les comparto la propuesta para su boda del 18 de abril. Si quieren ajustar algo, me cuentan y lo revisamos. Un abrazo, Lina.',
  );

  const portrait = {
    ...boda,
    serviceId: 'retrato',
    serviceName: 'Retrato',
    client: { ...couple, people: [{ firstName: 'Valentina', lastName: 'Ruiz' }] },
    event,
  };

  assert.equal(proposalSubject(portrait), 'Propuesta para tu sesión de retrato · Lina Nieto');
  assert.equal(
    proposalMessage(portrait, lina),
    'Hola, Valentina: te comparto la propuesta para tu sesión de retrato. Si quieres ajustar algo, me cuentas y lo revisamos. Un abrazo, Lina.',
  );
  assert.equal(whatsappNumber('310 456 7890'), '573104567890');
  assert.equal(whatsappNumber('+57 310 456 7890'), '573104567890');
  assert.equal(
    studioFooter({ email: 'contacto@linanieto.com', whatsapp: '', instagram: '@soylinanieto' }),
    'linanieto.com · contacto@linanieto.com · @soylinanieto',
  );
});

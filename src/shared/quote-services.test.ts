import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { syncServices, withTemplates, type ServiceCategory } from './quote-services.ts';
import { DEFAULT_SERVICES } from './quote-templates.ts';

const category = (key: string, label: string, title: string, enabled = true): ServiceCategory => ({
  _id: `category-${key}`,
  key,
  label,
  service: { enabled, title, description: 'x', photoId: 'photo-x' },
});
const CATEGORIES = [
  category('landscape', 'Paisaje', 'Paisaje y naturaleza'),
  category('people', 'Personas', 'Retrato y eventos'),
  category('personal', 'Personal', '', false),
];
const offered = (services: ReturnType<typeof syncServices>) => services.filter(s => s.offered).map(s => [s.id, s.name]);

describe('the services of the Cotizador', () => {
  test('are the ones on in Sanity, in order, and keep the IDs their quotes use', () => {
    const synced = syncServices(DEFAULT_SERVICES, CATEGORIES);

    assert.deepEqual(offered(synced), [
      ['paisaje', 'Paisaje y naturaleza'],
      ['retrato', 'Retrato y eventos'],
    ]);
    assert.deepEqual(syncServices(synced, CATEGORIES), synced);
  });

  test('the others stay stored with their template', () => {
    const synced = syncServices(DEFAULT_SERVICES, CATEGORIES);
    const boda = synced.find(s => s.id === 'boda');

    assert.equal(synced.length, DEFAULT_SERVICES.length);
    assert.equal(boda?.offered, false);
    assert.deepEqual(boda?.groups, DEFAULT_SERVICES[0].groups);
  });

  test('a new category takes the template with its name, or starts an empty one', () => {
    const synced = syncServices(syncServices(DEFAULT_SERVICES, CATEGORIES), [
      category('weddings', 'Bodas', 'Bodas y celebraciones'),
      category('macro', 'Macro', 'Macro'),
    ]);

    assert.deepEqual(offered(synced), [
      ['boda', 'Bodas y celebraciones'],
      ['macro', 'Macro'],
    ]);
    assert.deepEqual(synced[1].groups, []);
  });

  test('renaming or turning off a service keeps its template; none on changes nothing', () => {
    const synced = syncServices(DEFAULT_SERVICES, CATEGORIES);
    const [paisaje] = withTemplates(synced, [{ ...synced[0], name: 'ignored', intro: 'Hola' }]);

    assert.deepEqual([paisaje.name, paisaje.intro], ['Paisaje y naturaleza', 'Hola']);

    const off = syncServices([paisaje, ...synced.slice(1)], [CATEGORIES[1]]);
    const on = syncServices(off, [category('landscape', 'Paisaje', 'Viajes'), CATEGORIES[1]]);

    assert.deepEqual(offered(off), [['retrato', 'Retrato y eventos']]);
    assert.deepEqual([on[0].id, on[0].name, on[0].intro], ['paisaje', 'Viajes', 'Hola']);
    assert.equal(syncServices(synced, [CATEGORIES[2]]), synced);
  });
});

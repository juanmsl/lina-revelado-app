import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { byName, syncServices, withTemplates, type ServiceCategory } from './quote-services.ts';
import { DEFAULT_SERVICES } from './quote-templates.ts';
import { serviceIdentity } from './service.ts';

const service = (key: string, title: string, enabled = true) => ({
  key,
  enabled,
  title,
  description: 'x',
  photoId: 'photo-x',
});
const category = (key: string, label: string, title: string, enabled = true): ServiceCategory => ({
  _id: `category-${key}`,
  key,
  label,
  services: [service('main', title, enabled)],
});
const CATEGORIES = [
  category('landscape', 'Paisaje', 'Paisaje y naturaleza'),
  category('people', 'Personas', 'Retrato y eventos'),
  category('personal', 'Personal', '', false),
];
const offered = (services: ReturnType<typeof syncServices>) => services.filter(s => s.offered).map(s => [s.id, s.name]);

describe('the services of the Cotizador', () => {
  test('are the ones in Sanity, in order, and keep the IDs their quotes use', () => {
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

  test('a category can have several, and each keeps its own template', () => {
    const people = CATEGORIES[1];
    const before = syncServices(DEFAULT_SERVICES, CATEGORIES).map(({ serviceKey: _key, ...s }) => s);
    const both = { ...people, services: [...people.services, service('w1', 'Boda'), service('n1', 'Niños')] };
    const synced = syncServices(before, [both]);

    assert.deepEqual(offered(synced), [
      ['retrato', 'Retrato y eventos'],
      ['boda', 'Boda'],
      ['people-n1', 'Niños'],
    ]);
    assert.deepEqual(synced[1].groups, DEFAULT_SERVICES[0].groups);

    // Deleted in Sanity and made again later: its template comes back.
    const again = { ...people, services: [...people.services, service('w2', 'Bodas')] };

    assert.deepEqual(offered(syncServices(syncServices(synced, [people]), [again])), [
      ['retrato', 'Retrato y eventos'],
      ['boda', 'Bodas'],
    ]);
  });

  test('one that moves to another category, with a new name, keeps its template', () => {
    const [landscape, people] = CATEGORIES;
    const synced = syncServices(DEFAULT_SERVICES, CATEGORIES);
    const key = serviceIdentity('category-people', 'main');
    const moved = [
      { ...landscape, services: [...landscape.services, service(key, 'Parejas')] },
      { ...people, services: [] },
    ];
    const after = syncServices(synced, moved);

    assert.deepEqual(offered(after), [
      ['paisaje', 'Paisaje y naturaleza'],
      ['retrato', 'Parejas'],
    ]);
    // And back, as when the change is discarded.
    assert.deepEqual(offered(syncServices(after, CATEGORIES)), offered(synced));
  });

  test('one that is not on the site is still a service here', () => {
    const [landscape, people] = CATEGORIES;
    const hidden = { ...people, services: [service('main', 'Retrato y eventos', false)] };

    assert.deepEqual(offered(syncServices(DEFAULT_SERVICES, [landscape, hidden])), [
      ['paisaje', 'Paisaje y naturaleza'],
      ['retrato', 'Retrato y eventos'],
    ]);
  });

  test('renaming or deleting a service keeps its template; none in Sanity changes nothing', () => {
    const synced = syncServices(DEFAULT_SERVICES, CATEGORIES);
    const [paisaje] = withTemplates(synced, [{ ...synced[0], name: 'ignored', intro: 'Hola' }]);

    assert.deepEqual([paisaje.name, paisaje.intro], ['Paisaje y naturaleza', 'Hola']);

    const off = syncServices([paisaje, ...synced.slice(1)], [CATEGORIES[1]]);
    const on = syncServices(off, [category('landscape', 'Paisaje', 'Viajes'), CATEGORIES[1]]);

    assert.deepEqual(offered(off), [['retrato', 'Retrato y eventos']]);
    assert.deepEqual([on[0].id, on[0].name, on[0].intro], ['paisaje', 'Viajes', 'Hola']);
    assert.equal(syncServices(synced, [CATEGORIES[2]]), synced);
  });

  test('the lists show them by name, ignoring case and accents, without touching the stored order', () => {
    const stored = ['Producto', 'Ámbar', 'boda', 'Arquitectura'].map(name => ({ ...DEFAULT_SERVICES[0], name }));

    assert.deepEqual(
      byName(stored).map(s => s.name),
      ['Ámbar', 'Arquitectura', 'boda', 'Producto'],
    );
    assert.equal(stored[0].name, 'Producto');
  });
});

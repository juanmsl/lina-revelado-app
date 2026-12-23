import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { serviceChanges, serviceDocuments, servicesError, servicesOf } from './service.ts';

const photo = (id: string) => ({ _type: 'reference' as const, _ref: id });
const portrait = { key: 'main', enabled: true, title: 'Retrato', description: 'Sesiones.', photoId: 'photo-a' };
const wedding = { key: 'w1', enabled: true, title: ' Boda ', description: 'Todo el día.', photoId: 'photo-b' };

describe('the services of a category', () => {
  test('are read from the list, or from the only one it had before', () => {
    const { key: _key, photoId: _photoId, ...fields } = portrait;

    assert.deepEqual(servicesOf({ service: { ...fields, photo: photo('photo-a') } }), [portrait]);
    assert.deepEqual(servicesOf({ service: null, services: null }), []);
    assert.deepEqual(servicesOf({ service: { ...fields }, services: [] }), []);
  });

  test('are stored trimmed and read back the same', () => {
    const stored = serviceDocuments([portrait, wedding]);

    assert.deepEqual(stored[1], {
      _key: 'w1',
      _type: 'service',
      enabled: true,
      title: 'Boda',
      description: 'Todo el día.',
      photo: photo('photo-b'),
    });
    assert.deepEqual(servicesOf({ services: stored }), [portrait, { ...wedding, title: 'Boda' }]);
  });

  test('need their own title, and a description and a photo to be on the site', () => {
    assert.equal(servicesError([portrait, wedding]), null);
    assert.equal(servicesError([portrait, { ...wedding, title: '' }]), 'Escribe el título del servicio.');
    assert.equal(
      servicesError([{ ...wedding, description: '', photoId: null }]),
      '«Boda»: para mostrarlo en el portafolio falta una descripción y una foto.',
    );
    assert.equal(servicesError([{ ...wedding, enabled: false, description: '', photoId: null }]), null);
    assert.match(servicesError([wedding, { ...portrait, title: 'boda' }]) ?? '', /ya hay otro servicio/);
    assert.match(servicesError([{ ...wedding, enabled: false }], ['Boda']) ?? '', /ya hay otro servicio/);
    assert.throws(() => serviceDocuments([{ ...wedding, title: 'x'.repeat(61) }]), /hasta 60 letras/);
  });

  test('the publish review shows what changed in each one', () => {
    const file = (id: string) => `${id}.jpg`;

    assert.deepEqual(serviceChanges([portrait], [{ ...wedding, title: 'Boda' }, portrait], file), [
      { label: 'Servicio Boda', before: null, after: 'Nuevo' },
    ]);
    assert.deepEqual(serviceChanges([portrait, wedding], [wedding, { ...portrait, photoId: 'photo-b' }], file), [
      { label: 'Servicio Retrato · Foto', before: 'photo-a.jpg', after: 'photo-b.jpg' },
      { label: 'Servicios', before: null, after: 'Otro orden' },
    ]);
    assert.deepEqual(serviceChanges([portrait], [], file), [
      { label: 'Servicio Retrato', before: null, after: 'Eliminado' },
    ]);
  });
});

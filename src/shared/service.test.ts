import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { NO_SERVICE, serviceChanges, serviceDocument, serviceError } from './service.ts';

const service = { enabled: true, title: ' Producto ', description: 'Fotos para tienda.', photoId: 'photo-a' };
const stored = {
  enabled: true,
  title: 'Producto',
  description: 'Fotos para tienda.',
  photo: { _type: 'reference', _ref: 'photo-a' },
};

describe('a category as a service', () => {
  test('needs its title, description and photo only when it is on', () => {
    assert.equal(serviceError(service), null);
    assert.equal(serviceError(NO_SERVICE), null);
    assert.equal(
      serviceError({ ...NO_SERVICE, enabled: true }),
      'Para ofrecerla como servicio falta un título, una descripción y una foto.',
    );
    assert.equal(serviceError({ ...service, photoId: null }), 'Para ofrecerla como servicio falta una foto.');
  });

  test('is stored trimmed, keeps its texts when it is off, and is nothing when empty', () => {
    assert.deepEqual(serviceDocument(service), stored);
    assert.deepEqual(serviceDocument({ ...service, enabled: false }), { ...stored, enabled: false });
    assert.equal(serviceDocument(NO_SERVICE), null);
    assert.throws(() => serviceDocument({ ...service, title: ' ' }), /falta un título/);
  });

  test('the publish review shows what changed', () => {
    const file = (id: string) => `${id}.jpg`;

    assert.deepEqual(serviceChanges(undefined, stored, file), [
      { label: 'Servicio', before: 'No', after: 'Sí' },
      { label: 'Servicio · Título', before: '—', after: 'Producto' },
      { label: 'Servicio · Descripción', before: '—', after: 'Fotos para tienda.' },
      { label: 'Servicio · Foto', before: '—', after: 'photo-a.jpg' },
    ]);
    assert.deepEqual(serviceChanges(stored, { ...stored, enabled: false }, file), [
      { label: 'Servicio', before: 'Sí', after: 'No' },
    ]);
  });
});

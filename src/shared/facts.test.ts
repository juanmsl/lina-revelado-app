import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { factChanges, factDocuments, factsError } from './facts.ts';

const type = { label: 'Tipo', value: 'Producto' };
const place = { label: 'Lugar', value: 'Bogotá' };

describe('project facts', () => {
  test('need a label and a value, not repeated and not "Fotos"', () => {
    assert.equal(factsError([]), null);
    assert.equal(factsError([type, place]), null);
    assert.match(factsError([{ label: 'Tipo', value: ' ' }]) ?? '', /etiqueta y el valor/);
    assert.match(factsError([{ label: '', value: 'x' }]) ?? '', /etiqueta y el valor/);
    assert.match(factsError([{ label: ' fotos ', value: '5' }]) ?? '', /se cuenta sola/);
    assert.match(factsError([type, { label: 'tipo ', value: 'x' }]) ?? '', /«tipo» está repetida/);
  });

  test('are stored trimmed, with the keys of the first import', () => {
    assert.deepEqual(factDocuments([{ label: ' Tipo ', value: 'Producto ' }, place]), [
      { _key: 'fact0', _type: 'fact', label: 'Tipo', value: 'Producto' },
      { _key: 'fact1', _type: 'fact', label: 'Lugar', value: 'Bogotá' },
    ]);
    assert.throws(() => factDocuments([{ label: 'Fotos', value: '5' }]), /se cuenta sola/);
  });

  test('the publish review shows what changed', () => {
    assert.deepEqual(factChanges([type], [{ ...type, value: 'Bodegón' }, place]), [
      { label: 'Ficha · Tipo', before: 'Producto', after: 'Bodegón' },
      { label: 'Ficha · Lugar', before: '—', after: 'Bogotá' },
    ]);
    assert.deepEqual(factChanges([type, place], [place]), [{ label: 'Ficha · Tipo', before: 'Producto', after: '—' }]);
    assert.deepEqual(factChanges([type, place], [place, type]), [
      { label: 'Ficha', before: null, after: 'Datos en otro orden' },
    ]);
  });
});

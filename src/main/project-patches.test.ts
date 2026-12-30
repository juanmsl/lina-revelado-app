import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { deletionMutations, patchWithout, type Referrer } from './project-patches.ts';

const project = (extra: Partial<Referrer> = {}): Referrer => ({
  _id: 'project-a',
  _type: 'project',
  _rev: 'r1',
  title: 'Amazonas',
  cover: 'a',
  gallery: [
    { _key: 'g1', refs: ['a', 'b'] },
    { _key: 'g2', refs: ['c'] },
    { _key: 'g3', refs: ['d', 'e'] },
  ],
  preview: [{ _key: 'p1', refs: ['a', 'c'] }],
  ...extra,
});

const unset = (ids: Array<string>, extra?: Partial<Referrer>, cover?: string) =>
  patchWithout(project(extra), ids, cover).patch.unset;

describe('taking photos out of a project', () => {
  test('a row that loses all its photos goes away whole', () => {
    assert.deepEqual(unset(['d', 'e']), ['gallery[_key=="g3"]']);
    assert.deepEqual(unset(['c']), ['gallery[_key=="g2"]', 'preview[_key=="p1"].photos[_ref=="c"]']);
  });

  test('a row that keeps a photo only loses the others', () => {
    assert.deepEqual(unset(['b', 'd']), [
      'gallery[_key=="g1"].photos[_ref=="b"]',
      'gallery[_key=="g3"].photos[_ref=="d"]',
    ]);
    assert.deepEqual(unset(['x', 'y'], { gallery: [{ _key: 'g', refs: ['x', 'y', 'z'] }] }), [
      'gallery[_key=="g"].photos[_ref=="x"]',
      'gallery[_key=="g"].photos[_ref=="y"]',
    ]);
  });

  test('a photo repeated in a row is taken out once', () => {
    assert.deepEqual(unset(['x'], { gallery: [{ _key: 'g', refs: ['x', 'x', 'z'] }] }), [
      'gallery[_key=="g"].photos[_ref=="x"]',
    ]);
  });

  test('the blue-to-color block loses its photo', () => {
    assert.deepEqual(unset(['d'], { blueToColor: 'd' }), ['gallery[_key=="g3"].photos[_ref=="d"]', 'blueToColor']);
  });

  test('the cover is replaced, only if the project keeps the new one', () => {
    const { patch } = patchWithout(project(), ['a', 'b'], 'c');

    assert.deepEqual(patch.set, { cover: { _type: 'reference', _ref: 'c' } });
    assert.equal(patch.ifRevisionID, 'r1');
    assert.throws(() => patchWithout(project(), ['a', 'b'], undefined), /nueva portada para Amazonas/);
    // Also being deleted, or from another project.
    assert.throws(() => patchWithout(project(), ['a', 'b'], 'b'), /nueva portada para Amazonas/);
    assert.throws(() => patchWithout(project(), ['a', 'b'], 'z'), /nueva portada para Amazonas/);
  });

  test('without the cover in the selection a new cover is ignored', () => {
    assert.equal(patchWithout(project(), ['b'], 'c').patch.set, undefined);
  });
});

describe('deleting several photos', () => {
  const other = project({
    _id: 'project-b',
    title: 'Interiores',
    cover: 'z',
    gallery: [{ _key: 'h', refs: ['z', 'b'] }],
  });

  test('is one patch per project and then the deletes', () => {
    const mutations = deletionMutations(['b', 'd'], [project(), { ...other, preview: null }], {});

    assert.deepEqual(mutations, [
      {
        patch: {
          id: 'project-a',
          ifRevisionID: 'r1',
          unset: ['gallery[_key=="g1"].photos[_ref=="b"]', 'gallery[_key=="g3"].photos[_ref=="d"]'],
        },
      },
      { patch: { id: 'project-b', ifRevisionID: 'r1', unset: ['gallery[_key=="h"].photos[_ref=="b"]'] } },
      { delete: { id: 'b' } },
      { delete: { id: 'd' } },
    ]);
  });

  test('refuses to leave a project without photos', () => {
    assert.throws(() => deletionMutations(['a', 'b', 'c', 'd', 'e'], [project()], { 'project-a': 'a' }), /sin fotos/);
  });

  test('refuses when another document uses one of them, and names it', () => {
    const page = { _id: 'home', _type: 'page', _rev: 'r' };

    assert.throws(() => deletionMutations(['b', 'd'], [project(), page], {}), /\(home\): no se eliminó ninguna/);
    assert.throws(() => deletionMutations(['b'], [page], {}), /\(home\): no se eliminó\./);
  });

  test('refuses the photo of a service on the site, and takes it out of one that is off', () => {
    const category = (enabled: boolean): Referrer => ({
      _id: 'category-a',
      _type: 'category',
      _rev: 'r2',
      label: 'Paisaje',
      services: [
        { _key: 's1', enabled, title: 'Viajes', photo: 'x' },
        { _key: 's2', enabled: true, title: 'Otro', photo: 'y' },
      ],
    });
    const old: Referrer = { _id: 'category-b', _type: 'category', _rev: 'r3', service: { enabled: false, photo: 'x' } };

    assert.throws(() => deletionMutations(['x'], [category(true)], {}), /servicio de Viajes \(Paisaje\)/);
    assert.deepEqual(deletionMutations(['x'], [old], {})[0], {
      patch: { id: 'category-b', ifRevisionID: 'r3', unset: ['service.photo'] },
    });
    assert.deepEqual(deletionMutations(['x'], [category(false)], {}), [
      { patch: { id: 'category-a', ifRevisionID: 'r2', unset: ['services[_key=="s1"].photo'] } },
      { delete: { id: 'x' } },
    ]);
  });

  test('photos in no project are only deleted', () => {
    assert.deepEqual(deletionMutations(['x'], [], {}), [{ delete: { id: 'x' } }]);
  });
});

describe('the portrait of the home page', () => {
  test('is never deleted, alone or in a selection', () => {
    assert.throws(() => deletionMutations(['photo-lina'], [], {}), /^Error: Es el retrato/);
    assert.throws(() => deletionMutations(['photo-a', 'photo-lina'], [], {}), /^Error: Una de ellas es el retrato/);
    assert.deepEqual(deletionMutations(['photo-a'], [], {}), [{ delete: { id: 'photo-a' } }]);
  });
});

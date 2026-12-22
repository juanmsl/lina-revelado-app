import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import {
  cameraChange,
  differentFields,
  shotErrors,
  shotFacts,
  shotPatch,
  takeShot,
  toFields,
  type ShotFields,
} from './shot.ts';

import type { ShotData } from './api';

const shot: ShotData = {
  camera: { iso: 400, exposure: '1/1600', aperture: 5, focalLength: 50 },
  latitude: { degrees: 4, minutes: 14, hemisphere: 'S' },
  longitude: { degrees: 69, minutes: 58, hemisphere: 'O' },
  altitude: '80m',
};

const edit = (changes: Partial<ShotFields>, from: ShotData = shot) => ({ ...toFields(from), ...changes });
const errors = (changes: Partial<ShotFields>, from: ShotData = shot) => shotErrors(edit(changes, from), toFields(from));
const patch = (changes: Partial<ShotFields>, from: ShotData = shot) => shotPatch(edit(changes, from), from);

describe('fields', () => {
  test('show the stored values without units and with a decimal comma', () => {
    const fields = toFields({ camera: { exposure: '2.5', aperture: 5.6 }, altitude: '-12.5m' });

    assert.equal(fields.exposure, '2,5');
    assert.equal(fields.aperture, '5,6');
    assert.equal(fields.altitude, '-12,5');
    assert.equal(fields.iso, '');
  });

  test('without a position start as N and O, which is not a position', () => {
    assert.equal(toFields({}).latHemisphere, 'N');
    assert.equal(toFields({}).lngHemisphere, 'O');
    assert.deepEqual(patch({ latHemisphere: 'S' }, {}), {});
    assert.deepEqual(errors({ latHemisphere: 'S' }, {}), {});
  });

  test('the same value written another way is not a change', () => {
    const from: ShotData = { camera: { aperture: 5.6, exposure: '1/250' }, altitude: '80m' };

    assert.deepEqual(
      differentFields(edit({ aperture: ' 5.6 ', exposure: '1 / 250', altitude: '80 m' }, from), toFields(from)),
      [],
    );
  });
});

describe('exposure', () => {
  test('fractions and seconds are stored as the site reads them', () => {
    for (const [text, stored] of [
      ['1/250', '1/250'],
      ['1 / 8', '1/8'],
      ['2,5', '2.5'],
      ['2.5', '2.5'],
      ['30', '30'],
    ]) {
      assert.deepEqual(errors({ exposure: text }), {});
      assert.equal(patch({ exposure: text }).camera?.exposure, stored);
    }
  });

  test('anything else is refused', () => {
    for (const text of ['1/', '/250', '1/0', '0', '0/5', '-1', 'abc', '1/2,5', '1.600']) {
      assert.deepEqual(errors({ exposure: text }), { exposure: 'Usa 1/250 o 2,5' }, text);
    }
  });
});

describe('camera', () => {
  test('numbers are stored as numbers, with a decimal comma or point', () => {
    assert.deepEqual(patch({ iso: '200', aperture: '5,6' }), {
      camera: { iso: 200, exposure: '1/1600', aperture: 5.6, focalLength: 50 },
    });
    assert.equal(patch({ aperture: '1.8' }).camera?.aperture, 1.8);
  });

  test('ISO and focal length are whole numbers above zero', () => {
    for (const text of ['0', '1,5', '1.600', '-100', 'x']) {
      assert.ok(errors({ iso: text }).iso, text);
      assert.ok(errors({ focalLength: text }).focalLength, text);
    }

    assert.ok(errors({ aperture: '0' }).aperture);
    assert.ok(errors({ aperture: 'f/5' }).aperture);
  });

  test('an empty field removes that value, and the camera when nothing is left', () => {
    assert.deepEqual(patch({ iso: '' }).camera, { exposure: '1/1600', aperture: 5, focalLength: 50 });
    assert.ok(!('iso' in (patch({ iso: ' ' }).camera ?? {})));
    assert.deepEqual(patch({ iso: '', exposure: '', aperture: '', focalLength: '' }), { camera: null });
  });
});

describe('position', () => {
  test('sends only the coordinate that changed', () => {
    assert.deepEqual(patch({ latMinutes: '05' }), { latitude: { degrees: 4, minutes: 5, hemisphere: 'S' } });
    assert.deepEqual(patch({ lngHemisphere: 'E' }), { longitude: { degrees: 69, minutes: 58, hemisphere: 'E' } });
  });

  test('zero is a value', () => {
    assert.deepEqual(errors({ latDegrees: '0', latMinutes: '0' }), {});
    assert.deepEqual(patch({ latDegrees: '0', latMinutes: '0' }).latitude, { degrees: 0, minutes: 0, hemisphere: 'S' });
  });

  test('stays in range', () => {
    assert.deepEqual(errors({ latDegrees: '90', latMinutes: '0' }), {});
    assert.deepEqual(errors({ latDegrees: '91' }), { latDegrees: 'De 0 a 90' });
    assert.deepEqual(errors({ latDegrees: '90', latMinutes: '1' }), { latMinutes: '0 si son 90°' });
    assert.deepEqual(errors({ lngDegrees: '180', lngMinutes: '0' }), {});
    assert.deepEqual(errors({ lngDegrees: '181' }), { lngDegrees: 'De 0 a 180' });
    assert.deepEqual(errors({ lngMinutes: '60' }), { lngMinutes: 'De 0 a 59' });
    assert.deepEqual(errors({ latDegrees: '4,5' }), { latDegrees: 'De 0 a 90' });
    assert.deepEqual(errors({ latDegrees: '-4' }), { latDegrees: 'De 0 a 90' });
  });

  test('latitude and longitude go together, both or neither', () => {
    assert.deepEqual(errors({ lngDegrees: '', lngMinutes: '' }), { lngDegrees: 'Falta la longitud' });
    assert.deepEqual(errors({ latDegrees: '', latMinutes: '' }), { latDegrees: 'Falta la latitud' });
    assert.deepEqual(errors({ latMinutes: '' }), { latMinutes: 'De 0 a 59' });

    const none = { latDegrees: '', latMinutes: '', lngDegrees: '', lngMinutes: '' };

    assert.deepEqual(errors(none), {});
    assert.deepEqual(patch(none), { latitude: null, longitude: null });
  });
});

describe('altitude', () => {
  test('is stored with its unit, also below the sea', () => {
    for (const [text, stored] of [
      ['95', '95m'],
      ['95 m', '95m'],
      ['-12', '-12m'],
      ['−12', '-12m'],
      ['12,5', '12.5m'],
      ['0', '0m'],
    ]) {
      assert.deepEqual(errors({ altitude: text }), {}, text);
      assert.deepEqual(patch({ altitude: text }), { altitude: stored });
    }

    assert.deepEqual(patch({ altitude: '' }), { altitude: null });
  });

  test('refuses other texts, thousands separators included', () => {
    for (const text of ['2.600', 'alta', '80 km', '--5']) assert.ok(errors({ altitude: text }).altitude, text);
  });

  test('an old free text does not block saving the rest, nor changes', () => {
    const from: ShotData = { ...shot, altitude: '80 msnm' };

    assert.deepEqual(errors({ iso: '200' }, from), {});
    assert.deepEqual(Object.keys(patch({ iso: '200' }, from)), ['camera']);
  });
});

describe('a replaced file', () => {
  test('gives the photo its own shot data, also as the original', () => {
    assert.deepEqual(takeShot({ camera: { iso: 100 } }), {
      set: { camera: { iso: 100 }, shotOriginal: { camera: { iso: 100 } } },
      unset: ['latitude', 'longitude', 'altitude'],
    });
  });

  test('without EXIF leaves the photo as it was', () => {
    assert.deepEqual(takeShot({}), { set: {}, unset: [] });
  });
});

describe('facts', () => {
  test('show the site values, with the original of the edited ones', () => {
    const edited: ShotData = { ...shot, camera: { ...shot.camera, iso: 200, aperture: 5.6 }, altitude: undefined };

    assert.deepEqual(shotFacts(edited, shot), [
      { label: 'ISO', value: '200', original: '400' },
      { label: 'Exposición', value: '1/1600 s' },
      { label: 'Apertura', value: 'f/5,6', original: 'f/5' },
      { label: 'Distancia focal', value: '50 mm' },
      { label: 'Posición', value: '4° 14′ S · 69° 58′ O' },
      { label: 'Altitud', value: null, original: '80m' },
    ]);
    assert.deepEqual(shotFacts({}), []);
  });

  test('06 shows only the camera settings that changed', () => {
    assert.deepEqual(cameraChange({ iso: 400, aperture: 5 }, { iso: 200, aperture: 5 }), {
      before: 'ISO 400',
      after: 'ISO 200',
    });
    assert.deepEqual(cameraChange({ iso: 400, aperture: 5 }, { iso: 200 }), {
      before: 'ISO 400 · f/5',
      after: 'ISO 200 · sin apertura',
    });
    assert.deepEqual(cameraChange(undefined, { iso: 200 }), { before: null, after: 'ISO 200' });
  });
});

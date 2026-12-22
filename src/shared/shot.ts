import type { Camera, Coordinate, ShotData, ShotPatch } from './api';

/**
 * "Datos de toma": how the shot data is shown, and the form of 02 that edits it. The form works with texts; this
 * file turns them into the shapes linanieto.com reads (exposure "1/250" or "2.5", altitude "80m", coordinates in
 * degrees and minutes) and back. Decimals are shown and written with a comma, and stored with a point.
 */

/** The form's fields. An empty text means the photo does not have that value. */
export type ShotFields = {
  iso: string;
  exposure: string;
  aperture: string;
  focalLength: string;
  latDegrees: string;
  latMinutes: string;
  latHemisphere: string;
  lngDegrees: string;
  lngMinutes: string;
  lngHemisphere: string;
  altitude: string;
};

export type ShotField = keyof ShotFields;

/** The six fields of the position: they are checked and saved together. */
export const POSITION_FIELDS = [
  'latDegrees',
  'latMinutes',
  'latHemisphere',
  'lngDegrees',
  'lngMinutes',
  'lngHemisphere',
] as const satisfies Array<ShotField>;

const ALTITUDE = /^([-−]?)\s*(\d+)(?:[.,](\d))?\s*m?$/i;

const comma = (value: number | string) => String(value).replace('.', ',');

/** "0400" → "400", "" when it is not a whole number. */
const whole = (text: string) => (/^\d+$/.test(text) ? String(Number(text)) : null);

const positiveWhole = (text: string) => {
  const value = whole(text);

  return value === '0' ? null : value;
};

/** "2,5" → "2.5". One or two decimals: "1.600" is one thousand six hundred in Colombia, so it is refused. */
const decimal = (text: string) => {
  if (!/^\d+([.,]\d{1,2})?$/.test(text)) return null;

  const value = Number(text.replace(',', '.'));

  return value > 0 ? String(value) : null;
};

/** "1/250" → "1/250", "2,5" → "2.5", as the site stores it (seconds, without the unit). */
const exposure = (text: string) => {
  const fraction = /^(\d+)\s*\/\s*(\d+)$/.exec(text);

  if (!fraction) return decimal(text);

  const [over, under] = [Number(fraction[1]), Number(fraction[2])];

  return over > 0 && under > 0 ? `${over}/${under}` : null;
};

/** "80", "80 m" or "−12,5" → "80", "80", "-12.5" (meters, without the unit). */
const meters = (text: string) => {
  const match = ALTITUDE.exec(text);

  if (!match) return null;

  const value = Number(`${match[2]}.${match[3] ?? 0}`);

  return String(match[1] && value ? -value : value);
};

const PARSERS = { iso: positiveWhole, exposure, aperture: decimal, focalLength: positiveWhole, altitude: meters };

type SingleField = keyof typeof PARSERS;

const SINGLE = Object.keys(PARSERS) as Array<SingleField>;

const MESSAGES: Record<SingleField, string> = {
  iso: 'Un número entero, como 400',
  exposure: 'Usa 1/250 o 2,5',
  aperture: 'Usa 5,6 u 8',
  focalLength: 'Un número entero, como 50',
  altitude: 'Metros sobre el mar, como 2600 o −12',
};

/** The photo's shot data as the form shows it. Without a position the hemispheres start as Colombia's: N and O. */
export const toFields = ({ camera, latitude, longitude, altitude }: ShotData): ShotFields => {
  const height = altitude === undefined ? '' : meters(altitude.trim());

  return {
    iso: camera?.iso === undefined ? '' : String(camera.iso),
    exposure: comma(camera?.exposure ?? ''),
    aperture: camera?.aperture === undefined ? '' : comma(camera.aperture),
    focalLength: camera?.focalLength === undefined ? '' : String(camera.focalLength),
    latDegrees: latitude ? String(latitude.degrees) : '',
    latMinutes: latitude ? String(latitude.minutes) : '',
    latHemisphere: latitude?.hemisphere ?? 'N',
    lngDegrees: longitude ? String(longitude.degrees) : '',
    lngMinutes: longitude ? String(longitude.minutes) : '',
    lngHemisphere: longitude?.hemisphere ?? 'O',
    // The inspector's altitude is free text: what is not meters stays as it was written.
    altitude: height === null ? (altitude ?? '') : comma(height),
  };
};

/** The fields written the same way ("5.6" and "5,6", "80m" and "80"), to compare them. */
const canonical = (fields: ShotFields): ShotFields => {
  const result = Object.fromEntries(
    Object.entries(fields).map(([name, value]) => {
      const text = value.trim();

      return [name, name in PARSERS ? (PARSERS[name as SingleField](text) ?? text) : (whole(text) ?? text)];
    }),
  ) as ShotFields;

  // A hemisphere alone is not a position.
  if (!result.latDegrees && !result.latMinutes) result.latHemisphere = '';

  if (!result.lngDegrees && !result.lngMinutes) result.lngHemisphere = '';

  return result;
};

/** Names of the fields with a different value in `a` and `b`, however they are written. */
export const differentFields = (a: ShotFields, b: ShotFields): Array<ShotField> => {
  const [left, right] = [canonical(a), canonical(b)];

  return (Object.keys(left) as Array<ShotField>).filter(name => left[name] !== right[name]);
};

type Errors = Partial<Record<ShotField, string>>;

const AXES = [
  { degrees: 'latDegrees', minutes: 'latMinutes', max: 90, missing: 'Falta la latitud' },
  { degrees: 'lngDegrees', minutes: 'lngMinutes', max: 180, missing: 'Falta la longitud' },
] as const;

const positionErrors = (fields: ShotFields): Errors => {
  const errors: Errors = {};
  const filled = AXES.map(axis => Boolean(fields[axis.degrees] || fields[axis.minutes]));

  if (!filled.includes(true)) return errors;

  AXES.forEach(({ degrees, minutes, max, missing }, i) => {
    if (!filled[i]) {
      errors[degrees] = missing;

      return;
    }

    const d = whole(fields[degrees]);
    const m = whole(fields[minutes]);

    if (d === null || Number(d) > max) errors[degrees] = `De 0 a ${max}`;

    if (m === null || Number(m) > 59) errors[minutes] = 'De 0 a 59';
    else if (Number(d) === max && Number(m) > 0) errors[minutes] = `0 si son ${max}°`;
  });

  return errors;
};

/**
 * What is wrong with each field, in Spanish. Empty fields are fine (they remove the value), and so are the ones
 * still as they were in `initial`: an old value in another format must not block saving the rest.
 */
export const shotErrors = (fields: ShotFields, initial: ShotFields): Errors => {
  const changed = differentFields(fields, initial);
  const text = Object.fromEntries(Object.entries(fields).map(([name, value]) => [name, value.trim()])) as ShotFields;
  const errors: Errors = {};

  for (const name of SINGLE) {
    if (changed.includes(name) && text[name] && PARSERS[name](text[name]) === null) errors[name] = MESSAGES[name];
  }

  return POSITION_FIELDS.some(name => changed.includes(name)) ? { ...errors, ...positionErrors(text) } : errors;
};

/**
 * What to save: only the values that changed from `current`, `null` for the ones left empty. Call it with fields
 * that have no errors. The camera settings are one object in Sanity, so any of them sends the whole camera.
 */
export const shotPatch = (fields: ShotFields, current: ShotData): ShotPatch => {
  const changed = differentFields(fields, toFields(current));
  const text = canonical(fields);
  const patch: ShotPatch = {};

  if (['iso', 'exposure', 'aperture', 'focalLength'].some(name => changed.includes(name as ShotField))) {
    const camera: Camera = { ...current.camera };

    if (changed.includes('iso')) camera.iso = text.iso ? Number(text.iso) : undefined;

    if (changed.includes('exposure')) camera.exposure = text.exposure || undefined;

    if (changed.includes('aperture')) camera.aperture = text.aperture ? Number(text.aperture) : undefined;

    if (changed.includes('focalLength')) camera.focalLength = text.focalLength ? Number(text.focalLength) : undefined;

    const kept = Object.entries(camera).filter(([, value]) => value !== undefined);

    patch.camera = kept.length ? (Object.fromEntries(kept) as Camera) : null;
  }

  const axis = (degrees: string, minutes: string, hemisphere: string): Coordinate | null =>
    degrees ? { degrees: Number(degrees), minutes: Number(minutes), hemisphere } : null;

  if (changed.some(name => name.startsWith('lat')))
    patch.latitude = axis(text.latDegrees, text.latMinutes, text.latHemisphere);

  if (changed.some(name => name.startsWith('lng')))
    patch.longitude = axis(text.lngDegrees, text.lngMinutes, text.lngHemisphere);

  if (changed.includes('altitude')) patch.altitude = text.altitude ? `${text.altitude}m` : null;

  return patch;
};

/**
 * What a replaced file changes in the photo: its shot data becomes both the current and the original one, and what it
 * does not bring is removed. A file without any (an export without EXIF) changes nothing.
 */
export const takeShot = (shot: ShotData): { set: ShotData & { shotOriginal?: ShotData }; unset: Array<string> } =>
  Object.keys(shot).length
    ? {
        set: { ...shot, shotOriginal: shot },
        unset: ['camera', 'latitude', 'longitude', 'altitude'].filter(name => !(name in shot)),
      }
    : { set: {}, unset: [] };

const place = (c: Coordinate) => `${c.degrees}° ${String(c.minutes).padStart(2, '0')}′ ${c.hemisphere}`;

/** "4° 14′ S · 69° 58′ O", or null without both coordinates. */
export const positionText = ({ latitude, longitude }: ShotData) =>
  latitude && longitude ? `${place(latitude)} · ${place(longitude)}` : null;

const cameraFacts = (camera?: Camera): Array<[string, string | null]> => [
  ['ISO', camera?.iso !== undefined ? String(camera.iso) : null],
  ['Exposición', camera?.exposure ? `${comma(camera.exposure)} s` : null],
  ['Apertura', camera?.aperture !== undefined ? `f/${comma(camera.aperture)}` : null],
  ['Distancia focal', camera?.focalLength !== undefined ? `${camera.focalLength} mm` : null],
];

const allFacts = (shot: ShotData): Array<[string, string | null]> => [
  ...cameraFacts(shot.camera),
  ['Posición', positionText(shot)],
  ['Altitud', shot.altitude ?? null],
];

/** One line of "Datos de toma". `original` is there only when it differs: null when the photo did not have it. */
export type ShotFact = { label: string; value: string | null; original?: string | null };

/** The facts of a shot that the site shows next to the photo; with `original`, also the ones that were edited. */
export const shotFacts = (shot: ShotData, original: ShotData = shot): Array<ShotFact> => {
  const before = allFacts(original);

  return allFacts(shot)
    .map(([label, value], i) => ({ label, value, ...(before[i][1] !== value && { original: before[i][1] }) }))
    .filter(fact => fact.value !== null || fact.original !== undefined);
};

/**
 * The camera settings that differ, for 06 · Publicar: "ISO 400 · f/5" → "ISO 200 · sin apertura". A side without
 * any of them is null.
 */
export const cameraChange = (before?: Camera, after?: Camera): { before: string | null; after: string | null } => {
  const now = cameraFacts(after);
  const different = cameraFacts(before)
    .map(([label, was], i) => ({ label, was, is: now[i][1] }))
    .filter(({ was, is }) => was !== is);
  const side = (pick: 'was' | 'is') =>
    different.some(fact => fact[pick] !== null)
      ? different
          .map(fact => {
            const value = fact[pick];

            if (value === null) return `sin ${fact.label === 'ISO' ? 'ISO' : fact.label.toLowerCase()}`;

            return fact.label === 'ISO' ? `ISO ${value}` : value;
          })
          .join(' · ')
      : null;

  return { before: side('was'), after: side('is') };
};

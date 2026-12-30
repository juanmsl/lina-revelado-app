import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { v2 as cloudinary } from 'cloudinary';

import { CloudinaryError, ask, errorText } from './cloudinary-error';
import { parseCloudinaryUrl, readPlain, readSecrets, updatePlain } from './settings';
import { watermarkGeometry, watermarkTileSvg } from './watermark';

import type { CheckResult, PhotoUrls, PlanUsage, VersionInfo, WatermarkSettings } from '../shared/api';

/**
 * Cloudinary. The app is the only thing that sets it up (the site's own setup
 * scripts were removed on 2026-12-09): originals in lina/photos/<name> as
 * `authenticated` assets, the watermark tile in lina/watermark and the seven
 * named transformations lina_*, the only versions that can be delivered
 * (Strict transformations).
 */
export const PHOTO_FOLDER = 'lina/photos';
export const WATERMARK_ID = 'lina/watermark';
export const TRANSFORMATIONS = [
  'lina_page',
  'lina_tiny',
  'lina_small',
  'lina_thumb',
  'lina_large',
  'lina_full',
  'lina_view',
] as const;

export type TransformationName = (typeof TRANSFORMATIONS)[number];

/** Longest side each version can reach (c_limit), or null for the uploaded resolution. */
export const VERSION_LIMIT: Record<TransformationName, number | null> = {
  lina_page: 1600,
  lina_tiny: 480,
  lina_small: 900,
  lina_thumb: 1600,
  lina_large: 2400,
  lina_full: null,
  lina_view: 2560,
};

export const VERSION_USE: Record<TransformationName, string> = {
  lina_page: 'Fotos sin marca (retrato de Lina)',
  lina_tiny: 'Carga borrosa inicial',
  lina_small: 'Cuadrículas en móvil',
  lina_thumb: 'Galerías y portadas',
  lina_large: 'Cajas grandes, retina',
  lina_full: 'Resolución del archivo',
  lina_view: 'Vista ampliada /foto/:n',
};

/** The definition of every named transformation for a watermark (the first ones came from the site's former setup script). */
export const transformationsFor = (watermark: WatermarkSettings): Record<TransformationName, string> => {
  const { tile } = watermarkGeometry(watermark);
  const tiled = `l_${WATERMARK_ID.replace(/\//g, ':')}/c_scale,w_${tile.width}/o_${watermark.opacity}/fl_layer_apply,fl_tiled`;

  return {
    lina_page: 'c_limit,w_1600,h_1600/q_auto:good/f_auto',
    lina_tiny: `c_limit,w_480,h_480/${tiled}/q_auto:eco/f_auto`,
    lina_small: `c_limit,w_900,h_900/${tiled}/q_auto:good/f_auto`,
    lina_thumb: `c_limit,w_1600,h_1600/${tiled}/q_auto:good/f_auto`,
    lina_large: `c_limit,w_2400,h_2400/${tiled}/q_auto:good/f_auto`,
    lina_full: `${tiled}/q_auto:good/f_auto`,
    lina_view: `c_limit,w_2560,h_2560/${tiled}/q_auto:good/f_auto`,
  };
};

/** The versions a photo needs: the watermarked ladder and the enlarged view, or only lina_page. */
export const versionsFor = (watermark: boolean): Array<TransformationName> =>
  TRANSFORMATIONS.filter(name => (watermark ? name !== 'lina_page' : name === 'lina_page'));

const eagerFor = (watermark: boolean) => versionsFor(watermark).map(transformation => ({ transformation }));

export const photoPublicId = (file: string) => `${PHOTO_FOLDER}/${file.replace(/\.[^.]+$/, '')}`;

/** Configures the SDK with the saved CLOUDINARY_URL, or returns false when there is none. */
export const configure = async () => {
  const { cloudinaryUrl } = await readSecrets();

  if (!cloudinaryUrl) return false;

  const { cloudName, apiKey, apiSecret } = parseCloudinaryUrl(cloudinaryUrl);

  cloudinary.config({ cloud_name: cloudName, api_key: apiKey, api_secret: apiSecret, secure: true });

  return true;
};

const requireConfigured = async () => {
  if (!(await configure())) throw new Error('Falta la CLOUDINARY_URL (Configuración).');
};

/** Signed delivery URL of a photo in one named transformation. Only valid after `configure`. */
export const signedUrl = (file: string, transformation: TransformationName) =>
  cloudinary.url(photoPublicId(file), {
    type: 'authenticated',
    sign_url: true,
    secure: true,
    transformation: [{ transformation }],
  });

/**
 * Every size the site asks for, as the site's build plugin signs them: a photo
 * without watermark only exists as lina_page, and a watermarked one never gets
 * an unwatermarked URL (its `page` points to lina_thumb).
 */
export const siteUrls = (file: string, watermark: boolean): PhotoUrls => {
  if (!watermark) {
    const page = signedUrl(file, 'lina_page');

    return { page, tiny: page, small: page, thumb: page, large: page, full: page, view: page };
  }

  const thumb = signedUrl(file, 'lina_thumb');

  return {
    page: thumb,
    tiny: signedUrl(file, 'lina_tiny'),
    small: signedUrl(file, 'lina_small'),
    thumb,
    large: signedUrl(file, 'lina_large'),
    full: signedUrl(file, 'lina_full'),
    view: signedUrl(file, 'lina_view'),
  };
};

/** Public IDs of every original in lina/photos (authenticated images). */
export const uploadedPhotoIds = async () => {
  const ids = new Set<string>();
  let cursor: string | undefined;

  do {
    const page = await ask(
      cloudinary.api.resources({
        type: 'authenticated',
        resource_type: 'image',
        prefix: `${PHOTO_FOLDER}/`,
        max_results: 500,
        ...(cursor ? { next_cursor: cursor } : {}),
      }),
    );

    for (const resource of page.resources) ids.add(resource.public_id);

    cursor = page.next_cursor;
  } while (cursor);

  return ids;
};

/**
 * Uploads (or replaces) a photo as an authenticated asset and generates its
 * versions right away, so no visitor waits for Cloudinary to create one.
 * Replacing purges the cached versions (invalidate).
 */
export const uploadPhoto = async (path: string, file: string, watermark: boolean) => {
  await requireConfigured();

  try {
    const result = await ask(
      cloudinary.uploader.upload(path, {
        public_id: photoPublicId(file),
        asset_folder: PHOTO_FOLDER,
        type: 'authenticated',
        overwrite: true,
        invalidate: true,
        eager: eagerFor(watermark),
      }),
    );

    return { width: result.width as number, height: result.height as number, bytes: result.bytes as number };
  } catch (error) {
    throw new Error(`Cloudinary no recibió ${file}: ${errorText(error)}`);
  }
};

/**
 * Deletes a photo's original and every version generated from it, and purges
 * them from the CDN. A file that is already gone counts as deleted.
 */
export const deletePhotoFiles = async (file: string) => {
  await requireConfigured();

  const publicId = photoPublicId(file);
  const result = await ask(
    cloudinary.api.delete_resources([publicId], {
      type: 'authenticated',
      resource_type: 'image',
      invalidate: true,
    }),
  );
  const outcome = (result.deleted as Record<string, string> | undefined)?.[publicId];

  if (outcome !== 'deleted' && outcome !== 'not_found')
    throw new Error(`Cloudinary respondió «${outcome ?? 'sin respuesta'}».`);
};

/**
 * Deletes the versions of a photo (not the original) and generates the ones it
 * needs again: after changing its watermark setting or the watermark itself.
 */
export const regeneratePhoto = async (file: string, watermark: boolean) => {
  await requireConfigured();

  const publicId = photoPublicId(file);

  await ask(
    cloudinary.api.delete_resources([publicId], { type: 'authenticated', keep_original: true, invalidate: true }),
  );
  await ask(
    cloudinary.uploader.explicit(publicId, { type: 'authenticated', eager: eagerFor(watermark), invalidate: true }),
  );
};

/** Every named version of a photo: whether it exists in Cloudinary, its expected size, weight and a signed URL. */
export const photoVersions = async (file: string, watermark: boolean, width: number, height: number) => {
  await requireConfigured();

  const resource = await ask(cloudinary.api.resource(photoPublicId(file), { type: 'authenticated' }));
  const derived = new Map<string, { bytes: number; format: string }>(
    (resource.derived ?? []).map((d: { transformation: string; bytes: number; format: string }) => [
      d.transformation.replace(/^t_/, ''),
      { bytes: d.bytes, format: d.format },
    ]),
  );
  const needed = new Set(versionsFor(watermark));
  const longest = Math.max(resource.width, resource.height);

  const versions: Array<VersionInfo> = TRANSFORMATIONS.map(name => {
    const limit = VERSION_LIMIT[name];
    const ratio = limit ? Math.min(1, limit / longest) : 1;
    const found = derived.get(name);

    return {
      name,
      use: VERSION_USE[name],
      limit: limit ? `${limit} px` : 'original',
      watermark: name !== 'lina_page',
      size: `${Math.round(resource.width * ratio)} × ${Math.round(resource.height * ratio)}`,
      bytes: found?.bytes ?? null,
      needed: needed.has(name),
      generated: Boolean(found),
      url: needed.has(name) ? signedUrl(file, name) : null,
    };
  });

  return {
    original: {
      publicId: resource.public_id as string,
      size: `${resource.width} × ${resource.height}`,
      bytes: resource.bytes as number,
      uploadedAt: resource.created_at as string,
      matchesSanity: resource.width === width && resource.height === height,
    },
    versions,
  };
};

/**
 * Applies new watermark settings: builds and uploads the tile (lina/watermark),
 * and updates the named transformations with its size and opacity. The
 * versions already generated keep the old watermark until they are
 * regenerated (`regeneratePhoto`), which the app does right after.
 */
export const applyWatermark = async (settings: WatermarkSettings, onStep: (message: string) => void) => {
  await requireConfigured();

  const dir = await mkdtemp(join(tmpdir(), 'revelado-'));
  const tilePath = join(dir, 'watermark.svg');

  try {
    onStep('Construyendo la marca de agua');
    await writeFile(tilePath, watermarkTileSvg(settings));
    onStep('Subiendo lina/watermark');
    await ask(
      cloudinary.uploader.upload(tilePath, {
        public_id: WATERMARK_ID,
        asset_folder: 'lina',
        type: 'upload',
        overwrite: true,
        invalidate: true,
      }),
    );

    onStep('Actualizando las transformaciones');

    for (const [name, definition] of Object.entries(transformationsFor(settings))) {
      try {
        await ask(cloudinary.api.create_transformation(name, definition, { allowed_for_strict: true }));
      } catch (error) {
        if (!(error instanceof CloudinaryError) || error.status !== 409) throw error;

        await ask(cloudinary.api.update_transformation(name, { unsafe_update: definition, allowed_for_strict: true }));
      }
    }

    await updatePlain({ watermark: settings });
  } catch (error) {
    throw new Error(`No se pudo aplicar la marca de agua: ${errorText(error)}`);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
};

/** Credits used this cycle and how many files the account holds (Admin API, costs no credits). */
export const planUsage = async (): Promise<PlanUsage | null> => {
  if (!(await configure())) return null;

  const usage = await ask(cloudinary.api.usage());
  const credits = usage.credits as { usage?: number; limit?: number } | undefined;

  return {
    credits: credits?.limit ? { used: credits.usage ?? 0, limit: credits.limit } : null,
    resources: Number(usage.resources ?? 0),
    derived: Number(usage.derived_resources ?? 0),
  };
};

/** The checks shown in Configuración → Cuenta de Cloudinary. */
export const checkCloudinary = async (): Promise<CheckResult> => {
  if (!(await configure())) {
    return { ok: false, checks: [{ label: 'CLOUDINARY_URL', ok: false, detail: 'No hay una URL guardada' }] };
  }

  const checks: CheckResult['checks'] = [];
  const started = Date.now();

  try {
    await ask(cloudinary.api.ping());
    checks.push({ label: 'Admin API', ok: true, detail: `${Date.now() - started} ms` });
  } catch (error) {
    checks.push({ label: 'Admin API', ok: false, detail: errorText(error) });

    return { ok: false, checks };
  }

  const { watermark: applied } = await readPlain();
  const [named, watermark, photos, usage] = await Promise.allSettled([
    ask(cloudinary.api.transformations({ named: true, max_results: 500 })),
    ask(cloudinary.api.resource(WATERMARK_ID, { type: 'upload' })),
    uploadedPhotoIds(),
    ask(cloudinary.api.usage()),
  ]);

  if (named.status === 'fulfilled') {
    const names = new Set(named.value.transformations.map((t: { name: string }) => t.name.replace(/^t_/, '')));
    const missing = TRANSFORMATIONS.filter(name => !names.has(name));

    checks.push({
      label: 'Transformaciones con nombre',
      ok: missing.length === 0,
      detail: missing.length
        ? `faltan ${missing.join(', ')}`
        : `${TRANSFORMATIONS.length} de ${TRANSFORMATIONS.length}`,
    });
  } else {
    checks.push({ label: 'Transformaciones con nombre', ok: false, detail: errorText(named.reason) });
  }

  checks.push({
    label: 'Marca de agua',
    ok: watermark.status === 'fulfilled',
    detail:
      watermark.status === 'fulfilled'
        ? `${WATERMARK_ID} · ${applied.width} px · ${applied.opacity} %`
        : (watermark.reason as CloudinaryError).status === 404
          ? 'no está subida: aplícala en Configuración'
          : errorText(watermark.reason),
  });

  checks.push({
    label: 'Fotos subidas',
    ok: photos.status === 'fulfilled',
    detail: photos.status === 'fulfilled' ? `${photos.value.size} en ${PHOTO_FOLDER}` : errorText(photos.reason),
  });

  if (usage.status === 'fulfilled') {
    const credits = usage.value.credits as { usage?: number; limit?: number } | undefined;

    checks.push({
      label: 'Uso del plan',
      ok: true,
      detail: credits?.limit ? `${credits.usage?.toFixed(1)} de ${credits.limit} créditos` : 'sin datos de créditos',
    });
  }

  return { ok: checks.every(c => c.ok), checks };
};

import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { createAvatar, getTraits, isValid, schema, type AvatarOptions, type Shape } from '@layoutsupply/avatars';

const LISTS = ['hair', 'hairColor', 'skinColor', 'clothingColor', 'backgroundColor', 'facialHair', 'accessories'] as const;
const PROBABILITIES = ['facialHairProbability', 'accessoriesProbability'] as const;

/** Output never changes for a URL, so browsers and the CDN can keep it for a year. */
const CACHE = 'public, max-age=31536000, immutable';

/** PNG rendering above 256 px goes over the 10 ms CPU limit of Cloudflare's free plan. */
export const MAX_PNG_SIZE = 256;
const MAX_SVG_SIZE = 1024;

export type PngRenderer = (svg: string, size: number) => Promise<Uint8Array>;

/** Cloudflare's rate limiting binding. Leave it unbound and every request is allowed. */
export interface RateLimiter {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}

export interface Env {
  RATE_LIMITER?: RateLimiter;
}

/** Matches the limit in wrangler.toml. */
export const RATE_LIMIT = { requests: 120, seconds: 10 };

class BadRequest extends Error {}

/** Seeds an app sends by mistake when the user ID is missing. Every user would get the same face. */
const MISSING_SEEDS = new Set(['', 'undefined', 'null']);
const NONE_PROBABILITY = { facialHair: 'facialHairProbability', accessories: 'accessoriesProbability' } as const;

/** Reads options from the query string. Lists may be comma-separated or repeated: hair=bun,long or hair=bun&hair=long. */
export function parseQuery(url: URL): AvatarOptions {
  const q = url.searchParams;
  const seed = q.get('seed');
  if (seed !== null && MISSING_SEEDS.has(seed.trim().toLowerCase())) {
    throw new BadRequest(
      `seed is ${seed.trim() ? `"${seed}"` : 'empty'}, so every user would get the same avatar. Pass something unique to each user, such as their user ID.`,
    );
  }
  const options: AvatarOptions = { seed: seed ?? '' };
  const none: Array<keyof typeof NONE_PROBABILITY> = [];

  for (const key of LISTS) {
    const values = q.getAll(key).flatMap((v) => v.split(',')).map((v) => v.trim()).filter(Boolean);
    if (!values.length) continue;
    if ((key === 'facialHair' || key === 'accessories') && values.includes('none')) {
      if (values.length > 1) throw new BadRequest(`${key}=none can't be combined with other ${key} values`);
      none.push(key);
      continue;
    }
    const bad = values.filter((v) => !isValid(key, v));
    if (bad.length) {
      const allowed = key.endsWith('Color') ? '6-digit hex colours' : schema[key].join(', ');
      throw new BadRequest(`Unknown ${key}: ${bad.join(', ')}. Allowed: ${allowed}`);
    }
    options[key] = values;
  }

  for (const key of PROBABILITIES) {
    const raw = q.get(key);
    if (raw === null) continue;
    const n = Number(raw);
    if (!Number.isFinite(n) || n < 0 || n > 100) throw new BadRequest(`${key} must be a number from 0 to 100`);
    options[key] = n;
  }

  // facialHair=none is the same as facialHairProbability=0.
  for (const key of none) options[NONE_PROBABILITY[key]] = 0;

  const shape = q.get('shape');
  if (shape !== null) {
    if (!(schema.shape as string[]).includes(shape)) throw new BadRequest(`Unknown shape: ${shape}. Allowed: ${schema.shape.join(', ')}`);
    options.shape = shape as Shape;
  }

  // A customised avatar lists its parts instead of a seed. A URL with neither is a mistake.
  if (seed === null && !LISTS.some((k) => q.has(k))) {
    throw new BadRequest('Add a seed, such as ?seed=alice. Use something unique to each user, such as their user ID.');
  }

  return options;
}

function parseSize(url: URL, fallback: number | undefined, max: number): number | undefined {
  const raw = url.searchParams.get('size');
  if (raw === null) return fallback;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 16 || n > max) throw new BadRequest(`size must be a whole number from 16 to ${max}`);
  return n;
}

export function createApp(renderPng?: PngRenderer) {
  const app = new Hono<{ Bindings: Env }>();

  app.use('*', cors({ origin: '*', allowMethods: ['GET', 'HEAD', 'OPTIONS'] }));

  // A safeguard against apps that call the API for every preview while a user edits.
  // Browsers cache each avatar for a year, so only new URLs count towards the limit.
  app.use('/v1/*', async (c, next) => {
    const limiter = c.env?.RATE_LIMITER;
    if (!limiter) return next();
    const key = c.req.header('cf-connecting-ip') ?? 'unknown';
    const { success } = await limiter.limit({ key });
    if (success) return next();
    return c.json(
      {
        error: `Too many requests: the limit is ${RATE_LIMIT.requests} new avatars every ${RATE_LIMIT.seconds} seconds from one address.`,
        tip: 'Draw previews in your app with createAvatar() or createAvatarEditor() from @layoutsupply/avatars, and only use the API URL for the avatar you save.',
      },
      429,
      { 'Retry-After': String(RATE_LIMIT.seconds), 'Cache-Control': 'no-store' },
    );
  });

  app.onError((err, c) => {
    if (err instanceof BadRequest) return c.json({ error: err.message }, 400);
    console.error(err);
    return c.json({ error: 'Something went wrong' }, 500);
  });

  app.get('/', (c) =>
    c.json({
      name: 'Layout Avatars',
      by: 'Layout Supply',
      endpoints: ['/v1/svg', '/v1/png', '/v1/json', '/v1/options'],
      example: '/v1/svg?seed=alice',
    }),
  );

  app.get('/v1/options', (c) =>
    c.json({
      ...schema,
      facialHairProbability: { min: 0, max: 100, default: 30 },
      accessoriesProbability: { min: 0, max: 100, default: 25 },
      none: 'facialHair=none and accessories=none turn them off',
      size: { min: 16, svg: { max: MAX_SVG_SIZE, default: null }, png: { max: MAX_PNG_SIZE, default: MAX_PNG_SIZE } },
    }, 200, { 'Cache-Control': 'public, max-age=3600' }),
  );

  app.get('/v1/json', (c) => {
    const url = new URL(c.req.url);
    return c.json(getTraits(parseQuery(url)), 200, { 'Cache-Control': CACHE });
  });

  app.get('/v1/svg', (c) => {
    const url = new URL(c.req.url);
    const svg = createAvatar({ ...parseQuery(url), size: parseSize(url, undefined, MAX_SVG_SIZE) });
    return c.body(svg, 200, { 'Content-Type': 'image/svg+xml; charset=utf-8', 'Cache-Control': CACHE });
  });

  app.get('/v1/png', async (c) => {
    if (!renderPng) return c.json({ error: 'PNG is not available on this server' }, 501);
    const url = new URL(c.req.url);
    const size = parseSize(url, MAX_PNG_SIZE, MAX_PNG_SIZE)!;
    const png = await renderPng(createAvatar(parseQuery(url)), size);
    return c.body(new Uint8Array(png), 200, { 'Content-Type': 'image/png', 'Cache-Control': CACHE });
  });

  app.notFound((c) => c.json({ error: 'Not found. Try /v1/svg?seed=alice' }, 404));

  return app;
}

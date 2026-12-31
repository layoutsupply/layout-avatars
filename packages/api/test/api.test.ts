import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { initWasm, Resvg } from '@resvg/resvg-wasm';
import { createAvatar } from '@layoutsupply/avatars';
import { beforeAll, describe, expect, it } from 'vitest';
import { createApp, type RateLimiter } from '../src/app.js';

const require = createRequire(import.meta.url);

const app = createApp(async (svg, size) =>
  new Resvg(svg, { fitTo: { mode: 'width', value: size } }).render().asPng(),
);
const get = (path: string) => app.request(`http://localhost${path}`);

beforeAll(async () => {
  await initWasm(await readFile(require.resolve('@resvg/resvg-wasm/index_bg.wasm')));
});

describe('GET /v1/svg', () => {
  it('returns the same SVG as the library', async () => {
    const res = await get('/v1/svg?seed=alice');
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('image/svg+xml');
    expect(res.headers.get('cache-control')).toContain('immutable');
    expect(res.headers.get('access-control-allow-origin')).toBe('*');
    expect(await res.text()).toBe(createAvatar({ seed: 'alice' }));
  });

  it('takes comma-separated and repeated lists', async () => {
    const a = await (await get('/v1/svg?seed=a&hair=curly,long')).text();
    const b = await (await get('/v1/svg?seed=a&hair=curly&hair=long')).text();
    expect(a).toBe(b);
    expect(a).toBe(createAvatar({ seed: 'a', hair: ['curly', 'long'] }));
  });

  it('sets the size', async () => {
    expect(await (await get('/v1/svg?seed=a&size=64')).text()).toContain('width="64" height="64"');
  });

  it.each([
    ['/v1/svg?hair=mohawk', 'Unknown hair: mohawk'],
    ['/v1/svg?skinColor=red', 'Unknown skinColor: red'],
    ['/v1/svg?shape=star', 'Unknown shape: star'],
    ['/v1/svg?facialHairProbability=150', 'facialHairProbability must be'],
    ['/v1/svg?size=5000', 'size must be a whole number from 16 to 1024'],
    ['/v1/png?size=512', 'size must be a whole number from 16 to 256'],
  ])('rejects %s', async (path, message) => {
    const res = await get(path);
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toContain(message);
  });
});

describe('GET /v1/png', () => {
  it('returns a PNG of the requested size', async () => {
    const res = await get('/v1/png?seed=alice&size=128');
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('image/png');
    const png = new Uint8Array(await res.arrayBuffer());
    expect([...png.slice(1, 4)].map((c) => String.fromCharCode(c)).join('')).toBe('PNG');
    const view = new DataView(png.buffer);
    expect(view.getUint32(16)).toBe(128); // width
    expect(view.getUint32(20)).toBe(128); // height
  });
});

describe('GET /v1/png defaults', () => {
  it('uses 256 px when no size is given', async () => {
    const png = new Uint8Array(await (await get('/v1/png?seed=alice')).arrayBuffer());
    expect(new DataView(png.buffer).getUint32(16)).toBe(256);
  });
});

describe('GET /v1/json and /v1/options', () => {
  it('returns the traits a seed picks', async () => {
    const t = (await (await get('/v1/json?seed=alice&hair=bald')).json()) as Record<string, unknown>;
    expect(t.hair).toBe('bald');
    expect(t).toHaveProperty('skinColor');
  });

  it('lists the options', async () => {
    const o = (await (await get('/v1/options')).json()) as Record<string, unknown[]>;
    expect(o.hair).toHaveLength(15);
    expect(o.shape).toEqual(['circle', 'rounded', 'square']);
  });

  it('returns JSON for unknown routes', async () => {
    expect((await get('/nope')).status).toBe(404);
  });
});

describe('URLs from avatarUrl', () => {
  it('return the customised avatar', async () => {
    const { avatarUrl, getTraits, traitsToOptions, createAvatar } = await import('@layoutsupply/avatars');
    const traits = { ...getTraits({ seed: 'alice' }), hair: 'curly', hairColor: 'F15E49', facialHair: null };
    const url = avatarUrl(traitsToOptions(traits), { baseUrl: 'http://localhost' });
    const res = await app.request(url);
    expect(res.status).toBe(200);
    expect(await res.text()).toBe(createAvatar(traitsToOptions(traits)));
  });
});

describe('rate limiting', () => {
  const limiter = (allow: boolean, seen: string[] = []): RateLimiter => ({
    limit: async ({ key }) => {
      seen.push(key);
      return { success: allow };
    },
  });
  const req = (path: string, env: object) =>
    app.request(`http://localhost${path}`, { headers: { 'cf-connecting-ip': '203.0.113.7' } }, env);

  it('allows requests under the limit, counted per address', async () => {
    const seen: string[] = [];
    const res = await req('/v1/svg?seed=a', { RATE_LIMITER: limiter(true, seen) });
    expect(res.status).toBe(200);
    expect(seen).toEqual(['203.0.113.7']);
  });

  it('returns 429 with a tip over the limit, and is never cached', async () => {
    const res = await req('/v1/svg?seed=a', { RATE_LIMITER: limiter(false) });
    expect(res.status).toBe(429);
    expect(res.headers.get('retry-after')).toBe('10');
    expect(res.headers.get('cache-control')).toBe('no-store');
    const body = (await res.json()) as { error: string; tip: string };
    expect(body.error).toContain('Too many requests');
    expect(body.tip).toContain('createAvatarEditor');
  });

  it('does not limit the index page', async () => {
    expect((await req('/', { RATE_LIMITER: limiter(false) })).status).toBe(200);
  });

  it('allows everything when no limiter is bound', async () => {
    expect((await req('/v1/svg?seed=a', {})).status).toBe(200);
  });
});

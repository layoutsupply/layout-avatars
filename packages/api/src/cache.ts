/** The parts of the Workers Cache API this uses. */
export interface EdgeCache {
  match(request: Request): Promise<Response | undefined>;
  put(request: Request, response: Response): Promise<void>;
}

type Handler<E> = (request: Request, env: E, ctx: ExecutionContext) => Response | Promise<Response>;

const CACHEABLE = /^\/v1\/(svg|png|json)$/;

/**
 * Keeps avatars in Cloudflare's edge cache, so a URL that was drawn before is served
 * without running the generator or the PNG renderer again. Cache hits also skip the
 * rate limiter. Only successful GET responses are kept; errors and 429s never are.
 */
export function withEdgeCache<E>(handler: Handler<E>, getCache: () => EdgeCache): Handler<E> {
  return async (request, env, ctx) => {
    const url = new URL(request.url);
    if (request.method !== 'GET' || !CACHEABLE.test(url.pathname)) return handler(request, env, ctx);

    const cache = getCache();
    const key = new Request(url.toString(), { method: 'GET' });
    const hit = await cache.match(key);
    if (hit) {
      const res = new Response(hit.body, hit);
      res.headers.set('X-Cache', 'HIT');
      return res;
    }

    const res = await handler(request, env, ctx);
    if (res.status !== 200) return res;
    ctx.waitUntil(cache.put(key, res.clone()));
    const out = new Response(res.body, res);
    out.headers.set('X-Cache', 'MISS');
    return out;
  };
}

type Handler<E> = (request: Request, env: E, ctx: ExecutionContext) => Response | Promise<Response>;

const AVATAR = /^\/v1\/(svg|png)$/;

/** What browsers send in Sec-Fetch-Dest when a page shows a URL directly: <img>, CSS images and frames. */
const EMBEDS = new Set(['image', 'iframe', 'frame', 'object', 'embed']);

/**
 * Refuses avatars used directly in a page, such as <img src="https://…/v1/svg?seed=alice">.
 * Every visitor's browser would request every avatar, so one busy app could use up the daily
 * requests for everyone. Apps fetch an avatar once and save it, or draw it with the library.
 *
 * Fetches from servers and scripts, and opening a URL in a tab, still work. Wrap this around
 * the edge cache, because a cache hit never reaches the app.
 */
export function blockEmbeds<E>(handler: Handler<E>): Handler<E> {
  return async (request, env, ctx) => {
    if (!AVATAR.test(new URL(request.url).pathname)) return handler(request, env, ctx);

    if (EMBEDS.has(request.headers.get('Sec-Fetch-Dest') ?? '')) {
      return Response.json(
        {
          error: "Avatar URLs can't be used directly in a page, such as in an <img> tag.",
          tip: 'Fetch the avatar once and save it in your app, or draw it with createAvatar() from @layoutsupply/avatars.',
          docs: 'https://github.com/layoutsupply/layout-avatars#use-the-api',
        },
        {
          status: 403,
          headers: { 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*', Vary: 'Sec-Fetch-Dest' },
        },
      );
    }

    // Stops a browser reusing a fetched avatar for an <img>, which would seem to work while developing.
    const res = await handler(request, env, ctx);
    const out = new Response(res.body, res);
    out.headers.append('Vary', 'Sec-Fetch-Dest');
    return out;
  };
}

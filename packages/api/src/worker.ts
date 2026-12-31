// Cloudflare Workers entry point.
import { initWasm, Resvg } from '@resvg/resvg-wasm';
// Wrangler bundles .wasm imports as a WebAssembly.Module.
import resvgWasm from '@resvg/resvg-wasm/index_bg.wasm';
import { createApp, type Env } from './app.js';
import { withEdgeCache } from './cache.js';
import { blockEmbeds } from './embeds.js';

let ready: Promise<void> | undefined;

const app = createApp(async (svg, size) => {
  ready ??= initWasm(resvgWasm);
  await ready;
  return new Resvg(svg, { fitTo: { mode: 'width', value: size } }).render().asPng();
});

export default {
  fetch: blockEmbeds(withEdgeCache<Env>((request, env, ctx) => app.fetch(request, env, ctx), () => caches.default)),
};

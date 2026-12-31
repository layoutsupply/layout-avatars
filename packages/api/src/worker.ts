// Cloudflare Workers entry point.
import { initWasm, Resvg } from '@resvg/resvg-wasm';
// Wrangler bundles .wasm imports as a WebAssembly.Module.
import resvgWasm from '@resvg/resvg-wasm/index_bg.wasm';
import { createApp } from './app.js';

let ready: Promise<void> | undefined;

const app = createApp(async (svg, size) => {
  ready ??= initWasm(resvgWasm);
  await ready;
  return new Resvg(svg, { fitTo: { mode: 'width', value: size } }).render().asPng();
});

export default app;

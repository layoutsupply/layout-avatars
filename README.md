# Layout Avatars

Friendly, hand-drawn avatars for your app, generated from any string.
The same seed always gives the same face, so you never need to store an image.

Designed and built by Yomal Karunanayake for Layout Supply.

![Every hair style, facial hair, accessory and shape](docs/preview.png)

## Use the API

Put the URL in an image tag. No sign-up or key is needed.

```html
<img src="https://API_URL/v1/svg?seed=alice" alt="" width="64" height="64">
```

`API_URL` is a placeholder until the API is deployed.

| Route | Returns |
| --- | --- |
| `GET /v1/svg?seed=…` | The avatar as SVG |
| `GET /v1/png?seed=…&size=256` | The avatar as PNG, 16 to 256 pixels |
| `GET /v1/json?seed=…` | The parts and colours the seed picks |
| `GET /v1/options` | Every option and the values it accepts |

Responses are cached for a year, because the output for a URL never changes.

PNG is capped at 256 pixels so each request stays within the CPU limit of Cloudflare's free plan. SVG scales to any size, so use it when you need larger avatars.

## Use the library

```sh
npm install @layoutsupply/avatars
```

```js
import { createAvatar } from '@layoutsupply/avatars';

const svg = createAvatar({ seed: user.id, hair: ['curly', 'long'] });
```

It has no dependencies and runs in browsers, Node, Deno, Bun and edge runtimes.

## Options

Every option is optional. Lists can be comma-separated or repeated in a URL: `hair=curly,long` or `hair=curly&hair=long`. When you give a list, the seed picks from it.

| Option | Values | Default |
| --- | --- | --- |
| `seed` | Any string | Empty string |
| `hair` | `fluffy`, `long`, `updo`, `swoop`, `short`, `headscarf`, `bald`, `framed`, `curly`, `sidePart`, `spiky`, `ponytail`, `curls`, `straight`, `shoulder` | All |
| `hairColor` | Any 6-digit hex colour | 12 built-in colours |
| `skinColor` | Any 6-digit hex colour | 12 built-in tones |
| `clothingColor` | Any 6-digit hex colour | 15 built-in colours |
| `backgroundColor` | Any 6-digit hex colour, or `transparent` | 7 built-in colours |
| `facialHair` | `fullBeard`, `chinBeard`, `goatee`, `mustache` | All |
| `facialHairProbability` | 0 to 100 | 30, or 100 when `facialHair` is set |
| `accessories` | `glasses`, `roundGlasses`, `earrings`, `headband` | All |
| `accessoriesProbability` | 0 to 100 | 25, or 100 when `accessories` is set |
| `shape` | `circle`, `rounded`, `square` | `circle` |
| `size` | SVG: 16 to 1024. PNG: 16 to 256 | SVG: scalable. PNG: 256 |

Narrowing one option never changes what the seed picks for the others. For example, `seed=alice&hair=bald` is Alice with no hair, not a different person.

## How it works

The 15 source drawings in `assets/source` share one structure, so they are split into parts and stacked in 12 layers, always in this order:

background, hair (back), clothing, neck and ears, face, beard, mouth, eyes, eyebrows, mustache, hair (front), accessories.

The seed is hashed with FNV-1a and drives a mulberry32 random number generator, which picks one value for each layer.

## Development

```sh
npm install
npm test        # builds the library, then tests the library and the API
npm run dev     # runs the API locally at http://localhost:8787
npm run deploy  # deploys the API to Cloudflare Workers
```

```
packages/core   @layoutsupply/avatars, the generator
packages/api    The HTTP API, built with Hono for Cloudflare Workers
assets/source   The original drawings
```

### Stable output

Apps rely on the same URL always returning the same avatar. A snapshot test checks that known seeds don't change. If a change to the artwork or the random picks makes it fail, release it as a new major version with a new URL prefix such as `/v2/`, and keep `/v1/` unchanged.

## Licence

- Code: [MIT](LICENSE)
- Artwork: see [LICENSE-ARTWORK.md](LICENSE-ARTWORK.md)

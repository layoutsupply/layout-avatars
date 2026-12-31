# Layout Avatars

Friendly, hand-drawn avatars for your app, generated from any string.
The same seed always gives the same face, so you never need to store an image.

Designed and built by Yomal Karunanayake for Layout Supply. Free to use in your apps: code under MIT, artwork under its [own licence](LICENSE-ARTWORK.md).

![Layout Avatars: free illustrated avatars for your next project](docs/banner.png)

## Use the library

```sh
npm install @layoutsupply/avatars
```

```js
import { createAvatar, toDataUri } from '@layoutsupply/avatars';

const svg = createAvatar({ seed: user.id, hair: ['curly', 'long'] });
avatarImg.src = toDataUri(svg); // drawn in the app, no request
```

This is the best choice for most apps, because it never calls the API. It has no dependencies and runs in browsers, Node, Deno, Bun and edge runtimes.

## Use the API

For apps that don't use JavaScript. Fetch each avatar once, such as at sign-up, and save it in your app. No sign-up or key is needed.

```js
// Once, when the user signs up
const api = 'https://layoutavatars.layoutsupply.com/v1/svg';
const res = await fetch(`${api}?seed=${encodeURIComponent(user.id)}`);
if (!res.ok) throw new Error('Could not get the avatar');
const svg = await res.text();

// Save this with the user, then use it as the image's src
const avatar = `data:image/svg+xml,${encodeURIComponent(svg)}`;
await db.users.update(user.id, { avatar });
```

A saved avatar is usually 5 to 10 KB, so use a text column with no short limit, or save the SVG as a file.

> **API URLs don't work directly in an `<img>` tag.** Every visitor's browser would request every avatar, so the API answers `403` instead. Save the avatar as above, or draw it with the library.

Try it in a browser tab: [layoutavatars.layoutsupply.com/v1/svg?seed=alice](https://layoutavatars.layoutsupply.com/v1/svg?seed=alice)

| Route | Returns |
| --- | --- |
| `GET /v1/svg?seed=…` | The avatar as SVG |
| `GET /v1/png?seed=…&size=256` | The avatar as PNG, 16 to 256 pixels |
| `GET /v1/json?seed=…` | The parts and colours the seed picks |
| `GET /v1/options` | Every option and the values it accepts |

Responses are cached for a year, because the output for a URL never changes.

PNG is capped at 256 pixels so each request stays within the CPU limit of Cloudflare's free plan. On high-resolution screens that keeps PNGs sharp up to 128 pixels on the page. SVG scales to any size and is sharp on every screen, so use it whenever you can.

## Give every user their own avatar

Use something unique and permanent about each user as the seed, usually their user ID. Each user then gets one avatar, picked at random from millions of combinations, and keeps it: the same face on every page, device and visit. With the library, you don't need to store or upload any image.

```js
const avatar = toDataUri(createAvatar({ seed: user.id }));
```

### As a fallback profile picture

Show the user's own photo, or their Layout Avatar if they haven't uploaded one or their photo fails to load.

```jsx
const avatar = toDataUri(createAvatar({ seed: user.id }));

<img
  src={user.photoUrl ?? avatar}
  onError={(e) => { if (e.currentTarget.src !== avatar) e.currentTarget.src = avatar; }}
  alt=""
/>
```

### Saved on the profile

Save the seed on the user's profile, and draw the avatar when you show it. Then you can change your app's style later, such as switching every avatar to `shape: 'rounded'`, and every user's avatar follows.

```js
await db.users.update(user.id, { avatarSeed: user.id });

const avatar = toDataUri(createAvatar({ seed: user.avatarSeed, shape: 'rounded' }));
```

## Let users choose their avatar

If a user doesn't like the avatar they got, they can shuffle until they find one they do. A new seed gives a new face, so your app only needs to store one short seed per user. Nothing is stored on the Layout Avatars side.

1. **At sign-up**, the seed is the user ID, so every user starts with an avatar.
2. **When they shuffle**, draw avatars for new random seeds in your app. Nothing is saved yet, and nothing is sent to the API.
3. **When they pick one**, save that seed on their profile. That face is theirs until they shuffle again.

`randomSeed()` makes a new seed of 12 letters and digits, safe to put in a URL.

> **Draw previews in your app, not with the API.** `createAvatar()` and `toDataUri()` give exactly the same avatar as the API, with no network request. The API limits how many new avatars one address can request (see [Fair use](#fair-use)), so loading every preview from it can fail for busy users.

### Shuffle one at a time

```js
import { createAvatar, randomSeed, toDataUri } from '@layoutsupply/avatars';

const draw = (seed) => toDataUri(createAvatar({ seed })); // drawn in the app
let preview = user.avatarSeed ?? user.id;

shuffleButton.onclick = () => {
  preview = randomSeed();
  avatarImg.src = draw(preview);
};

saveButton.onclick = async () => {
  await db.users.update(user.id, { avatarSeed: preview });
};
```

### Show a picker

Showing several faces at once helps people find one they like faster. "Show more" loads a fresh set.

```jsx
import { useState } from 'react';
import { createAvatar, randomSeed, toDataUri } from '@layoutsupply/avatars';

const draw = (seed) => toDataUri(createAvatar({ seed })); // drawn in the app
const freshSet = () => Array.from({ length: 9 }, () => randomSeed());

function AvatarPicker({ current, onSave }) {
  const [seeds, setSeeds] = useState(() => [current, ...freshSet().slice(1)]);
  const [chosen, setChosen] = useState(current);

  return (
    <div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 72px)', gap: 12 }}>
        {seeds.map((seed) => (
          <button
            key={seed}
            onClick={() => setChosen(seed)}
            aria-pressed={seed === chosen}
            style={{ border: seed === chosen ? '3px solid #111' : '3px solid transparent', borderRadius: '50%', padding: 0 }}
          >
            <img src={draw(seed)} width="64" height="64" alt="" />
          </button>
        ))}
      </div>
      <button onClick={() => setSeeds([chosen, ...freshSet().slice(1)])}>Show more</button>
      <button onClick={() => onSave(chosen)}>Use this avatar</button>
    </div>
  );
}
```

The first face in each set is the one currently chosen, so a user never loses the one they had while browsing.

None of this makes an API request. Once saved, show the avatar anywhere with `toDataUri(createAvatar({ seed: user.avatarSeed }))`.

### Add the ready-made editor

For a full editor with no UI work, add `<layout-avatar-editor>`. It shows the user's own face in every hair style, colour swatches, a Shuffle button and the three shapes. It works in any framework, or none, because it's a standard web component.

![The ready-made avatar editor](docs/editor.png)

```html
<script type="module">
  import '@layoutsupply/avatars/editor';
</script>

<layout-avatar-editor seed="usr_123"></layout-avatar-editor>
```

```js
const editor = document.querySelector('layout-avatar-editor');

// To reopen an avatar the user customised before:
if (user.avatarTraits) editor.traits = user.avatarTraits;

editor.addEventListener('save', (e) => {
  saveProfile({ avatarTraits: e.detail.traits });
});
editor.addEventListener('cancel', () => closeDialog());
```

Show the saved avatar anywhere with `toDataUri(createAvatar(traitsToOptions(user.avatarTraits)))`.

Like the rest of the library, it draws everything in the browser: editing sends no requests to the API.

| | |
| --- | --- |
| `seed` attribute | The avatar to start from, usually the user ID |
| `theme="dark"` attribute | The dark theme |
| `traits` property | Start from saved traits instead of a seed, or read the current ones |
| `url` property | The API URL for the avatar as it is now, for fetching it from your server |
| `change` event | Fires on every edit. `e.detail.traits` |
| `save` event | Fires when the user presses Save. `e.detail.traits` and `e.detail.url` |
| `cancel` event | Fires when the user presses Cancel |

To match your app, set any of these CSS custom properties on the element: `--lae-accent`, `--lae-on-accent`, `--lae-text`, `--lae-muted`, `--lae-surface`, `--lae-subtle`, `--lae-border`, `--lae-radius` and `--lae-font`.

```css
layout-avatar-editor { --lae-accent: #7160aa; --lae-radius: 20px; }
```

It can be imported during server rendering without errors, and it works with the keyboard: Tab moves between groups and the arrow keys between options.

### Build your own editor


Users can also start from their avatar and change single parts, such as their skin tone, hair or glasses. `createAvatarEditor()` keeps all of this in your app: everything is drawn locally.

```js
import { createAvatar, createAvatarEditor, toDataUri, traitsToOptions } from '@layoutsupply/avatars';

const editor = createAvatarEditor({ seed: user.avatarSeed ?? user.id });

editor.traits;              // { hair: 'curly', hairColor: 'F15E49', skinColor: 'D4995C', ... }
editor.choices.hair;        // ['fluffy', 'long', 'updo', ...]

editor.set('hair', 'updo');
editor.set('accessories', null);  // take off the glasses
avatarImg.src = editor.preview(); // drawn in the app, no request

editor.shuffle();           // a random new avatar, also drawn in the app
editor.reset();             // back to where they started

// Only when the user presses Save:
await db.users.update(user.id, { avatarTraits: editor.traits });

// Wherever you show it:
const avatar = toDataUri(createAvatar(traitsToOptions(user.avatarTraits)));
```

Saving the traits lets you reopen the avatar for editing with `createAvatarEditor(user.avatarTraits)`, and add your app's style when you draw it. `editor.url()` gives the avatar's API URL, if you'd rather fetch it from your server.

| Trait | Choices in `editor.choices` |
| --- | --- |
| `hair` | 15 styles, including `bald` |
| `hairColor`, `skinColor`, `clothingColor` | The built-in colours, or any 6-digit hex colour |
| `backgroundColor` | The built-in colours, any 6-digit hex colour, or `transparent` |
| `facialHair` | 4 styles, or `null` for none |
| `accessories` | 4 accessories, or `null` for none |
| `shape` | `circle`, `rounded` or `square` |

`set()` refuses values a trait doesn't accept, so saved traits are always valid. They list every part, so they don't depend on the seed and the avatar stays the same in later versions of the library.

`editor.previewWith('hair', 'curly')` draws the user's current face with one part swapped, so you can show a picture for each choice.

`getTraits()`, `traitsToOptions()` and `avatarUrl()` are the pieces `createAvatarEditor()` uses, if you'd rather go lower.

### Good to know

- **Check the seed is there.** A URL with no seed, or a seed of `undefined` or `null`, gets a `400` with a message, because every user would otherwise get the same face. This usually means the user ID wasn't loaded yet.
- **Don't use email addresses as seeds.** With the API, the seed is part of a URL, so it can show up in logs. Use the user ID, or a hash of the email.
- **The same seed gives the same face in every app.** Add a prefix of your own, such as `seed=myapp-${user.id}`, if you don't want your users to share faces with users of other apps.
- **Options give your whole app one style.** For example, `shape: 'rounded'` with `backgroundColor: 'transparent'` applies to every user, while each user's face stays their own.
- **Generate avatars without calling the API** by installing `@layoutsupply/avatars` and calling `createAvatar({ seed: user.id })`. It gives exactly the same avatar as the API.

## Fair use

The API is free. To keep it that way for everyone, each address can request up to **120 new avatars every 10 seconds**. Over that, the API answers `429 Too Many Requests` with a `Retry-After` header, and serves avatars again once the 10 seconds are up.

This is plenty for fetching each avatar once and saving it, and avatars already in Cloudflare's cache don't count. If you're creating avatars for many existing users at once, spread the requests out or use the library. Draw previews in your app with `createAvatar()` or `createAvatarEditor()`.

If you need more, install `@layoutsupply/avatars` and generate avatars in your own app or server. It gives exactly the same avatars, with no limit.

## Options

Every option is optional. Lists can be comma-separated or repeated in a URL: `hair=curly,long` or `hair=curly&hair=long`. When you give a list, the seed picks from it.

| Option | Values | Default |
| --- | --- | --- |
| `seed` | Any string. Required, unless the URL lists the parts, as a customised avatar's does | |
| `hair` | `fluffy`, `long`, `updo`, `swoop`, `short`, `headscarf`, `bald`, `framed`, `curly`, `sidePart`, `spiky`, `ponytail`, `curls`, `straight`, `shoulder` | All |
| `hairColor` | Any 6-digit hex colour | 12 built-in colours |
| `skinColor` | Any 6-digit hex colour | 12 built-in tones |
| `clothingColor` | Any 6-digit hex colour | 15 built-in colours |
| `backgroundColor` | Any 6-digit hex colour, or `transparent` | 7 built-in colours |
| `facialHair` | `fullBeard`, `chinBeard`, `goatee`, `mustache`, or `none` | All |
| `facialHairProbability` | 0 to 100 | 30, or 100 when `facialHair` is set |
| `accessories` | `glasses`, `roundGlasses`, `earrings`, `headband`, or `none` | All |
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

## Support

Layout Avatars is free. If it's useful to you, you can [buy me a coffee on Ko-fi](https://ko-fi.com/yomalkarunanayake). Tips are optional and don't change the licence.

## Licence

**Code: [MIT](LICENSE).** Use, change and share the code freely.

**Artwork: [Layout Avatars Artwork Licence](LICENSE-ARTWORK.md).** The illustrations are © Yomal Karunanayake (Layout Supply).

- **Free to use:** show generated avatars in any app, website or product, including commercial ones, as profile pictures, placeholders or user icons. Credit is optional and appreciated, for example "Avatars by Layout Avatars from Layout Supply".
- **Not allowed:** copying or extracting the illustrations to use elsewhere, selling or redistributing them (such as icon packs or merchandise), building another avatar generator with them, changing them into new designs, or training AI models on them.

Read [LICENSE-ARTWORK.md](LICENSE-ARTWORK.md) for the full terms. For other uses, email hello@layoutsupply.com.

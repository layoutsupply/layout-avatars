# Layout Avatars

Friendly, hand-drawn avatars for your app, generated from any string. The same seed always gives the same face, so you never need to store an image.

Designed and built by Yomal Karunanayake for Layout Supply.

![Layout Avatars: free illustrated avatars for your next project](https://raw.githubusercontent.com/layoutsupply/layout-avatars/main/docs/banner.png)

## Install

```sh
npm install @layoutsupply/avatars
```

It has no dependencies and runs in browsers, Node, Deno, Bun and edge runtimes.

## Use

```js
import { createAvatar, toDataUri } from '@layoutsupply/avatars';

// An SVG string. Use the user's ID so they always get the same face.
const svg = createAvatar({ seed: user.id });

// Or a data URI for an <img> tag, drawn in the browser with no network request.
img.src = toDataUri(createAvatar({ seed: user.id, hair: ['curly', 'long'] }));
```

### Add the ready-made editor

```html
<script type="module">
  import '@layoutsupply/avatars/editor';
</script>

<layout-avatar-editor seed="usr_123"></layout-avatar-editor>
<!-- or theme="dark" -->
```

```js
document.querySelector('layout-avatar-editor').addEventListener('save', (e) => {
  saveProfile({ avatarTraits: e.detail.traits });
});
```

The user's own face in every hair style, colour swatches, Shuffle and shapes, drawn in the browser with no API requests. Works in any framework. Theme it with CSS custom properties such as `--lae-accent`.

### Or build your own

```js
import { createAvatarEditor, randomSeed } from '@layoutsupply/avatars';

const editor = createAvatarEditor({ seed: user.avatarSeed ?? user.id });
img.src = editor.preview();   // drawn locally, no API request
editor.shuffle();             // a new random face
editor.set('hairColor', '6B3F3A');
await saveProfile({ avatarTraits: editor.traits }); // save once, when they're done
```

### Or skip the library and use the API

For apps that don't use JavaScript. Fetch each avatar once and save it in your app: API URLs don't work directly in an `<img>` tag.

```sh
curl "https://layoutavatars.layoutsupply.com/v1/svg?seed=usr_123" -o avatar.svg
```

## Docs

Every option, the API routes, fair use and examples are in the [full README on GitHub](https://github.com/layoutsupply/layout-avatars#readme).

## Support

Layout Avatars is free. If it's useful to you, you can [buy me a coffee on Ko-fi](https://ko-fi.com/yomalkarunanayake).

## Licence

- **Code:** MIT. See [LICENSE](LICENSE).
- **Artwork:** generated avatars are free to use in your apps, including commercially, and credit is optional. The illustrations themselves may not be extracted, redistributed, sold, modified, used for another avatar generator or used to train AI. See [LICENSE-ARTWORK.md](LICENSE-ARTWORK.md).

Suggested credit: "Avatars by Layout Avatars from Layout Supply".

Questions: hello@layoutsupply.com

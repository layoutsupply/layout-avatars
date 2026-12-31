import { describe, expect, it } from 'vitest';
import { avatarUrl, createAvatar, createAvatarEditor, getLayers, getTraits, isValid, randomSeed, schema, toDataUri, traitsToOptions } from '../src/index.js';

describe('createAvatar', () => {
  it('returns the same SVG for the same seed', () => {
    expect(createAvatar({ seed: 'alice' })).toBe(createAvatar({ seed: 'alice' }));
  });

  it('returns different avatars for different seeds', () => {
    const svgs = new Set(Array.from({ length: 50 }, (_, i) => createAvatar({ seed: `user-${i}` })));
    expect(svgs.size).toBeGreaterThan(45);
  });

  it('returns a well-formed SVG', () => {
    const svg = createAvatar({ seed: 'alice', size: 128 });
    expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1000" width="128" height="128">')).toBe(true);
    expect(svg.endsWith('</svg>')).toBe(true);
  });

  it('keeps known seeds stable across releases', () => {
    // If this fails, existing avatar URLs would change. Only update it for a new major version.
    expect(getTraits({ seed: 'alice' })).toMatchSnapshot();
    expect(createAvatar({ seed: 'alice' })).toMatchSnapshot();
  });
});

describe('getTraits', () => {
  it('uses the given options', () => {
    const t = getTraits({ seed: 'x', hair: ['updo'], hairColor: ['#ff0000'], shape: 'square' });
    expect(t.hair).toBe('updo');
    expect(t.hairColor).toBe('FF0000');
    expect(t.shape).toBe('square');
  });

  it('ignores invalid values instead of putting them in the SVG', () => {
    const svg = createAvatar({ seed: 'x', hairColor: ['"/><script>'], hair: ['nope'] });
    expect(svg).not.toContain('<script>');
    expect(schema.hair).toContain(getTraits({ seed: 'x', hair: ['nope'] }).hair);
  });

  it('narrowing one option does not change the others', () => {
    for (let i = 0; i < 30; i++) {
      const seed = `s${i}`;
      const a = getTraits({ seed });
      const b = getTraits({ seed, hair: ['curly'] });
      expect({ ...b, hair: a.hair }).toEqual(a);
      expect(b.hair).toBe('curly');
    }
  });

  it('always adds facial hair or accessories when they are named', () => {
    for (let i = 0; i < 20; i++) {
      const t = getTraits({ seed: `s${i}`, facialHair: ['mustache'], accessories: ['glasses'] });
      expect(t.facialHair).toBe('mustache');
      expect(t.accessories).toBe('glasses');
    }
  });

  it('never adds them at probability 0', () => {
    for (let i = 0; i < 20; i++) {
      const t = getTraits({ seed: `s${i}`, facialHairProbability: 0, accessoriesProbability: 0 });
      expect(t.facialHair).toBeNull();
      expect(t.accessories).toBeNull();
    }
  });
});

describe('isValid', () => {
  it('accepts listed names and hex colours', () => {
    expect(isValid('hair', 'curly')).toBe(true);
    expect(isValid('hair', 'mohawk')).toBe(false);
    expect(isValid('skinColor', 'a1b2c3')).toBe(true);
    expect(isValid('skinColor', '#A1B2C3')).toBe(true);
    expect(isValid('skinColor', 'red')).toBe(false);
    expect(isValid('backgroundColor', 'transparent')).toBe(true);
    expect(isValid('hairColor', 'transparent')).toBe(false);
  });
});

describe('getLayers', () => {
  it('always returns 12 layers in the same order', () => {
    const names = getLayers(getTraits({ seed: 'alice' })).map((l) => l[0]);
    expect(names).toEqual([
      'background', 'hairBack', 'clothing', 'neckAndEars', 'face', 'beard',
      'mouth', 'eyes', 'eyebrows', 'mustache', 'hairFront', 'accessories',
    ]);
  });

  it('renders every hair style, facial hair and accessory', () => {
    for (const hair of schema.hair)
      for (const facialHair of schema.facialHair)
        for (const accessories of schema.accessories) {
          const svg = createAvatar({ seed: 'x', hair: [hair], facialHair: [facialHair], accessories: [accessories] });
          expect(svg).toMatch(/^<svg[^>]*>.*<\/svg>$/s);
        }
  });
});

describe('plain JavaScript callers', () => {
  it('accepts one value as well as a list', () => {
    expect(getTraits({ seed: 'x', hair: 'curly' }).hair).toBe('curly');
    expect(createAvatar({ seed: 'x', hair: 'curly' })).toBe(createAvatar({ seed: 'x', hair: ['curly'] }));
  });
});

describe('randomSeed', () => {
  it('makes a different seed each time', () => {
    const seeds = new Set(Array.from({ length: 1000 }, () => randomSeed()));
    expect(seeds.size).toBe(1000);
  });

  it('uses letters and digits that are safe in a URL', () => {
    expect(randomSeed()).toMatch(/^[a-z0-9]{12}$/);
    expect(randomSeed(6)).toMatch(/^[a-z0-9]{6}$/);
  });

  it('gives a stable avatar once chosen', () => {
    const seed = randomSeed();
    expect(createAvatar({ seed })).toBe(createAvatar({ seed }));
  });
});

describe('customising', () => {
  it('traitsToOptions gives the same avatar, whatever the seed', () => {
    for (let i = 0; i < 30; i++) {
      const t = getTraits({ seed: `s${i}` });
      const locked = traitsToOptions(t);
      expect(getTraits({ ...locked, seed: 'anything' })).toEqual(t);
      expect(createAvatar(locked)).toBe(createAvatar({ seed: `s${i}` }));
    }
  });

  it('changing one trait changes only that part', () => {
    const t = getTraits({ seed: 'alice' });
    const changed = getTraits(traitsToOptions({ ...t, hair: 'bald', accessories: null }));
    expect(changed).toEqual({ ...t, hair: 'bald', accessories: null });
  });
});

describe('avatarUrl', () => {
  const baseUrl = 'https://avatars.example.com/';

  it('builds a short, readable URL', () => {
    expect(avatarUrl({ seed: 'alice' }, { baseUrl })).toBe('https://avatars.example.com/v1/svg?seed=alice');
    expect(avatarUrl({ seed: 'a b', hair: ['curly', 'long'], shape: 'rounded', size: 64 }, { baseUrl, format: 'png' }))
      .toBe('https://avatars.example.com/v1/png?seed=a+b&hair=curly,long&shape=rounded&size=64');
  });

  it('gives the same URL whatever order the options are in', () => {
    expect(avatarUrl({ hair: 'bald', seed: 'x' }, { baseUrl })).toBe(avatarUrl({ seed: 'x', hair: 'bald' }, { baseUrl }));
  });

  it('needs a baseUrl', () => {
    expect(() => avatarUrl({ seed: 'x' }, { baseUrl: '' })).toThrow('baseUrl');
  });
});

describe('createAvatarEditor', () => {
  const baseUrl = 'https://avatars.example.com';

  it('starts from the seed and draws previews locally', () => {
    const editor = createAvatarEditor({ seed: 'alice' });
    expect(editor.traits).toEqual(getTraits({ seed: 'alice' }));
    expect(editor.preview()).toBe(toDataUri(createAvatar({ seed: 'alice' })));
    expect(editor.preview().startsWith('data:image/svg+xml')).toBe(true);
    expect(editor.preview()).not.toContain('example.com');
  });

  it('changes one trait at a time', () => {
    const editor = createAvatarEditor({ seed: 'alice' });
    const before = editor.traits;
    editor.set('hair', 'bald');
    editor.set('hairColor', '#ff0000');
    editor.set('accessories', null);
    expect(editor.traits).toEqual({ ...before, hair: 'bald', hairColor: 'FF0000', accessories: null });
  });

  it('refuses values a trait does not accept', () => {
    const editor = createAvatarEditor({ seed: 'alice' });
    expect(() => editor.set('hair', 'mohawk')).toThrow('Unknown hair');
    expect(() => editor.set('skinColor', 'red')).toThrow('Unknown skinColor');
    expect(() => editor.set('hair', null as unknown as string)).toThrow('Unknown hair');
  });

  it('shuffles and resets', () => {
    const editor = createAvatarEditor({ seed: 'alice', shape: 'rounded' });
    const start = editor.traits;
    const seen = new Set<string>();
    for (let i = 0; i < 10; i++) {
      editor.shuffle();
      seen.add(JSON.stringify(editor.traits));
      expect(editor.traits.shape).toBe('rounded');
    }
    expect(seen.size).toBeGreaterThan(5);
    editor.reset();
    expect(editor.traits).toEqual(start);
  });

  it('gives the API URL only for saving, matching the preview', () => {
    const editor = createAvatarEditor({ seed: 'alice' });
    editor.set('hair', 'updo');
    expect(editor.url({ baseUrl })).toBe(avatarUrl(traitsToOptions(editor.traits), { baseUrl }));
    expect(editor.svg()).toBe(createAvatar(traitsToOptions(editor.traits)));
  });

  it('can reopen a saved customised avatar', () => {
    const saved = { ...getTraits({ seed: 'bob' }), hair: 'curly', facialHair: null };
    expect(createAvatarEditor(saved).traits).toEqual(saved);
  });
});

describe('API address', () => {
  it('defaults to the public API', () => {
    expect(avatarUrl({ seed: 'alice' })).toBe('https://layoutavatars.layoutsupply.com/v1/svg?seed=alice');
    expect(createAvatarEditor({ seed: 'alice' }).url().startsWith('https://layoutavatars.layoutsupply.com/v1/svg?')).toBe(true);
  });
});

describe('editor.previewWith', () => {
  it('draws one part swapped without changing the editor', () => {
    const editor = createAvatarEditor({ seed: 'alice' });
    const before = editor.traits;
    const uri = editor.previewWith('hair', 'bald');
    expect(uri).toBe(toDataUri(createAvatar(traitsToOptions({ ...before, hair: 'bald' }))));
    expect(editor.traits).toEqual(before);
  });
});

describe('editor entry point', () => {
  it('can be imported where there is no DOM, such as during server rendering', async () => {
    expect(typeof HTMLElement).toBe('undefined');
    const mod = await import('../src/editor.js');
    expect(mod.TAG).toBe('layout-avatar-editor');
  });
});

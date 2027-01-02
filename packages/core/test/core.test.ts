import { describe, expect, it } from 'vitest';
import { createAvatar, createAvatarEditor, getLayers, getTraits, hash, isValid, randomSeed, schema, toDataUri, traitsToOptions } from '../src/index.js';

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
    // If this fails, avatars people already have would change. Only update it for a new major version,
    // or if the SVG is written differently but draws the same picture.
    expect(getTraits({ seed: 'alice' })).toMatchSnapshot();
    expect(createAvatar({ seed: 'alice' })).toMatchSnapshot();
  });
});

describe('seeds with emoji', () => {
  it('tells emoji apart', () => {
    const svgs = new Set(['😀', '😁', '🚀', '🎉'].map((seed) => createAvatar({ seed })));
    expect(svgs.size).toBe(4);
  });

  it('keeps the hash of every other seed', () => {
    expect(hash('alice')).toBe(2267157479);
    expect(hash('දිලිනි Zoë 陈伟')).toBe(2482588937);
  });
});

describe('SVG in a page', () => {
  it('has no ids, so the same avatar can appear twice', () => {
    for (const shape of schema.shape) expect(createAvatar({ seed: 'x', shape })).not.toMatch(/\bid=|url\(/);
  });

  it('draws each shape', () => {
    expect(createAvatar({ seed: 'x' })).toContain('<rect width="1000" height="1000" rx="500"');
    expect(createAvatar({ seed: 'x', shape: 'rounded' })).toContain('<rect width="1000" height="1000" rx="160"');
    expect(createAvatar({ seed: 'x', shape: 'square' })).not.toContain('rx=');
    // The shirt's square bottom would stick out of a circle.
    expect(createAvatar({ seed: 'x' })).not.toContain('V1000H259');
    expect(createAvatar({ seed: 'x', shape: 'rounded' })).toContain('V1000H259');
  });
});

describe('getTraits', () => {
  it('refuses shape names inherited from Object', () => {
    for (const shape of ['constructor', 'toString', '__proto__'])
      expect(getTraits({ seed: 'x', shape: shape as 'circle' }).shape).toBe('circle');
  });

  it('reads TRANSPARENT, which versions before 0.4.0 saved', () => {
    const saved = { ...getTraits({ seed: 'x' }), backgroundColor: 'TRANSPARENT' };
    expect(getTraits(traitsToOptions(saved)).backgroundColor).toBe('transparent');
  });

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

describe('createAvatarEditor', () => {
  it('starts from the seed and draws previews locally', () => {
    const editor = createAvatarEditor({ seed: 'alice' });
    expect(editor.traits).toEqual(getTraits({ seed: 'alice' }));
    expect(editor.preview()).toBe(toDataUri(createAvatar({ seed: 'alice' })));
    expect(editor.preview().startsWith('data:image/svg+xml')).toBe(true);
  });

  it('changes one trait at a time', () => {
    const editor = createAvatarEditor({ seed: 'alice' });
    const before = editor.traits;
    editor.set('hair', 'bald');
    editor.set('hairColor', '#ff0000');
    editor.set('accessories', null);
    expect(editor.traits).toEqual({ ...before, hair: 'bald', hairColor: 'FF0000', accessories: null });
  });

  it('takes every listed value as it is', () => {
    for (const [trait, values] of Object.entries(schema))
      for (const value of values) {
        const editor = createAvatarEditor({ seed: 'alice' });
        editor.set(trait as 'hair', value);
        expect(editor.traits[trait as 'hair']).toBe(value);
        expect(getTraits(traitsToOptions(editor.traits))).toEqual(editor.traits);
      }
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

  it('draws a changed avatar the same way its saved traits do', () => {
    const editor = createAvatarEditor({ seed: 'alice' });
    editor.set('hair', 'updo');
    expect(editor.svg()).toBe(createAvatar(traitsToOptions(editor.traits)));
  });

  it('can reopen a saved customised avatar', () => {
    const saved = { ...getTraits({ seed: 'bob' }), hair: 'curly', facialHair: null };
    expect(createAvatarEditor(saved).traits).toEqual(saved);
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

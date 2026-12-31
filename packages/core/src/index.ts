import {
  accessories as ACCESSORIES,
  backgroundColors,
  base,
  clothingColors,
  facialHair as FACIAL_HAIR,
  hair as HAIR,
  hairColors,
  skinColors,
} from './parts.js';

export const shapes = { circle: 500, rounded: 160, square: 0 } as const;

export type Shape = keyof typeof shapes;

export interface AvatarOptions {
  /** Any string. The same seed always gives the same avatar. */
  seed?: string;
  /** Hair styles to choose from. */
  hair?: OneOrMany;
  /** Hex colours without '#'. */
  hairColor?: OneOrMany;
  skinColor?: OneOrMany;
  clothingColor?: OneOrMany;
  /** Hex colours, or 'transparent'. */
  backgroundColor?: OneOrMany;
  facialHair?: OneOrMany;
  /** 0 to 100. Defaults to 30, or 100 when facialHair is given. */
  facialHairProbability?: number;
  accessories?: OneOrMany;
  /** 0 to 100. Defaults to 25, or 100 when accessories is given. */
  accessoriesProbability?: number;
  shape?: Shape;
  /** Sets width and height on the SVG. Leave out for a scalable SVG. */
  size?: number;
}

export interface Traits {
  hair: string;
  hairColor: string;
  skinColor: string;
  clothingColor: string;
  backgroundColor: string;
  facialHair: string | null;
  accessories: string | null;
  shape: Shape;
}

/** Every option and the values it accepts. */
export const schema = {
  hair: Object.keys(HAIR),
  hairColor: [...hairColors],
  skinColor: skinColors.map((s) => s[0]),
  clothingColor: [...clothingColors],
  backgroundColor: [...backgroundColors, 'transparent'],
  facialHair: Object.keys(FACIAL_HAIR),
  accessories: Object.keys(ACCESSORIES),
  shape: Object.keys(shapes) as Shape[],
};

/** FNV-1a hash of a string. */
export function hash(str: string): number {
  let h = 2166136261;
  for (const c of str) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}

/** mulberry32: a small seeded random number generator. */
function prng(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const HEX = /^[0-9a-f]{6}$/i;

/** True for a value the option accepts: a listed name, or for colours any 6-digit hex. */
export function isValid(option: keyof typeof schema, value: string): boolean {
  const v = value.replace(/^#/, '');
  if (option.endsWith('Color')) return HEX.test(v) || (option === 'backgroundColor' && v === 'transparent');
  return (schema[option] as readonly string[]).includes(v);
}

/** A list, or one value. */
type OneOrMany = string | string[];

const norm = (list: OneOrMany | undefined, option?: keyof typeof schema) =>
  (list == null ? undefined : Array.isArray(list) ? list : [list])
    ?.map((v) => String(v).trim().replace(/^#/, ''))
    .filter((v) => v && (!option || isValid(option, v)))
    .map((v) => (HEX.test(v) ? v.toUpperCase() : v));

/**
 * Works out which parts and colours a seed picks.
 * Each pick always draws one number in the same order, so narrowing one
 * option never changes what the seed picks for the others.
 */
export function getTraits(options: AvatarOptions = {}): Traits {
  const r = prng(hash(options.seed ?? ''));
  const pick = <T>(list: readonly T[]) => list[Math.floor(r() * list.length)];
  const given = (option: keyof typeof schema) => {
    const n = norm(options[option] as OneOrMany | undefined, option);
    return n && n.length ? n : undefined;
  };

  const skinColor = pick(given('skinColor') ?? schema.skinColor);
  const hair = pick(given('hair') ?? schema.hair);
  const hairColor = pick(given('hairColor') ?? schema.hairColor);
  const clothingColor = pick(given('clothingColor') ?? schema.clothingColor);
  const backgroundColor = pick(given('backgroundColor') ?? backgroundColors);
  const facialRoll = r() * 100;
  const facialHair = pick(given('facialHair') ?? schema.facialHair);
  const accessoryRoll = r() * 100;
  const accessory = pick(given('accessories') ?? schema.accessories);

  const facialChance = options.facialHairProbability ?? (given('facialHair') ? 100 : 30);
  const accessoryChance = options.accessoriesProbability ?? (given('accessories') ? 100 : 25);

  return {
    hair,
    hairColor,
    skinColor,
    clothingColor,
    backgroundColor,
    facialHair: facialRoll < facialChance ? facialHair : null,
    accessories: accessoryRoll < accessoryChance ? accessory : null,
    shape: options.shape && options.shape in shapes ? options.shape : 'circle',
  };
}

/** Darkens a 6-digit hex colour by about 7%, the way the drawings shade the neck and ears. */
function darken(hex: string): string {
  if (!/^[0-9a-f]{6}$/i.test(hex)) return hex;
  return [0, 2, 4]
    .map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * 0.93).toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
}

const path = (d: string | undefined, fill: string, evenOdd?: unknown) =>
  d ? `<path d="${d}" fill="${fill}"${evenOdd ? ' fill-rule="evenodd"' : ''}/>` : '';

/** The 12 layers of an avatar, bottom first. Empty strings are layers this avatar doesn't use. */
export function getLayers(t: Traits): Array<[name: string, svg: string]> {
  const h = HAIR[t.hair] ?? {};
  const hc = `#${t.hairColor}`;
  const skin = skinColors.find((s) => s[0] === t.skinColor) ?? [t.skinColor, darken(t.skinColor)];
  const f = t.facialHair ? FACIAL_HAIR[t.facialHair] : undefined;
  const a = t.accessories ? ACCESSORIES[t.accessories] : undefined;
  const shade = `#${skin[1]}`;
  // Styles with only back hair use the face with the hairline cut out, so the hair shows on the forehead.
  const face = h.b && !h.f ? base.cut : base.round;

  return [
    ['background', t.backgroundColor === 'transparent' ? '' : `<rect width="1000" height="1000" fill="#${t.backgroundColor}"/>`],
    ['hairBack', path(h.b, hc)],
    ['clothing', path(base.shirt, `#${t.clothingColor}`)],
    ['neckAndEars',
      path(base.neck, shade) +
      `<circle cx="309" cy="540" r="70" fill="${shade}"/><circle cx="691" cy="540" r="70" fill="${shade}"/>` +
      (a?.ear ? path(a.d, `#${a.c}`, a.eo) : '')],
    ['face', path(face, `#${skin[0]}`)],
    ['beard', path(f?.u, hc)],
    ['mouth', path(base.mouth, '#fff')],
    ['eyes', path(base.eyes, '#161920')],
    ['eyebrows', path(base.brows, hc)],
    ['mustache', path(f?.o, hc)],
    ['hairFront', path(h.f, hc)],
    ['accessories', a && !a.ear ? path(a.d, `#${a.c}`, a.eo) : ''],
  ];
}

/**
 * Turns traits into options that fix every part and colour, for saving a user's customised avatar.
 * The result doesn't depend on the seed, so the avatar stays the same in later versions.
 */
export function traitsToOptions(traits: Traits): AvatarOptions {
  return {
    hair: [traits.hair],
    hairColor: [traits.hairColor],
    skinColor: [traits.skinColor],
    clothingColor: [traits.clothingColor],
    backgroundColor: [traits.backgroundColor],
    ...(traits.facialHair ? { facialHair: [traits.facialHair] } : { facialHairProbability: 0 }),
    ...(traits.accessories ? { accessories: [traits.accessories] } : { accessoriesProbability: 0 }),
    shape: traits.shape,
  };
}

export interface UrlOptions {
  /** Where the API is hosted. Defaults to https://layoutavatars.layoutsupply.com */
  baseUrl?: string;
  format?: 'svg' | 'png';
}

const URL_KEYS = [
  'seed', 'hair', 'hairColor', 'skinColor', 'clothingColor', 'backgroundColor',
  'facialHair', 'facialHairProbability', 'accessories', 'accessoriesProbability', 'shape', 'size',
] as const;

/** The public Layout Avatars API. */
export const API_URL = 'https://layoutavatars.layoutsupply.com';

/**
 * Builds the API URL for an avatar. Keys always come in the same order, so the same
 * avatar always gets the same URL, and browsers can reuse their cached copy.
 */
export function avatarUrl(options: AvatarOptions, { baseUrl = API_URL, format = 'svg' }: UrlOptions = {}): string {
  if (!baseUrl) throw new Error('avatarUrl needs a baseUrl: the address the API is hosted at');
  const q = new URLSearchParams();
  for (const key of URL_KEYS) {
    const v = options[key];
    if (v === undefined || v === null || (key === 'shape' && v === 'circle')) continue;
    q.set(key, Array.isArray(v) ? v.join(',') : String(v));
  }
  const query = q.toString().replace(/%2C/g, ',');
  return `${baseUrl.replace(/\/+$/, '')}/v1/${format}${query ? `?${query}` : ''}`;
}

const SEED_CHARS ='abcdefghijklmnopqrstuvwxyz0123456789';

/**
 * Makes a new random seed, for letting a user shuffle until they find an avatar they like.
 * Save the seed they choose: the same seed always gives the same avatar.
 */
export function randomSeed(length = 12): string {
  const n = Math.max(1, Math.min(64, Math.floor(length)));
  const bytes = new Uint8Array(n);
  const c = (globalThis as { crypto?: { getRandomValues?: (a: Uint8Array) => Uint8Array } }).crypto;
  if (c?.getRandomValues) c.getRandomValues(bytes);
  else for (let i = 0; i < n; i++) bytes[i] = Math.floor(Math.random() * 256);
  // 252 is the largest multiple of 36 under 256: retry above it so every character is equally likely.
  let out = '';
  for (let i = 0; i < n; i++) {
    let b = bytes[i];
    while (b >= 252) b = c?.getRandomValues ? c.getRandomValues(new Uint8Array(1))[0] : Math.floor(Math.random() * 256);
    out += SEED_CHARS[b % 36];
  }
  return out;
}

/** Returns the avatar as an SVG string. */
export function createAvatar(options: AvatarOptions = {}): string {
  const t = getTraits(options);
  const id = `la${hash(JSON.stringify(t)).toString(36)}`;
  const rx = shapes[t.shape];
  const size = options.size ? ` width="${Math.round(options.size)}" height="${Math.round(options.size)}"` : '';
  const body = getLayers(t).map((l) => l[1]).join('');
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1000"${size}>` +
    `<defs><clipPath id="${id}"><rect width="1000" height="1000" rx="${rx}"/></clipPath></defs>` +
    `<g clip-path="url(#${id})">${body}</g></svg>`
  );
}

/** Turns an SVG string into a data URI for an <img> tag, so it shows without any network request. */
export function toDataUri(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export type EditableTrait = keyof Traits;

export interface AvatarEditor {
  /** The avatar's current parts and colours. */
  readonly traits: Traits;
  /** The values each trait accepts. facialHair and accessories also take null for none. */
  readonly choices: typeof schema;
  /** Changes one trait. Throws on a value the trait doesn't accept. */
  set<K extends EditableTrait>(trait: K, value: Traits[K]): void;
  /** Swaps in a random new avatar. */
  shuffle(): void;
  /** Goes back to the avatar the editor started with. */
  reset(): void;
  /** The current avatar as a data URI, drawn locally. Use it for every preview. */
  preview(): string;
  /** The current avatar as an SVG string, drawn locally. */
  svg(): string;
  /**
   * The current avatar with one trait swapped, as a data URI, without changing the editor.
   * Use it to show a picture for each choice, such as every hair style on the user's own face.
   */
  previewWith<K extends EditableTrait>(trait: K, value: Traits[K]): string;
  /** The API URL for the current avatar. Call it once, when the user saves. */
  url(options?: UrlOptions): string;
}

/**
 * An avatar editor that draws every preview in the app, so trying out hair,
 * colours and shuffles never sends a request to the API. Only url() points at
 * the API, for saving the final choice.
 */
export function createAvatarEditor(start: AvatarOptions | Traits = {}): AvatarEditor {
  const initial: Traits = 'skinColor' in start && typeof start.skinColor === 'string' && 'facialHair' in start
    ? getTraits(traitsToOptions(start as Traits))
    : getTraits(start as AvatarOptions);
  let traits: Traits = { ...initial };
  const draw = () => createAvatar(traitsToOptions(traits));

  return {
    get traits() {
      return { ...traits };
    },
    choices: schema,
    set(trait, value) {
      const ok =
        value === null
          ? trait === 'facialHair' || trait === 'accessories'
          : typeof value === 'string' && isValid(trait, value);
      if (!ok) throw new Error(`Unknown ${trait}: ${String(value)}`);
      const v = typeof value === 'string' && trait.endsWith('Color') ? value.replace(/^#/, '').toUpperCase() : value;
      traits = { ...traits, [trait]: v };
    },
    shuffle() {
      traits = { ...getTraits({ seed: randomSeed() }), shape: traits.shape };
    },
    reset() {
      traits = { ...initial };
    },
    preview: () => toDataUri(draw()),
    svg: draw,
    previewWith: (trait, value) => toDataUri(createAvatar(traitsToOptions({ ...traits, [trait]: value }))),
    url: (options) => avatarUrl(traitsToOptions(traits), options),
  };
}

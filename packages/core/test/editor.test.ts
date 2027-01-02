// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createAvatar, createAvatarEditor, getTraits, toDataUri, type Traits } from '../src/index.js';
import { LayoutAvatarEditor, type AvatarEditorSaveDetail } from '../src/editor.js';

const mount = (attrs: Record<string, string> = { seed: 'alice' }) => {
  const el = document.createElement('layout-avatar-editor');
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  document.body.append(el);
  return el;
};
const $ = <T extends Element = HTMLElement>(el: LayoutAvatarEditor, sel: string) => el.shadowRoot!.querySelector<T & Element>(sel)!;
const $$ = (el: LayoutAvatarEditor, sel: string) => [...el.shadowRoot!.querySelectorAll<HTMLElement>(sel)];
const click = (el: LayoutAvatarEditor, sel: string) => $<HTMLButtonElement>(el, sel).click();

let fetchSpy: ReturnType<typeof vi.fn>;
beforeEach(() => {
  fetchSpy = vi.fn();
  vi.stubGlobal('fetch', fetchSpy);
});
afterEach(() => {
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
});

describe('<layout-avatar-editor>', () => {
  it('registers the element', () => {
    expect(customElements.get('layout-avatar-editor')).toBe(LayoutAvatarEditor);
    expect(mount()).toBeInstanceOf(LayoutAvatarEditor);
  });

  it('starts from the seed and shows its avatar', () => {
    const el = mount();
    expect(el.traits).toEqual(getTraits({ seed: 'alice' }));
    expect($<HTMLImageElement>(el, '.preview').getAttribute('src')).toBe(toDataUri(createAvatar({ seed: 'alice' })));
  });

  it('shows a picture of the user\'s own face for each hair style', () => {
    const el = mount();
    const options = $$(el, '[data-trait=hair]');
    expect(options).toHaveLength(15);
    const curly = $(el, '[data-trait=hair][data-value=curly] img').getAttribute('src');
    expect(curly).toBe(createAvatarEditor({ seed: 'alice' }).previewWith('hair', 'curly'));
  });

  it('changes a part when an option is clicked, and fires change', () => {
    const el = mount();
    const changes: Traits[] = [];
    el.addEventListener('change', (e) => changes.push((e as CustomEvent).detail.traits));
    click(el, '[data-trait=hair][data-value=bald]');
    expect(el.traits.hair).toBe('bald');
    expect($(el, '[data-trait=hair][data-value=bald]').getAttribute('aria-checked')).toBe('true');
    expect(changes.at(-1)?.hair).toBe('bald');
  });

  it('turns facial hair and accessories off with None', () => {
    const el = mount();
    click(el, '[data-section=face]');
    click(el, '[data-trait=facialHair][data-value=goatee]');
    expect(el.traits.facialHair).toBe('goatee');
    click(el, '[data-trait=facialHair][data-value=""]');
    expect(el.traits.facialHair).toBeNull();
    click(el, '[data-section=extras]');
    click(el, '[data-trait=accessories][data-value=""]');
    expect(el.traits.accessories).toBeNull();
  });

  it('takes any colour from the colour picker', () => {
    const el = mount();
    const input = $<HTMLInputElement>(el, 'input[data-custom=hairColor]');
    input.value = '#12ab34';
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new Event('change'));
    expect(el.traits.hairColor).toBe('12AB34');
  });

  it('shuffles, undoes, and keeps the shape when shuffling', () => {
    const el = mount();
    const start = el.traits;
    click(el, '[data-trait=shape][data-value=rounded]');
    click(el, '[data-action=shuffle]');
    expect(el.traits).not.toEqual(start);
    expect(el.traits.shape).toBe('rounded');
    click(el, '[data-action=reset]');
    expect(el.traits).toEqual(start);
  });

  it('fires save with the traits and the API URL', () => {
    const el = mount();
    click(el, '[data-trait=hair][data-value=curly]');
    let detail: AvatarEditorSaveDetail | undefined;
    el.addEventListener('save', (e) => (detail = (e as CustomEvent<AvatarEditorSaveDetail>).detail));
    click(el, '[data-action=save]');
    expect(detail?.traits.hair).toBe('curly');
    expect(detail).toEqual({ traits: el.traits });
  });

  it('fires cancel', () => {
    const el = mount();
    const cancel = vi.fn();
    el.addEventListener('cancel', cancel);
    click(el, '[data-action=cancel]');
    expect(cancel).toHaveBeenCalledOnce();
  });

  it('reopens a saved customised avatar', () => {
    const saved = { ...getTraits({ seed: 'bob' }), hair: 'spiky', hairColor: '12AB34' };
    const el = document.createElement('layout-avatar-editor');
    el.traits = saved;
    document.body.append(el);
    expect(el.traits).toEqual(saved);
    expect($(el, '[data-trait=hair][data-value=spiky]').getAttribute('aria-checked')).toBe('true');
  });

  it('uses traits set before the element was defined', () => {
    const saved = { ...getTraits({ seed: 'bob' }), hair: 'spiky', hairColor: '12AB34' };
    const el = document.createElement('layout-avatar-editor');
    // What an app's assignment leaves behind when the editor loads later.
    Object.defineProperty(el, 'traits', { value: saved, writable: true, configurable: true, enumerable: true });
    document.body.append(el);
    expect(Object.hasOwn(el, 'traits')).toBe(false);
    expect(el.traits).toEqual(saved);
    expect($(el, '[data-trait=hair][data-value=spiky]').getAttribute('aria-checked')).toBe('true');
  });

  it('sets a transparent background', () => {
    const el = mount();
    click(el, '[data-section=background]');
    click(el, '[data-trait=backgroundColor][data-value=transparent]');
    expect(el.traits.backgroundColor).toBe('transparent');
    expect($(el, '[data-value=transparent]').getAttribute('aria-checked')).toBe('true');
  });

  it('keeps the swatches reachable with Tab when the colour is custom', () => {
    const el = mount();
    el.traits = { ...el.traits, hairColor: '12AB34' };
    expect($$(el, '[data-trait=hairColor][tabindex="0"]')).toHaveLength(1);
    expect($$(el, '[data-trait=hairColor][aria-checked=true]')).toHaveLength(0);
  });

  it('starts again when the seed attribute changes', () => {
    const el = mount();
    el.setAttribute('seed', 'carol');
    expect(el.traits).toEqual(getTraits({ seed: 'carol' }));
  });

  it('moves between options with the arrow keys and keeps focus', () => {
    const el = mount();
    const first = $$(el, '[data-trait=hair]')[0];
    first.focus();
    first.click();
    $(el, '[data-trait=hair][aria-checked=true]').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    expect(el.traits.hair).toBe('long');
    expect((el.shadowRoot!.activeElement as HTMLElement).dataset.value).toBe('long');
    // Only the chosen option is in the tab order.
    expect($$(el, '[data-trait=hair][tabindex="0"]')).toHaveLength(1);
  });

  it('never calls the API while editing', () => {
    const el = mount();
    click(el, '[data-action=shuffle]');
    click(el, '[data-section=background]');
    click(el, '[data-trait=backgroundColor][data-value=transparent]');
    click(el, '[data-action=save]');
    expect(fetchSpy).not.toHaveBeenCalled();
    const urls = $$(el, 'img').map((i) => i.getAttribute('src')!);
    expect(urls.every((u) => u.startsWith('data:image/svg+xml'))).toBe(true);
  });
});

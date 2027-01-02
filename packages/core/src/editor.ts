/**
 * A ready-made avatar editor, as a web component that works in any framework.
 *
 *   import '@layoutsupply/avatars/editor';
 *
 *   <layout-avatar-editor seed="usr_123"></layout-avatar-editor>
 *   <layout-avatar-editor seed="usr_123" theme="dark"></layout-avatar-editor>
 *
 *   el.traits = user.avatarTraits;                  // optional: reopen a customised avatar
 *   el.addEventListener('save', (e) => e.detail)    // { traits }
 *   el.addEventListener('change', (e) => e.detail)  // { traits }
 *   el.addEventListener('cancel', () => ...)
 *
 * Everything is drawn in the browser, so editing never sends a request.
 * Match your app with the CSS custom properties in the :host block below.
 */

import {
  createAvatar,
  createAvatarEditor,
  toDataUri,
  traitsToOptions,
  type AvatarEditor,
  type EditableTrait,
  type Traits,
} from './index.js';

export const TAG = 'layout-avatar-editor';

export interface AvatarEditorSaveDetail {
  traits: Traits;
}
export interface AvatarEditorChangeDetail {
  traits: Traits;
}

type Section = 'hair' | 'skin' | 'face' | 'extras' | 'clothes' | 'background';

const SECTIONS: Array<{ id: Section; label: string }> = [
  { id: 'hair', label: 'Hair' },
  { id: 'skin', label: 'Skin' },
  { id: 'face', label: 'Facial hair' },
  { id: 'extras', label: 'Extras' },
  { id: 'clothes', label: 'Clothes' },
  { id: 'background', label: 'Background' },
];

const SHAPES = ['circle', 'rounded', 'square'] as const;

/** "sidePart" → "Side part" */
const nice = (s: string) =>
  s.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase()).replace(/ (\w)/g, (m) => m.toLowerCase());

const CSS = `
:host {
  /* Set any of these on the element to match your app. */
  --lae-accent: #3b5d7f;
  --lae-on-accent: #ffffff;
  --lae-text: #1d1b24;
  --lae-muted: #6b6878;
  --lae-surface: #ffffff;
  --lae-subtle: #f4f2ee;
  --lae-border: #e4e1da;
  --lae-radius: 14px;
  --lae-font: inherit;

  display: block;
  font-family: var(--lae-font);
  color: var(--lae-text);
  color-scheme: light;
}
:host([theme=dark]) {
  --lae-accent: #f3bc38;
  --lae-on-accent: #1d1b24;
  --lae-text: #f4f2ee;
  --lae-muted: #a8a5b3;
  --lae-surface: #1d1b24;
  --lae-subtle: #2a2833;
  --lae-border: #34313f;
  color-scheme: dark;
}
:host([hidden]) { display: none; }
* { box-sizing: border-box; }
button { font: inherit; color: inherit; cursor: pointer; }
button:focus-visible, .swatch.custom:focus-within { outline: 2px solid var(--lae-accent); outline-offset: 2px; }

.wrap {
  display: grid; grid-template-columns: 220px 1fr; gap: 24px;
  background: var(--lae-surface); border: 1px solid var(--lae-border); border-radius: var(--lae-radius);
  padding: 24px;
}
@media (max-width: 640px) { .wrap { grid-template-columns: 1fr; padding: 16px; } }

.left { display: flex; flex-direction: column; align-items: center; gap: 14px; }
.preview { width: 180px; height: 180px; display: block; transition: transform .15s ease; }
.preview.pop { transform: scale(0.94); }
@media (prefers-reduced-motion: reduce) { .preview { transition: none; } }
.shuffle {
  width: 100%; border: 0; border-radius: 999px; padding: 12px 16px;
  background: var(--lae-accent); color: var(--lae-on-accent); font-weight: 600;
  display: flex; gap: 8px; justify-content: center; align-items: center;
}
.shuffle svg { width: 18px; height: 18px; }
.shapes { display: flex; gap: 8px; }
.shapes button { border: 2px solid transparent; background: var(--lae-subtle); border-radius: 10px; padding: 4px; }
.shapes button[aria-checked=true] { border-color: var(--lae-accent); }
.shapes img { width: 36px; height: 36px; display: block; }

.tabs { display: flex; gap: 4px; flex-wrap: wrap; margin-bottom: 16px; }
.tabs button { border: 0; background: none; padding: 8px 12px; border-radius: 999px; color: var(--lae-muted); font-weight: 500; }
.tabs button[aria-selected=true] { background: var(--lae-subtle); color: var(--lae-text); }

.label { font-size: 13px; color: var(--lae-muted); margin: 14px 0 8px; }
.label:first-child { margin-top: 0; }
.options { display: grid; grid-template-columns: repeat(auto-fill, minmax(76px, 1fr)); gap: 8px; }
.option {
  border: 2px solid transparent; background: var(--lae-subtle); border-radius: 12px; padding: 6px 4px 4px;
  display: flex; flex-direction: column; align-items: center; gap: 2px; font-size: 11px; color: var(--lae-muted);
}
.option img { width: 60px; height: 60px; display: block; }
.option img.zoom { border-radius: 10px; }
.option[aria-checked=true] { border-color: var(--lae-accent); color: var(--lae-text); background: var(--lae-surface); }

.swatches { display: flex; flex-wrap: wrap; gap: 8px; }
.swatch { width: 34px; height: 34px; border-radius: 50%; border: 0; padding: 0; position: relative; box-shadow: inset 0 0 0 1px rgba(0,0,0,.12); }
.swatch[aria-checked=true] { box-shadow: 0 0 0 2px var(--lae-surface), 0 0 0 4px var(--lae-accent); }
.swatch.transparent { background: repeating-conic-gradient(#ddd 0 25%, #fff 0 50%) 0 0 / 10px 10px; }
.swatch.custom { background: conic-gradient(#f15e49, #f3bc38, #7ebf69, #51a0d8, #7160aa, #ef496f, #f15e49); overflow: hidden; cursor: pointer; }
.swatch.custom input { position: absolute; inset: 0; opacity: 0; cursor: pointer; width: 100%; height: 100%; }

.footer { grid-column: 1 / -1; display: flex; justify-content: flex-end; gap: 8px; border-top: 1px solid var(--lae-border); padding-top: 16px; }
.footer button { border: 1px solid var(--lae-border); background: var(--lae-surface); border-radius: 999px; padding: 8px 18px; }
.footer .save { background: var(--lae-accent); border-color: var(--lae-accent); color: var(--lae-on-accent); font-weight: 600; }
.footer .undo { margin-right: auto; }
`;

const SHUFFLE_ICON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 3h5v5"/><path d="M4 20 21 3"/><path d="M21 16v5h-5"/><path d="M15 15l6 6"/><path d="M4 4l5 5"/></svg>`;

// Importing this file during server rendering must not throw, so the class only
// extends HTMLElement where there is one.
const Base = (typeof HTMLElement === 'undefined' ? class {} : HTMLElement) as typeof HTMLElement;

export class LayoutAvatarEditor extends Base {
  static observedAttributes = ['seed'];

  private editor?: AvatarEditor;
  private section: Section = 'hair';
  private root!: ShadowRoot;

  private get shadow(): ShadowRoot {
    return (this.root ??= this.attachShadow({ mode: 'open' }));
  }

  /** Starts from a saved customised avatar, instead of the seed attribute. */
  set traits(t: Traits) {
    this.editor = createAvatarEditor(t);
    this.render();
  }
  /** The avatar as it is now in the editor. */
  get traits(): Traits {
    return this.ensure().traits;
  }

  connectedCallback() {
    // If the app set traits before this file loaded, the value sits on the element and hides the setter.
    if (Object.hasOwn(this, 'traits')) {
      const early = this.traits;
      Reflect.deleteProperty(this, 'traits');
      if (early) this.traits = early;
    }
    this.ensure();
    this.render();
  }

  attributeChangedCallback(_name: string, before: string | null, after: string | null) {
    if (before === after || !this.editor) return;
    this.editor = createAvatarEditor({ seed: after ?? undefined });
    this.render();
  }

  private ensure(): AvatarEditor {
    return (this.editor ??= createAvatarEditor({ seed: this.getAttribute('seed') ?? undefined }));
  }

  /** The face with one part swapped, cropped to the head when the part is small. */
  private picture(trait: EditableTrait, value: string | null, zoom: boolean): string {
    const editor = this.ensure();
    if (!zoom) return editor.previewWith(trait, value as never);
    const svg = createAvatar(traitsToOptions({ ...editor.traits, [trait]: value, shape: 'square' }));
    return toDataUri(svg.replace('viewBox="0 0 1000 1000"', 'viewBox="190 130 620 620"'));
  }

  private changed(pop = false) {
    this.render();
    if (pop) {
      const img = this.shadow.querySelector('.preview');
      img?.classList.add('pop');
      setTimeout(() => img?.classList.remove('pop'), 120);
    }
    this.dispatchEvent(new CustomEvent<AvatarEditorChangeDetail>('change', { detail: { traits: this.ensure().traits } }));
  }

  private radio(checked: boolean, tabbable = checked) {
    // Only the chosen option is in the tab order; arrow keys move within the group.
    return `role="radio" aria-checked="${checked}" tabindex="${tabbable ? 0 : -1}"`;
  }

  private pictures(trait: EditableTrait, withNone: boolean, zoom: boolean): string {
    const current = this.ensure().traits[trait];
    const values: Array<string | null> = [...(withNone ? [null] : []), ...(this.ensure().choices[trait] as string[])];
    return `<div class="options" role="radiogroup" aria-label="${nice(trait)}">${values
      .map(
        (v) => `
      <button class="option" ${this.radio(v === current)} data-trait="${trait}" data-value="${v ?? ''}">
        <img class="${zoom ? 'zoom' : ''}" src="${this.picture(trait, v, zoom)}" alt="">
        <span>${v === null ? 'None' : nice(v)}</span>
      </button>`,
      )
      .join('')}</div>`;
  }

  private swatches(trait: EditableTrait): string {
    const current = this.ensure().traits[trait] as string;
    const values = this.ensure().choices[trait] as string[];
    const isCustom = !values.includes(current);
    const start = isCustom ? current : values.find((v) => v !== 'transparent') ?? 'FFFFFF';
    return `<div class="swatches" role="radiogroup" aria-label="${nice(trait)}">${values
      .map(
        // With a custom colour no swatch is chosen, so the first one keeps the group reachable with Tab.
        (v, i) => `
      <button class="swatch ${v === 'transparent' ? 'transparent' : ''}" ${this.radio(v === current, v === current || (isCustom && i === 0))}
        aria-label="${v === 'transparent' ? 'Transparent' : `#${v}`}" title="${v === 'transparent' ? 'Transparent' : `#${v}`}"
        data-trait="${trait}" data-value="${v}" style="${v === 'transparent' ? '' : `background:#${v}`}"></button>`,
      )
      .join('')}
      <label class="swatch custom" title="Any colour" style="${isCustom ? `background:#${current}` : ''}">
        <input type="color" data-custom="${trait}" value="#${start.toLowerCase()}" aria-label="Any ${nice(trait).toLowerCase()}">
      </label>
    </div>`;
  }

  private body(): string {
    switch (this.section) {
      case 'hair':
        return `<div class="label">Colour</div>${this.swatches('hairColor')}<div class="label">Style</div>${this.pictures('hair', false, false)}`;
      case 'skin':
        return `<div class="label">Skin tone</div>${this.swatches('skinColor')}`;
      case 'face':
        return this.pictures('facialHair', true, true);
      case 'extras':
        return this.pictures('accessories', true, true);
      case 'clothes':
        return `<div class="label">Colour</div>${this.swatches('clothingColor')}`;
      case 'background':
        return `<div class="label">Colour</div>${this.swatches('backgroundColor')}`;
    }
  }

  /** A selector for the control that has focus, so it can get focus back after drawing. */
  private focusKey(): string | null {
    const el = this.shadow.activeElement as HTMLElement | null;
    if (!el) return null;
    const d = el.dataset;
    if (d.section) return `[data-section="${d.section}"]`;
    if (d.trait) return `[data-trait="${d.trait}"][aria-checked="true"]`;
    if (d.action) return `[data-action="${d.action}"]`;
    if (d.custom) return `[data-custom="${d.custom}"]`;
    return null;
  }

  private render() {
    if (!this.editor || !this.isConnected) return;
    const focus = this.focusKey();
    const t = this.editor.traits;
    this.shadow.innerHTML = `<style>${CSS}</style>
      <div class="wrap">
        <div class="left">
          <img class="preview" src="${this.editor.preview()}" alt="Your avatar">
          <button class="shuffle" data-action="shuffle">${SHUFFLE_ICON} Shuffle</button>
          <div class="shapes" role="radiogroup" aria-label="Shape">${SHAPES.map(
            (s) => `
            <button ${this.radio(t.shape === s)} aria-label="${nice(s)}" title="${nice(s)}" data-trait="shape" data-value="${s}">
              <img src="${this.editor!.previewWith('shape', s)}" alt="">
            </button>`,
          ).join('')}
          </div>
        </div>
        <div>
          <div class="tabs" role="tablist" aria-label="Parts">${SECTIONS.map(
            (s) => `
            <button role="tab" aria-selected="${s.id === this.section}" tabindex="${s.id === this.section ? 0 : -1}"
              aria-controls="panel" data-section="${s.id}">${s.label}</button>`,
          ).join('')}
          </div>
          <div role="tabpanel" id="panel" aria-label="${SECTIONS.find((s) => s.id === this.section)!.label}">${this.body()}</div>
        </div>
        <div class="footer">
          <button class="undo" data-action="reset">Undo changes</button>
          <button data-action="cancel">Cancel</button>
          <button class="save" data-action="save">Save</button>
        </div>
      </div>`;
    this.wire();
    if (focus) this.shadow.querySelector<HTMLElement>(focus)?.focus();
  }

  private wire() {
    const r = this.shadow;
    const editor = this.editor!;
    r.querySelectorAll<HTMLButtonElement>('[data-section]').forEach((b) => {
      b.onclick = () => {
        this.section = b.dataset.section as Section;
        this.render();
      };
    });
    r.querySelectorAll<HTMLButtonElement>('button[data-trait]').forEach((b) => {
      b.onclick = () => {
        editor.set(b.dataset.trait as EditableTrait, (b.dataset.value || null) as never);
        this.changed();
      };
    });
    r.querySelectorAll<HTMLInputElement>('input[data-custom]').forEach((input) => {
      // Live preview while dragging, without redrawing the picker under the pointer.
      input.oninput = () => {
        editor.set(input.dataset.custom as EditableTrait, input.value.slice(1) as never);
        r.querySelector<HTMLImageElement>('.preview')!.src = editor.preview();
      };
      input.onchange = () => this.changed();
    });
    // Arrow keys move between the options of a group, and between tabs.
    r.querySelectorAll<HTMLElement>('[role=radiogroup], [role=tablist]').forEach((group) => {
      group.onkeydown = (e) => {
        const items = [...group.querySelectorAll<HTMLButtonElement>('button')];
        const i = items.indexOf(e.target as HTMLButtonElement);
        if (i < 0) return;
        const next =
          e.key === 'ArrowRight' || e.key === 'ArrowDown' ? (i + 1) % items.length
          : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? (i - 1 + items.length) % items.length
          : e.key === 'Home' ? 0
          : e.key === 'End' ? items.length - 1
          : -1;
        if (next < 0) return;
        e.preventDefault();
        items[next].focus();
        items[next].click();
      };
    });
    r.querySelector<HTMLButtonElement>('[data-action=shuffle]')!.onclick = () => {
      editor.shuffle();
      this.changed(true);
    };
    r.querySelector<HTMLButtonElement>('[data-action=reset]')!.onclick = () => {
      editor.reset();
      this.changed();
    };
    r.querySelector<HTMLButtonElement>('[data-action=cancel]')!.onclick = () => this.dispatchEvent(new CustomEvent('cancel'));
    r.querySelector<HTMLButtonElement>('[data-action=save]')!.onclick = () =>
      this.dispatchEvent(
        new CustomEvent<AvatarEditorSaveDetail>('save', { detail: { traits: editor.traits } }),
      );
  }
}

if (typeof customElements !== 'undefined' && !customElements.get(TAG)) {
  customElements.define(TAG, LayoutAvatarEditor);
}

declare global {
  interface HTMLElementTagNameMap {
    'layout-avatar-editor': LayoutAvatarEditor;
  }
}

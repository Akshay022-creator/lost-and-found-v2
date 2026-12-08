import { h } from '../core/dom.js';
import type { ApiError } from '../core/api.js';

export function button(
  label: string,
  opts: { variant?: 'primary' | 'ghost' | 'danger' | 'subtle'; onClick?: () => void; type?: 'button' | 'submit'; disabled?: boolean } = {},
): HTMLButtonElement {
  const btn = h('button', {
    class: `btn btn-${opts.variant ?? 'primary'}`,
    text: label,
    attrs: { type: opts.type ?? 'button' },
  });
  if (opts.disabled) btn.disabled = true;
  if (opts.onClick) btn.addEventListener('click', opts.onClick);
  return btn;
}

export function badge(text: string, kind = 'neutral'): HTMLElement {
  return h('span', { class: `badge badge-${kind}`, text });
}

export function statusBadge(status: string): HTMLElement {
  const kind =
    status === 'Open' ? 'open'
    : status === 'Claim Pending' ? 'pending'
    : status === 'Returned' ? 'returned'
    : 'neutral';
  return badge(status === 'Claim Pending' ? 'Claim pending' : status, kind);
}

export interface FieldOptions {
  label: string;
  name: string;
  type?: string;
  required?: boolean;
  placeholder?: string;
  value?: string;
  hint?: string;
  min?: string;
  max?: string;
  rows?: number;
}

export function field(opts: FieldOptions): HTMLElement {
  const id = `f-${opts.name}`;
  const control =
    opts.type === 'textarea'
      ? h('textarea', {
          class: 'input',
          attrs: { id, name: opts.name, rows: opts.rows ?? 4, placeholder: opts.placeholder ?? '', required: opts.required ?? false },
        })
      : h('input', {
          class: 'input',
          attrs: {
            id, name: opts.name, type: opts.type ?? 'text',
            placeholder: opts.placeholder ?? '', required: opts.required ?? false,
            min: opts.min, max: opts.max,
          },
        });
  if (opts.value) (control as HTMLInputElement).value = opts.value;

  return h('div', { class: 'field' },
    h('label', { class: 'field-label', text: opts.label, attrs: { for: id } }),
    control,
    opts.hint ? h('p', { class: 'field-hint', text: opts.hint }) : null,
  );
}

export function selectField(
  label: string,
  name: string,
  options: readonly string[],
  selected?: string,
): HTMLElement {
  const select = h('select', { class: 'input', attrs: { id: `f-${name}`, name } });
  for (const option of options) {
    const el = h('option', { text: option, attrs: { value: option } });
    if (option === selected) el.selected = true;
    select.append(el);
  }
  return h('div', { class: 'field' },
    h('label', { class: 'field-label', text: label, attrs: { for: `f-${name}` } }),
    select,
  );
}

export function errorText(err: unknown): HTMLElement {
  const apiErr = err as ApiError;
  const message = apiErr?.message ?? 'Something went wrong.';
  const wrap = h('div', { class: 'alert alert-error' }, h('strong', { text: message }));

  if (apiErr?.fields) {
    const list = h('ul', { class: 'alert-list' });
    for (const [key, messages] of Object.entries(apiErr.fields)) {
      for (const msg of messages) list.append(h('li', { text: `${key}: ${msg}` }));
    }
    wrap.append(list);
  }
  return wrap;
}

export function emptyState(title: string, body: string, action?: HTMLElement): HTMLElement {
  return h('div', { class: 'empty' },
    h('div', { class: 'empty-icon', text: '📭' }),
    h('h3', { text: title }),
    h('p', { text: body }),
    action ?? null,
  );
}

export function loading(label = 'Loading…'): HTMLElement {
  return h('div', { class: 'loading' }, h('span', { class: 'spinner' }), h('span', { text: label }));
}

export function card(...children: (Node | string | null)[]): HTMLElement {
  const el = h('div', { class: 'card' });
  for (const child of children) {
    if (child === null) continue;
    el.append(child);
  }
  return el;
}

export function sectionTitle(text: string, sub?: string): HTMLElement {
  return h('div', { class: 'section-title' },
    h('h2', { text }),
    sub ? h('p', { class: 'muted', text: sub }) : null,
  );
}

export function pagination(page: number, pages: number, onGo: (page: number) => void): HTMLElement {
  const wrap = h('div', { class: 'pagination' });
  const prev = button('← Previous', { variant: 'subtle', onClick: () => onGo(page - 1) });
  const next = button('Next →', { variant: 'subtle', onClick: () => onGo(page + 1) });
  if (page <= 1) prev.disabled = true;
  if (page >= pages) next.disabled = true;
  wrap.append(prev, h('span', { class: 'muted', text: `Page ${page} of ${pages}` }), next);
  return wrap;
}

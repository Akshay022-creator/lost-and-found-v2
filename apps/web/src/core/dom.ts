type Child = Node | string | number | null | undefined | false;

export interface Props {
  class?: string;
  text?: string;
  html?: never;
  onClick?: (event: MouseEvent) => void;
  onSubmit?: (event: SubmitEvent) => void;
  attrs?: Record<string, string | number | boolean | null | undefined>;
  dataset?: Record<string, string>;
}

/**
 * Builds DOM nodes. Text always goes through textContent, so untrusted data
 * can never become markup. There is deliberately no innerHTML path here.
 */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Props | null = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  const p: Props = props ?? {};

  if (p.class) el.className = p.class;
  if (p.text !== undefined) el.textContent = p.text;
  if (p.onClick) el.addEventListener('click', p.onClick as EventListener);
  if (p.onSubmit) el.addEventListener('submit', p.onSubmit as EventListener);

  for (const [key, value] of Object.entries(p.attrs ?? {})) {
    if (value === null || value === undefined || value === false) continue;
    el.setAttribute(key, String(value));
  }
  for (const [key, value] of Object.entries(p.dataset ?? {})) {
    el.dataset[key] = value;
  }

  append(el, children);
  return el;
}

export function append(parent: HTMLElement, children: Child[]): void {
  for (const child of children) {
    if (child === null || child === undefined || child === false) continue;
    parent.append(typeof child === 'string' || typeof child === 'number'
      ? document.createTextNode(String(child))
      : child);
  }
}

export function clear(el: HTMLElement): void {
  el.replaceChildren();
}

export function mount(el: HTMLElement, ...children: Child[]): void {
  el.replaceChildren();
  append(el, children);
}

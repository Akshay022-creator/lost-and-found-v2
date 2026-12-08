export function getView(): HTMLElement {
  const el = document.getElementById('view');
  if (!el) throw new Error('#view is missing from index.html');
  return el;
}

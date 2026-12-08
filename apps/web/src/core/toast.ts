type ToastKind = 'success' | 'error' | 'info' | 'warning';

export function toast(message: string, kind: ToastKind = 'success'): void {
  const root = document.getElementById('toast-root');
  if (!root) return;

  const el = document.createElement('div');
  el.className = `toast toast-${kind}`;
  el.textContent = message;
  root.append(el);

  window.setTimeout(() => {
    el.classList.add('toast-out');
    window.setTimeout(() => el.remove(), 250);
  }, 3600);
}

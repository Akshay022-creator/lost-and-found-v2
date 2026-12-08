export interface RouteContext {
  params: Record<string, string>;
  query: URLSearchParams;
}

type Handler = (ctx: RouteContext) => void | Promise<void>;

interface Route {
  pattern: string[];
  handler: Handler;
}

let routes: Route[] = [];

export function defineRoutes(map: Record<string, Handler>): void {
  routes = Object.entries(map).map(([pattern, handler]) => ({
    pattern: pattern.replace(/^#?\/?/, '').split('/').filter(Boolean),
    handler,
  }));
}

export function currentPath(): string {
  return window.location.hash.replace(/^#/, '') || '/browse';
}

export function navigate(path: string, options: { replace?: boolean } = {}): void {
  const hash = `#${path}`;
  if (options.replace) {
    window.history.replaceState(null, '', hash);
    void render();
  } else if (window.location.hash === hash) {
    void render();
  } else {
    window.location.hash = hash;
  }
}

function match(path: string): { route: Route; params: Record<string, string> } | null {
  const segments = path.replace(/^\/?/, '').split('/').filter(Boolean);
  for (const route of routes) {
    if (route.pattern.length !== segments.length) continue;
    const params: Record<string, string> = {};
    let ok = true;
    for (const [i, part] of route.pattern.entries()) {
      const seg = segments[i] ?? '';
      if (part.startsWith(':')) {
        params[part.slice(1)] = decodeURIComponent(seg);
      } else if (part !== seg) {
        ok = false;
        break;
      }
    }
    if (ok) return { route, params };
  }
  return null;
}

export async function render(): Promise<void> {
  const path = currentPath();
  const url = new URL(window.location.href.replace('#', '?'));
  const found = match(path.split('?')[0] ?? '');

  if (!found) {
    navigate('/browse', { replace: true });
    return;
  }

  await found.route.handler({ params: found.params, query: url.searchParams });
}

export function startRouter(): void {
  window.addEventListener('hashchange', () => void render());
  void render();
}

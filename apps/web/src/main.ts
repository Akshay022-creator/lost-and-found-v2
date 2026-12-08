import { h } from './core/dom.js';
import { defineRoutes, navigate, startRouter } from './core/router.js';
import { getUser, loadSession, logout, onAuthChange } from './core/auth.js';
import { toast } from './core/toast.js';
import { button } from './ui/index.js';
import { renderBrowse } from './features/items/list.js';
import { renderItem } from './features/items/detail.js';
import { renderReport } from './features/items/form.js';
import { renderMyClaims } from './features/claims/review.js';
import { renderReceipt } from './features/handover/receipt.js';
import { renderVerify } from './features/verify/page.js';
import { renderAdmin } from './features/admin/dashboard.js';
import { renderLogin, renderRegister } from './features/auth/pages.js';

function applyTheme(theme: string): void {
  document.documentElement.dataset.theme = theme;
  localStorage.setItem('lf-theme', theme);
}

function initTheme(): void {
  const saved = localStorage.getItem('lf-theme');
  const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  applyTheme(saved ?? (prefersDark ? 'dark' : 'light'));
}

function buildShell(): void {
  const app = document.getElementById('app');
  if (!app) throw new Error('#app is missing');

  const navLinks = h('div', { class: 'nav-links' });

  const refreshNav = (): void => {
    const user = getUser();
    navLinks.replaceChildren();

    const links: [string, string][] = [
      ['/browse', 'Browse'],
      ['/report', 'Report'],
    ];
    if (user) links.push(['/claims', 'My claims']);
    if (user?.role === 'admin') links.push(['/admin', 'Admin']);

    for (const [path, label] of links) {
      const a = h('a', {
        class: 'nav-link',
        text: label,
        attrs: { href: `#${path}` },
        dataset: { path },
      });
      navLinks.append(a);
    }

    const themeBtn = button(
      document.documentElement.dataset.theme === 'dark' ? '☀️' : '🌙',
      {
        variant: 'subtle',
        onClick: () => {
          const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
          applyTheme(next);
          themeBtn.textContent = next === 'dark' ? '☀️' : '🌙';
        },
      },
    );
    navLinks.append(themeBtn);

    if (user) {
      navLinks.append(
        h('span', { class: 'muted', text: user.name }),
        button('Sign out', {
          variant: 'subtle',
          onClick: async () => {
            await logout();
            toast('Signed out', 'info');
            navigate('/browse');
          },
        }),
      );
    } else {
      navLinks.append(button('Sign in', { onClick: () => navigate('/login') }));
    }
  };

  const nav = h('nav', { class: 'nav' },
    h('div', { class: 'nav-inner' },
      h('a', { class: 'brand', attrs: { href: '#/browse' } },
        h('span', { text: '🔍' }),
        h('span', { text: 'Campus Lost & Found' }),
      ),
      navLinks,
    ),
  );

  app.replaceChildren(nav, h('main', { attrs: { id: 'view' } }));

  refreshNav();
  onAuthChange(refreshNav);

  window.addEventListener('hashchange', () => {
    for (const link of navLinks.querySelectorAll<HTMLAnchorElement>('.nav-link')) {
      const active = window.location.hash.startsWith(`#${link.dataset.path}`);
      link.classList.toggle('active', active);
    }
  });
}

async function main(): Promise<void> {
  initTheme();
  buildShell();

  defineRoutes({
    '/': renderBrowse,
    '/browse': renderBrowse,
    '/item/:id': renderItem,
    '/report': renderReport,
    '/claims': renderMyClaims,
    '/receipt/:itemId': renderReceipt,
    '/verify/:code': renderVerify,
    '/admin': renderAdmin,
    '/login': renderLogin,
    '/register': renderRegister,
  });

  try {
    await loadSession();
  } catch {
    // Offline or API down: the browse page will show the error itself.
  }

  startRouter();
}

void main();

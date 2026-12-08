import type { AdminStats, Claim, PublicUser } from '@lf/shared';
import { h } from '../../core/dom.js';
import { api } from '../../core/api.js';
import { getUser } from '../../core/auth.js';
import { navigate } from '../../core/router.js';
import { formatDate, timeAgo } from '../../core/format.js';
import { toast } from '../../core/toast.js';
import { button, card, errorText, loading, statusBadge } from '../../ui/index.js';
import { getView } from '../view.js';

function stat(value: string | number, label: string): HTMLElement {
  return h('div', { class: 'stat' },
    h('div', { class: 'stat-value', text: String(value) }),
    h('div', { class: 'stat-label', text: label }),
  );
}

function breakdown(title: string, rows: { label: string; count: number }[]): HTMLElement {
  const table = h('table', { class: 'table' });
  table.append(
    h('thead', null, h('tr', null, h('th', { text: title }), h('th', { text: 'Items' }))),
  );
  const body = h('tbody');
  for (const row of rows) {
    body.append(h('tr', null, h('td', { text: row.label }), h('td', { text: String(row.count) })));
  }
  table.append(body);
  return card(table);
}

export async function renderAdmin(): Promise<void> {
  const user = getUser();
  if (!user) {
    navigate('/login');
    return;
  }
  if (user.role !== 'admin') {
    getView().replaceChildren(h('div', { class: 'page' }, errorText({ message: 'Admin access required' })));
    return;
  }

  const view = getView();
  view.replaceChildren(h('div', { class: 'page' }, loading('Loading dashboard…')));

  try {
    const [stats, claimsResult, usersResult] = await Promise.all([
      api.adminStats(),
      api.adminClaims(),
      api.adminUsers(),
    ]);

    const s: AdminStats = stats;

    const claimsTable = h('table', { class: 'table' });
    claimsTable.append(
      h('thead', null, h('tr', null,
        h('th', { text: 'Item' }), h('th', { text: 'Claimant' }),
        h('th', { text: 'Status' }), h('th', { text: 'When' }),
      )),
    );
    const claimsBody = h('tbody');
    for (const claim of claimsResult.claims.slice(0, 25)) {
      claimsBody.append(
        h('tr', null,
          h('td', null, h('a', { text: claim.itemTitle ?? '—', attrs: { href: `#/item/${claim.itemId}` } })),
          h('td', { text: claim.userName || '—' }),
          h('td', null, statusBadge(claim.status === 'Pending' ? 'Claim Pending' : claim.status)),
          h('td', { text: timeAgo(claim.createdAt) }),
        ),
      );
    }
    claimsTable.append(claimsBody);

    const usersTable = h('table', { class: 'table' });
    usersTable.append(
      h('thead', null, h('tr', null,
        h('th', { text: 'Name' }), h('th', { text: 'Email' }),
        h('th', { text: 'Role' }), h('th', { text: 'Joined' }),
      )),
    );
    const usersBody = h('tbody');
    for (const u of usersResult.users as PublicUser[]) {
      usersBody.append(
        h('tr', null,
          h('td', { text: u.name }),
          h('td', { text: u.email }),
          h('td', { text: u.role }),
          h('td', { text: formatDate(u.createdAt) }),
        ),
      );
    }
    usersTable.append(usersBody);

    view.replaceChildren(
      h('div', { class: 'page' },
        h('div', { class: 'spread page-header' },
          h('div', null,
            h('h1', { text: 'Admin dashboard' }),
            h('p', { class: 'muted', text: 'Everything happening across the portal.' }),
          ),
          button('Export CSV', {
            variant: 'subtle',
            onClick: () => {
              window.location.href = '/api/admin/export.csv';
              toast('Preparing CSV…', 'info');
            },
          }),
        ),
        h('div', { class: 'stat-grid' },
          stat(s.items.total, 'Items'),
          stat(s.items.open, 'Open'),
          stat(s.items.claimPending, 'Claim pending'),
          stat(s.items.returned, 'Returned'),
          stat(s.claims.pending, 'Claims to review'),
          stat(s.users, 'Users'),
          stat(s.medianDaysToReturn ?? '—', 'Median days to return'),
        ),
        h('div', { class: 'grid', attrs: { style: 'grid-template-columns:repeat(auto-fit,minmax(280px,1fr)); margin-top:1.5rem' } },
          breakdown('By category', s.byCategory.map((r) => ({ label: r.category, count: r.count }))),
          breakdown('By block', s.byBlock.map((r) => ({ label: r.block, count: r.count }))),
        ),
        h('h2', { text: 'Recent claims', attrs: { style: 'margin-top:2rem' } }),
        card(claimsTable),
        h('h2', { text: 'Users', attrs: { style: 'margin-top:2rem' } }),
        card(usersTable),
      ),
    );
  } catch (err) {
    view.replaceChildren(h('div', { class: 'page' }, errorText(err)));
  }
}

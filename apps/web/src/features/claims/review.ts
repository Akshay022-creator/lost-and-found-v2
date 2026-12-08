import type { Claim } from '@lf/shared';
import { h } from '../../core/dom.js';
import { api } from '../../core/api.js';
import { getUser } from '../../core/auth.js';
import { navigate } from '../../core/router.js';
import { timeAgo } from '../../core/format.js';
import { toast } from '../../core/toast.js';
import { card, emptyState, errorText, loading, statusBadge } from '../../ui/index.js';
import { getView } from '../view.js';

function claimRow(claim: Claim): HTMLElement {
  return card(
    h('div', { class: 'spread' },
      h('div', null,
        h('strong', { text: claim.itemTitle ?? 'Item' }),
        h('p', { class: 'muted', text: `${claim.userName || 'Claimant'} · ${timeAgo(claim.createdAt)}` }),
      ),
      statusBadge(claim.status === 'Pending' ? 'Claim Pending' : claim.status),
    ),
    h('p', { class: 'muted', text: claim.proof }),
  );
}

export async function renderMyClaims(): Promise<void> {
  const user = getUser();
  if (!user) {
    navigate('/login');
    return;
  }

  const view = getView();
  const mine = h('div', { class: 'stack' }, loading());
  const incoming = h('div', { class: 'stack' }, loading());

  view.replaceChildren(
    h('div', { class: 'page' },
      h('h1', { text: 'My claims' }),
      h('p', { class: 'muted', text: 'Claims you submitted, and claims waiting on your decision.' }),
      h('h2', { text: 'Submitted by me', attrs: { style: 'margin-top:1.5rem' } }),
      mine,
      h('h2', { text: 'Waiting on me', attrs: { style: 'margin-top:2rem' } }),
      incoming,
    ),
  );

  try {
    const [myResult, incomingResult] = await Promise.all([api.myClaims(), api.incomingClaims()]);

    mine.replaceChildren(
      myResult.claims.length === 0
        ? emptyState('No claims yet', 'When you claim a found item, it appears here.')
        : h('div', { class: 'stack' }, ...myResult.claims.map(claimRow)),
    );

    const pending = incomingResult.claims.filter((c) => c.status === 'Pending');
    incoming.replaceChildren(
      pending.length === 0
        ? emptyState('Nothing to review', 'Claims on items you reported will appear here.')
        : h('div', { class: 'stack' },
            ...pending.map((claim) =>
              card(
                h('strong', { text: claim.itemTitle ?? 'Item' }),
                h('p', { class: 'muted', text: `Proof: ${claim.proof}` }),
                h('div', { class: 'row' },
                  h('a', {
                    text: 'Open item to review →',
                    attrs: { href: `#/item/${claim.itemId}` },
                    onClick: () => toast('Opening item', 'info'),
                  }),
                ),
              ),
            ),
          ),
    );
  } catch (err) {
    mine.replaceChildren(errorText(err));
    incoming.replaceChildren();
  }
}

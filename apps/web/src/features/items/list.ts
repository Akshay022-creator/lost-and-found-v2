import { BLOCKS, CATEGORIES, ITEM_STATUSES, ITEM_TYPES } from '@lf/shared';
import type { Item, ItemList } from '@lf/shared';
import { h } from '../../core/dom.js';
import { api } from '../../core/api.js';
import { navigate } from '../../core/router.js';
import type { RouteContext } from '../../core/router.js';
import { formatDate } from '../../core/format.js';
import { button, emptyState, errorText, loading, pagination, statusBadge } from '../../ui/index.js';
import { getView } from '../view.js';

function itemCard(item: Item): HTMLElement {
  const photo = item.photoUrls[0];
  return h('div', { class: 'card item-card', onClick: () => navigate(`/item/${item.id}`) },
    photo
      ? h('img', { class: 'item-photo', attrs: { src: photo, alt: item.title, loading: 'lazy' } })
      : h('div', { class: 'item-photo-placeholder', text: '📦' }),
    h('div', { class: 'row' },
      h('span', { class: `badge badge-${item.type === 'Lost' ? 'lost' : 'found'}`, text: item.type }),
      statusBadge(item.status),
      item.isUrgent ? h('span', { class: 'badge badge-urgent', text: 'Urgent' }) : null,
    ),
    h('div', { class: 'item-title', text: item.title }),
    h('div', { class: 'item-desc', text: item.description }),
    h('div', { class: 'item-meta' },
      h('span', { text: `📍 ${item.block}` }),
      h('span', { text: `📅 ${formatDate(item.occurredOn)}` }),
    ),
  );
}

export async function renderBrowse(ctx: RouteContext): Promise<void> {
  const view = getView();
  const q = ctx.query;

  const search = h('input', {
    class: 'input',
    attrs: { type: 'search', placeholder: 'Search title or description…', value: q.get('q') ?? '' },
  });

  const select = (name: string, options: readonly string[], current: string | null) => {
    const el = h('select', { class: 'input', attrs: { name } });
    el.append(h('option', { text: `All ${name}`, attrs: { value: '' } }));
    for (const option of options) {
      const opt = h('option', { text: option, attrs: { value: option } });
      if (option === current) opt.selected = true;
      el.append(opt);
    }
    return el;
  };

  const blockSelect = select('block', BLOCKS, q.get('block'));
  const categorySelect = select('category', CATEGORIES, q.get('category'));
  const typeSelect = select('type', ITEM_TYPES, q.get('type'));
  const statusSelect = select('status', ITEM_STATUSES, q.get('status'));

  const apply = () => {
    const params = new URLSearchParams();
    const values: [string, string][] = [
      ['q', search.value.trim()],
      ['block', blockSelect.value],
      ['category', categorySelect.value],
      ['type', typeSelect.value],
      ['status', statusSelect.value],
    ];
    for (const [key, value] of values) if (value) params.set(key, value);
    navigate(`/browse${params.toString() ? `?${params}` : ''}`);
  };

  search.addEventListener('keydown', (event) => {
    if ((event as KeyboardEvent).key === 'Enter') apply();
  });
  for (const el of [blockSelect, categorySelect, typeSelect, statusSelect]) {
    el.addEventListener('change', apply);
  }

  const filters = h('div', { class: 'filters' },
    h('div', { class: 'field', attrs: { style: 'flex:1; min-width:220px' } }, search),
    h('div', { class: 'field' }, blockSelect),
    h('div', { class: 'field' }, categorySelect),
    h('div', { class: 'field' }, typeSelect),
    h('div', { class: 'field' }, statusSelect),
    button('Search', { onClick: apply }),
    button('Reset', { variant: 'subtle', onClick: () => navigate('/browse') }),
  );

  const results = h('div', { class: 'stack' }, loading());

  view.replaceChildren(
    h('div', { class: 'page' },
      h('div', { class: 'spread page-header' },
        h('div', null,
          h('h1', { text: 'Browse items' }),
          h('p', { class: 'muted', text: 'Everything reported across campus, newest first.' }),
        ),
        button('Report an item', { onClick: () => navigate('/report') }),
      ),
      filters,
      results,
    ),
  );

  try {
    const data: ItemList = await api.items({
      page: Number(q.get('page') ?? 1),
      limit: 12,
      ...(q.get('q') ? { q: q.get('q') as string } : {}),
      ...(q.get('block') ? { block: q.get('block') as never } : {}),
      ...(q.get('category') ? { category: q.get('category') as never } : {}),
      ...(q.get('type') ? { type: q.get('type') as never } : {}),
      ...(q.get('status') ? { status: q.get('status') as never } : {}),
    });

    if (data.items.length === 0) {
      results.replaceChildren(
        emptyState(
          'Nothing here yet',
          'No items match these filters. Try widening your search.',
          button('Report an item', { onClick: () => navigate('/report') }),
        ),
      );
      return;
    }

    const grid = h('div', { class: 'items-grid' });
    for (const item of data.items) grid.append(itemCard(item));

    results.replaceChildren(
      h('p', { class: 'muted', text: `${data.total} item${data.total === 1 ? '' : 's'}` }),
      grid,
      pagination(data.page, data.pages, (page) => {
        const params = new URLSearchParams(q);
        params.set('page', String(page));
        navigate(`/browse?${params}`);
      }),
    );
  } catch (err) {
    results.replaceChildren(errorText(err));
  }
}

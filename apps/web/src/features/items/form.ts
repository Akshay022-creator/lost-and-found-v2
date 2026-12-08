import { BLOCKS, CATEGORIES, ITEM_TYPES, itemInputSchema } from '@lf/shared';
import { h } from '../../core/dom.js';
import { api } from '../../core/api.js';
import type { Match } from '@lf/shared';
import { getUser } from '../../core/auth.js';
import { navigate } from '../../core/router.js';
import { formatDate, today } from '../../core/format.js';
import { toast } from '../../core/toast.js';
import { button, card, errorText, field, selectField } from '../../ui/index.js';
import { getView } from '../view.js';
import { uploadPhoto } from './photo.js';

export function renderReport(): void {
  const user = getUser();
  if (!user) {
    navigate('/login');
    return;
  }

  const view = getView();
  const errors = h('div');
  const photoStatus = h('p', { class: 'field-hint', text: 'Optional. Compressed in your browser before upload.' });
  let photoUrls: string[] = [];

  const fileInput = h('input', { class: 'input', attrs: { type: 'file', accept: 'image/*', id: 'photo' } });

  fileInput.addEventListener('change', async () => {
    const file = fileInput.files?.[0];
    if (!file) return;
    photoStatus.textContent = 'Uploading…';
    try {
      photoUrls = [await uploadPhoto(file)];
      photoStatus.textContent = 'Photo attached.';
      toast('Photo uploaded');
    } catch (err) {
      photoUrls = [];
      photoStatus.textContent = `Photo not attached: ${(err as Error).message}`;
    }
  });

  const form = h('form', { attrs: { novalidate: true } });
  const grid = h('div', { class: 'form-grid' });

  grid.append(
    selectField('Is it lost or found?', 'type', ITEM_TYPES, 'Lost'),
    selectField('Category', 'category', CATEGORIES),
    selectField('Campus block', 'block', BLOCKS),
    field({ label: 'Where exactly?', name: 'location', required: true, placeholder: 'Library, 2nd floor desk' }),
    field({ label: 'Date', name: 'occurredOn', type: 'date', required: true, value: today() }),
    field({ label: 'Contact email', name: 'contactEmail', type: 'email', required: true, value: user.email }),
    field({ label: 'Contact phone', name: 'contactPhone', placeholder: '9876543210' }),
  );

  const titleField = field({ label: 'What is the item?', name: 'title', required: true, placeholder: 'Black Casio calculator' });
  const descField = field({
    label: 'Description',
    name: 'description',
    type: 'textarea',
    required: true,
    placeholder: 'Colour, brand, distinguishing marks. Never write something only the owner would know.',
  });
  titleField.classList.add('span-2');
  descField.classList.add('span-2');
  grid.append(titleField, descField);

  const urgent = h('label', { class: 'row' },
    h('input', { attrs: { type: 'checkbox', name: 'isUrgent' } }),
    h('span', { class: 'muted', text: 'Mark as urgent (ID cards, keys, exam tickets)' }),
  );

  const photoBlock = h('div', { class: 'field span-2' },
    h('label', { class: 'field-label', text: 'Photo' }),
    fileInput,
    photoStatus,
  );

  grid.append(urgent, photoBlock);

  const checkStatus = h('p', { class: 'field-hint' });
  const matchList = h('div', { class: 'stack' });

  const checkButton = button('Check for similar reports', {
    variant: 'subtle',
    onClick: async () => {
      const data = new FormData(form);
      const title = String(data.get('title') ?? '').trim();
      if (title.length < 3) {
        checkStatus.textContent = 'Type the item name first.';
        return;
      }
      checkStatus.textContent = 'Checking…';
      matchList.replaceChildren();
      try {
        const { matches } = await api.matchesForDraft({
          type: String(data.get('type') ?? 'Lost'),
          category: String(data.get('category') ?? 'Other'),
          block: String(data.get('block') ?? 'IT'),
          title,
          occurredOn: String(data.get('occurredOn') ?? today()),
        });
        if (matches.length === 0) {
          checkStatus.textContent = 'No similar reports found. Good to go.';
          return;
        }
        checkStatus.textContent = 'Similar reports already exist — check these before posting:';
        for (const match of matches.slice(0, 3) as Match[]) {
          matchList.append(
            h('div', { class: 'card', attrs: { style: 'cursor:pointer' }, onClick: () => navigate(`/item/${match.id}`) },
              h('div', { class: 'spread' },
                h('strong', { text: match.title }),
                h('span', { class: 'badge badge-open', text: `${match.confidence}% match` }),
              ),
              h('p', { class: 'muted', text: `${match.type} · ${match.block} · ${formatDate(match.occurredOn)}` }),
            ),
          );
        }
      } catch (err) {
        checkStatus.textContent = (err as Error).message;
      }
    },
  });

  const duplicateBlock = h('div', { class: 'field span-2' },
    h('label', { class: 'field-label', text: 'Already reported?' }),
    checkButton,
    checkStatus,
    matchList,
  );

  grid.append(duplicateBlock);
  form.append(errors, grid, button('Submit report', { type: 'submit' }));

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    errors.replaceChildren();
    const data = new FormData(form);

    const parsed = itemInputSchema.safeParse({
      type: data.get('type'),
      category: data.get('category'),
      block: data.get('block'),
      title: String(data.get('title') ?? '').trim(),
      description: String(data.get('description') ?? '').trim(),
      location: String(data.get('location') ?? '').trim(),
      occurredOn: String(data.get('occurredOn') ?? ''),
      contactEmail: String(data.get('contactEmail') ?? '').trim(),
      contactPhone: String(data.get('contactPhone') ?? '').trim(),
      isUrgent: data.get('isUrgent') === 'on',
      photoUrls,
    });

    if (!parsed.success) {
      const fields: Record<string, string[]> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path.join('.') || '_';
        (fields[key] ??= []).push(issue.message);
      }
      errors.replaceChildren(errorText({ message: 'Please fix these fields', fields }));
      return;
    }

    try {
      const item = await api.createItem(parsed.data);
      toast('Report published');
      navigate(`/item/${item.id}`);
    } catch (err) {
      errors.replaceChildren(errorText(err));
    }
  });

  view.replaceChildren(
    h('div', { class: 'page', attrs: { style: 'max-width:760px' } },
      h('h1', { text: 'Report an item' }),
      h('p', { class: 'muted', text: 'The more specific the description, the faster it gets matched.' }),
      card(form),
    ),
  );
}

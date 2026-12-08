import { h } from '../../core/dom.js';
import { navigate } from '../../core/router.js';
import { login, register } from '../../core/auth.js';
import { toast } from '../../core/toast.js';
import { button, card, errorText, field } from '../../ui/index.js';
import { getView } from '../view.js';

export function renderLogin(): void {
  const view = getView();
  const form = h('form', { class: 'stack', attrs: { novalidate: true } });
  const errors = h('div');

  form.append(
    field({ label: 'College email', name: 'email', type: 'email', required: true, placeholder: 'you@campus.edu' }),
    field({ label: 'Password', name: 'password', type: 'password', required: true }),
    button('Sign in', { type: 'submit' }),
  );

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    errors.replaceChildren();
    const data = new FormData(form);
    try {
      await login(String(data.get('email') ?? ''), String(data.get('password') ?? ''));
      toast('Signed in');
      navigate('/browse');
    } catch (err) {
      errors.replaceChildren(errorText(err));
    }
  });

  view.replaceChildren(
    h('div', { class: 'page', attrs: { style: 'max-width:420px' } },
      h('h1', { text: 'Sign in' }),
      h('p', { class: 'muted', text: 'Report lost items, claim what you found, and track handovers.' }),
      errors,
      card(form),
      h('p', { class: 'muted', attrs: { style: 'margin-top:1rem' } },
        'No account yet? ',
        h('a', { text: 'Create one', attrs: { href: '#/register' } }),
      ),
    ),
  );
}

export function renderRegister(): void {
  const view = getView();
  const form = h('form', { class: 'stack', attrs: { novalidate: true } });
  const errors = h('div');

  form.append(
    field({ label: 'Full name', name: 'name', required: true, placeholder: 'Asha Rao' }),
    field({ label: 'College email', name: 'email', type: 'email', required: true }),
    field({ label: 'Department / block', name: 'dept', placeholder: 'IT Block' }),
    field({ label: 'Password', name: 'password', type: 'password', required: true, hint: 'At least 8 characters' }),
    button('Create account', { type: 'submit' }),
  );

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    errors.replaceChildren();
    const data = new FormData(form);
    try {
      await register({
        name: String(data.get('name') ?? ''),
        email: String(data.get('email') ?? ''),
        password: String(data.get('password') ?? ''),
        dept: String(data.get('dept') ?? '') || undefined,
      });
      toast('Account created');
      navigate('/browse');
    } catch (err) {
      errors.replaceChildren(errorText(err));
    }
  });

  view.replaceChildren(
    h('div', { class: 'page', attrs: { style: 'max-width:420px' } },
      h('h1', { text: 'Create your account' }),
      errors,
      card(form),
      h('p', { class: 'muted', attrs: { style: 'margin-top:1rem' } },
        'Already registered? ',
        h('a', { text: 'Sign in', attrs: { href: '#/login' } }),
      ),
    ),
  );
}

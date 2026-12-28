import { durum, kur, Red } from './api';
import { openClerk, type Clerk, type ClerkSession } from './clerk';
import './stil.css';

/**
 * Shows a sign-in form, and nothing else before the server has said who it is. This page decides nothing: without the server's yes
 * there is no data. For everybody but the owner it goes blank and signs him out.
 */
const root = document.querySelector<HTMLElement>('#kok')!;
let over = false;

function say(text: string, button?: [string, () => void]): void {
  const p = document.createElement('p');
  p.textContent = text;
  root.className = 'soz';
  root.replaceChildren(p);
  if (!button) return;
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = button[0];
  b.onclick = button[1];
  root.append(b);
}
/** Nothing at all, for good; only loading the page again brings the form back. */
function blank(clerk: Clerk): void {
  if (over) return;
  over = true;
  document.title = '';
  document.body.replaceChildren();
  document.documentElement.className = 'bos';
  void clerk.signOut().catch(() => {}).finally(() => document.body.replaceChildren());
}

async function enter(clerk: Clerk, session: ClerkSession): Promise<void> {
  kur((fresh) => (clerk.session ?? session).getToken({ skipCache: fresh }), () => blank(clerk));
  say('');
  try {
    const [first, { panel }] = await Promise.all([durum(1), import('./panel')]);
    if (over) return;
    document.title = 'Biga, yönetim';
    root.className = '';
    root.replaceChildren();
    panel(root, first, () => void clerk.signOut().finally(() => location.replace('/admin')));
  } catch (e) {
    if (over) return;
    const kod = e instanceof Red ? e.kod : -1;
    if (kod === 401) say('Giriş doğrulanamadı.', ['Çık, yeniden dene', () => void clerk.signOut().finally(() => location.replace('/admin'))]);
    else say(kod === 429 ? 'Çok sık denendi. Yarım dakika bekle.' : 'Şu an açılamadı.', ['Yeniden dene', () => void enter(clerk, session)]);
  }
}

async function start(): Promise<void> {
  if (location.protocol === 'http:' && !/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) return location.replace(location.href.replace(/^http:/, 'https:'));
  const r = await fetch('/api/admin/giris', { cache: 'no-store' });
  if (!r.ok) return say('Şu an kapalı.');
  const { anahtar, ev } = (await r.json()) as { anahtar: string; ev: string };
  const clerk = await openClerk(anahtar, ev, () => over);
  let entered = false;
  let form: HTMLElement | null = null;
  const look = () => {
    if (over || entered) return;
    if (clerk.session) {
      entered = true;
      if (form) clerk.unmountSignIn(form);
      return void enter(clerk, clerk.session);
    }
    if (form) return;
    root.className = 'giris';
    root.replaceChildren((form = document.createElement('div')));
    clerk.mountSignIn(form, { routing: 'hash', withSignUp: true, forceRedirectUrl: '/admin', signUpForceRedirectUrl: '/admin' });
  };
  clerk.addListener(look);
  look();
}
start().catch(() => say('Şu an açılamadı.', ['Yeniden dene', () => location.reload()]));

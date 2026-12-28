/** The part of ClerkJS that is used here. It is loaded from Clerk's own address, as its documentation describes, and only on this page. */
export interface ClerkSession { id: string; getToken(o?: { skipCache?: boolean }): Promise<string | null> }
export interface Clerk {
  session: ClerkSession | null | undefined;
  load(o: object): Promise<void>;
  addListener(f: (e: { session?: ClerkSession | null }) => void): () => void;
  mountSignIn(el: HTMLElement, o?: object): void;
  unmountSignIn(el: HTMLElement): void;
  signOut(o?: { redirectUrl?: string }): Promise<void>;
}
declare global {
  interface Window { Clerk?: Clerk; __internal_ClerkUICtor?: unknown }
}

const script = (src: string, key?: string): Promise<void> =>
  new Promise((done, fail) => {
    const s = document.createElement('script');
    s.src = src;
    s.crossOrigin = 'anonymous';
    if (key) s.dataset.clerkPublishableKey = key;
    s.onload = () => done();
    s.onerror = () => fail(new Error('Clerk yüklenemedi'));
    document.head.append(s);
  });

/** Shown by Clerk's own form; its Turkish texts are a package of their own, these few sentences are enough. */
const SOZLER = {
  locale: 'tr-TR',
  dividerText: 'ya da',
  socialButtonsBlockButton: '{{provider|titleize}} ile devam et',
  formFieldLabel__emailAddress: 'E-posta adresin',
  formFieldInputPlaceholder__emailAddress: '',
  formButtonPrimary: 'Devam et',
  backButton: 'Geri',
  signIn: {
    start: { title: 'Giriş', titleCombined: 'Giriş', subtitle: ' ', subtitleCombined: ' ' },
    emailCode: { title: 'E-postana bak', subtitle: 'Gelen kodu yaz', formTitle: 'Kod', resendButton: 'Kod gelmedi mi? Yeniden gönder' },
  },
  signUp: { emailCode: { title: 'E-postana bak', subtitle: 'Gelen kodu yaz', formTitle: 'Kod', resendButton: 'Kod gelmedi mi? Yeniden gönder' } },
};

/** `still`: nobody is taken anywhere any more, the page stays as it is. */
export async function openClerk(key: string, host: string, still: () => boolean): Promise<Clerk> {
  await Promise.all([script(`https://${host}/npm/@clerk/ui@1/dist/ui.browser.js`), script(`https://${host}/npm/@clerk/clerk-js@6/dist/clerk.browser.js`, key)]);
  const clerk = window.Clerk;
  if (!clerk) throw new Error('Clerk yüklenemedi');
  const go = (to: string) => {
    if (still()) return;
    const u = new URL(to, location.href);
    if (u.origin !== location.origin || u.pathname !== location.pathname) return location.assign(u.origin === location.origin ? '/admin' : u);
    // Steps of the form are written behind the #; without one it is finished, and the listener knows the rest.
    if (u.hash) location.hash = u.hash;
    else history.replaceState(null, '', u.pathname);
  };
  await clerk.load({
    ui: { ClerkUI: window.__internal_ClerkUICtor }, telemetry: false, localization: SOZLER, routerPush: go, routerReplace: go,
    signInUrl: '/admin', signUpUrl: '/admin', signInForceRedirectUrl: '/admin', signUpForceRedirectUrl: '/admin', afterSignOutUrl: '/admin',
  });
  return clerk;
}

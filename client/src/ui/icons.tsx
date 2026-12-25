const paths = {
  duzelt: <path d="M4 20.5V9l6-4.5v16M4 20.5h7M7 12v0M7 16v0M14 20l.7-3.2 5-5.1a1.4 1.4 0 0 1 2 0l.4.4a1.4 1.4 0 0 1 0 2l-5 5.1z" />,
  kapat: <path d="M6 6l12 12M18 6 6 18" />,
  ara: <><circle cx="10.5" cy="10.5" r="6" /><path d="m15 15 5 5" /></>,
};
export const Icon = ({ name }: { name: keyof typeof paths }) => (
  <svg class="icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">{paths[name]}</svg>
);

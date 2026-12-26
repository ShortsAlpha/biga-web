const paths = {
  duzelt: <path d="M4 20.5V9l6-4.5v16M4 20.5h7M7 12v0M7 16v0M14 20l.7-3.2 5-5.1a1.4 1.4 0 0 1 2 0l.4.4a1.4 1.4 0 0 1 0 2l-5 5.1z" />,
  kapat: <path d="M6 6l12 12M18 6 6 18" />,
  arti: <path d="M12 5v14M5 12h14" />,
  eksi: <path d="M5 12h14" />,
  hat: <><path d="M5 17V7.5C5 6 6 5 7.5 5h9C18 5 19 6 19 7.5V17zM5 12h14M8 17v2M16 17v2" /><path d="M8 14.6v0M16 14.6v0" /></>,
  zar: <><rect x="4" y="4" width="16" height="16" rx="3.5" /><path d="M8.7 8.7v0M15.3 8.7v0M12 12v0M8.7 15.3v0M15.3 15.3v0" /></>,
  geri: <path d="M9 7 4.5 11.5 9 16M5 11.5h9a5 5 0 0 1 0 10h-2" />,
  ara: <><circle cx="10.5" cy="10.5" r="6" /><path d="m15 15 5 5" /></>,
};
export const Icon = ({ name }: { name: keyof typeof paths }) => (
  <svg class="icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">{paths[name]}</svg>
);

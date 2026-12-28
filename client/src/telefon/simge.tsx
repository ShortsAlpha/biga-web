/** Dokunmatik düğmelerin çizimleri; ui/icons.tsx ile aynı kalınlıkta. */
const yollar = {
  menu: <path d="M5 7h14M5 12h14M5 17h14" />,
  zipla: <path d="M12 19V6M6.5 11 12 5.5l5.5 5.5" />,
  sol: <path d="M15 5.5 8 12l7 6.5" />,
  sag: <path d="M9 5.5 16 12l-7 6.5" />,
  direksiyon: <><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="2.2" /><path d="M3.8 11h6M14.2 11h6M12 14.2v6" /></>,
  korna: <><path d="M4 10v4h3.5l6 4V6l-6 4z" /><path d="M17 9.5a4 4 0 0 1 0 5M19.3 7a7.5 7.5 0 0 1 0 10" /></>,
  elfreni: <><circle cx="12" cy="12" r="6" /><path d="M12 9.2v3.4M12 15v0M4.4 7a9.6 9.6 0 0 0 0 10M19.6 7a9.6 9.6 0 0 1 0 10" /></>,
  harita: <path d="M4 6.5 9.5 4l5 2.5L20 4v13.5L14.5 20l-5-2.5L4 20zM9.5 4v13.5M14.5 6.5V20" />,
  foto: <><path d="M4 8.5h3.5L9 6h6l1.5 2.5H20V18.5H4z" /><circle cx="12" cy="13" r="3.2" /></>,
  not: <path d="M4 5h16v11h-8.5L7 20v-4H4zM8 9h8M8 12.5h5" />,
  soz: <path d="M4 5.5h16v10.5H11L6.5 20v-4H4zM8.5 10.8v0M12 10.8v0M15.5 10.8v0" />,
  kisi: <><circle cx="12" cy="8" r="3.6" /><path d="M5 20c.6-4 3.4-6 7-6s6.4 2 7 6" /></>,
  ayar: <path d="M4 7.5h9M17 7.5h3M4 16.5h3M11 16.5h9M15 5.3v4.4M9 14.3v4.4" />,
  goz: <><path d="M2.8 12S6 6 12 6s9.2 6 9.2 6-3.2 6-9.2 6-9.2-6-9.2-6z" /><circle cx="12" cy="12" r="2.7" /></>,
  yol: <path d="M8.5 4 5 20M15.5 4 19 20M12 5v2.5M12 11v2.5M12 17v2.5" />,
  far: <path d="M9 6.5H7.5a5.5 5.5 0 0 0 0 11H9zM12.5 8.5l7-1.5M12.5 12H20M12.5 15.5l7 1.5" />,
  tam: <path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" />,
  bilgi: <><circle cx="12" cy="12" r="8.5" /><path d="M12 11v5M12 7.8v0" /></>,
};
export const Im = ({ ad }: { ad: keyof typeof yollar }) => (
  <svg class="icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">{yollar[ad]}</svg>
);

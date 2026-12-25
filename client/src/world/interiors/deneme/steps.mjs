/** What the hidden browser does: code that runs in the page, then a picture. `extra` steps only by name. */
const at = (...v) => `__i.look(${v.join(',')});`, when = (who, act, into = 8, run = true) => `__i.time(__i.moment('${who}','${act}',${into}),${run});`;
/** On foot like a player: in from İstiklal, through to Kurtuluş, round the block, and into the coffee house up to its corners. */
const WAYS = {
  baharat: [-22.6, 58.9, -24.5, 58.3, -27, 58.3, -29.8, 58.3, -31.2, 58.4], geri: [-31.2, 58.4, -29.8, 58.3, -27, 58.2, -24.5, 58.3, -22.4, 59], kahve: [-21.2, 54.2, -22.6, 54.2, -24.4, 54, -25.6, 53.3, -27.2, 53.3, -25.6, 53.3, -25.4, 51.4, -25.5, 53.4, -24.2, 54.2, -22.6, 54.2, -21, 54.3],
  yanlis: [-21.2, 55.3, -22.6, 54.45, -24, 54.6, -24.2, 53.7, -22.6, 53.95, -21.2, 53.2],
};
export const STEPS = {
  yuru: { shot: false, run: `__i.time(20);const o={};for(const [k,w] of Object.entries(${JSON.stringify(WAYS)})){o[k]=__i.walk(w);o[k+'-kos']=__i.walk(w,true);}return o;` },
  yol: { shot: false, run: 'return __i.route();' },
  dis: { run: `__i.time(20);__i.hour(13);${at(-17.2, 1.7, 57.4, -23.6, 2.6, 55.9)}` },
  disGenis: { run: at(-14.5, 1.8, 52.5, -23.6, 3.9, 55.2, 70) },
  arka: { run: at(-34.2, 1.7, 59.4, -29.8, 2.3, 57.6) },
  baharat: { run: at(-24.9, 1.6, 58.35, -29, 1.4, 57.8, 68) },
  baharat2: { run: at(-29.2, 1.6, 58.4, -25, 1.4, 57.8) },
  kahve: { run: at(-23.5, 1.65, 54.5, -27, 1.0, 53.1, 68) },
  kahve2: { run: at(-27.3, 1.65, 53.3, -23, 1.0, 53.4) },
  sahip: { run: when('sahip', 'kahve', 5) + at(-25.7, 1.35, 54.05, -27.05, 1.05, 54.5, 36) },
  dost: { run: when('dost', 'anlat', 3) + at(-26.9, 1.35, 53.9, -25.85, 1.05, 54.5, 42) },
  gul: { extra: true, run: when('sahip', 'gul', 3, false) + at(-26.3, 1.3, 54.35, -27.05, 1.26, 54.5, 34) },
  uykuYuz: { extra: true, run: when('sahip', 'uyu', 30, false) + at(-26.2, 1.4, 54.35, -27.05, 1.2, 54.5, 38) },
  uzak: { extra: true, run: when('sahip', 'ciddi', 6) + at(-17.9, 1.7, 55.2, -21.75, 1.5, 55.25, 40) },
  poz: { run: when('sahip', 'ciddi', 6) + at(-19.4, 1.5, 55.3, -21.75, 1.25, 55.25, 42) },
  uyku: { run: when('dost', 'goster', 4) + at(-25.0, 1.5, 53.3, -26.8, 1.0, 54.3, 50) },
  pazu: { run: when('sahip', 'pazu', 3) + at(-22.6, 1.5, 53.9, -24.2, 1.3, 54.0, 50) },
  raf: { run: when('sahip', 'raf', 6) + at(-28.6, 1.55, 57.8, -26.2, 1.2, 58.7, 60) },
  bedel: { shot: false, run: `${at(-23.5, 1.65, 54.5, -27, 1.0, 53.1, 68)}await new Promise(r=>setTimeout(r,900));const a=__i.cost();${at(-24.9, 1.6, 58.35, -29, 1.4, 57.8, 68)}await new Promise(r=>setTimeout(r,900));return [a,__i.cost()];` },
  gece: { run: `__i.hour(22);${at(-17.2, 1.7, 57.4, -23.6, 2.4, 55.9)}`, wait: 1500 },
  geceKahve: { run: at(-23.5, 1.65, 54.5, -27, 1.0, 53.1, 68), wait: 900 },
  geceBaharat: { run: `__i.hour(20);${at(-24.9, 1.6, 58.35, -29, 1.4, 57.8, 68)}`, wait: 900 },
  ikili: { run: `__i.hour(13);__i.time(20);if(!window.__p){window.__p=[__i.person('Oyuncu 1','#c0392b'),__i.person('Oyuncu 2','#2e86c1')];__i.sit(__p[0],'kahve-2-bati',0);__i.sit(__p[1],'kahve-2-dogu',4);}${at(-25.3, 1.6, 53.6, -26.5, 0.95, 52.2, 58)}`, wait: 1600 },
  oyuncu: { run: `if(!window.__p)window.__p=[__i.person('Oyuncu 1','#c0392b')];__i.hour(13);__i.stand(-24.6,54,1.6)`, wait: 1200, extra: true },
  kose: { run: `__i.stand(-27.2,51.35,2.4)`, wait: 1200, extra: true }, gecit: { run: `__i.stand(-25.6,58.3,1.57)`, wait: 1200, extra: true },
  yuzSahip: { extra: true, run: `__i.hour(12);` + when('sahip', 'ciddi', 6, false) + at(-20.75, 1.76, 55.05, -21.75, 1.72, 55.05, 34) },
  yuzDost: { extra: true, run: at(-20.7, 1.72, 55.52, -21.72, 1.66, 55.52, 34) },
  yuzCeyrek: { extra: true, run: at(-20.98, 1.74, 54.4, -21.75, 1.71, 55.05, 34) },
  dostCeyrek: { extra: true, run: at(-20.95, 1.7, 56.1, -21.72, 1.66, 55.52, 34) },
  yuzYan: { extra: true, run: at(-21.5, 1.74, 54.2, -21.75, 1.7, 55.05, 40) },
};

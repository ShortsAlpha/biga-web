import { halves } from './paint';

/** Phones: the pictures of cloth, skin and hair are drawn here; on the page they were the longest block of the whole loading. */
addEventListener('message', () => {
  try {
    const p = halves();
    postMessage(p, { transfer: [p.map.buffer, p.normal.buffer] });
  } catch (error) {
    postMessage({ error: String(error) });
  }
});

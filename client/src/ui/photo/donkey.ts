import { SITE } from './formats';
import { letters, siteSign, toBlob } from './develop';

/** A donkey as on a road sign, 200 wide and 170 high. */
export const DONKEY =
  'M30 62C24 66 14 78 11 86 9 92 13 97 20 96 28 95 36 90 44 86 48 92 52 98 56 104 58 112 60 118 62 124L60 162 72 162 77 126C80 124 84 122 88 121 102 125 120 125 134 120 138 126 142 130 146 134L144 162 156 162 160 132C163 122 165 112 165 102 170 108 173 118 173 130 171 134 170 140 173 146 178 142 181 134 179 128 179 108 174 88 160 78 146 70 120 72 100 73 90 72 82 66 76 58 72 52 66 47 60 45 63 34 62 18 55 6 48 14 45 28 46 40 42 30 34 18 25 13 24 26 30 40 38 48 35 52 32 57 30 62ZM76 108L84 162 95 162 92 108ZM129 108L126 162 137 162 141 108Z';

/** What stands on the card: how many had found it before, and not where it is. */
export const boast = (rank: number | null): string => (rank === null ? 'Biga’nın tek eşeğini buldum' : rank === 1 ? 'Biga’nın tek eşeğini ilk bulan benim' : `Biga’nın tek eşeğini bulan ${rank.toLocaleString('tr-TR')}. kişiyim`);

/** The card to share: a blue road sign with the warning triangle nobody else has. Drawn, not photographed, because a photograph would show the place. */
export async function donkeyCard(rank: number | null): Promise<Blob> {
  await letters();
  const [W, H] = [1080, 1350];
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  g.fillStyle = '#0b4da2';
  g.fillRect(0, 0, W, H);
  g.strokeStyle = '#fff';
  g.lineWidth = 10;
  g.beginPath();
  g.roundRect(34, 34, W - 68, H - 68, 54);
  g.stroke();
  // The triangle, round at its corners because its line is round there.
  const [x, top, bottom, half] = [W / 2, 190, 800, 352];
  const triangle = (inside: number) => {
    g.beginPath();
    g.moveTo(x, top + inside * 2);
    g.lineTo(x + half - inside * 1.73, bottom - inside);
    g.lineTo(x - half + inside * 1.73, bottom - inside);
    g.closePath();
  };
  g.lineJoin = 'round';
  triangle(0);
  g.fillStyle = g.strokeStyle = '#d3231d';
  g.lineWidth = 92;
  g.stroke();
  g.fill();
  triangle(26);
  g.fillStyle = g.strokeStyle = '#fff';
  g.lineWidth = 26;
  g.stroke();
  g.fill();
  g.save();
  g.translate(x - 163, 458);
  g.scale(1.72, 1.72);
  g.fillStyle = '#14181d';
  g.fill(new Path2D(DONKEY));
  g.fillStyle = '#fff';
  g.beginPath();
  g.arc(33, 66, 2.4, 0, 7);
  g.fill();
  g.restore();
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#fff';
  g.font = '850 168px "Big Shoulders Variable", "Overpass Variable", sans-serif';
  g.fillText('EŞEĞİ BULDUM', x, 976, W - 150);
  g.font = '650 44px "Overpass Variable", system-ui, sans-serif';
  g.fillText(boast(rank), x, 1096, W - 150);
  g.fillStyle = '#ffc845';
  g.fillText('Sen de bulabilir misin?', x, 1160, W - 150);
  g.font = '800 46px "Big Shoulders Variable", sans-serif';
  siteSign(g, { x: x - (g.measureText(SITE).width + 46 * 0.9) / 2, y: 1246, size: 46 });
  return toBlob(c);
}

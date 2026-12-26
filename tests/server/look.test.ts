import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PRESETS, encode } from '@shared/look';
import type { ClientMsg } from '@shared/protocol';
import { Client, Server, sleep } from './harness';

const server = new Server();
beforeAll(() => server.start());
afterAll(() => server.dispose());
const [first, other, woman] = [encode(PRESETS[0]!.look), encode(PRESETS[4]!.look), encode(PRESETS[5]!.look)];

describe('the look of a player', () => {
  it('reaches everybody, also those who come later, and only when it is valid', async () => {
    const a = await new Client('Bir').join();
    const b = await new Client('İki').connect(undefined, { look: first });
    expect((await a.wait('join')).p).toMatchObject({ look: first, woman: false });
    b.send({ t: 'look', x: woman });
    expect(await a.wait('look')).toMatchObject({ x: woman });
    // Nonsense and the same again are not passed on.
    b.send({ t: 'look', x: woman });
    b.send({ t: 'look', x: `${woman}<` } as ClientMsg);
    b.send({ t: 'look', x: 5 } as unknown as ClientMsg);
    await a.none('look');
    const c = await new Client('Üç').connect(undefined, { look: 'kötü' });
    const w = await c.wait('welcome');
    expect(w.players.find((p) => p.name === 'İki')).toMatchObject({ look: woman, woman: true });
    // The page before this one sends no look, and neither does somebody whose look is not known.
    for (const name of ['Bir', 'Üç']) expect(w.players.find((p) => p.name === name)).not.toHaveProperty('look');
    await Promise.all([a, b, c].map((x) => x.close()));
  });

  it('is still there after the room slept or was updated', async () => {
    const a = await new Client('Kalan').connect(undefined, { look: first });
    await a.wait('welcome');
    a.send({ t: 'look', x: other });
    await sleep(300);
    const sid = a.sid;
    await a.close(true);
    const back = await new Client('Kalan', sid).connect(undefined, { look: other });
    expect((await back.wait('welcome')).players[0]).toMatchObject({ look: other });
    await back.close();
  });
});

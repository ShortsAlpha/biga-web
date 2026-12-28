import { afterAll, beforeAll, expect, it } from 'vitest';
import { Client, Server, sleep } from './harness';

/** Cars that go home after three seconds instead of half an hour. */
const server = new Server("STALE_MS='3000'\n");
beforeAll(() => server.start());
afterAll(() => server.dispose());

it('cars nobody has used for long are home again for the first one in an empty room, but not while somebody plays', async () => {
  const a = await new Client('A').join();
  a.getIn('p10');
  await a.wait('veh');
  a.send({ t: 'out', p: [2, 0, 0, 0] });
  await a.wait('veh');
  await sleep(3_500);
  // Not empty: everything stays as the others see it.
  const b = new Client('B');
  await b.connect();
  expect((await b.wait('welcome')).vehicles.map((v) => v.id)).toEqual(['p10']);
  b.getIn('p11');
  await a.wait('veh', (m) => m.v.id === 'p11');
  await a.close();
  await b.close();
  await sleep(1_000);
  const c = new Client('C');
  await c.connect();
  expect((await c.wait('welcome')).vehicles.map((v) => v.id)).toEqual(['p11']);
  await c.close();
});

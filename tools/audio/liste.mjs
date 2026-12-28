/**
 * Every sound effect of the game: what ElevenLabs is asked for and how the answer is cut. Lines are in replikler.json.
 *   s      seconds to generate (this is what costs)     loop  a loop; `keep` = its length in the game, s
 *   lufs   loudness of the finished file                 st    stereo
 *   first  loaded before the game starts                 cut   longest length of a single sound, s
 *   hp     low cut, Hz           even  level out a loop that should be constant
 *   from   uses a take of another sound (its number is in secim.json) and costs nothing
 *   part   several short sounds in one recording: how many to cut out of it (animals: between silences; `onset`: at every new blow, like steps)
 */
/** Recordings that sit almost entirely below 250 Hz. */
const BOOMY = new Set(['eski-ralanti', 'motor-ralanti', 'motor-orta']);
const engine = (id, what, [idle, mid, high]) => [
  [`${id}-ralanti`, `idling at ${idle} rpm, separate combustion beats audible, with clear mechanical detail in the midrange`],
  [`${id}-orta`, `held at a constant ${mid} rpm, low-pitched steady drone`],
  [`${id}-yuksek`, `held at a constant ${high} rpm, high-pitched steady tone, loud, under full load`],
].map(([name, how]) => ({ id: name, g: 'motor', s: 8, loop: true, keep: 4, lufs: -20, first: true, ...(BOOMY.has(name) ? { hp: 240 } : {}), text: `${what} engine ${how}. Close exterior recording, tonal, constant pitch, seamless loop, no gear change, no music, no voices` }));
const loop = (id, g, s, text, o = {}) => ({ id, g, s, loop: true, keep: o.keep ?? s - 1, lufs: -22, text, ...o });
const one = (id, g, s, text, o = {}) => ({ id, g, s, lufs: -18, cut: s, text, ...o });
const place = (id, text, o = {}) => loop(id, 'ortam', 22, `${text}. Continuous ambience, no music, no sudden loud events, seamless loop`, { keep: 20, lufs: -26, st: true, ...o });

export const SOUNDS = [
  ...engine('benzin', 'Small modern four-cylinder petrol hatchback car', [800, 1900, 4800]),
  ...engine('eski', 'Old 1980s carburettor four-cylinder sedan car, slightly rattling exhaust,', [800, 1800, 4200]),
  ...engine('dizel', 'Light commercial diesel van, diesel clatter,', [800, 1500, 3400]),
  ...engine('otobus', 'Old rural diesel bus, deep heavy six-cylinder diesel', [550, 1100, 2200]),
  ...engine('traktor', 'Old farm tractor, slow chugging three-cylinder diesel', [600, 1100, 2000]),
  ...engine('motor', 'Small 125cc commuter motorcycle, single-cylinder four-stroke', [1400, 3500, 8000]),

  one('mars', 'arac', 2, 'Car starter motor cranking briefly and the petrol engine firing up, exterior, close', { first: true, cut: 1.6 }),
  one('kapi-ac', 'arac', 1, 'Car door opening, latch click and light creak, close', { first: true }),
  one('kapi-kapa', 'arac', 1, 'Car door slammed shut, crisp metallic latch click and body panel clunk, close, dry', { hp: 110, first: true }),
  one('kapi-otobus', 'arac', 2, 'Old bus pneumatic folding door, air hiss and rattling door leaves', {}),
  one('kapi-bip', 'arac', 1.5, 'City minibus door warning buzzer, three short identical electronic beeps, close, dry, nothing else', { lufs: -22, cut: 0.34 }),
  one('havali-fren', 'arac', 1.5, 'Bus air brake release, sharp hiss of compressed air, psssht', {}),
  loop('turbo', 'arac', 3, 'Isolated turbocharger whine, one pure high-pitched whistling tone at constant pitch, seamless loop, no hiss, no engine', { even: true, keep: 2, lufs: -24 }),
  one('vites', 'arac', 1, 'Manual gear lever shifting into gear, mechanical clunk inside a car', { cut: 0.6 }),
  one('suspansiyon', 'arac', 1, 'Car suspension thump going over a speed bump, dull rattle, close', { first: true }),

  loop('korna-araba', 'korna', 2, 'One single uninterrupted car horn blast held for the whole duration, constant two-tone electric horn, no pauses, close, dry', { keep: 1.2, lufs: -18, first: true }),
  // Asked for a van horn, the model only gave beeps; this is another take of the car horn, played lower in the game.
  loop('korna-minibus', 'korna', 2, '', { from: 'korna-araba', keep: 1.2, lufs: -18 }),
  loop('korna-traktor', 'korna', 2, 'Old tractor horn held down continuously, single hoarse buzzing tone, constant, dry', { keep: 1.2, lufs: -18 }),
  loop('korna-motor', 'korna', 2, 'Small motorcycle horn held down continuously, thin high beep, constant tone, dry', { keep: 1.2, lufs: -18 }),
  one('korna-otobus', 'korna', 3, 'Cheerful multi-tone musical air horn of a village bus, a short playful melody of several loud trumpet air horn notes, dry, no engine', { lufs: -16 }),

  loop('yol-asfalt', 'yol', 5, 'Car tyres rolling on smooth asphalt at constant speed, tyre noise only, no engine, seamless loop', { even: true, keep: 4, first: true }),
  loop('yol-tas', 'yol', 5, 'Car tyres rolling over cobblestone paving at constant speed, rhythmic rumble, no engine, seamless loop', { even: true, keep: 4, first: true }),
  loop('yol-toprak', 'yol', 5, 'Constant even crunch of car tyres on fine gravel at steady speed, dense small stones, even loudness, no engine, seamless loop', { even: true, keep: 4 }),
  loop('lastik', 'yol', 4, 'Uninterrupted car tyre squeal on asphalt during a long drift, sustained even screech at constant loudness, no pauses, no engine, seamless loop', { even: true, keep: 3, lufs: -19, first: true }),
  loop('ruzgar-hiz', 'yol', 4, 'Wind rushing past a car at high speed, steady broadband wind noise, no engine, seamless loop', { even: true, keep: 3 }),
  loop('surtunme', 'yol', 3, 'Car body metal scraping along a concrete wall continuously, seamless loop', { even: true, keep: 2, lufs: -19 }),
  loop('suda', 'yol', 4, 'Constant rushing and churning of water around wheels, even loudness, no single splashes, no engine, seamless loop', { keep: 3 }),

  one('carpma-hafif', 'carpma', 1, 'Light car bump, plastic bumper knock, short', { first: true }),
  one('carpma-orta', 'carpma', 1.5, 'Car crash, medium impact, metal crunch and rattle, short', { lufs: -16, first: true }),
  one('carpma-agir', 'carpma', 2.5, 'Heavy car crash, violent metal impact with debris', { lufs: -14 }),
  one('cam', 'carpma', 1.5, 'Car window glass shattering, small shards falling on asphalt', {}),
  one('suya-dusme', 'carpma', 2.5, 'Car falling into a shallow river, big water splash', { lufs: -16 }),

  one('adim-tas', 'yaya', 4, 'Eight separate footsteps of shoes on a paved stone sidewalk, slow walking pace, clear gap of silence between steps, close, dry', { part: 6, cut: 0.35, lufs: -22, first: true }),
  one('adim-cim', 'yaya', 4, 'Eight separate footsteps on grass, soft rustle, slow walking pace, clear gap of silence between steps, close, dry', { part: 6, cut: 0.4, lufs: -24, first: true, hp: 160 }),
  one('adim-cakil', 'yaya', 4, 'Eight separate footsteps on gravel, crunch, slow walking pace, clear gap of silence between steps, close, dry', { part: 6, cut: 0.4, lufs: -23 }),
  one('zipla', 'yaya', 0.8, 'Person jumping up, quick cloth swish and shoe push-off, no voice', { hp: 110, cut: 0.5, lufs: -24, first: true }),
  one('inis', 'yaya', 0.8, 'Person landing on both feet on pavement after a jump, dull shoe thud, no voice', { hp: 110, cut: 0.6, lufs: -20, first: true }),

  place('carsi', 'Busy shopping street of a small Turkish town in the daytime, indistinct distant crowd murmur with no intelligible words, footsteps, occasional distant clatter', { first: true }),
  place('trafik', 'Light town traffic heard from a side street, a few cars passing at a distance'),
  place('cevreyolu', 'Highway heard from two hundred metres away, steady distant traffic with trucks passing'),
  place('dere', 'Small slow river flowing over stones, gentle water babble, close'),
  place('gece-dere', 'Summer night by a small river, frogs croaking and crickets chirping'),
  place('kuslar', 'Morning birdsong in a town park, sparrows and tits, a collared dove'),
  place('ruzgar', 'Wind blowing over open farm fields, dry grass rustling'),
  place('kahvehane', 'Inside a busy Turkish coffee house, constant indistinct low murmur of many men without intelligible words, tea spoons clinking in small glasses, backgammon pieces clacking softly'),
  place('sanayi', 'Car repair workshops in a small industrial estate, distant hammering on metal, an impact wrench, an angle grinder far away'),
  place('otobus-alani', 'Village bus station yard, several old diesel buses idling at different distances'),
  place('okul', 'Children playing in a school yard far away, distant indistinct shouting and laughter'),
  place('gece', 'Quiet small town street late at night, faint distant hum, occasional cricket', { lufs: -30 }),

  one('kepenk', 'olay', 2.5, 'Metal roller shutter of a shop being pulled up by hand, rattling', {}),
  one('cay-kasigi', 'olay', 2, 'Tea spoon stirring in a small thin glass, clinking', {}),
  one('zar', 'olay', 1.5, 'Two dice thrown on a wooden backgammon board, then a piece clacked down', {}),
  one('kedi', 'olay', 1.5, 'Street cat meowing twice', {}),
  one('kopek', 'olay', 3, 'Dog barking several times far away at night, slight echo', {}),
  one('horoz', 'olay', 2.5, 'Rooster crowing once in the distance in the morning', {}),
  one('guvercin', 'olay', 2, 'Pigeons suddenly taking off, wings flapping', {}),
  one('uzak-korna', 'olay', 1.5, 'Car horn honking twice briefly, far away in a town street, echo', {}),
  one('can', 'olay', 3, 'Sheep bells clinking softly from a grazing flock in the distance', {}),

  // Animals (client/src/game/hayvan/): fetched only when one of them is near. Several takes of a call are cut out of one recording.
  one('kedi-miyav', 'hayvan', 8, 'Six separate short meows of one adult street cat, each different, clear silence between them, close, dry, outdoors, no other sounds', { part: 6, cut: 1.1, lufs: -21, hp: 150 }),
  one('kedi-mirnav', 'hayvan', 6, 'Four separate soft high-pitched begging meows of a small young cat, clear silence between them, close, dry, no other sounds', { part: 4, cut: 1.0, lufs: -22, hp: 180 }),
  loop('kedi-mir', 'hayvan', 6, 'A content cat purring steadily, very close, soft rumble with breathing rhythm, no other sounds, seamless loop', { keep: 5, lufs: -26 }),
  ...['a calm adult tomcat asking for food', 'a curious female cat greeting somebody', 'a sleepy cat that is being stroked, very short and soft', 'a cat complaining, drawn out'].map((who, i) => one(`kedi-miyav-${i + 4}`, 'hayvan', 1.4, `One single meow of ${who}, close, dry, outdoors, no other sounds`, { cut: 1.3, lufs: -21, hp: 150 })),
  one('kedi-kavga', 'hayvan', 4, 'Two cats hissing and yowling at each other in the distance at night, outdoors', { lufs: -22 }),
  one('kopek-hav', 'hayvan', 7, 'Five separate single deep barks of one large calm dog, clear silence between them, close, dry, outdoors, no other sounds', { part: 5, cut: 0.6, lufs: -19, hp: 90 }),
  one('kopek-uzak', 'hayvan', 6, 'Large dog barking far away across a quiet town at night, irregular, slight echo', { lufs: -22 }),
  one('kopek-uluma', 'hayvan', 6, 'One long lonely dog howl far away at night, slight echo, then silence', { lufs: -22 }),
  loop('kopek-soluk', 'hayvan', 5, 'Large friendly dog panting calmly, close, dry, steady rhythm, no other sounds, seamless loop', { keep: 4, lufs: -27 }),
  one('kopek-mir', 'hayvan', 2, 'Large friendly dog giving one short soft happy whine through the nose, close, dry', { lufs: -23 }),
  one('guvercin-gu', 'hayvan', 8, 'Town pigeon cooing, three separate phrases of rolling coo with clear silence between them, close, dry, no other sounds', { part: 3, cut: 2.4, lufs: -24 }),
  one('guvercin-suru', 'hayvan', 4, 'Large flock of pigeons suddenly taking off from a town square, many flapping wings, fading into the distance, no voices', { lufs: -19 }),
  one('kanat', 'hayvan', 4, 'Four separate short wing flutters of a single pigeon taking off, clear silence between them, close, dry', { part: 4, cut: 0.9, lufs: -23, onset: true }),
  one('marti', 'hayvan', 9, 'Seagull calls, five separate calls of one gull flying overhead, clear silence between them, outdoors, no waves, no other sounds', { part: 5, cut: 1.7, lufs: -21, hp: 200 }),
  loop('serce', 'hayvan', 9, 'Small group of house sparrows chirping in a bush, close, lively, no other birds, no other sounds, seamless loop', { keep: 8, lufs: -26 }),
  one('karga', 'hayvan', 7, 'Hooded crow cawing, five separate caws with clear silence between them, outdoors, no other sounds', { part: 5, cut: 0.9, lufs: -21, hp: 200 }),
  loop('tavuk', 'hayvan', 10, 'A few hens clucking softly and scratching in a yard, calm, close, no rooster, no other sounds, seamless loop', { keep: 9, lufs: -25 }),
  one('horoz-yakin', 'hayvan', 3.5, 'Rooster crowing once, loud, close, outdoors in a village yard, no other sounds', { lufs: -19 }),
  one('esek', 'hayvan', 5, 'Donkey braying, one full bray, outdoors in a village, medium distance', { lufs: -19 }),
  place('carsi-ugultu', 'Pedestrian shopping street of a small Turkish town on a busy Saturday, warm murmur of many people chatting and strolling, a child laughing far away, shop doors, no intelligible words, no vehicles', { lufs: -27 }),

  one('ui-katildi', 'arayuz', 1, 'Soft friendly two-note rising marimba notification, clean interface sound', { lufs: -22 }),
  one('ui-ayrildi', 'arayuz', 1, 'Soft two-note falling marimba notification, clean interface sound', { lufs: -22 }),
  one('ui-mesaj', 'arayuz', 0.7, 'Short soft message pop, clean interface sound', { lufs: -22 }),
  one('ui-harita', 'arayuz', 0.7, 'Paper map unfolding quickly, soft short rustle, interface sound', { lufs: -24 }),
  one('ui-hata', 'arayuz', 0.7, 'Soft low double knock error notification, clean interface sound', { lufs: -22 }),
];

/** Native Turkish voices already used by the owner (magalar-chess); nothing in the account changes. Low `steady` = livelier. */
export const VOICES = {
  cirak: ['xROJDAAwVXltxzeQxuFL', 0.3, 1.05], simitci: ['yMOyFeqyzAfjY7SYkSxO', 0.3, 1], taksici: ['JAVZZYOJHsb1P8jIHzsg', 0.35, 1.1], bakkal: ['5Sv4oz4UmgctrUXTqWne', 0.45, 1],
  berber: ['UDnouLsS6dHA56XeGEjG', 0.35, 1], balikci: ['MuOq11XzQTthwLhmGZ2V', 0.3, 1], emekli: ['V6jwrhELTameIoMZ1qOx', 0.55, 1], terzi: ['uKVeTbj0O6ca7CnOrZXx', 0.5, 1],
  ogretmen: ['1Iy00CVh3yqYLlZBmEFo', 0.4, 1], hakim: ['0DihkedLJYKoWg7H1u4d', 0.6, 0.97], kahveci: ['QAABwpMjK3YR9pYW5FDO', 0.5, 1], kalfa: ['8ng6vvUHRpznlJL92xmU', 0.35, 1],
  usta: ['0mW2NzhwPkJ7cWxShgXf', 0.6, 0.97], ocakci: ['AzN26CGrUucP91YewyFV', 0.4, 1], garson: ['oPC5I9GKjMReiaM29gjY', 0.3, 1.05], dayi: ['TqNc7APmsiuh2GbDHtCn', 0.4, 1],
};

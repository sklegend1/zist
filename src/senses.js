// Turns the state of the world into what a creature would feel and see. No numbers.
const level = (v, words) => words[v <= 0 ? 0 : v < 25 ? 1 : v < 50 ? 2 : v < 80 ? 3 : 4];

export function body(world) {
  const m = world.me;
  return [
    level(m.energy, ['You are starving and your body is eating itself.', 'Your belly aches with hunger.', 'You are hungry.', 'You are a little hungry.', 'Your belly is full.']),
    level(m.water, ['You are dying of thirst.', 'Your throat burns with thirst.', 'You are thirsty.', 'Your mouth is slightly dry.', 'You are not thirsty.']),
    level(m.warmth, ['You are freezing to death.', 'You shiver hard from the cold.', 'You are cold.', 'You feel a chill.', 'You are warm.']),
    level(m.health, ['You are dying.', 'You are badly hurt and close to death.', 'You are weak and in pain.', 'You ache a little.', 'Your body feels strong.']),
    // Moods are felt like hunger is: never named, never explained.
    m.dopamine < 20 ? 'Everything seems flat and grey.' : m.dopamine < 32 ? 'You feel dull.' : m.dopamine > 70 ? 'You feel keen and alive.' : '',
    !m.bonded ? '' : m.oxytocin < 10 ? 'There is a quiet ache in your chest.' : m.oxytocin > 50 ? 'A calm warmth sits in your chest.' : '',
  ].filter(Boolean).join(' ');
}

const DOING = { go: 'walking', explore: 'walking', eat: 'eating', drink: 'drinking', rest: 'resting', gather: 'gathering sticks', pick: 'picking fruit', plant: 'planting', tend: 'tending a plant', strike: 'fighting', snatch: 'stealing', give: 'giving', fire: 'making fire', sky: 'watching the sky', hum: 'humming', pebble: 'playing with a pebble', dance: 'dancing', butcher: 'cutting up a dead beast', roast: 'holding meat over a fire', touch: 'touching a beast', hug: 'hugging', kiss: 'kissing', lean: 'leaning on someone', shelter: 'building a shelter', mend: 'mending a shelter', feed: 'at the fire' };

export function surroundings(world) {
  const l = world.light;
  const sky = l < 0.12 ? 'It is morning.' : l < 0.45 ? 'It is day.' : l < 0.65 ? 'The light is fading and the air is cooling.' : l < 0.9 ? 'It is night, dark and cold.' : 'It is the end of the night, still cold.';
  // Another creature shows how it looks, what it carries and what it is doing.
  const about = ({ being: b }) => {
    const has = [...b.held.map((h) => world.species[h].name), ...(b.sticks ? ['sticks'] : [])];
    return `, ${b.sex}, looks ${world.looks(b)}, ${DOING[b.doing] || 'standing'}, carries ${has.join(', ') || 'nothing'}`;
  };
  const seen = world.look().map((s) => `- ${s.kind === 'being' ? s.label.replace('the other', 'another').replace(/^the (\w+)/, 'a $1').replace('creature', 'living creature') + about(s) : s.kind === 'beast' ? `${s.label}, ${world.beasts.seen(s.beast, world.me)}` : s.label}, ${world.where(s)}`);
  const known = Object.entries(world.known).filter(([k]) => !seen.some((s) => s.startsWith(`- ${k},`))).map(([k, p]) => `- ${k}, ${world.where(p)}`);
  const m = world.me;
  const carry = [...m.held.map((s) => world.species[s].name), ...m.seeds.map((s) => `a seed of the ${world.species[s].name}`), ...(m.sticks ? [`${m.sticks} sticks`] : [])];
  return [
    sky + (world.nearFire() ? ' A fire warms you.' : '') + (world.inShelter() ? ' You are inside a shelter.' : '') + ({ moss: ' The moss underfoot glows faintly.', dust: ' The ground is fine black dust.', wood: ' Trees stand close around you.', heath: ' Dry yellow grass brushes your legs.', marsh: ' The ground is soft and sucks at your feet.', rock: ' You stand on bare stone, high up.', bridge: ' You stand on the narrow bridge.' }[world.tiles[world.me.z][world.me.x]] || '') + (world.isTired(world.me.x, world.me.z) ? ' The ground here is grey and hard.' : ''),
    'You see:\n' + (seen.join('\n') || '- nothing but open ground'),
    known.length ? 'You remember, out of sight:\n' + known.join('\n') : '',
    `You carry: ${carry.join(', ') || 'nothing'}.`,
  ].filter(Boolean).join('\n');
}

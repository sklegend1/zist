// The bar of what the land offers. Everything here is for the person watching:
// the creatures are never told any of it and must find out for themselves.
const css = (n) => `#${n.toString(16).padStart(6, '0')}`;
const SHAPES = {
  meat: '<path d="M4 10c0-4 4-6 8-6 5 0 8 3 8 7s-4 8-8 8-3-3-5-4-3-2-3-5z"/><circle cx="14" cy="10" r="2.300" fill="#f3ead6"/>',
  paw: '<ellipse cx="12" cy="16" rx="5.500" ry="4.500"/><circle cx="5" cy="10" r="2.300"/><circle cx="9.500" cy="5.500" r="2.400"/><circle cx="14.500" cy="5.500" r="2.400"/><circle cx="19" cy="10" r="2.300"/>',
  fang: '<path d="M3 4c6 3 12 3 18 0-1 4-2 6-4 7l-2 8-2-7h-2l-2 7-2-8C5 10 4 8 3 4z"/>',
  pod: '<rect x="8" y="3" width="8" height="18" rx="4" transform="rotate(25 12 12)"/>', bulb: '<circle cx="12" cy="12" r="7.5"/>', cone: '<path d="M12 3 20 20H4z"/>',
  knot: '<path d="M8 7a5 5 0 1 0 5 5c0-4 6-4 6 0s-6 4-6 0a5 5 0 0 0-5-5z" fill="none" stroke="currentColor" stroke-width="3.4"/>', gourd: '<circle cx="12" cy="15.5" r="6"/><circle cx="12" cy="7" r="3.8"/>',
  bell: '<path d="M12 3c4 0 4.500 6 5 10l3 6H4l3-6c.5-4 1-10 5-10z"/>', bud: '<path d="M3 12a9 8 0 0 1 18 0z"/><rect x="9.500" y="12" width="5" height="9" rx="2" fill="#f3ead6"/>',
  fan: '<path d="M12 20 3 9a12 12 0 0 1 18 0z"/>', spiral: '<path d="M12 12a2 2 0 1 1 2 2 5 5 0 1 1 3-6 8 8 0 1 1-12 9" fill="none" stroke="currentColor" stroke-width="2.800"/>', lantern: '<path d="M12 3c5 0 7 4 7 8s-3 9-7 9-7-5-7-9 2-8 7-8z"/><rect x="9.500" y="1" width="5" height="3"/>', star: '<path d="m12 1 3 8 8 3-8 3-3 8-3-8-8-3 8-3z"/>',
  tree: '<path d="M12 2 19 12h-4l5 6H4l5-6H5z"/><rect x="10.500" y="18" width="3" height="4" fill="#8d6843"/>', pool: '<path d="M12 2.500c4 5.500 6.500 8.500 6.500 12a6.500 6.500 0 0 1-13 0c0-3.500 2.500-6.500 6.500-12z"/>',
  sea: '<path d="M2 8c3.300-3 6.700 3 10 0s6.700 3 10 0M2 13c3.300-3 6.700 3 10 0s6.700 3 10 0M2 18c3.300-3 6.700 3 10 0s6.700 3 10 0" fill="none" stroke="currentColor" stroke-width="2.400"/>',
};
const KIND = {
  food: ['Nourishing', 'Stills hunger.'], juicy: ['Juicy', 'Eases thirst more than hunger.'],
  empty: ['Useless', 'Neither feeds nor harms.'], poison: ['Poisonous', 'Hurts badly and lowers health. A few of them kill.'],
  dream: ['Mushroom', "Does nothing to the body. For half a day it raises the sampling temperature of the eater's language model and hides its memories, instincts and opinions, which return one by one. The model is told nothing."],
  heal: ['Healing', 'Closes wounds at once.'], warm: ['Warming', 'Heats the body from within and makes a cold night bearable.'],
  meat: ['Meat', 'From a beast that was killed.'],
};
const SEED = 'Every fruit holds a seed. Sown near fresh water or in a marsh it ripens sooner. It gives three fruits, then withers, and the ground within six tiles rests for four days.';

export function createResources(bar, tip, paint) {
  let list = [], open = null, frame = null;
  const count = (r) => {
    if (frame && r.beast !== undefined) return frame.beasts.filter((b) => b.kind === r.beast).length;
    if (!frame || !r.ids) return null;
    const gone = new Set(frame.gone);
    return r.ids.filter((id) => !gone.has(id)).length + frame.crops.filter((c) => c.species === r.species && c.grown >= 1).reduce((n, c) => n + c.left, 0);
  };
  function place(button) { // above its button, kept inside the view
    const home = tip.offsetParent.getBoundingClientRect(), b = button.getBoundingClientRect(), half = tip.offsetWidth / 2;
    const x = Math.min(home.width - half - 10, Math.max(half + 10, b.left - home.left + b.width / 2));
    tip.style.left = `${x}px`;
    tip.style.bottom = `${home.bottom - b.top + 10}px`;
    tip.style.setProperty('--arrow', `${b.left - home.left + b.width / 2 - x + half}px`);
  }
  function close(focus = false) {
    if (open === null) return;
    const b = bar.children[open];
    b?.setAttribute('aria-expanded', false);
    if (focus) b?.focus();
    open = null;
    tip.hidden = true;
  }
  function amount() { const n = open === null ? null : count(list[open]); const line = tip.querySelector('.amount'); if (line) line.textContent = n === null ? '' : `${list[open].unit}: ${n}`; }
  function show(i) {
    if (open === i) return close();
    close();
    open = i;
    const r = list[i], el = (tag, cls, text) => Object.assign(document.createElement(tag), { className: cls, textContent: text });
    const effects = el('div', 'effects', '');
    for (const [key, name] of [['energy', 'Energy'], ['water', 'Water'], ['warmth', 'Warmth'], ['health', 'Health']]) {
      const v = r.effect[key] || 0, chip = el('span', v > 0 ? 'up' : v < 0 ? 'down' : '', `${name} ${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v)}`);
      effects.append(chip);
    }
    tip.replaceChildren(el('b', 'en', r.name), el('strong', '', r.title), el('p', '', r.text), ...(Object.keys(r.effect).length ? [effects] : []), ...(r.more ? [el('p', 'dim', r.more)] : []), el('p', 'dim amount', ''));
    tip.hidden = false;
    bar.children[i].setAttribute('aria-expanded', true);
    amount();
    place(bar.children[i]);
  }
  document.addEventListener('pointerdown', (e) => { if (!tip.contains(e.target) && !bar.contains(e.target)) close(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(true); });
  addEventListener('resize', () => close());

  return {
    build(scene) {
      close();
      const ids = (f) => scene.things.filter(f).map((t) => t.id);
      const w = scene.waters || {}, h = scene.hollows || {};
      list = [
        ...scene.species.map((s, i) => ({ name: s.name, icon: s.form, color: css(paint[s.color]), title: KIND[s.effect?.kind]?.[0] || '', text: KIND[s.effect?.kind]?.[1] || '', effect: s.effect || {}, more: s.effect?.kind === 'dream' ? 'Grows beside trees and has no seed.' : s.effect?.kind === 'meat' ? (i === 11 ? 'Held over a fire it becomes far more filling.' : 'Raw meat held over a fire.') : s.far ? `Grows only across the bridge, but its seed can be carried home. ${SEED}` : SEED, species: i, ids: s.effect?.kind === 'meat' ? null : ids((t) => t.kind === 'plant' && t.species === i), unit: 'Ripe on the land' })),
        { name: 'tree with loose sticks', icon: 'tree', color: '#5f9c49', title: 'Trees and sticks', text: 'Three sticks each time. Three make a fire, six a shelter.', effect: {}, more: 'Fire warms, a shelter keeps the cold out, and hunters stay away from both. Sticks are back after about three quarters of a day.', ids: ids((t) => t.kind === 'tree'), unit: 'Trees with sticks' },
        { name: h.pool || 'still pool', icon: 'pool', color: '#58b7cf', title: 'Fresh water', text: 'The only lasting source of safe water.', effect: w.pool || {}, more: 'Never runs dry. The models see only its neutral name and must find out by tasting.' },
        { name: h.sea || 'endless water', icon: 'sea', color: '#4a93b8', title: 'The sea, salt water', text: 'Makes thirst worse and harms the body.', effect: w.sea || {} },
        ...(scene.beasts || []).map((b, k) => ({ name: b.name, icon: b.wild ? 'fang' : 'paw', color: { striped: '#d09a55', spotted: '#e0c79c', dusky: '#8d8782', pale: '#efe8da' }[b.coat], title: b.wild ? 'Wild: hunts' : 'Tame: grazes', text: b.wild ? `Eats grazers and, when hungry, attacks creatures (${b.bite} health a bite). Fire and shelters keep it off.` : 'Eats grass and ripe fruit, also from sown plants. Runs when struck.', effect: {}, more: `Can be killed for ${b.size === 'small' ? 'one piece' : 'three pieces'} of meat. The models see only size and coat, drawn anew in every world.`, beast: k, unit: 'Alive now' })),
      ];
      bar.replaceChildren(...list.map((r, i) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.style.color = r.color;
        b.title = r.name;
        b.setAttribute('aria-label', r.name);
        b.setAttribute('aria-expanded', false);
        b.setAttribute('aria-controls', tip.id);
        b.innerHTML = `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${SHAPES[r.icon] || SHAPES.bulb}</svg>`; // fixed drawings only, no outside text
        b.onclick = () => show(i);
        return b;
      }));
    },
    update(f) { frame = f; amount(); },
  };
}

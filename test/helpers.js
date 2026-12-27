// Runs one chosen action to its end on a world, as the runner would.
export function act(world, being, match) {
  world.as(being);
  const option = world.options().find((o) => match.test(o.label));
  if (!option) throw new Error(`no option ${match} in: ${world.options().map((o) => o.label).join('; ')}`);
  const run = world.act(option);
  let step;
  while (!(step = run.next()).done) world.advance();
  return step.value.text;
}

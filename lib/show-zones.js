const families = {
  Jingle: ["Jingle A", "Jingle B"],
  Candy: ["Candy A", "Candy B"],
  Dawn: ["Dawn 1", "Dawn 2", "Dawn 3", "Dawn 4"]
};
export function showZones(groups, fixtures, look) {
  const names = families[look];
  if (!names) return [];
  const expected = new Map(names.map((name) => [name, []]));
  for (const col of "BCDEFGHI") {
    for (let row = 1; row <= 4; row++) {
      const matches = fixtures.filter((f) => f.name === col + "0" + row);
      if (matches.length !== 1 || !matches[0].id) return [];
      const index =
        look === "Dawn"
          ? row - 1
          : (col.charCodeAt(0) - 66 + (look === "Candy" ? row - 1 : 0)) % 2;
      expected.get(names[index]).push(matches[0].id);
    }
  }
  if (new Set([...expected.values()].flat()).size !== 32) return [];
  const verified = [];
  for (const [name, ids] of expected) {
    const matches = groups.filter((g) => g.name === name);
    if (
      matches.length !== 1 ||
      matches[0].members.length !== ids.length ||
      !ids.every((id) => matches[0].members.includes(id))
    )
      return [];
    verified.push({
      ...matches[0],
      showZone: true,
      stripeLook: look === "Dawn" ? undefined : look,
      row: look === "Dawn" ? Number(name.slice(-1)) : undefined
    });
  }
  return look === "Dawn" ? verified.reverse() : verified;
}

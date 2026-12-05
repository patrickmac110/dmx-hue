import test from "node:test";
import assert from "node:assert/strict";
import { showZones } from "../lib/show-zones.js";
import { showTarget } from "../lib/show-looks.js";

const fixtures = [..."BCDEFGHI"].flatMap((col) =>
  [1, 2, 3, 4].map((row) => ({ id: col + "0" + row, name: col + "0" + row }))
);
for (const [look, pattern] of [
  ["Jingle", /[BDFH]/],
  ["Candy", /[BDFH]0[13]|[CEGI]0[24]/]
]) {
  test(
    look + " verifies exact membership and generates entire stripe swaps",
    () => {
      const ids = (selected) =>
        fixtures
          .filter((f) => pattern.test(f.name) === selected)
          .map((f) => f.id);
      const groups = [
        { id: "a", name: look + " A", members: ids(true) },
        { id: "b", name: look + " B", members: ids(false) }
      ];
      assert.equal(showZones(groups, fixtures, look).length, 2);
      const color = (id, time) =>
        showTarget(look, id, { on: true }, time, true, 0, true).rgb;
      for (const g of groups) {
        assert.equal(
          new Set(g.members.map((id) => String(color(id, 0)))).size,
          1
        );
        assert.notDeepEqual(color(g.members[0], 0), color(g.members[0], 5600));
      }
      groups[0].members[0] = "Cross H";
      assert.deepEqual(showZones(groups, fixtures, look), []);
    }
  );
}

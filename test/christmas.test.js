import test from "node:test";
import assert from "node:assert/strict";
import { ChristmasFX } from "../lib/christmas-fx.js";
const cfg = {
  mode: "standard",
  universe: 2,
  address: 1,
  white: true,
  transition: "channel",
  fixtures: [
    { name: "B01", id: "d" },
    { name: "Cross H", id: "x" }
  ]
};
const base = { rgb: [36, 8, 2], brightness: 14, on: true, duration: 400 };
const frame = Buffer.alloc(204);
frame.set([128, 200, 200], 200);
test("effect survives repeated DMX, restores current scene, excludes cross fixtures", () => {
  const fx = new ChristmasFX(() => 0.5),
    seen = new Map(),
    set = (i, v) => seen.set(i, v);
  const send = (data, t, b = base) =>
    fx.frame(
      data,
      cfg,
      [
        ["d", b],
        ["x", base]
      ],
      set,
      t
    );
  send(frame, 0);
  send(frame, 4250);
  fx.tick(4300, set);
  assert.notDeepEqual(seen.get("d"), base);
  assert.deepEqual(seen.get("x"), base);
  const star = seen.get("d");
  send(frame, 4350);
  assert.deepEqual(seen.get("d"), star);
  const off = { ...base, on: false, brightness: 0 };
  send(Buffer.alloc(204), 4400, off);
  fx.tick(5000, set);
  assert.deepEqual(seen.get("d"), off);
});
test("candle skips offline fixture; signal loss returns to base; overlapping patch disables FX", () => {
  const fx = new ChristmasFX(() => 0.5),
    seen = new Map(),
    set = (i, v) => seen.set(i, v);
  const f = Buffer.from(frame);
  f[200] = 64;
  for (const t of [0, 4299]) fx.frame(f, cfg, [["d", base]], set, t);
  fx.tick(4300, set, () => false);
  assert.deepEqual(seen.get("d"), base);
  fx.tick(5400, set);
  assert.ok(seen.get("d").brightness < base.brightness);
  fx.tick(8300, set);
  assert.deepEqual(seen.get("d"), base);
  fx.frame(f, { ...cfg, address: 201 }, [["d", base]], set, 8500);
  assert.equal(fx.mode, 0);
});
test("show selector replaces tungsten, Dawn advances then holds, normal cues and blackout regain control", () => {
  const fx = new ChristmasFX(),
    seen = new Map(),
    set = (k, v) => seen.set(k, v),
    f = Buffer.alloc(204),
    white = { ...base, rgb: [0, 0, 0], mirek: 460, brightness: 100 };
  const send = (sel, time, src = white) => {
    f[200] = sel;
    fx.frame(
      f,
      cfg,
      [
        ["d", src],
        ["x", white]
      ],
      set,
      time
    );
    return seen.get("d");
  };
  for (const sel of [16, 32, 48, 80, 96, 112, 144]) {
    const got = send(sel, 0);
    assert.ok(got.rgb.some((n) => n > 0));
    assert.equal(got.mirek, undefined);
    assert.deepEqual(seen.get("x"), white);
  }
  const start = send(112, 1000);
  assert.deepEqual(send(112, 9000), start);
  f[202] = 255;
  assert.deepEqual(send(112, 9500), start);
  assert.notDeepEqual(send(112, 10500).rgb, start.rgb);
  send(112, 12500);
  assert.deepEqual(send(112, 14500), send(112, 16500));
  assert.equal(send(48, 100100, { ...white, on: false }).on, false);
  assert.deepEqual(send(0, 100200), white);
});
test("house master scales effects, white and blackout while legacy projects pass through", () => {
  const f = Buffer.alloc(205),
    fx = new ChristmasFX(() => 0),
    values = new Map();
  const set = (k, v) => values.set(k, v);
  const send = (t) =>
    fx.frame(
      f,
      cfg,
      [
        ["d", base],
        ["x", { ...base, mirek: 410 }]
      ],
      set,
      t
    );
  send(0);
  assert.deepEqual(values.get("d"), base);
  f.set([32, 255, 255, 128, 173], 200);
  send(2);
  send(4301);
  fx.tick(4302, set);
  assert.deepEqual(values.get("d").rgb, [190, 204, 255]);
  assert.ok(values.get("d").brightness <= (100 * 128) / 255);
  assert.equal(values.get("x").brightness, base.brightness * (128 / 255));
  assert.equal(values.get("x").mirek, 410);
  f[203] = 0;
  send(4310);
  assert.equal(values.get("d").on, false);
  f[200] = 0;
  send(5000);
  assert.equal(values.get("x").on, false);
  f[203] = 255;
  send(5100);
  assert.deepEqual(values.get("d"), base);
});
test("moving candy and jingle change at most two ceiling fixtures per step", async () => {
  const { showTarget } = await import("../lib/show-looks.js");
  for (const look of ["Jingle", "Candy"]) {
    let changes = 0;
    for (const col of "BCDEFGHI")
      for (const row of "1234") {
        const at = (t) =>
          showTarget(look, col + "0" + row, base, t, true, 1).rgb;
        if (String(at(0)) !== String(at(600))) changes++;
      }
    assert.equal(changes, 2);
  }
});
test("Jingle uses only red and green and reverses every stripe", async () => {
  const { showTarget } = await import("../lib/show-looks.js");
  for (const col of "BCDEFGHI")
    for (const row of "1234") {
      const colors = Array.from({ length: 33 }, (_, i) =>
        String(
          showTarget("Jingle", col + "0" + row, base, i * 600, true, 1).rgb
        )
      );
      assert.deepEqual(new Set(colors), new Set(["5,114,22", "154,3,8"]));
      assert.notEqual(colors[0], colors[16]);
      assert.equal(colors[0], colors[32]);
    }
});

test("unmodified Recovery tiles move without depth, speed or house link", () => {
  for (const selector of [48, 80]) {
    const fx = new ChristmasFX(),
      data = Buffer.alloc(512),
      states = [];
    data[200] = selector;
    for (const now of [0, 1200]) {
      fx.frame(
        data,
        cfg,
        [["d", base]],
        (_, target) => states.push(target.rgb),
        now
      );
    }
    assert.notDeepEqual(states[0], states[1]);
  }
});

test("Dawn speed endpoints and native fades reach gold in the requested time", async () => {
  const { dawnDuration, showTarget } = await import("../lib/show-looks.js");
  assert.equal(dawnDuration(0), 0);
  assert.equal(dawnDuration(2), 120000);
  assert.equal(dawnDuration(3), 120000);
  assert.equal(dawnDuration(255), 5000);
  for (const ms of [5000, 120000]) {
    const at = (progress) =>
      showTarget("Dawn", "B01", base, progress, false, 0, true, ms);
    assert.notDeepEqual(at(0.849).rgb, [226, 154, 70]);
    const final = at(0.85001);
    assert.deepEqual(final.rgb, [226, 154, 70]);
    assert.equal(final.duration, ms * 0.15);
  }
});

test("Dawn opens with midnight blue at the back and violet toward the stage", async () => {
  const { showTarget } = await import("../lib/show-looks.js");
  const at = (row, progress) =>
    showTarget("Dawn", "B0" + row, base, progress, false, 0, true, 5000);
  assert.deepEqual(at(1, 0).rgb, [4, 7, 25]);
  assert.deepEqual(at(4, 0).rgb, [39, 8, 64]);
  assert.ok(at(1, 0).brightness < at(4, 0).brightness);
  assert.deepEqual(at(1, 0.04).rgb, at(1, 0).rgb);
  assert.notDeepEqual(at(4, 0.04).rgb, at(4, 0).rgb);
});

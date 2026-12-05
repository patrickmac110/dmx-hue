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
  assert.notDeepEqual(send(112, 9000).rgb, start.rgb);
  assert.deepEqual(send(112, 50000), send(112, 100000));
  assert.equal(send(48, 100100, { ...white, on: false }).on, false);
  assert.deepEqual(send(0, 100200), white);
});

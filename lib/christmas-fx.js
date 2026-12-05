import { dawnDuration, looks, showTarget } from "./show-looks.js";
// Optional Christmas show controls, immediately after the existing patch on a
// separate reserved block. Archive uses zero for all ordinary scenes.
export class ChristmasFX {
  constructor(random = Math.random) {
    this.random = random;
    this.mode = 0;
    this.base = new Map();
    this.overlay = new Map();
    this.bag = [];
    this.next = 0;
  }
  frame(data, config, decoded, set, now, zoned = false) {
    const end =
      config.address -
      1 +
      Number(config.transition === "channel") +
      config.fixtures.length * (config.white ? 5 : 3);
    const valid =
      config.universe === 2 &&
      config.mode === "standard" &&
      end <= 200 &&
      data.length >= 203;
    // A second patched slot distinguishes a real zero master from an old
    // project broadcasting zero-filled Art-Net frames.
    if (config.universe === 2 && end <= 200 && data.length >= 205)
      this.master = data[204] === 173 ? data[203] / 255 : 1;
    const selector = valid ? data[200] : 0;
    const look = looks[selector] || null;
    const dawnMs = look === "Dawn" ? dawnDuration(data[202]) : 0;
    if (look === "Dawn") {
      if (look !== this.look || !dawnMs || !this.dawnMs) this.dawnProgress = 0;
      else if (now - this.last < 3500)
        this.dawnProgress = Math.min(
          1,
          this.dawnProgress + Math.max(0, now - this.last) / this.dawnMs
        );
    }
    this.dawnMs = dawnMs;
    if (look !== this.look) {
      this.look = look;
      this.lookStart = now;
    }
    const mode = data[201]
      ? look === "Ember"
        ? 64
        : look === "Aurora" || look === "Stars"
          ? 128
          : selector === 64 || selector === 128
            ? selector
            : 0
      : 0;
    this.input = {
      selector,
      houseMasterPercent: Math.round(100 * (this.master ?? 1)),
      look,
      depth: data[201] ?? null,
      speed: data[202] ?? null,
      rawC04:
        config.fixtures[0]?.name === "C04"
          ? Array.from(
              data.slice(
                config.address - 1 + Number(config.transition === "channel"),
                config.address - 1 + Number(config.transition === "channel") + 5
              )
            )
          : null
    };
    if (look && this.fixtures !== config.fixtures) {
      this.fixtures = config.fixtures;
      this.names = new Map(config.fixtures.map((f) => [f.id, f.name]));
    }
    if (mode !== this.mode) {
      for (const id of this.overlay.keys())
        if (this.base.has(id)) set(id, this.output(this.base.get(id)));
      this.overlay.clear();
      this.bag = [];
      this.next = now + 4300;
    }
    this.mode = mode;
    this.last = now;
    this.amount = data[201] / 255;
    this.speed = data[202] / 255;
    if (mode)
      this.eligible = new Set(
        config.fixtures
          .filter((f) => /^[B-I]0[1-4]$/.test(f.name))
          .map((f) => f.id)
      );
    for (const [id, source] of decoded) {
      const target = showTarget(
        look,
        this.names?.get(id),
        source,
        look === "Dawn" ? this.dawnProgress : now - this.lookStart,
        look === "Jingle" ||
          look === "Candy" ||
          (data[204] === 173 && data[201] > 0),
        this.speed,
        zoned && valid,
        dawnMs
      );
      const prev = this.base.get(id);
      if (
        this.overlay.has(id) &&
        JSON.stringify(prev) !== JSON.stringify(target)
      )
        this.overlay.delete(id);
      this.base.set(id, target);
      set(id, this.output(this.overlay.get(id)?.target ?? target));
    }
  }
  output(target) {
    const gain = this.master ?? 1;
    if (gain === 1 || !target.on) return target;
    return {
      ...target,
      on: gain > 0,
      brightness: target.brightness * gain,
      streamGain: gain
    };
  }
  tick(now, set, available = () => true) {
    if (!this.mode) return;
    if (now - this.last > 3500) {
      for (const id of this.overlay.keys())
        set(id, this.output(this.base.get(id)));
      this.overlay.clear();
      this.mode = 0;
      return;
    }
    if (now < this.next) return;
    this.next = now + 320 + (1 - this.speed) * 480;
    for (const [id, entry] of this.overlay)
      if (now >= entry.until) {
        this.overlay.delete(id);
        set(id, this.output(this.base.get(id)));
        return;
      }
    if (this.overlay.size >= 3) return;
    if (!this.bag.length) {
      this.bag = [...this.eligible].filter(
        (id) => this.base.get(id)?.on && available(id)
      );
      for (let i = this.bag.length - 1; i > 0; i--) {
        const j = Math.floor(this.random() * (i + 1));
        [this.bag[i], this.bag[j]] = [this.bag[j], this.bag[i]];
      }
    }
    const id = this.bag.pop(),
      base = this.base.get(id);
    if (!base?.on || this.overlay.has(id) || !available(id)) return;
    const target =
      this.mode === 64
        ? {
            ...base,
            brightness: Math.max(
              0.2,
              base.brightness *
                (1 - this.amount * (0.25 + 0.65 * this.random()))
            ),
            duration: 220
          }
        : {
            ...base,
            rgb: [190, 204, 255],
            mirek: undefined,
            brightness: Math.min(100, base.brightness * (1 + 2 * this.amount)),
            duration: 500
          };
    this.overlay.set(id, { target, until: now + 600 + this.random() * 850 });
    set(id, this.output(target));
  }
}

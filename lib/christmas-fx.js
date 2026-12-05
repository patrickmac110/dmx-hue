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
  frame(data, config, decoded, set, now) {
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
    const mode =
      valid && data[201] && (data[200] === 64 || data[200] === 128)
        ? data[200]
        : 0;
    if (mode !== this.mode) {
      for (const id of this.overlay.keys())
        if (this.base.has(id)) set(id, this.base.get(id));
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
    for (const [id, target] of decoded) {
      const prev = this.base.get(id);
      if (
        this.overlay.has(id) &&
        JSON.stringify(prev) !== JSON.stringify(target)
      )
        this.overlay.delete(id);
      this.base.set(id, target);
      set(id, this.overlay.get(id)?.target ?? target);
    }
  }
  tick(now, set, available = () => true) {
    if (!this.mode) return;
    if (now - this.last > 3500) {
      for (const id of this.overlay.keys()) set(id, this.base.get(id));
      this.overlay.clear();
      this.mode = 0;
      return;
    }
    if (now < this.next) return;
    this.next = now + 320 + (1 - this.speed) * 480;
    for (const [id, entry] of this.overlay)
      if (now >= entry.until) {
        this.overlay.delete(id);
        set(id, this.base.get(id));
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
    set(id, target);
  }
}

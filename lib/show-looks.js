// Values are deliberately distinct from the original overlay-only modes (64/128).
export const looks = {
  16: "Ember",
  32: "Aurora",
  48: "Jingle",
  80: "Candy",
  96: "Stars",
  112: "Dawn",
  144: "Hold"
};
export function dawnDuration(raw) {
  if (!raw) return 0;
  // Both 2 and 3 can display as 1% on an 8-bit fader.
  return Math.round(120000 - (115000 * Math.max(0, raw - 3)) / 252);
}
const sky = [
  [38, 7, 72],
  [47, 10, 78],
  [31, 9, 69],
  [24, 46, 68],
  [9, 59, 53],
  [46, 15, 81],
  [36, 8, 59],
  [27, 6, 49]
];
export function showTarget(
  look,
  name,
  source,
  age,
  motion = false,
  speed = 0,
  zoned = false,
  dawnMs = 0
) {
  const m = /^([B-I])0([1-4])$/.exec(name);
  if (!m || !look || !source.on) return source;
  const col = m[1].charCodeAt(0) - 66,
    row = Number(m[2]) - 1;
  let rgb,
    duration = 700;

  if (zoned && (look === "Jingle" || look === "Candy")) {
    const swap = Math.floor(Math.max(0, age) / (5600 - 2400 * speed));
    const b = (col + (look === "Candy" ? row : 0) + swap) % 2;
    rgb =
      look === "Jingle"
        ? b
          ? [5, 114, 22]
          : [154, 3, 8]
        : b
          ? [142, 102, 74]
          : [151, 5, 13];
    return {
      rgb,
      on: true,
      brightness: (Math.max(...rgb) * 100) / 255,
      duration: 1000
    };
  }
  switch (look) {
    case "Ember":
      rgb = [53, 21, 3];
      break;
    case "Aurora": {
      const i = (col + Math.floor((row + 1) / 3)) % 8;
      rgb = sky[i];
      // One row at a time eases a little toward its neighboring band.
      const phase = Math.floor(Math.max(0, age) / 7000);
      if (motion && phase && (phase - 1) % 4 === row) {
        rgb = rgb.map((v, k) =>
          Math.round(v * 0.75 + sky[(i + 1) % 8][k] * 0.25)
        );
        duration = 3500;
      }
      break;
    }
    case "Jingle":
      rgb = col % 2 ? [5, 114, 22] : [154, 3, 8];
      if (motion) {
        const step = Math.floor(Math.max(0, age) / (1200 - 600 * speed));
        const pair = Math.floor(col / 2) * 4 + row;
        const swapped = (Math.floor(step / 16) + Number(pair < step % 16)) % 2;
        rgb = (col + swapped) % 2 ? [5, 114, 22] : [154, 3, 8];
      }
      break;
    case "Candy": {
      // March diagonal peppermint stripes across the ceiling in pairs.
      const step = motion
        ? Math.floor(Math.max(0, age) / (1200 - 600 * speed))
        : 0;
      const pair = ((Math.floor(col / 2) + row) % 4) * 4 + row;
      const swapped = (Math.floor(step / 16) + Number(pair < step % 16)) % 2;
      rgb = (col + row + swapped) % 2 ? [142, 102, 74] : [151, 5, 13];
      break;
    }
    case "Stars":
      rgb = [11, 12, 47];
      break;
    case "Hold":
      rgb = [89, 53, 25];
      break;
    case "Dawn": {
      const palette = [
        [4, 7, 25], // Rear row: midnight blue
        [6, 9, 39],
        [17, 7, 49],
        [39, 8, 64], // Front row: deep violet
        [91, 22, 67],
        [135, 43, 39],
        [190, 88, 34],
        [226, 154, 70]
      ];
      // Send native Hue fades with the front row leading the rear.
      const lag = zoned ? ((3 - row) * 0.07) / 3 : 0;
      const phase =
        dawnMs > 0 && age >= 0.03 + lag
          ? Math.min(7, 1 + Math.floor((age - 0.03 - lag) / 0.125))
          : 0;
      rgb = palette[Math.min(palette.length - 1, phase + row)];
      duration = phase ? Math.round(dawnMs * 0.15) : 1200;
      break;
    }
    default:
      return source;
  }
  return {
    rgb,
    on: true,
    brightness: (Math.max(...rgb) * (look === "Dawn" ? 60 : 100)) / 255,
    duration
  };
}

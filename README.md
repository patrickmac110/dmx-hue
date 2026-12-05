# DMX Hue 4 (hardware-validation beta)

A local Art-Net receiver for Raspberry Pi that translates Luminair DMX into Philips Hue API v2 commands, with optional Hue Entertainment v2 streaming.

**Luminair remains the editor for every color, scene, fade, and effect.** No Hue scenes are required. This rewrite is intended for testing before use during a service; automated tests do not replace a physical-light rehearsal.

## What's changed

- Failed writes remain pending and retry with backoff. Incoming DMX replaces obsolete pending targets.
- Fair individual-light scheduling, at most one outstanding control write, and no stale command backlog.
- Matching targets can use preselected Hue room/zone groups. Individual control resumes when values differ. Group commands are conservatively limited to one per second; individual writes are spaced at least 120 ms apart.
- Local mDNS rediscovery by bridge identity after IP changes. Pairing credentials survive reconnects.
- Stable fixture slots, including temporarily missing lights; existing numeric Hue IDs migrate to v2 resource IDs.
- Hue state events plus a full snapshot every ten seconds; discrepancies are retried after transition settling. Optional refresh (default 30 seconds) reasserts exact targets without color oscillations.
- Hardened Art-Net parsing, universe-aware poll replies, packet sequencing, and optional sender restriction.
- Standard / Entertainment / Mixed output modes. Entertainment packets continue even when incoming colors do not change.
- A small status page with bridge/input/fixture status and a **Reapply current look** button.
- Configuration backup before migration and an example systemd service.

## Install on the Pi

Requires **Node.js 22 or newer**, npm, and a Hue bridge supporting API v2. The application runs locally and does not need a Hue cloud account for operation.

```sh
git clone --branch rewrite/reliable-hue-v2 https://github.com/patrickmac110/dmx-hue.git
cd dmx-hue
npm ci
npm test
node bin/dmx-hue.js setup
node bin/dmx-hue.js
```

Stop the old receiver first: only one application should own UDP port 6454 or control this lighting rig. Run setup and the service as the **same operating-system user** so they use the same configuration. See [Pi installation and rollback](docs/RASPBERRY_PI.md).

Existing `dmx-hue` configuration is found using the original `conf` project name. A `.pre-v4.bak` copy is made before the first save. Do not delete this backup. `--config /absolute/path/config.json` selects an existing JSON configuration explicitly. Configuration files contain credentials; do not publish them.

On migration, keep the previous universe value. **Luminair's displayed universe and raw Art-Net numbering can differ.** This program uses the raw wire number, exactly as the old receiver did; do not assume the label “Universe 2” means wire value 2. Setup shows the current setting and patch addresses.

## Automatic grouping without Hue scenes

During setup choose existing Hue rooms/zones, or create a zone named **DMX Hue fixtures** with all patched fixtures. This is a one-time membership definition, not a stored lighting look. The application uses a group only when **every member has a known DMX target and the resulting Hue commands match**. It never groups an unpatched or actively streamed fixture.

You can retain 32 independent RGB fixtures in Luminair. When all targets match, the selected whole-rig zone gets one write. As targets diverge, the scheduler uses selected matching subgroups or individual writes. Commands already in progress finish before another write starts.

Standard-mode grouping improves cue coordination and reduces requests, but it is not intended for high-frequency effects. For fades generated in Luminair, use `--transition 0` to avoid adding a second fade. Group rate limits mean intermediate DMX colors may be skipped; the latest endpoint is retained.

## Entertainment mode (optional; physical validation required)

1. Create an Entertainment area in the Hue phone app, containing compatible lights. This does not move your scene programming out of Luminair.
2. Run `node bin/dmx-hue.js setup` and select **Entertainment** or **Mixed**.
3. If the old credentials have no Entertainment client key, setup asks for a one-time bridge-button pairing.
4. Select the area. Setup reports actual covered fixtures and channel count.

**Entertainment** requires the selected area to cover every configured fixture. **Mixed** streams the area and runs the remaining fixtures through standard control. On this version, one bridge and one selected Entertainment area are supported. It does not bypass the bridge's area capacity, create multiple simultaneous streams, or promise streaming for all 32 physical bulbs.

Channel membership is read from the bridge, including Entertainment service-to-device/light relationships. No fixture-count limit is inferred from a product name. Gradient channels belonging to a single patched light receive that light's DMX color; independently patched gradient segments are not implemented.

The Pi sends HueStream **v2** packets over DTLS/UDP 2100, using the stored client key. Default rate is 25 frames/second (`--stream-fps 1..50`). This is the transmission rate, not a guaranteed physical refresh rate. Multiple channel records are packed together (up to 20 records per packet). Exact colors are continuously retransmitted. RGB is streamed at 16-bit precision derived from the existing 8-bit DMX values; this does not manufacture additional source resolution.

Streaming keeps a local transition interpolator. Set transition to zero when Luminair drives fades. Legacy RGB+white fixture layout and RGB=1 colorloop are not supported in streaming mode.

The program refuses an already active selected area, checks session ownership, and releases its own stream before standard fallback. If another app is streaming a fixture, standard writes to it are suppressed. An interrupted connection is retried; fallback is visibly reported. Hold-last-look continues streaming the last complete target after DMX stops; stop the service to release control to the Hue app. A bridge reboot or loss of power can still interrupt output.

## Status and options

```sh
node bin/dmx-hue.js --help
node bin/dmx-hue.js status
node bin/dmx-hue.js --dashboard-host 0.0.0.0
```

The status page defaults to `http://127.0.0.1:8080`. Use `--dashboard-host 0.0.0.0` to visit `http://<Pi-address>:8080` from the church iPad. It has no login and is intended only for a trusted lighting LAN. It exposes no pairing keys, rejects cross-origin commands, and requires a per-process request token for reapply. Do not forward its port to the internet.

- `--host`: Art-Net bind address; default `0.0.0.0` accepts local broadcast.
- `--source-ip`: optionally accept only a particular DMX sender. Otherwise the first active source owns input until three seconds of silence.
- `-u`, `-a`, `-t`, `-w`: universe, DMX address, transition, legacy five-channel white layout.
- `--refresh-ms 0`: disable periodic reassertion (retries/reconciliation remain enabled).
- `--no-dashboard`: disable the HTTP status listener.
- Runtime flags override settings for this run, without rewriting saved patch settings.

The default is **hold last look** on signal loss. There is no automatic blackout. No stored look is replayed on cold startup: the application waits for a complete live target for each light. Runtime/latest-color state is not persisted across power loss.

## Known compatibility changes

- Requires Node 22+, replaces the unmaintained `node-hue-api` dependency.
- Legacy `--no-limit` is intentionally not implemented: bridge rate limits stay in force.
- Legacy RGB=1 automatic colorloop must be explicitly disabled during migration; use Luminair effects instead.
- Missing fixtures retain slots. To repatch or add new lights after initial migration, stop the service and edit `fixtures` deliberately; setup does not silently reassign existing addresses.
- Certificate identity/fingerprint is checked before credentials are transmitted. IP changes do not require pairing, but a changed certificate requires physical verification and `setup --force`. Initial migration of an old unpinned credential trusts the configured local bridge connection once.
- Bridge state is **not an optical acknowledgement** that every bulb physically changed. A faulty/offline bulb or poor Zigbee link can still fail; the dashboard and reconciliation help diagnose/recover.

## Validation

```sh
npm test
npm run format:check
```

Tests exercise scheduler failures, latest-target races, group/individual ordering, live UDP Art-Net reception, malformed packets, stable patch migration, rediscovery, v2 packet encoding, and simulated streaming lifecycle/fallback. See [acceptance checklist](docs/ACCEPTANCE.md) before using the release live.

Protocol references: [Hue API v2](https://developers.meethue.com/new-hue-api/), [Hue discovery](https://developers.meethue.com/develop/get-started-2/), [v2 streaming reference implementation](https://github.com/michielpost/Q42.HueApi), [Art-Net](https://art-net.org.uk/), and [Luminair manual](https://support.luminair.app/hc/en-us/article_attachments/4411741402388).

MIT license; original project by Yohan Lasorsa. This rewrite preserves the original license.

### Group update rate

Setup saves a minimum group update interval (`groupIntervalMs`, default 1000 ms).
For a temporary live test, add `--group-interval-ms 250` (at most four group writes
per second). `0` removes the extra group delay, but the shared 120 ms write spacing
and one-in-flight-request rule remain; it is not unlimited output. Slower HTTP
responses and retries further reduce the achievable rate. Status shows both intervals.
Faster rates are experimental and may cause missed updates or slower bridge response;
the default follows Hue's older group API guidance, not a measured v2 bridge limit.
For the legacy speed-channel layout, keep transition set to `channel` and send zero
on that DMX channel during Luminair-driven fade tests, preserving fixture addresses.

### Isolated Entertainment test with an existing five-channel patch

Create a small Entertainment area in the Hue app, stop the regular receiver, then run:

```sh
node bin/stream-probe.js --config /absolute/path/config-church.json
```

Choose the area and press the bridge button if prompted. Separate test credentials are
saved in `entertainment-test.local.json` beside the configuration. Normal receiver
settings are unchanged. The test preserves fixture addresses, the five-channel stride,
and the speed-channel slot. It ignores Hue transition duration and streams RGB values
at 25 fps so Luminair can supply Normal Fade transitions. Only area members respond;
other Hue lights hold their previous state. No REST fallback runs in this test.

Use RGB-to-RGB scenes for this first transport test. White-temperature looks hold the
last streamed RGB color (or delay startup until RGB is received for every area member).
Blackout is supported. Ctrl+C releases the area; restart the normal receiver afterward.
Bridge communication failures end this diagnostic rather than silently changing modes.
The real DTLS handshake still needs hardware validation. Area capacity is limited by
what the Hue bridge/app supports; this is not an all-32-light streaming solution.

### Automatic bulb recovery

Unreachable fixtures remain patched. The controller tracks Hue Zigbee connectivity
through events and ten-second resource snapshots, retaining each fixture's latest DMX
target. Retry delays are 0.5, 1, then 2 seconds, with a shared budget of at most two
background retry requests per second; normal cue writes take priority, so actual retry
intervals can be longer under load or with many offline lights. A connected event
clears the bulb's backoff and queues its latest look under normal write pacing.

Matching group cues still include offline members. Retry-only work targets individual
bulbs, preventing an unplugged fixture from repeatedly restarting the whole group's
fade. HTTP success while the bridge still reports a bulb offline does not clear its
recovery state. Where a group error identifies particular lights, healthy members are
not unnecessarily retried. Streaming ownership exclusions still apply.

The temporary `id: null, disabledId: ...` troubleshooting markers are restored and
saved on connection automatically. Other empty slots and legacy exclusions stay as
configured. Keep unused cross lights outside the downlight zone. No dashboard action
is needed; power the light on and allow the bridge to reestablish its Zigbee link.

### Christmas show (optional, Standard mode)

In raw universe 2 the Christmas project reserves addresses 201–203: effect
(0 off, 64 candle, 128 stars), depth (0 off), and speed (0 slow, 255 fast).
The receiver ignores these controls if the fixture patch overlaps them. It
animates only fixtures named B01 through I04 (columns B–I, rows 01–04).
The incoming RGB/white cue is always the base look. After an initial 4.3 s
for the scene to settle, the Pi adds at most one accent or restoration per
320–800 ms and keeps at most three active. Actual output follows the normal
scheduler. It restores the base if DMX disappears for 3.5 s. Wired wash runs
are played by Luminair, not by the Pi.

The v4 Christmas project can also select a complete ceiling look on 201:
16 Ember, 32 Aurora, 48 Jingle, 80 Candy, 96 Stars, 112 Dawn, 144 Hold.
Zero returns ordinary control to Luminair. In these presets the Pi supplies
the palette and levels for B01–I04; off fixtures remain off. Depth controls
the candle/star accents, not the preset's base brightness. Dawn holds its opening look at zero FX Speed. At 1% it takes two minutes to
reach gold; at 100% it takes five seconds, then holds gold. /status includes the received controls.

The v5 project adds House Dim (universe 2, channel 204). It multiplies the
final Hue intensity after presets and accents; the stage washes are separate.
House Link on 205 must stay at raw 173. This marker distinguishes a deliberate
master blackout from the unused zero channels in earlier projects. The supplied
cues exclude House Dim from recall. Jingle and Candy move on selection even in the Recovery project. Speed
controls their pace; zero selects the slowest speed. Jingle trades red and green between adjacent
columns, two fixtures at a time. Candy swaps red and cream in diagonal order. Dawn
ends at about 53% before the house master is applied. Aurora keeps its violet and teal ceiling bands and pale stars, with a gentle
row-by-row drift. Its stage washes recall the White Christmas colors.

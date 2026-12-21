# Home+ on webOS 4 (2019 LG TVs, Node 0.12)

This branch (`webos4`) is a fork of [pbalazaar/home-plus](https://github.com/pbalazaar/home-plus) at
tag `v0.30.0`. It carries a patched **service** build so Home+ 0.30.0 can run on webOS 4 TVs such as
the LG OLED C9 (OLED55C9PLA), whose Node.js is **v0.12.2** (32-bit ARM, soft-float).

Upstream requires webOS 5 (2020) or newer because its service uses newer JavaScript syntax and
Node APIs. The native launcher, QML and update-check protocol are unchanged; only the service is
transpiled and shimmed, and the package is repacked.

Tested on: **LG OLED55C9PLA**, webOS 4.10.2 (firmware 05.50.00), Home+ 0.30.0, rooted via Slopbro.
Launcher, Top Shelf hero images (Prime Video, Apple TV, Netflix, YouTube), Continue Watching
sources, image proxy and the QR keys page work. The Control Center overlay over other apps relies
on newer webOS services (e.g. `com.webos.service.capture` is absent on webOS 4) and is not expected
to work fully; it falls back to LG's Quick Settings. Other webOS 5+ features may be limited.

## Changes in this branch

Source changes (small and upstream-safe):

- `service/lang.js` — the sticky (`/y`) format regex is replaced by the same regex without `y`
  executed on `text.slice(i)`; Node 0.12 has no sticky flag.
- `service/service.js` — `LEGACY_NODE` skips the `aborted` stream guards on Node < 4. Node 0.12
  emits `aborted` spuriously when an upstream HTTPS response closes normally, which truncated
  images at 64 KB and discarded cached images.

Build-time additions:

- `native/src/sound.c` — keep SDL's audio device open and pause/clear it on `snd_suspend()` instead of
  closing it. webOS 4's SDL 2.0.5 crashes in `SDL_OpenAudioDevice` when the device is opened again after
  `SDL_CloseAudioDevice` (the Home+ native crash reported in `librdx`, fixed in this fork's launcher build).
- `service/service.js` — on webOS 4, Home Chooser sets the TV's default Home app to Home+ but Home+ skips
  startup/wake while Home Chooser is installed, and webOS 4 has no Default Home App API. With **Open Home+
  at Startup** on, a power-button wake or boot that lands on a blank screen, LG Home, Live TV or an HDMI
  input now opens Home+. HDMI/CEC/network wakes and apps resumed in front are left alone.
- `native/src/access.c`, `service/service.js` — remove the on-screen action hints (`OK opens…`,
  `Hold for options`, etc.) and the "On-screen tips" toggle; hints are forced off in both the launcher
  and the overlay QML state. Settings descriptions remain.
- `tools/legacy-c9/polyfills.js` — Node 0.12 shims loaded before the service starts:
  `Object.assign/entries`, `Array.from/find/findIndex/includes/fill`, string helpers,
  `Buffer.from/alloc/allocUnsafe`, a `Buffer` iterator, `Buffer.prototype.equals`, a `latin1` →
  `binary` encoding mapping, `fs.constants`, fd-based `fs.readFileSync/writeFileSync`,
  `fs.mkdtempSync`, `fs.Stats` millisecond timestamps, `crypto.timingSafeEqual`,
  `process.geteuid`, `URL`/`URLSearchParams`, and current CA roots wired into `https` as an array
  (Node 0.12 ignores a single PEM bundle string passed as `ca`).
- `tools/legacy-c9/build.py` — downloads the pinned upstream IPK (`v0.30.0`) and CA bundle,
  transpiles the service JS with Babel to ES5 for Node 0.12, adds the polyfills and CA bundle,
  injects `require('./polyfills')` at the top of `service.js`, and repacks the IPK.
- `tools/legacy-c9/package.json`, `package-lock.json`, `babel.config.json` — pinned Babel
  toolchain used only by the build script.

The IPK's native launcher and QML are untouched.

## Build

Prerequisites: Node.js/npm (for Babel; Node 20+ works), Python 3, network access for the first run.

1. Build the native launcher from this fork (Docker, or the webOS SDK):

```sh
tools/docker-build.sh
# builds native/build/webos/homeplus and dist/com.github.pbalazaar.homeplus_0.30.0_all.ipk
```

2. Repackage it with the Node 0.12 service build:

```sh
python3 tools/legacy-c9/build.py
# -> build/legacy-c9/homeplus-0.30.0-c9-patched.ipk
```

If `native/build/webos/homeplus` exists it is used automatically; otherwise the upstream release's
launcher is used (`--native PATH` overrides it). The script caches the upstream IPK and CA bundle under
`.cache/legacy-c9/` and runs `npm ci` in `tools/legacy-c9/`. Override inputs with `--ipk PATH`, `--ca PATH`,
or `--out PATH` if needed.

The CA bundle is pinned to `https://curl.se/ca/cacert.pem` by SHA-256 in `build.py`. Refresh the
pin (`CA_SHA256`) when updating it; the bundle contains the Mozilla CA root store and is not
committed to the repository.

## Install on the TV

The patched IPK is not in the Homebrew Channel's list. Install it with webOS Dev Manager, or the
same `appInstallService/dev/install` call Homebrew Channel uses:

```sh
# copy the IPK to /tmp on the TV, then on the TV:
luna-send-pub -w 30000 -i luna://com.webos.appInstallService/dev/install \
  '{"id":"com.ares.defaultName","ipkUrl":"/tmp/homeplus-0.30.0-c9-patched.ipk","subscribe":true}'
```

Open Home+ once from the TV's app list so it can ask Homebrew Channel to elevate the service and
link its boot script. Afterwards the service restarts as root with the patched files.

**Do not update Home+ from the Homebrew Channel while on this branch.** The update would replace
the patched service with upstream's and it would stop starting on webOS 4. Disable or ignore
Home+ auto-update/release notices, or reinstall the patched IPK after an update. A copy of the
built IPK was kept on the C9 at `/var/lib/webosbrew/homeplus-0.30.0-c9-patched.ipk`.

### LG Input Hook 1.5.1 breaks `tvservice` on webOS 4.10 (HDMI/audio blackouts)

**Do not inject LG Input Hook into `tvservice` on webOS 4.x.** Input Hook 1.5.1's `libinputhookpp.so`
payload attaches to `tvservice` (`/mnt/lg/lgapp/RELEASE`) with `ezinject` but never starts:
`/tmp/lginput-hook-tvservice.log` stays 0 bytes (while `lginput2` logs normally). The damaged
`tvservice` leaves video/audio/HDMI input paths broken — HDMI inputs show black, Live TV/playback
loses picture or audio, and standby wake can stay black — even though Home+ and LG menus still
render. This matches upstream lginputhook issues #39 (C9, webOS 4.10.2), #41 and #50; Input Hook
1.4.0 works because it uses the older libphp payload.

The C9's `/media/developer/apps/usr/palm/services/org.webosbrew.inputhook.service/service.js` was
patched to drop `tvservice` from `targetNames`:

```js
var targetNames = ['RELEASE', 'lginput2', 'micomservice', 'testapp'];
```

Settings and Input key remaps still work because the Magic Remote buttons arrive through
`lginput2`; the Home key is handled by Home Chooser. A reboot is required afterwards so `tvservice`
boots clean. If Input Hook is ever updated/reinstalled from Homebrew Channel, re-apply this patch and
reboot, or pin/downgrade to 1.4.0 if its keybind format is compatible.

## Rebasing

This branch is based on `v0.30.0`. When upstream releases a new version, rebase `webos4` onto the
new tag, re-check the two service source tweaks and the Node 0.12 shims, bump `VERSION`,
`IPK_URL`, `IPK_SHA256` and `CA_SHA256` in `build.py`, and rebuild. The shim layer is isolated in
`tools/legacy-c9/` so upstream changes to the native app or build tooling should not conflict.

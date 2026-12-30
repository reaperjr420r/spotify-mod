# Self-Hosted Spotify Mod (no Spicetify)

This patches your installed Spotify client directly — it edits the
`Apps\xpui.spa` bundle Spotify ships with (a renamed ZIP) and injects `mod.js`
plus your CSS. Nothing rides on top of Spotify at runtime. Not tested against a
live Spotify install here — try it on your own machine first.

## Installer (Windows)

Double-click `Install.bat`. Needs Node.js 18+. The installer opens in your
browser as a Spotify-styled dark page: it detects your Spotify folder (or
expands a custom-folder field when it can't find it), copies the runtime into
`%APPDATA%\SpotifyMod`, can reapply after Spotify updates, and can restore
stock Spotify. Installing shows the last-run log; **Restore stock Spotify**
takes two clicks so it can't be triggered by accident. Nothing leaves your PC —
the page talks only to `127.0.0.1`.

In-app settings: click the palette button bottom-right, or press Ctrl+Shift+M.
The **Mods** page beside the search bar has the mod toggles, looks, tools,
and stats. Zen mode is Ctrl+Shift+F; the command palette is Ctrl+K.

## Setup

```
npm install adm-zip
node --test        # run the built-in test suite
```

`node_modules\adm-zip` is bundled so `Install.bat` works without network access.

## Files

- `lib/core.js` — shared bundle detection, backup/restore, atomic zip writes,
  CSS injection, prefs tweaks, and CLI flag parsing.
- `patch-spotify.js` — CLI patcher: closes Spotify, backs up the stock bundle
  once, injects `custom.css` (+ an optional background image) and `mod.js`.
- `watch-and-repatch.js` — watches `xpui.spa` and silently re-applies the patch
  within ~1.5s when Spotify's auto-updater overwrites it.
- `mod.js` — runs inside Spotify: theme engine, settings panel, Mods page,
  command palette, Zen mode, effects, stats, and tools.
- `custom.css` — optional extra theme CSS.
- `installer/server.js` + `installer/ui.html` — local-only browser installer.

## In-app features

Everything here lives in `mod.js` and saves to `localStorage` on your machine.

**Look & feel**
- Accent + second color (gradient or solid), 5 built-in fonts plus a **custom font family** field (sanitized), corner rounding, glass blur, dimming, animation speed.
- 15 one-click looks (Midnight, Vapor, Ocean, Ember, Classic, Sakura, Forest, Sunset, Neon, Mono, Candy, **Okabe** colorblind-safe, **Contrast**, **Nord**, **Spotify**) and **Surprise me** random palettes.
- Wallpaper upload (auto-resized to 1920px JPEG), **dynamic wallpaper colors** (Material You style: accent *and* second color sampled from your wallpaper), custom CSS box, and layout report.
- **Starry night** and **Dribbblish layout** toggles, inspired by the StarryNight and Dribbblish themes in spicetify-themes (own CSS).
- **Mini disc** toggle (spinning cover with skip buttons, top right of Spotify). For one that floats over other apps on Windows, run `MiniPlayer.bat`.
- 31 toggles: album art background, **album art colors** (reactive accent + second color sampled from the cover), spinning cover, **glowing artwork** (art pulse), OLED black, compact layout, slim player bar, animations, effects, cursor glow, parallax wallpaper, sparkle trail, song confetti, snowfall, focus mode, privacy blur, bleak mode, hide social buttons, clock, startup screen, auto night theme, pause when minimized, keep screen awake, listening stats, **dynamic wallpaper colors**, **high contrast** (also honoured automatically from the OS `prefers-contrast: more` setting), **performance mode** (skips splash and heavy effects, pauses work while the window is hidden), **private session** (nothing is written to history, stats or minutes).

**Lyrics**
- **Synced lyrics overlay** (`Ctrl+Shift+Y`): lyrics from [LRCLIB](https://lrclib.net), highlighted in time with playback, with a plain-lyrics fallback and instrumental-track detection. If the artist/title search comes up empty it retries by title alone (Spotify's featured-artist lists often don't match LRCLIB).
- **Translation**: translate lyrics line by line into 12 languages (Google Translate, with [MyMemory](https://mymemory.translated.net) as an automatic backup if Google is unreachable; cached per song/language) with a toggle right in the overlay.
- **Copy lyrics** from the overlay (translated lines are included when translation is on).
- **Full-screen mode** with oversized text, plus font size, alignment and sync offset (`±0.5s` buttons in the overlay or a ±5 s slider in settings).
- Results and translations are cached in `localStorage` (20 songs / 12 translations) so replays need no network. Missing/offline/service errors show a clear message instead of failing silently.

**Tools**
- **Command palette** (`Ctrl+K`): search and run every mod toggle, look, and action from the keyboard.
- **Playback controls**: play/pause, previous, next, shuffle and repeat buttons in the Tools tab and command palette (they click Spotify's own player buttons), plus global hotkeys while Spotify is focused: `Ctrl+Shift+Space` (play/pause), `Ctrl+Shift+←` / `Ctrl+Shift+→` (previous/next). Hotkeys are ignored while typing in a text field.
- **Zen mode** (`Ctrl+Shift+F` / `Ctrl+Shift+Z`): full-window now playing with blurred art, big title, controls, and a spinning record while playing.
- **Sleep timer** (15 min – 1.5 h presets or any custom minute count) with live countdown.
- **Preview skipper**: auto-skip every track after N seconds.
- **Auto-skip** and **hidden songs**: block songs or artists by name, hide the current song in one click (auto-skipped from then on, with Undo), or stop playback after the current song.
- **Saved songs**: sort by newest / title / artist, remove one, copy the list, or **export/import** it as plain `Title — Artist` lines, and **recent history** (local only, with copy/clear/undo).
- **Listening stats**: minutes today, plays, artists, days tracked, 7-day bar chart, top songs and top artists.
- **Daily listening goal + streak**: set a daily target (0–480 min, off by default) in Tools. Stats shows a progress bar, minutes to go (or a celebration when you hit it), and a consecutive-day listening streak; a toast marks reaching the goal once per day. Not counted while private session is on.
- **Backup & data**: *Copy settings* exports settings as JSON (wallpaper excluded); **Export everything** makes one full backup — settings plus saved songs, hidden songs, history, listening stats and daily minutes (wallpaper excluded). *Apply pasted backup* accepts either format; a full backup restores everything at once with Undo. **Clear local data** wipes everything the mod stored, also with Undo.
- Undo for settings changes, looks, resets, and data clears; toast notifications with an Undo button.
- **Boss mode** (`Ctrl+Shift+B`) hides the theme instantly; first-run tip, shortcut sheet (`?`), and mod search.

### Keyboard shortcuts

| Keys | Action |
| --- | --- |
| `Ctrl+Shift+M` | Toggle settings panel |
| `Ctrl+K` | Command palette |
| `Ctrl+Shift+F` / `Ctrl+Shift+Z` | Toggle Zen mode |
| `Ctrl+Shift+Y` | Toggle lyrics (full-screen button inside) |
| `Ctrl+Shift+Space` | Play / pause |
| `Ctrl+Shift+←` / `Ctrl+Shift+→` | Previous / next track |
| `Ctrl+Shift+B` | Boss mode (hide/restore theme) |
| `Ctrl+Shift+L` | Cycle to the next look |
| `Ctrl+Shift+S` | Save the current song |
| `Ctrl+Shift+H` | Open the Mods page |
| `?` | Shortcut sheet |
| `Esc` | Close the topmost overlay (leaves full-screen lyrics first) |

### What this mod can't do (and why)

These were on the wish list but are deliberately **not** implemented:

- **Ad-free listening, unlimited skips, on-demand playback for free accounts,
  higher quality tiers, offline downloads.** All of these are decided by
  Spotify's servers and enforced with DRM. No client-side change can grant
  them, and trying would be a licensing/DRM bypass — out of scope.
- **Equalizer, bass boost, balance, playback speed, crossfade, gapless, loudness
  normalisation.** These require intercepting Spotify's protected audio graph
  (Web Audio on DRM audio usually plays silence) or changing native playback
  settings that aren't exposed to injected JS.
- **Queue save/restore, smarter recommendations, search filters, full
  discographies, credits, local files, custom app icons, taskbar/lock-screen/
  notification controls, desktop widgets, Android Auto.** These need Spotify's
  internal/Web API or native OS hooks that a renderer-side script can't reach.
- **Lyrics/translation need internet**, and Spotify's Content-Security-Policy
  in some versions may block the requests from inside the app. When that
  happens the overlay tells you it couldn't reach the service.

## Usage

```
# Patch with your theme + a background image (dim 0.55)
node patch-spotify.js --css custom.css --bg "C:\Users\you\Pictures\bg.jpg" --dim 0.55

# Just the CSS, skip the prefs tweaks
node patch-spotify.js --css custom.css --no-perf

# If auto-detect fails (e.g. Spotify installed to a custom folder):
node patch-spotify.js --path "C:\Path\To\Spotify" --css custom.css

# Undo everything, back to stock:
node patch-spotify.js --restore
```

Flags accept both `--flag value` and `--flag=value`; `--help` lists them all.
Spotify is closed automatically before patching (it locks the file while
running) and you can relaunch it afterwards.

## Safety details

- Stock `xpui.spa` is saved once to `xpui.spa.bak` and refreshed when Spotify
  updates. If a patched bundle has no backup, a stock copy is reconstructed by
  stripping the injected block, so `--restore` still works.
- Patches are written to a sibling temp file and renamed into place; a crash or
  full disk won't leave you with a truncated `xpui.spa`.
- `--restore` and the installer refuse to downgrade an already-stock bundle.
- Settings loaded from `localStorage` are validated (hex accent, clamped
  numbers, safe data-URL wallpapers) so corrupted values can't break the UI or
  inject CSS.

## Surviving Spotify's auto-updates

Spotify periodically replaces the whole `Apps` folder on update, which wipes
your patch. Two options:

**A. Run the watcher in the background:**
```
node watch-and-repatch.js --css custom.css --bg "C:\Users\you\Pictures\bg.jpg"
```
Leave this running (minimized, or as a scheduled task). It never kills a
Spotify you already relaunched; if the bundle is locked it retries on the next
poll. `--interval` sets the poll rate (1–300 seconds, default 5).

**B. Windows Task Scheduler, run at logon:**
1. Task Scheduler → Create Task → Trigger: "At log on"
2. Action: Program `node.exe`, arguments:
   `"C:\path\to\watch-and-repatch.js" --css "C:\path\to\custom.css"`
3. Check "Run whether user is logged on or not" if you want it headless.

## What `--no-perf` skips

Without that flag, the patcher writes three documented user-facing keys into
Spotify's own `prefs` file (the same kind of keys the Settings screen writes):
hardware acceleration on, local cache size unlimited, and list virtualization
mode. Spotify can rename these between versions; if the file isn't where
expected, the patcher logs a warning and continues.

## Honest caveats

- **Microsoft Store installs** of Spotify are sandboxed and code-signed —
  this approach can't touch those. Use the regular installer from
  spotify.com if you're on the Store version and want this to work.
- **This modifies a shipped app's bundle on your own machine for your own
  personal use** (same category as Spicetify, BetterDiscord, etc.) — it's
  not for redistributing patched builds or stripping licensing/DRM.
- Spotify's internal class names change between app versions. `mod.js` uses
  `data-testid` and `:has()` where possible, but if a UI update breaks a
  selector, open Spotify's dev tools (`Ctrl+Shift+I` works once patched) and
  use **Copy layout report** in the settings panel to re-target it.

## Auto-update

Set `"updateRepo": "you/your-repo"` in `package.json` before sharing. To publish, raise `version`,
zip the `spotify-mod` folder as `spotify-mod.zip`, and attach it to a GitHub release tagged `v<version>`.
With `updateRepo` set, the installer always turns on the background watcher, which delivers updates to every file except `custom.css`.
Run the mini player from `%APPDATA%\SpotifyMod` to get its updates. Set `updateRepo` to `""` to turn it off.

## Jam (friends and listen together)

Everyone runs `Install.bat`, then opens **Mods > Friends** (`Ctrl+Shift+J`) and picks a name.
The host clicks **Start a jam**, then **Copy invite link**. Friends paste it and click **Join**.

The server runs on the host's PC inside the background updater, reached through a Cloudflare quick tunnel
(`cloudflared` is downloaded on first use). It stays up until that PC restarts or the updater stops. After a
restart the link changes, so send a new one. Friend lists are kept per host. No audio is shared.

## Updating on open

Open Spotify with the **Bleaktify** shortcut (desktop or Start menu). It installs any new release first, then starts Spotify. Opening Spotify directly skips this check.

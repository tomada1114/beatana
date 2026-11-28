---
name: building-scenes
description: >
  Use when writing or reviewing apps/web/src/main.ts, apps/web/src/scenes/** (Boot,
  Title, WeaponSelect, Battle and its Pick overlay, Interlude, Result, Credits) or the
  view helpers under apps/web/src/view/**: a Phaser 4 API, Scale.FIT, a tween, pointer
  or keyboard input, the beat input buffer, animating state.lastBeat, the Japanese
  strings module, scene transitions and start data, the Copy result fallback,
  document.body.dataset.ready or .scene, the #debug-moves mirror the e2e smoke test
  reads, a Phaser 3 API that no longer type-checks, or a scene that holds rule logic or
  mutates state.
---

# Building Scenes

**Owns:** the Phaser layer of `apps/web` — `apps/web/src/main.ts`, the scenes in
`apps/web/src/scenes/`, input, scaling, and the hooks the boot smoke test reads. **Does
not own:** the rules and the shape of `State` (`writing-game-core`); when a platform
event fires, storage, and the portal's page rules (`integrating-portals`); colour, type,
size, and motion values (`designing-ui`); where the smoke test lives and how it runs
(`.claude/rules/tests.md`).

Screens and the flow between them are in `docs/product/ux-flows.md`; app-wide input,
feedback, and error rules are in `docs/design/ux-guidelines.md`. Read both before
changing a scene. This skill holds the judgment they leave to the code.

## Scenes

- One `Phaser.Game`, created in `apps/web/src/main.ts` only after it has awaited
  `selectPlatform()` and `init()` (10 s timeout, fallback to local), with
  `render.pixelArt: true` so sprites scale with nearest-neighbour sampling. One scene
  per file in `apps/web/src/scenes/`.
- Beatana's scenes are Boot, Title, WeaponSelect, Battle, Interlude, Result and Credits
  — one per screen in `docs/product/ux-flows.md`, except Pick, which Battle draws as an
  overlay: the beat buffer and the run's `State` then have one owner, and a cleared
  buffer cannot leak into a pick. The pause panel is a Battle overlay too. What each
  overlay shows and what a key does in it are pure helpers (`pick-view.ts`,
  `pause-view.ts`, `hints.ts`); Battle routes a key to the open overlay first.
- Boot loads the sprites and the font behind a progress bar (asset rules: **REQUIRED:**
  `adding-assets`) and, on a failed asset, shows a retry prompt. What each other screen
  offers is in the UX flows. A Practice Result has no best line, no "New best!" and no
  Copy result.
- No `Platform` method is called before `init()` resolves.
- Platform events fire from these call sites: Boot's preload start (`loadingStart`),
  Title first becoming interactive (`loadingStop`, once), Battle 1 becoming playable
  (`gameplayStart`; none between battles), Battle as the run ends and giving up
  (`gameplayStop`, never twice in a row; Result → Title sends nothing), and Result on a
  new Daily best (`happytime`). When each one is allowed to fire: **REQUIRED:**
  `integrating-portals`.
- The daily day is taken in UTC once, when Title first opens in the session, and stays
  fixed for the session, even past midnight; the best key uses the same day. The
  Practice seed is picked here, in `apps/web`, with
  `crypto.getRandomValues(new Uint32Array(1))[0]`, and passed to core as an integer.
  Core never reads either. **BACKGROUND:** `writing-game-core`.
- Pass the run to the next scene as plain start data: Title hands WeaponSelect a
  `RunStart` (a Practice seed, or the Daily's day), and WeaponSelect, Battle, Interlude
  and Result hand on a `Run` (`seed`, `day`, the core `State`, the moves played), both
  from `apps/web/src/run/run.ts`. A module-level mutable "current game" outlives the
  scene that owns it and leaks one run into the next. A scene instance is reused, so
  `init()` resets every field.
- Scene fade 150 ms; no transition longer than 300 ms. When a battle ends, Battle waits
  `layout.resultPauseMs` (300 ms) on the final board — a pause, not a transition — and
  then fades into Interlude, or into Result when the run is over.

## Rendering from state

- A scene keeps the `Run`: the current core `State` and the list of moves played. The
  replay record `{ v: RULES_VERSION, seed, config, moves }` is built from those two and
  nothing else (`replayRecord`).
- What a screen shows is a function of `State`. A pure helper under `apps/web/src/view/`
  does the mapping and carries the unit tests, and the scene only draws what it returns:
  `toBattleView` (cells with their announcement, units, HUD, slots, the Parry
  highlight), `toBeatView` (what one beat moved and hit), `weaponCards`,
  `toInterludeView`, `toResultView`, with the positions in `battle-layout.ts`. A new
  screen or overlay adds its own helper there.
- A scene never decides a rule. Neighbour logic, the solved check, and the score come
  from core (`applyMove`, `isOver`, `score`). A second copy of a rule in a scene drifts
  from the one a replay checks.
- On input: check `canApply(state, move)`, then `state = applyMove(state, move)`, push
  the move (`play` in `run.ts` does the three), redraw, and animate what
  `state.lastBeat` lists — hits, damage numbers, "+n", sub-weapon fire — through
  `toBeatView`. The guard comes first because an invalid input does nothing visible;
  catching `ERR_INVALID_MOVE` as control flow hides real bugs. The one-input buffer
  (`createBeatBuffer`) and its clearing rules are in `docs/design/ux-guidelines.md` §
  Input; a held input is checked again when it is played, not when it is stored.
- A beat that brings the player to 0 health can still list later hits on the player.
  `toBeatView` leaves those out, so a fallen player is hit once; a hit the afterguard
  took down to 0 damage stays in.
- Never mutate `State`, even "just for the animation". Tween display objects, not state.
- Health, score, gauge and counters update in the same frame as the move.
- Characters are sprites drawn at an integer `layout.spriteScale`; chrome is flat fills
  and outlines; what no asset covers is a placeholder drawn in code. Every colour, size,
  and duration comes from `apps/web/src/theme/tokens.ts`. **REQUIRED:** `designing-ui`
  for any value.
- Player-facing text is Japanese and lives in one strings module,
  `apps/web/src/strings/ja.ts`, keyed by an English id; scenes and view helpers never
  write a string literal the player reads, the share text's item names included. No i18n
  library: one language ships, and a second is a second module with the same keys.
- Leaving and returning to the tab resumes the same board. Nothing resets, and no
  platform event fires, on a visibility change.

## Input

- Every action works by pointer (mouse and touch) and by keyboard. Pointer and keyboard
  feed the same path to one core move, so the two can never disagree about a move.
- Keys and focus order per screen are in `docs/product/ux-flows.md` (Battle: arrows, Z
  strike, X charge, C parry, Space wait, Esc pause). `battleInput` maps them by
  `event.code`, so an input method or Caps Lock cannot change the map, and ignores an
  auto-repeat. Boot's retry accepts a tap, Enter or Space.
- A scene's key listener goes through `onKeyDown` in `apps/web/src/scenes/ui.ts`, never
  `input.keyboard.on("keydown")`: Phaser replays every key event queued earlier in the
  same frame each time another key arrives, so a bare listener moves focus or plays a
  beat twice on a fast Down + Enter.
- Tap targets are at least `layout.tapMin` (88×88) design pixels. No drag, long-press,
  double-tap, or hover-only affordance; a game that adds one adds a keyboard path in the
  same change.
- Focus is visible whenever the keyboard is in use: a `layout.focusRing` ring in
  `accent`, drawn `layout.focusOffset` outside the control, never against its edge.
  **BACKGROUND:** `designing-ui`.
- Invalid input — outside the board, after the board ended — does nothing visible. No
  error sound, no shake.

## Scale

- `Phaser.Scale.FIT`, `autoCenter: CENTER_BOTH`, design size 720×1280 portrait, page and
  canvas background `bg`. In landscape the canvas centres with `bg` side bars.
- Lay everything out in design pixels. Reading the window size to place an object breaks
  the moment the portal resizes its iframe.
- The page-level rules — `user-select: none` on `body`, `touch-action: none` on the
  canvas, safe areas — come from the portal's requirements. **REQUIRED:**
  `integrating-portals`.

## Test hooks

- `document.body.dataset.ready = "true"` is set when Title accepts input — not when Boot
  ends, and not before the first frame Title can be clicked.
- `document.body.dataset.scene = "battle"` is set in Battle's `create()` right after its
  key listener is registered, and deleted when the run ends or the scene shuts down.
  Title, WeaponSelect, Interlude and Result name themselves the same way (`"title"`,
  `"weapon-select"`, `"interlude"`, `"result"`, through `markScene`), so a browser test
  waits for a screen's own listener before it sends a key.
- `#debug-moves` holds the run's beat count as text: its battle moves, not the weapon
  move, a take or a continue. It is present in every build, `aria-hidden="true"` and
  visually hidden. Update it in the same place the on-canvas state is redrawn, so the
  two cannot drift.
- The boot smoke test (`tests/e2e/`, Playwright on Chromium against `vite preview` of
  the local build in `apps/web/dist`, port `E2E_PORT` (default 4173),
  `strictPort: true`) waits for `body[data-ready="true"]` within 10 s, fails on any
  `console.error` or page error, then starts Practice, presses Enter on WeaponSelect,
  waits for `body[data-scene="battle"]`, presses Space (wait) once, and expects
  `#debug-moves` to go from 0 to 1. Keep the path working when Title, WeaponSelect or
  Battle changes, or change the test in the same PR. An expected, handled failure logs
  `console.warn`, never `console.error`.
- `apps/web/src/main.ts` and `apps/web/src/scenes/**` have no unit coverage floor; the
  smoke test covers them. (`apps/web/src/platform/dom-loader.ts` is the third exclusion;
  `integrating-portals` owns it.) Logic worth testing moves into a pure helper outside
  `apps/web/src/scenes/`, where the `apps/web` floor applies. Enforced by:
  `vitest.config.ts` `coverage.thresholds`.
- Copy result uses the Clipboard API. When that fails, show the text in a DOM text box
  the player can select; that element sets `user-select: text` itself, since `body`
  disables selection.

## Phaser 4 APIs

- The game depends on `phaser@^4`: 4.0.0 was released 2026-04-10 and 4.2.1 on 2026-07-09
  (https://registry.npmjs.org/phaser, checked 2026-11-05). Adding or bumping it follows
  the release-age policy in `.claude/rules/dependencies.md`.
- Phaser 4 is a new major version, and habits — an agent's included — lean on Phaser 3
  APIs. Before using a Phaser API, look it up in the current documentation: a
  documentation lookup tool such as context7 where available, else
  https://docs.phaser.io/.
- A type error on a Phaser call is the usual first sign of a Phaser 3 habit. Look the
  API up; do not cast the error away.
- Keep Phaser out of `packages/core`. Core stays engine-free so the renderer can be
  replaced without touching a rule.

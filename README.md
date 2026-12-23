# Holiday Jeopardy! — Family Christmas Night Edition

A prime-time TV broadcast-grade, zero-backend **Holiday Jeopardy!** party game built with **React 19 + Vite 6 + TypeScript 5.8**, crafted for living-room Christmas gatherings (ages 8–80) with photorealistic 16:9 studio visuals, clutter-free dual-screen TV casting, pure Web Audio studio synthesis, and **234 hand-crafted, 10ft-TV-legible clues** across **4 full game packs**.

- **Play Live (GitHub Pages):** https://anoojanv.github.io/holiday-jeopardy-party/
- **TV Broadcast Stage View:** https://anoojanv.github.io/holiday-jeopardy-party/?view=tv
- **Host Control Console:** https://anoojanv.github.io/holiday-jeopardy-party/?view=host
- **GitHub Repository:** https://github.com/anoojanv/holiday-jeopardy-party

---

## Highlights & Living-Room Features

- **4 Complete Game Packs (234 Unique Clues Total)**:
  1. **Family Xmas Night — Custom Edition** (`✨ Family Picks`, Default 5×5 Board) — **90's/2000's Music**, **Gen Z**, **Tamil Movies & Music**, **History & Geography**, and **Makeup and Fashion** across Jeopardy & Double Jeopardy + Final Jeopardy (*Global Cinema & Music*).
  2. **Christmas Classics & Holiday Magic** (`🎄 Signature Holiday`, 6×5 Board) — Classic Holiday Movies, Festive Feasts & Treats, Christmas Songs & Carols, Santa & The North Pole, Winter Wonderland, Toys & Stocking Stuffers + Double Jeopardy & Final Jeopardy (*Heartwarming Holiday History*).
  3. **Family Pop Culture & Living Room Legends** (`🎬 All-Season Party`, 6×5 Board) — Blockbuster Cinema, Chart-Topping Music, Comfort Food & Kitchens, Sports & Games, Amazing Animals, Travel & Landmarks + 90s/2000s/2010s Nostalgia, Science & Space, TV Binge Classics, World Capitals & Flags, Everyday Inventions, Myth & Legend.
  4. **All-Ages Party Blitz (Kids to Grandparents)** (`🎉 Kids to Grandparents`, 6×5 Board) — Emoji Holiday Movies, Finish the Holiday Lyric, True or Humbug?, Sweet Tooth & Baking, Family Road Trip, Disney & Pixar Magic + Guess the Classic Toy, Winter Weather & Science, Famous Duos, Board Game Night, Cozy Drinks & Snacks, Funny Holiday Facts.
- **2, 3, or 4 Configurable Teams**: Edit team names inline, adjust colors/scores, assign board control, and track live podium awards (Most Clues Won, Biggest Single Play).
- **Family Party Rules (Recommended Default) & Classic Toggle**:
  - **Family No-Penalty Mode** (`noPenaltyMode: true` by default): Regular wrong answers deduct `$0` (preventing stuck-negative teams and runaway blowouts) while Daily Doubles still wager stakes, rebounds stay open for other teams, and any team at `<= $0` receives a **$500 Holiday Spirit Bonus** stake so nobody is locked out of Final Jeopardy.
  - Toggle off anytime from the Host Console for strict classic Jeopardy penalties.
- **Pure Web Audio Studio Sound Engine (Zero External MP3s)**: 14 synthesized studio cues (`board-fill`, `clue-open`, `daily-double` lasers, `correct`, `wrong`, `times-up`, `applause`, `fanfare`, `drumroll`, `round-transition`, `wager-lock`, `click`) plus two lookahead-scheduled loopable music beds (`final-think` 30s Think! theme and `holiday-lounge`), with DynamicsCompressor, stereo room reverb, and automatic music ducking on SFX.
- **Panic-Proof Dual-Screen Sync**: Instant `BroadcastChannel` sync + `localStorage` fallback + peer heartbeats + TV audio unlock telemetry + Screen Wake Lock + 30-step Undo (preserving custom packs) + corrupted-storage recovery.
- **Custom Family Packs**: Clone & customize a built-in pack or build your own Family Christmas trivia pack directly in the Host Console (persisted locally in `localStorage`).

---

## Dual-Screen TV Casting Guide

Run two browser windows on the same device (one extended to your TV via HDMI, AirPlay, or Chromecast Desktop/Tab):

| Window | URL | Role |
|---|---|---|
| **TV Broadcast Stage** | `./?view=tv` | Pure 16:9 TV studio display (zero host clutter, Daily Double tiles stay hidden, Final Jeopardy wagers stay secret until reveal). Click once on the TV tab to unlock Web Audio if prompted. |
| **Host Director Console** | `./?view=host` | Laptop/tablet control deck showing answer keys, `funFact` host notes, `💎 DD` badges on Daily Doubles, live TV connection & audio unlock telemetry, soundboard, and 1-click judging. |
| **Solo / All-in-One Mode** | `./` | Single-screen play with slide-out Host Answer Drawer (`H`). Automatically switches to Pure TV Mode the moment a `?view=host` tab connects! |

**Audio Routing Tip:** Use the **Audio Target** switch in the Host Console top bar (`📺 TV Cast` vs `💻 Host Laptop`) so sound effects and music play on exactly one device with zero echo.

---

## Host Keyboard Shortcuts

Shortcuts automatically pause while typing inside any text or number input.

| Key | Action |
|---|---|
| `1` – `4` | Judge Team 1–4 **Correct** (active clue) |
| `Shift + 1` – `4` | Judge Team 1–4 **Wrong** (active clue; leaves rebound open) |
| `Space` | Advance Daily Double splash → Reveal Answer → Close Clue / Advance Final Jeopardy stage |
| `T` | Start / Stop Clue Timer or 30s Final Jeopardy Think! Timer |
| `Esc` | Close active modal or return from Clue to Board |
| `I` | Toggle Festive Cocoa Intermission screen |
| `C` | Play Studio Applause |
| `M` | Stop active music bed (or toggle Mute if no music is playing) |
| `Z` | Undo last game action (30-step history, preserves custom packs) |
| `F` | Toggle Fullscreen (works in both Host and TV views) |
| `H` | Toggle Solo Host Answer Drawer (All-in-One mode) |
| `?` | Open Keyboard Shortcuts Reference Modal |

---

## Local Development & Pre-Flight Quality Gate

Requires **Node.js 22+**:

```bash
npm install
npm run dev        # Start local Vite dev server
npm run gate       # Run full 5-gate Party Readiness CI check
npm run build      # TypeScript compile (tsc -b) + Vite production build
npm run preview    # Preview production bundle locally
```

### Continuous Party Readiness Gate (`npm run gate`)

`scripts/party-readiness-gate.mjs` runs automatically in GitHub Actions before every deploy and checks 5 deterministic gates in ~2 seconds:
1. **TypeScript Strict Compilation** (`tsc -b`)
2. **Vite Production Bundle & GitHub Pages Asset Hygiene** (`base: './'`, relative `./assets/` URLs, zero `.mp3` dependencies)
3. **Content Integrity & 10ft TV Legibility** (all 183 clues verified: <= 155 chars, zero duplicates, exact `$200–$1000` / `$400–$2000` ladders, Jeopardy `?` phrasing, valid Daily Double placement never on row 0)
4. **Broadcast & Living-Room Resilience** (Wake Lock, editable-input shortcut guard, Web Audio synthesis, dual-screen sync primitives, responsive host & zero-overflow TV CSS)
5. **Live Pure-Engine Fault-Injection Suite** (58 assertions executing real `src/hooks/useGameSync.ts` exports against corrupted `localStorage`, `NaN`/`Infinity` scores, resurrected reload timers, Daily Double wager bounds, Family No-Penalty mode, and Final Jeopardy `$500` Holiday Spirit floor)

---

## Deploying to GitHub Pages

The repository includes `.github/workflows/deploy-pages.yml` configured with Vite `base: './'` and `public/.nojekyll`:
1. Push to the `main` branch on GitHub.
2. In your repository **Settings → Pages**, set Source to **GitHub Actions**.
3. Every push automatically runs `npm ci`, `npm run gate`, `npm run build`, and publishes `./dist` to GitHub Pages.

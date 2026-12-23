#!/usr/bin/env node
/**
 * Holiday Jeopardy! — Continuous Party Readiness Gate
 *
 * Deterministic pre-flight CI & local quality gate verifying:
 *   Gate 1: TypeScript compilation (`tsc -b`)
 *   Gate 2: Vite production bundle (`vite build`) & relative GitHub Pages asset paths
 *   Gate 3: Game pack integrity & 10ft TV-legibility across all 183+ clues
 *   Gate 4: Static living-room & dual-screen operational resilience checks
 *   Gate 5: Live pure-engine unit & fault-injection suite against real `useGameSync.ts` exports
 *
 * Usage:
 *   npm run gate
 *   node scripts/party-readiness-gate.mjs [--skip-build]
 */

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import * as esbuild from 'esbuild';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const SKIP_BUILD = process.argv.includes('--skip-build');

const MAX_CLUE_CHARS = 155;
const MAX_FJ_CLUE_CHARS = 175;
const MAX_CATEGORY_TITLE_CHARS = 42;
const JEOPARDY_VALUES = [200, 400, 600, 800, 1000];
const DOUBLE_VALUES = [400, 800, 1200, 1600, 2000];

const gateResults = [];
let totalChecks = 0;
let failedChecks = 0;

function recordGate(name, failures, meta = {}) {
  const passed = failures.length === 0;
  totalChecks += 1;
  if (!passed) failedChecks += 1;
  gateResults.push({ name, passed, failures, meta });
  const icon = passed ? 'PASS' : 'FAIL';
  console.log(`\n[${icon}] ${name}`);
  if (Object.keys(meta).length > 0) {
    console.log(
      '       ' +
        Object.entries(meta)
          .map(([k, v]) => `${k}=${v}`)
          .join(' | ')
    );
  }
  if (!passed) {
    for (const f of failures.slice(0, 25)) {
      console.error(`       - ${f}`);
    }
    if (failures.length > 25) {
      console.error(`       ... and ${failures.length - 25} more failure(s)`);
    }
  }
}

function assertEq(failures, label, actual, expected) {
  if (!Object.is(actual, expected)) {
    failures.push(`${label}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  }
}

function assertTrue(failures, label, condition) {
  if (!condition) {
    failures.push(`${label}: assertion failed`);
  }
}

async function importTsModule(relPath) {
  const entry = path.join(ROOT, relPath);
  const cacheDir = path.join(ROOT, 'node_modules', '.cache');
  fs.mkdirSync(cacheDir, { recursive: true });
  const tmpFile = path.join(
    cacheDir,
    `hj-gate-${path.basename(relPath, '.ts')}-${process.pid}-${Date.now()}.mjs`
  );
  try {
    await esbuild.build({
      entryPoints: [entry],
      outfile: tmpFile,
      bundle: true,
      format: 'esm',
      platform: 'node',
      packages: 'external',
      logLevel: 'silent',
    });
    const mod = await import(pathToFileURL(tmpFile).href);
    return mod;
  } finally {
    try {
      fs.unlinkSync(tmpFile);
    } catch {
      // ignore temp cleanup failure
    }
  }
}

async function main() {
  const startMs = performance.now();
  console.log('===================================================================');
  console.log('  HOLIDAY JEOPARDY! — PARTY READINESS GATE');
  console.log('===================================================================');

  // -------------------------------------------------------------------------
  // GATE 1: TypeScript Compilation (tsc -b)
  // -------------------------------------------------------------------------
  if (!SKIP_BUILD) {
    const failures = [];
    const t0 = performance.now();
    try {
      execFileSync(path.join(ROOT, 'node_modules/.bin/tsc'), ['-b'], {
        cwd: ROOT,
        encoding: 'utf8',
        stdio: 'pipe',
      });
    } catch (err) {
      const out = `${err.stdout || ''}\n${err.stderr || ''}`.trim();
      failures.push(...out.split('\n').filter(Boolean));
    }
    recordGate('Gate 1: TypeScript Strict Compilation (tsc -b)', failures, {
      ms: Math.round(performance.now() - t0),
    });
  }

  // -------------------------------------------------------------------------
  // GATE 2: Vite Production Bundle & GitHub Pages Asset Hygiene
  // -------------------------------------------------------------------------
  if (!SKIP_BUILD) {
    const failures = [];
    const t0 = performance.now();
    try {
      execFileSync(path.join(ROOT, 'node_modules/.bin/vite'), ['build'], {
        cwd: ROOT,
        encoding: 'utf8',
        stdio: 'pipe',
      });
    } catch (err) {
      const out = `${err.stdout || ''}\n${err.stderr || ''}`.trim();
      failures.push(...out.split('\n').filter(Boolean));
    }

    const distHtmlPath = path.join(ROOT, 'dist/index.html');
    if (!fs.existsSync(distHtmlPath)) {
      failures.push('dist/index.html not generated');
    } else {
      const html = fs.readFileSync(distHtmlPath, 'utf8');
      if (!html.includes('./assets/')) {
        failures.push('dist/index.html does not use relative ./assets/ paths (breaks GitHub Pages subpath)');
      }
      if (/src="\/assets\//.test(html) || /href="\/assets\//.test(html)) {
        failures.push('dist/index.html contains root-absolute /assets/ URL');
      }
    }

    const distAssetsDir = path.join(ROOT, 'dist/assets');
    let bundleCount = 0;
    if (fs.existsSync(distAssetsDir)) {
      const files = fs.readdirSync(distAssetsDir);
      bundleCount = files.length;
      const mp3s = files.filter((f) => f.endsWith('.mp3'));
      if (mp3s.length > 0) {
        failures.push(`Unexpected external MP3 assets in dist/assets: ${mp3s.join(', ')}`);
      }
    } else {
      failures.push('dist/assets directory missing');
    }

    recordGate('Gate 2: Vite Production Bundle & Relative Asset Paths', failures, {
      ms: Math.round(performance.now() - t0),
      assets: bundleCount,
    });
  }

  // -------------------------------------------------------------------------
  // GATE 3: Game Packs Integrity & 10ft TV-Legibility Audit
  // -------------------------------------------------------------------------
  const contentFailures = [];
  let packs = [];
  let totalClues = 0;
  let maxClueLen = 0;
  let maxFjLen = 0;
  let totalDailyDoubles = 0;

  try {
    const mod = await importTsModule('src/data/gamePacks.ts');
    packs = mod.GAME_PACKS;
  } catch (err) {
    contentFailures.push(`Failed to load src/data/gamePacks.ts: ${err.message}`);
  }

  if (!Array.isArray(packs) || packs.length < 3) {
    contentFailures.push(`Expected at least 3 built-in packs, found ${Array.isArray(packs) ? packs.length : 0}`);
  } else {
    const seenPackIds = new Set();
    const seenClueIds = new Set();
    const seenClues = new Map();
    const seenAnswers = new Map();

    for (const pack of packs) {
      if (!pack.id || !pack.title || !pack.subtitle) {
        contentFailures.push(`Pack missing required metadata: ${JSON.stringify(pack?.id)}`);
      }
      if (seenPackIds.has(pack.id)) {
        contentFailures.push(`Duplicate pack id: ${pack.id}`);
      }
      seenPackIds.add(pack.id);

      const rounds = [
        ['jeopardy', pack.jeopardyRound, JEOPARDY_VALUES, 1],
        ['double-jeopardy', pack.doubleJeopardyRound, DOUBLE_VALUES, 2],
      ];

      for (const [roundName, board, expectedValues, expectedDDs] of rounds) {
        if (
          !board ||
          !Array.isArray(board.categories) ||
          board.categories.length < 5 ||
          board.categories.length > 6
        ) {
          contentFailures.push(`${pack.id}:${roundName} must have 5 or 6 categories`);
          continue;
        }
        let ddCount = 0;
        const ddCategories = new Set();

        board.categories.forEach((cat, cIdx) => {
          const title = (cat.title || '').trim();
          if (!title) {
            contentFailures.push(`${pack.id}:${roundName}:cat[${cIdx}] empty title`);
          } else if (title.length > MAX_CATEGORY_TITLE_CHARS) {
            contentFailures.push(
              `${pack.id}:${roundName}:cat[${cIdx}] title too long for TV header (${title.length} > ${MAX_CATEGORY_TITLE_CHARS}): "${title}"`
            );
          }

          if (!Array.isArray(cat.clues) || cat.clues.length !== 5) {
            contentFailures.push(`${pack.id}:${roundName}:cat[${cIdx}] must have exactly 5 clues`);
            return;
          }

          cat.clues.forEach((item, rIdx) => {
            totalClues += 1;
            const loc = `${pack.id}/${roundName}/c${cIdx}/r${rIdx} (${item.id})`;

            if (!item.id || seenClueIds.has(item.id)) {
              contentFailures.push(`${loc}: missing or duplicate clue id`);
            }
            seenClueIds.add(item.id);

            if (item.value !== expectedValues[rIdx]) {
              contentFailures.push(`${loc}: expected value $${expectedValues[rIdx]}, got $${item.value}`);
            }

            const clueText = (item.clue || '').trim();
            const ansText = (item.answer || '').trim();
            const factText = (item.funFact || '').trim();

            if (!clueText) contentFailures.push(`${loc}: empty clue text`);
            if (clueText.length > maxClueLen) maxClueLen = clueText.length;
            if (clueText.length > MAX_CLUE_CHARS) {
              contentFailures.push(
                `${loc}: clue exceeds 10ft TV legibility cap (${clueText.length} > ${MAX_CLUE_CHARS} chars)`
              );
            }

            if (!ansText) {
              contentFailures.push(`${loc}: empty answer`);
            } else if (!ansText.endsWith('?')) {
              contentFailures.push(`${loc}: answer not in Jeopardy question format ("${ansText}")`);
            }

            if (!factText) {
              contentFailures.push(`${loc}: missing host funFact`);
            }

            const normClue = clueText.toLowerCase().replace(/\s+/g, ' ');
            if (seenClues.has(normClue)) {
              contentFailures.push(`${loc}: duplicate clue text (matches ${seenClues.get(normClue)})`);
            } else {
              seenClues.set(normClue, loc);
            }

            const normAns = ansText.toLowerCase().replace(/\s+/g, ' ');
            if (seenAnswers.has(normAns)) {
              contentFailures.push(`${loc}: duplicate answer "${ansText}" (matches ${seenAnswers.get(normAns)})`);
            } else {
              seenAnswers.set(normAns, loc);
            }

            if (item.isDailyDouble) {
              ddCount += 1;
              totalDailyDoubles += 1;
              if (rIdx === 0) {
                contentFailures.push(`${loc}: Daily Double placed on top row ($${item.value}); must be row 1-4`);
              }
              if (ddCategories.has(cIdx)) {
                contentFailures.push(`${pack.id}:${roundName}: multiple Daily Doubles in category ${cIdx}`);
              }
              ddCategories.add(cIdx);
            }
          });
        });

        if (ddCount !== expectedDDs) {
          contentFailures.push(`${pack.id}:${roundName}: expected ${expectedDDs} Daily Double(s), found ${ddCount}`);
        }
      }

      // Final Jeopardy
      const fj = pack.finalJeopardy;
      totalClues += 1;
      if (!fj || !(fj.category || '').trim() || !(fj.clue || '').trim() || !(fj.answer || '').trim()) {
        contentFailures.push(`${pack.id}: Final Jeopardy missing category, clue, or answer`);
      } else {
        const fjLen = fj.clue.trim().length;
        if (fjLen > maxFjLen) maxFjLen = fjLen;
        if (fjLen > MAX_FJ_CLUE_CHARS) {
          contentFailures.push(`${pack.id}: Final Jeopardy clue too long (${fjLen} > ${MAX_FJ_CLUE_CHARS} chars)`);
        }
        if (!fj.answer.trim().endsWith('?')) {
          contentFailures.push(`${pack.id}: Final Jeopardy answer missing '?' phrasing`);
        }
        const normFjClue = fj.clue.trim().toLowerCase().replace(/\s+/g, ' ');
        if (seenClues.has(normFjClue)) {
          contentFailures.push(`${pack.id}/final: duplicate clue text`);
        } else {
          seenClues.set(normFjClue, `${pack.id}/final`);
        }
      }
    }

    const expectedTotalClues = packs.reduce(
      (sum, p) =>
        sum +
        ((p.jeopardyRound?.categories?.length ?? 0) +
          (p.doubleJeopardyRound?.categories?.length ?? 0)) *
          5 +
        1,
      0
    );
    if (totalClues !== expectedTotalClues) {
      contentFailures.push(`Expected ${expectedTotalClues} total clues, got ${totalClues}`);
    }
  }

  recordGate('Gate 3: Content Integrity, Uniqueness & 10ft TV Legibility', contentFailures, {
    packs: packs.length,
    clues: totalClues,
    maxClueChars: `${maxClueLen}/${MAX_CLUE_CHARS}`,
    maxFjChars: `${maxFjLen}/${MAX_FJ_CLUE_CHARS}`,
    dailyDoubles: totalDailyDoubles,
  });

  // -------------------------------------------------------------------------
  // GATE 4: Living-Room & Broadcast Resilience (Static Audit)
  // -------------------------------------------------------------------------
  const staticFailures = [];
  const readFileSafe = (rel) => {
    const full = path.join(ROOT, rel);
    return fs.existsSync(full) ? fs.readFileSync(full, 'utf8') : null;
  };

  const viteCfg = readFileSafe('vite.config.ts');
  if (!viteCfg || !/base:\s*['"]\.\/['"]/.test(viteCfg)) {
    staticFailures.push("vite.config.ts must configure base: './' for GitHub Pages");
  }

  const wakeLock = readFileSafe('src/hooks/useWakeLock.ts');
  if (!wakeLock || !wakeLock.includes('wakeLock')) {
    staticFailures.push('src/hooks/useWakeLock.ts missing Screen Wake Lock implementation');
  }

  const kbHook = readFileSafe('src/hooks/useKeyboardShortcuts.ts');
  if (!kbHook || !kbHook.includes('isContentEditable') || !kbHook.includes('textarea')) {
    staticFailures.push('src/hooks/useKeyboardShortcuts.ts missing editable-input focus guard');
  }

  const soundSrc = readFileSafe('src/utils/soundEngine.ts');
  if (!soundSrc || !soundSrc.includes('AudioContext')) {
    staticFailures.push('src/utils/soundEngine.ts must synthesize audio via Web Audio API');
  } else if (/\.mp3['"]/.test(soundSrc)) {
    staticFailures.push('src/utils/soundEngine.ts references external .mp3 assets');
  }

  const syncSrc = readFileSafe('src/hooks/useGameSync.ts');
  if (!syncSrc) {
    staticFailures.push('src/hooks/useGameSync.ts missing');
  } else {
    for (const token of ['BroadcastChannel', 'localStorage', 'PEER_HEARTBEAT', 'tvAudioUnlocked', 'customPacks']) {
      if (!syncSrc.includes(token)) {
        staticFailures.push(`src/hooks/useGameSync.ts missing required resilience primitive: ${token}`);
      }
    }
  }

  const stageCss = readFileSafe('src/styles/stage.css');
  if (!stageCss || !stageCss.includes('overflow: hidden')) {
    staticFailures.push('src/styles/stage.css missing or lacks TV overflow: hidden framing');
  }

  const hostCss = readFileSafe('src/styles/host.css');
  if (!hostCss || !hostCss.includes('@media')) {
    staticFailures.push('src/styles/host.css missing or lacks responsive breakpoints');
  }

  recordGate('Gate 4: Broadcast Sync, Audio, Wake Lock & Layout Guardrails', staticFailures, {
    checkedFiles: 7,
  });

  // -------------------------------------------------------------------------
  // GATE 5: Live Pure-Engine Runtime & Fault-Injection Suite
  // -------------------------------------------------------------------------
  const engineFailures = [];
  let assertionsRun = 0;
  const checkEq = (label, a, b) => {
    assertionsRun += 1;
    assertEq(engineFailures, label, a, b);
  };
  const checkTrue = (label, cond) => {
    assertionsRun += 1;
    assertTrue(engineFailures, label, cond);
  };

  try {
    const engine = await importTsModule('src/hooks/useGameSync.ts');
    const {
      sanitizeGameState,
      computeClueScoreDelta,
      computeMaxDailyDoubleWager,
      computeFinalJeopardyMaxWager,
      computeFinalJeopardyResult,
      advanceUsedClue,
      clueKey,
      HOLIDAY_SPIRIT_FJ_FLOOR,
    } = engine;

    // 5a. Corrupted localStorage & reload recovery
    const fromNull = sanitizeGameState(null, packs);
    checkEq('null payload recovers to title screen', fromNull.screen, 'title');
    checkEq('null payload recovers to 3 teams', fromNull.teamCount, 3);
    checkEq('null payload has 3 team objects', fromNull.teams.length, 3);

    const fromString = sanitizeGameState('corrupted-json-string', packs);
    checkEq('string payload recovers to valid packId', fromString.packId, packs[0]?.id);

    const corrupted = {
      screen: 'hacked-screen',
      packId: 'non-existent-pack',
      round: 'triple-jeopardy',
      teamCount: 9,
      controlTeamId: 4,
      teams: [
        { id: 1, name: '   ', score: Number.NaN, color: 'javascript:alert(1)', cluesWon: -5, biggestWin: Infinity },
        { id: 2, name: 'Team Two', score: Number.POSITIVE_INFINITY, color: '#00ff00', cluesWon: 3, biggestWin: 800 },
        { id: 3, name: 'LongName'.repeat(10), score: -1234.6, color: '#38bdf8', cluesWon: 2, biggestWin: 400 },
      ],
      usedClueKeys: ['jeopardy:0:0', 'jeopardy:0:0', 'jeopardy:9:9', 'bad-key', 'double-jeopardy:5:4'],
      activeClue: {
        categoryIndex: 1,
        clueIndex: 2,
        clue: { id: 'c1', value: 600, clue: 'Test', answer: 'What is Test?' },
        categoryTitle: 'CAT',
        isDailyDouble: false,
        ddPhase: 'clue',
        ddTeamId: 9,
        ddWager: Number.NaN,
        answerRevealed: false,
        attemptedTeamIds: [1, 1, 9],
        resolvedByTeamId: 9,
        timerActive: true,
        timerSecondsLeft: 999,
        timerDuration: 8,
      },
      finalJeopardy: {
        phase: 'clue',
        wagers: { 1: -500, 2: Number.NaN, 3: 500 },
        wagerLocked: { 1: true },
        responses: { 1: 'A'.repeat(300) },
        judged: { 1: 'invalid', 2: 'correct' },
        revealedTeams: [1, 1, 9],
        activeRevealTeamId: 9,
        timerActive: true,
        timerSecondsLeft: -5,
        timerDuration: 30,
      },
      musicVolume: 99,
      sfxVolume: -4,
    };

    const fakeCustomPack = packs[0] ? { ...packs[0], id: 'custom-family-pack', isCustom: true } : null;
    const sanitized = sanitizeGameState(corrupted, packs, {
      fallbackCustomPacks: fakeCustomPack ? [fakeCustomPack] : [],
    });

    checkEq('invalid screen falls back to title', sanitized.screen, 'title');
    checkEq('unknown packId falls back to pack[0]', sanitized.packId, packs[0]?.id);
    checkEq('invalid round falls back to jeopardy', sanitized.round, 'jeopardy');
    checkEq('out-of-bounds teamCount falls back to 3', sanitized.teamCount, 3);
    checkEq('out-of-bounds controlTeamId falls back to 1', sanitized.controlTeamId, 1);
    checkEq('NaN score sanitized to 0', sanitized.teams[0].score, 0);
    checkEq('Infinity score sanitized to 0', sanitized.teams[1].score, 0);
    checkEq('negative finite score rounded cleanly', sanitized.teams[2].score, -1235);
    checkTrue('invalid hex color replaced by default', /^#[0-9a-fA-F]{3,8}$/.test(sanitized.teams[0].color));
    checkTrue('long team name capped <= 24 chars', sanitized.teams[2].name.length <= 24);
    checkEq('usedClueKeys deduplicated and filtered', sanitized.usedClueKeys.length, 2);
    checkEq('reloaded activeClue timerActive forced false', sanitized.activeClue?.timerActive, false);
    checkEq('reloaded activeClue timerSecondsLeft clamped', sanitized.activeClue?.timerSecondsLeft, 8);
    checkEq('activeClue invalid attemptedTeamIds stripped', sanitized.activeClue?.attemptedTeamIds.length, 1);
    checkEq('reloaded finalJeopardy timerActive forced false', sanitized.finalJeopardy.timerActive, false);
    checkEq('reloaded finalJeopardy negative timer clamped to 0', sanitized.finalJeopardy.timerSecondsLeft, 0);
    checkEq('finalJeopardy negative wager clamped to 0', sanitized.finalJeopardy.wagers[1], 0);
    checkEq('finalJeopardy NaN wager clamped to 0', sanitized.finalJeopardy.wagers[2], 0);
    checkEq('finalJeopardy response truncated <= 140 chars', sanitized.finalJeopardy.responses[1].length, 140);
    checkEq('musicVolume clamped to 1', sanitized.musicVolume, 1);
    checkEq('sfxVolume clamped to 0', sanitized.sfxVolume, 0);
    if (fakeCustomPack) {
      checkEq('fallbackCustomPacks preserved on reload', sanitized.customPacks.length, 1);
    }

    // Also test 2-team controlTeamId clamping
    const twoTeam = sanitizeGameState({ teamCount: 2, controlTeamId: 3, teams: [] }, packs);
    checkEq('2-team mode clamps controlTeamId 3 -> 1', twoTeam.controlTeamId, 1);
    checkEq('2-team mode produces 2 teams', twoTeam.teams.length, 2);

    // 5b. Scoring conservation & Family No-Penalty mode
    checkEq('Classic correct +$600', computeClueScoreDelta(600, false, 0, true, false), 600);
    checkEq('Classic wrong -$600', computeClueScoreDelta(600, false, 0, false, false), -600);
    checkEq('Family No-Penalty regular wrong $0', computeClueScoreDelta(600, false, 0, false, true), 0);
    checkEq('Family No-Penalty regular correct +$600', computeClueScoreDelta(600, false, 0, true, true), 600);
    checkEq('Family No-Penalty DD wrong still deducts -$1200', computeClueScoreDelta(600, true, 1200, false, true), -1200);
    checkEq('Classic DD correct +$1200', computeClueScoreDelta(600, true, 1200, true, false), 1200);
    checkEq('NaN clue value safe 0 delta', computeClueScoreDelta(Number.NaN, false, 0, true, false), 0);

    // 5c. Daily Double wager bounds
    checkEq('Jeopardy DD max for -$400 team = $1000', computeMaxDailyDoubleWager(-400, 'jeopardy'), 1000);
    checkEq('Jeopardy DD max for $600 team = $1000', computeMaxDailyDoubleWager(600, 'jeopardy'), 1000);
    checkEq('Jeopardy DD max for $4200 team = $4200', computeMaxDailyDoubleWager(4200, 'jeopardy'), 4200);
    checkEq('Double Jeopardy DD max for $0 team = $2000', computeMaxDailyDoubleWager(0, 'double-jeopardy'), 2000);
    checkEq('Double Jeopardy DD max for $9800 team = $9800', computeMaxDailyDoubleWager(9800, 'double-jeopardy'), 9800);

    // 5d. Final Jeopardy negative-team handling & conservation
    checkEq('HOLIDAY_SPIRIT_FJ_FLOOR is $500', HOLIDAY_SPIRIT_FJ_FLOOR, 500);
    checkEq('FJ Classic max for -$800 team = $0', computeFinalJeopardyMaxWager(-800, false), 0);
    checkEq('FJ Family max for -$800 team = $500', computeFinalJeopardyMaxWager(-800, true), 500);
    checkEq('FJ Family max for $0 team = $500', computeFinalJeopardyMaxWager(0, true), 500);
    checkEq('FJ max for $3200 team = $3200', computeFinalJeopardyMaxWager(3200, true), 3200);

    const fjClassicNeg = computeFinalJeopardyResult(-400, 1000, 'correct', false);
    checkEq('FJ Classic negative team wager clamped to $0', fjClassicNeg.clampedWager, 0);
    checkEq('FJ Classic negative team delta = $0', fjClassicNeg.delta, 0);
    checkEq('FJ Classic negative team score unchanged', fjClassicNeg.newScore, -400);

    const fjFamilyNegWin = computeFinalJeopardyResult(-400, 9999, 'correct', true);
    checkEq('FJ Family negative team wager clamped to $500', fjFamilyNegWin.clampedWager, 500);
    checkEq('FJ Family negative team correct delta = +$500', fjFamilyNegWin.delta, 500);
    checkEq('FJ Family negative team escapes negative to +$100', fjFamilyNegWin.newScore, 100);

    const fjOverbetLoss = computeFinalJeopardyResult(2500, 9000, 'wrong', false);
    checkEq('FJ overbet clamped to $2500', fjOverbetLoss.clampedWager, 2500);
    checkEq('FJ wrong delta = -$2500', fjOverbetLoss.delta, -2500);
    checkEq('FJ all-in loss lands at $0', fjOverbetLoss.newScore, 0);

    // 5e. advanceUsedClue idempotence & immutability
    const initialKeys = ['jeopardy:0:0'];
    const k1 = advanceUsedClue(initialKeys, 'jeopardy', 2, 3);
    checkEq('clueKey format', clueKey('double-jeopardy', 5, 4), 'double-jeopardy:5:4');
    checkEq('advanceUsedClue appends new key', k1.length, 2);
    checkEq('advanceUsedClue does not mutate input array', initialKeys.length, 1);
    const k2 = advanceUsedClue(k1, 'jeopardy', 2, 3);
    checkEq('advanceUsedClue is idempotent on duplicate', k2.length, 2);
  } catch (err) {
    engineFailures.push(`Runtime fault-injection suite crashed: ${err.stack || err.message}`);
  }

  recordGate('Gate 5: Pure Game-Engine & Fault-Injection Suite (useGameSync.ts)', engineFailures, {
    assertions: assertionsRun,
  });

  const elapsedMs = Math.round(performance.now() - startMs);
  console.log('\n===================================================================');
  if (failedChecks === 0) {
    console.log(`  ALL ${totalChecks} GATES PASSED in ${elapsedMs}ms — READY FOR CHRISTMAS NIGHT!`);
    console.log('===================================================================');
    process.exit(0);
  } else {
    console.error(`  ${failedChecks}/${totalChecks} GATE(S) FAILED in ${elapsedMs}ms — BLOCKED`);
    console.error('===================================================================');
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('Fatal gate error:', err);
  process.exit(1);
});

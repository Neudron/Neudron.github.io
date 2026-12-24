#!/usr/bin/env node
/* Build and verify Exo Mechs sound effects in audio/act4/exo/.
   Reads data-only .ogg files from ~/.cache/exo-ref (override with EXO_REF),
   trims, mono-mixes, normalises to ~-16 LUFS (peak/RMS for <0.45s clips),
   and encodes small Vorbis .ogg files with ffmpeg.

   Usage:
     node scripts/exo/audio.mjs           # build all audio/act4/exo/*.ogg
     node scripts/exo/audio.mjs --check   # verify mapped files & js/exo sfx names
*/
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '../..');
const REF = process.env.EXO_REF || path.join(os.homedir(), '.cache/exo-ref');
const OUT = path.join(ROOT, 'audio/act4/exo');
const AUDIO_TS = path.join(ROOT, 'js/exo/audio.ts');

const TARGET_LUFS = -16;
const TARGET_TP = -1.5;
const SAMPLE_RATE = 32000;
const QUALITY = '3';

/* One entry per output file:
   out: output filename in audio/act4/exo/
   src: source path relative to ~/.cache/exo-ref (or 'synth:...' for own cues)
   ss?: trim start seconds
   dur?: trim duration seconds
   gainDb?: optional trim after normalisation (e.g. subtle cues)
   fadeOut?: fade-out seconds at end of clip
   af?: extra ffmpeg filter before normalisation
*/
const ASSETS = [
  // Thanatos
  { out: 'thanatos-roar.ogg',    src: 'calamity/Sounds/Custom/PrimordialWyrmCharge.ogg', dur: 1.6, fadeOut: 0.25 },
  { out: 'thanatos-dash.ogg',    src: 'infernum/Assets/Sounds/Custom/AEW/WyrmElectricCharge.ogg', dur: 1.05, fadeOut: 0.15 },
  { out: 'thanatos-vent.ogg',    src: 'calamity/Sounds/Custom/ExoMechs/ThanatosVent.ogg', dur: 1.25, fadeOut: 0.25 },
  { out: 'thanatos-laser.ogg',   src: 'calamity/Sounds/Custom/ExoMechs/ExoLaserShoot.ogg', dur: 0.65, fadeOut: 0.1 },
  { out: 'thanatos-charge.ogg',  src: 'wotm/Assets/Sounds/Custom/Hades/DashChargeUp.ogg', dur: 1.45, fadeOut: 0.2 },
  { out: 'thanatos-slam.ogg',    src: 'wotm/Assets/Sounds/Custom/Hades/GroundImpact.ogg', dur: 1.0, fadeOut: 0.2 },
  { out: 'thanatos-spit.ogg',    src: 'wotm/Assets/Sounds/Custom/Hades/SideLaserBurst.ogg', dur: 1.1, fadeOut: 0.2 },
  { out: 'thanatos-whip.ogg',    src: 'calamity/Sounds/Custom/DevourerAttack.ogg', dur: 0.9, fadeOut: 0.18 },

  // Mines
  { out: 'mine-beep.ogg',        src: 'wotm/Assets/Sounds/Custom/Hades/MineWarning.ogg', dur: 0.7, fadeOut: 0.12 },
  { out: 'mine-boom.ogg',        src: 'wotm/Assets/Sounds/Custom/Hades/MineExplode1.ogg', dur: 1.25, fadeOut: 0.2 },

  // Ares
  { out: 'ares-laser.ogg',       src: 'calamity/Sounds/Custom/ExoMechs/AresLaserArmShoot.ogg', dur: 1.2, fadeOut: 0.2 },
  { out: 'ares-tesla.ogg',       src: 'calamity/Sounds/Custom/ExoMechs/TeslaShoot1.ogg', dur: 0.85, fadeOut: 0.15 },
  { out: 'ares-plasma.ogg',      src: 'calamity/Sounds/Custom/ExoMechs/ExoPlasmaShoot.ogg', dur: 0.95, fadeOut: 0.15 },
  { out: 'ares-gauss.ogg',       src: 'calamity/Sounds/Custom/ExoMechs/AresGaussNukeArmCharge.ogg', dur: 1.75, fadeOut: 0.2 },
  { out: 'ares-katana.ogg',      src: 'wotm/Assets/Sounds/Custom/Ares/Slash.ogg', dur: 0.95, fadeOut: 0.2 },
  { out: 'ares-unsheathe.ogg',   src: 'wotm/Assets/Sounds/Custom/Ares/EnergyKatanaUnsheathe.ogg', dur: 1.25, fadeOut: 0.2 },
  { out: 'ares-laugh.ogg',       src: 'wotm/Assets/Sounds/Custom/Ares/Laugh.ogg', dur: 2.2, fadeOut: 0.35 },
  { out: 'ares-charge.ogg',      src: 'calamity/Sounds/Custom/ExoMechs/AresLaserArmCharge.ogg', dur: 1.4, fadeOut: 0.2 },

  // Nuke
  { out: 'nuke-fly.ogg',         src: 'wotm/Assets/Sounds/Custom/Ares/LiveNuclearReaction.ogg', dur: 1.5, fadeOut: 0.25 },
  { out: 'nuke-boom.ogg',        src: 'calamity/Sounds/Custom/ExoMechs/AresGaussNukeExplosion.ogg', dur: 1.9, fadeOut: 0.35 },

  // Twins (Artemis & Apollo)
  { out: 'twins-laser.ogg',      src: 'calamity/Sounds/Custom/ExoMechs/ArtemisShotgunLaser.ogg', dur: 0.95, fadeOut: 0.15 },
  { out: 'twins-plasma.ogg',     src: 'calamity/Sounds/Custom/ExoMechs/ExoPlasmaExplosion1.ogg', dur: 1.0, fadeOut: 0.2 },
  { out: 'twins-dash.ogg',       src: 'calamity/Sounds/Custom/ExoMechs/ArtemisApolloDash.ogg', dur: 0.95, fadeOut: 0.18 },
  { out: 'twins-lens.ogg',       src: 'wotm/Assets/Sounds/Custom/ExoTwins/LensEject.ogg', dur: 1.35, fadeOut: 0.25 },
  { out: 'twins-gatling.ogg',    src: 'wotm/Assets/Sounds/Custom/ExoTwins/GatlingLaserFireLoop.ogg', dur: 0.42, fadeOut: 0.06 },
  { out: 'twins-flame.ogg',      src: 'calamity/Sounds/Custom/FlamethrowerTurret.ogg', dur: 0.5, fadeOut: 0.1 },

  // Twin glints — synthesised gameplay cues (MUST be instantly distinct by ear):
  // Orange (move): crisp rising metallic flick (rapid upward chirp + inharmonic partial, 0.26s)
  {
    out: 'twins-glint-orange.ogg',
    src: 'synth:rising-metallic-flick',
    dur: 0.26,
    expr: "0.52*(1-exp(-t*220))*exp(-t*11)*(sin(2*PI*(620*t+3800*t*t))+0.45*sin(2*PI*(620*2.71*t+3800*2.71*t*t))+0.2*sin(2*PI*(620*4.13*t+3800*4.13*t*t)))",
  },
  // Green (still): low held bell (warm D4 fundamental + bell partials, slow decay, 0.58s)
  {
    out: 'twins-glint-green.ogg',
    src: 'synth:low-held-bell',
    dur: 0.58,
    expr: "0.48*(1-exp(-t*90))*exp(-t*3.6)*(sin(2*PI*293.66*t)+0.42*exp(-t*4.5)*sin(2*PI*587.33*t)+0.28*exp(-t*6.5)*sin(2*PI*704.78*t)+0.16*exp(-t*9)*sin(2*PI*880.98*t))",
  },

  // Beams / Combos / Room events
  { out: 'beam-start.ogg',       src: 'calamity/Sounds/Custom/ExoMechs/AresCircleLaserStart.ogg', dur: 1.65, fadeOut: 0.25 },
  { out: 'beam-charge.ogg',      src: 'wotm/Assets/Sounds/Custom/Hades/DeathrayChargeUp.ogg', dur: 1.4, fadeOut: 0.2 },
  { out: 'beam-end.ogg',         src: 'calamity/Sounds/Custom/ExoMechs/AresCircleLaserEnd.ogg', dur: 1.25, fadeOut: 0.3 },
  { out: 'twins-missile.ogg',    src: 'calamity/Sounds/Custom/ExoMechs/ApolloMissileLaunch.ogg', dur: 1.0, fadeOut: 0.2 },
  { out: 'twins-gatling-start.ogg', src: 'wotm/Assets/Sounds/Custom/ExoTwins/GatlingLaserFireStart.ogg', dur: 0.22 },
  { out: 'twins-charge.ogg',     src: 'calamity/Sounds/Custom/ExoMechs/ArtemisApolloDashTelegraph.ogg', dur: 0.68, fadeOut: 0.12 },
  { out: 'twins-shatter.ogg',    src: 'infernum/Assets/Sounds/Custom/Providence/ProvidenceCrystalPillarShatter.ogg', dur: 1.1, fadeOut: 0.22 },
  { out: 'twins-bounce.ogg',     src: 'calamity/Sounds/Custom/ExoMechs/ApolloArtemisTargetSelection.ogg', dur: 0.16 },
  { out: 'twins-box.ogg',        src: 'calamity/Sounds/Custom/Codebreaker/ArtemisApolloIconHover.ogg', dur: 0.72, fadeOut: 0.15 },
  { out: 'twins-brake.ogg',      src: 'wotm/Assets/Sounds/Custom/ExoTwins/GatlingLaserFireEnd.ogg', dur: 0.75, fadeOut: 0.15 },
  { out: 'twins-clash.ogg',      src: 'wotm/Assets/Sounds/Custom/ExoTwins/DeathAnimationCollision.ogg', dur: 0.9, fadeOut: 0.2 },
  { out: 'duo-feed.ogg',         src: 'wotm/Assets/Sounds/Custom/Ares/HadesElectrify.ogg', dur: 1.6, fadeOut: 0.28 },
  { out: 'portal-open.ogg',      src: 'wotm/Assets/Sounds/Custom/ExoTwins/PortalWarpHeavy.ogg', dur: 1.3, fadeOut: 0.25 },
  { out: 'portal-pass.ogg',      src: 'wotm/Assets/Sounds/Custom/ExoTwins/PortalWarp1.ogg', dur: 0.9, fadeOut: 0.18 },
  { out: 'pulse-push.ogg',       src: 'wotm/Assets/Sounds/Custom/Ares/PulseCannonFire.ogg', dur: 1.1, fadeOut: 0.2 },
  { out: 'holo-in.ogg',          src: 'wotm/Assets/Sounds/Custom/ExoTwins/HolographicGlintTeleport.ogg', dur: 0.85, fadeOut: 0.2 },
  { out: 'holo-break.ogg',       src: 'infernum/Assets/Sounds/Custom/Twins/TwinsForcefieldExplosion.ogg', dur: 1.05, fadeOut: 0.22 },
  { out: 'draedon-talk.ogg',     src: 'calamity/Sounds/Custom/Codebreaker/DraedonTalk1.ogg', dur: 0.12 },
  { out: 'draedon-talk2.ogg',    src: 'calamity/Sounds/Custom/Codebreaker/DraedonTalk2.ogg', dur: 0.12 },
  { out: 'draedon-talk3.ogg',    src: 'calamity/Sounds/Custom/Codebreaker/DraedonTalk3.ogg', dur: 0.12 },

  // Kit
  { out: 'kit-tick.ogg',         src: 'calamity/Sounds/Custom/Codebreaker/DialogOptionHover.ogg', dur: 0.18 },
  { out: 'kit-snap.ogg',         src: 'calamity/Sounds/Custom/SwiftSlice.ogg', dur: 0.34, fadeOut: 0.08 },
  { out: 'kit-whoosh.ogg',       src: 'infernum/Assets/Sounds/Custom/Signus/SignusSlash.ogg', dur: 0.45, fadeOut: 0.1 },

  // Impacts & non-sfx events
  { out: 'hit.ogg',              src: 'calamity/Sounds/NPCHit/ThanatosHitOpen1.ogg', dur: 0.45, fadeOut: 0.08 },
  { out: 'hit-closed.ogg',       src: 'calamity/Sounds/NPCHit/ThanatosHitClosed1.ogg', dur: 0.38, fadeOut: 0.08 },
  { out: 'hurt.ogg',             src: 'calamity/Sounds/Custom/RoverDriveHit.ogg', dur: 0.55, fadeOut: 0.12 },
  { out: 'shield.ogg',           src: 'calamity/Sounds/NPCHit/ShieldHit1.ogg', dur: 0.25 },
  { out: 'bat.ogg',              src: 'infernum/Assets/Sounds/Custom/CeaselessVoid/CeaselessVoidMetalBreak.ogg',
                                 layer: 'wotm/Assets/Sounds/Custom/Hades/GroundImpact.ogg', dur: 1.35, fadeOut: 0.28 },
  { out: 'boom.ogg',             src: 'calamity/Sounds/Custom/ExoMechs/ExoPlasmaExplosion2.ogg', dur: 1.1, fadeOut: 0.22 },
  { out: 'flash.ogg',            src: 'wotm/Assets/Sounds/Custom/ExoTwins/LaserGraze1.ogg', dur: 0.45, fadeOut: 0.1 },
  { out: 'title.ogg',            src: 'calamity/Sounds/Custom/Codebreaker/ExoMechsIconSelect.ogg', dur: 0.24 },
  { out: 'dead.ogg',             src: 'infernum/Assets/Sounds/Custom/ExoMechs/ExoMechImpendingDeathSound.ogg', dur: 2.2, fadeOut: 0.45 },
];

function probeDuration(file) {
  const s = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]).toString().trim();
  return parseFloat(s) || 0;
}

function measureLufs(file, filters) {
  const af = [...filters, 'ebur128=framelog=quiet'].join(',');
  try {
    const out = execFileSync('ffmpeg', ['-hide_banner', '-nostats', '-i', file, '-af', af, '-f', 'null', '-'], {
      stdio: ['ignore', 'ignore', 'pipe'],
    }).toString();
    const m = out.match(/I:\s*(-?\d+(?:\.\d+)?)\s*LUFS/);
    if (m) return parseFloat(m[1]);
  } catch {}
  return -70;
}

function measurePeakDb(file, filters) {
  const af = [...filters, 'volumedetect'].join(',');
  try {
    const out = execFileSync('ffmpeg', ['-hide_banner', '-nostats', '-i', file, '-af', af, '-f', 'null', '-'], {
      stdio: ['ignore', 'ignore', 'pipe'],
    }).toString();
    const m = out.match(/max_volume:\s*(-?\d+(?:\.\d+)?)\s*dB/);
    if (m) return parseFloat(m[1]);
  } catch {}
  return -3;
}

function buildFilters(a, dur, gainStep = null) {
  const f = [];
  if (a.af) f.push(a.af);
  const clipDur = Math.min(dur, a.dur || dur);
  if (a.fadeOut && clipDur > a.fadeOut + 0.05) {
    f.push(`afade=t=out:st=${(clipDur - a.fadeOut).toFixed(3)}:d=${a.fadeOut.toFixed(3)}`);
  }
  if (gainStep) f.push(gainStep);
  return f;
}

function encodeOne(a) {
  const dst = path.join(OUT, a.out);
  const args = ['-y', '-loglevel', 'error'];

  if (a.expr) {
    const dur = a.dur || 0.5;
    args.push('-f', 'lavfi', '-i', `aevalsrc=${a.expr}:s=${SAMPLE_RATE}:d=${dur}`);
    args.push('-ac', '1', '-ar', String(SAMPLE_RATE));
    const fade = `afade=t=out:st=${Math.max(0, dur - 0.04).toFixed(3)}:d=0.04`;
    const norm = dur >= 0.45 ? `loudnorm=I=${TARGET_LUFS}:TP=${TARGET_TP}:LRA=11` : 'alimiter=limit=0.84';
    args.push('-af', `${fade},${norm}`, '-c:a', 'libvorbis', '-q:a', QUALITY, dst);
    execFileSync('ffmpeg', args);
    const sz = fs.statSync(dst).size;
    console.log(`${a.out.padEnd(26)} ${String(sz).padStart(6)} B  <- ${a.src}`);
    return;
  }

  const srcPath = path.join(REF, a.src);
  if (!fs.existsSync(srcPath)) throw new Error(`Missing source: ${srcPath}`);

  if (a.layer) {
    const layerPath = path.join(REF, a.layer);
    if (!fs.existsSync(layerPath)) throw new Error(`Missing layer source: ${layerPath}`);
    const tmp = path.join(os.tmpdir(), `exo-mix-${a.out}.wav`);
    const dur = a.dur || 1.35;
    execFileSync('ffmpeg', [
      '-y', '-loglevel', 'error',
      '-i', srcPath, '-i', layerPath,
      '-filter_complex',
      `[0:a]aformat=sample_rates=${SAMPLE_RATE}:channel_layouts=mono,atrim=0:${dur},asetpts=PTS-STARTPTS,volume=1.0[a];` +
      `[1:a]aformat=sample_rates=${SAMPLE_RATE}:channel_layouts=mono,atrim=0:${dur},asetpts=PTS-STARTPTS,volume=0.85[b];` +
      `[a][b]amix=inputs=2:duration=first:normalize=0,afade=t=out:st=${(dur - (a.fadeOut || 0.2)).toFixed(3)}:d=${(a.fadeOut || 0.2).toFixed(3)},loudnorm=I=${TARGET_LUFS}:TP=${TARGET_TP}:LRA=11`,
      '-ac', '1', '-ar', String(SAMPLE_RATE), tmp,
    ]);
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', tmp, '-c:a', 'libvorbis', '-q:a', QUALITY, dst]);
    fs.unlinkSync(tmp);
    const sz = fs.statSync(dst).size;
    console.log(`${a.out.padEnd(26)} ${String(sz).padStart(6)} B  <- ${a.src} + ${a.layer}`);
    return;
  }

  const totalDur = probeDuration(srcPath);
  const clipDur = Math.min(totalDur - (a.ss || 0), a.dur || totalDur);
  const baseArgs = [];
  if (a.ss) baseArgs.push('-ss', String(a.ss));
  baseArgs.push('-i', srcPath);
  if (a.dur) baseArgs.push('-t', String(a.dur));

  const pre = buildFilters(a, clipDur);
  let gainStep;
  if (clipDur >= 0.45) {
    const lufs = measureLufs(srcPath, a.dur ? [`atrim=${a.ss || 0}:${(a.ss || 0) + a.dur}`, ...pre] : pre);
    if (lufs > -55) {
      const db = Math.max(-18, Math.min(18, TARGET_LUFS - lufs));
      gainStep = `volume=${db.toFixed(2)}dB,alimiter=limit=0.84`;
    } else {
      gainStep = `loudnorm=I=${TARGET_LUFS}:TP=${TARGET_TP}:LRA=11`;
    }
  } else {
    const peak = measurePeakDb(srcPath, a.dur ? [`atrim=${a.ss || 0}:${(a.ss || 0) + a.dur}`, ...pre] : pre);
    const db = Math.max(-12, Math.min(14, TARGET_TP - peak));
    gainStep = `volume=${db.toFixed(2)}dB,alimiter=limit=0.84`;
  }

  const af = buildFilters(a, clipDur, gainStep).join(',');
  args.push(...baseArgs, '-ac', '1', '-ar', String(SAMPLE_RATE), '-af', af, '-c:a', 'libvorbis', '-q:a', QUALITY, dst);
  execFileSync('ffmpeg', args);
  const sz = fs.statSync(dst).size;
  console.log(`${a.out.padEnd(26)} ${String(sz).padStart(6)} B  <- ${a.src}`);
}

function parseMapFromAudioTs() {
  const src = fs.readFileSync(AUDIO_TS, 'utf8');
  const mapBlock = src.match(/export const MAP:\s*Record<string,\s*string>\s*=\s*\{([\s\S]*?)\};/);
  const famBlock = src.match(/export const FAMILY_DEFAULT:\s*Record<string,\s*string>\s*=\s*\{([\s\S]*?)\};/);
  if (!mapBlock || !famBlock) throw new Error('Could not parse MAP or FAMILY_DEFAULT from js/exo/audio.ts');
  const parsePairs = (txt) => {
    const o = {};
    for (const m of txt.matchAll(/(?:'([^']+)'|([a-zA-Z_][\w-]*))\s*:\s*'([^']+)'/g)) {
      o[m[1] || m[2]] = m[3];
    }
    return o;
  };
  return { map: parsePairs(mapBlock[1]), fam: parsePairs(famBlock[1]) };
}

function walkTs(dir, out = []) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) walkTs(p, out);
    else if (ent.name.endsWith('.ts')) out.push(p);
  }
  return out;
}

function runCheck() {
  const { map, fam } = parseMapFromAudioTs();
  let bad = 0;

  // 1. Every mapped file exists and is non-empty
  const allFiles = new Set([...Object.values(map), ...Object.values(fam)]);
  for (const f of [...allFiles].sort()) {
    const p = path.join(OUT, f);
    if (!fs.existsSync(p)) {
      console.error(`MISSING FILE: audio/act4/exo/${f}`);
      bad++;
    } else if (fs.statSync(p).size === 0) {
      console.error(`EMPTY FILE:   audio/act4/exo/${f}`);
      bad++;
    }
  }

  // 2. Every sfx('...') used in js/exo resolves (direct or family fallback)
  const names = new Set();
  for (const file of walkTs(path.join(ROOT, 'js/exo'))) {
    const txt = fs.readFileSync(file, 'utf8');
    for (const m of txt.matchAll(/\bsfx\(\s*'([^']+)'/g)) {
      const n = m[1];
      if (!n.endsWith('/') && !n.endsWith('-')) names.add(n);
    }
    for (const m of txt.matchAll(/emit\(\s*'sfx'\s*,\s*\{[^}]*\bs:\s*'([^']+)'/g)) {
      const n = m[1];
      if (!n.endsWith('/') && !n.endsWith('-')) names.add(n);
    }
  }
  // Include dynamic prefixes emitted by sim.ts (kit/*) and atk/twins.ts (twins/glint-*)
  const kitTxt = fs.readFileSync(path.join(ROOT, 'js/core/kit.ts'), 'utf8');
  for (const m of kitTxt.matchAll(/\bsfx\(\s*'([^']+)'/g)) names.add('kit/' + m[1]);
  names.add('kit/snap');
  names.add('kit/whoosh');
  names.add('twins/glint-orange');
  names.add('twins/glint-green');

  for (const name of [...names].sort()) {
    const family = name.includes('/') ? name.split('/')[0] : '';
    const resolved = map[name] || fam[family];
    if (!resolved) {
      console.error(`UNRESOLVED SFX: '${name}' (no MAP entry and no FAMILY_DEFAULT['${family}'])`);
      bad++;
    } else if (!map[name]) {
      console.warn(`FALLBACK SFX:   '${name}' -> ${resolved} (via family '${family}')`);
    }
  }

  // 3. Check required non-sfx events exist in MAP
  for (const req of ['impact/hit', 'impact/hurt', 'impact/shield', 'impact/bat', 'impact/boom', 'flash', 'title', 'music/dead']) {
    if (!map[req]) {
      console.error(`MISSING REQUIRED EVENT: '${req}'`);
      bad++;
    }
  }

  const totalBytes = [...allFiles].reduce((n, f) => {
    const p = path.join(OUT, f);
    return n + (fs.existsSync(p) ? fs.statSync(p).size : 0);
  }, 0);
  console.log(`Checked ${allFiles.size} unique files (${(totalBytes / 1024).toFixed(1)} KiB), ${Object.keys(map).length} mapped names, ${names.size} live sfx names.`);
  if (bad) process.exit(1);
  console.log('audio check ok');
}

if (process.argv.includes('--check')) {
  runCheck();
} else {
  fs.mkdirSync(OUT, { recursive: true });
  for (const a of ASSETS) encodeOne(a);
  const total = ASSETS.reduce((n, a) => n + fs.statSync(path.join(OUT, a.out)).size, 0);
  console.log(`Built ${ASSETS.length} files (${(total / 1024).toFixed(1)} KiB) in audio/act4/exo/`);
}

/* ── Credits / source manifest ─────────────────────────────────────────
   Calamity Mod (fan content; owner must confirm before push):
     thanatos-roar.ogg     <- calamity/Sounds/Custom/PrimordialWyrmCharge.ogg
     thanatos-whip.ogg     <- calamity/Sounds/Custom/DevourerAttack.ogg
     thanatos-vent.ogg     <- calamity/Sounds/Custom/ExoMechs/ThanatosVent.ogg
     thanatos-laser.ogg    <- calamity/Sounds/Custom/ExoMechs/ExoLaserShoot.ogg
     ares-laser.ogg        <- calamity/Sounds/Custom/ExoMechs/AresLaserArmShoot.ogg
     ares-tesla.ogg        <- calamity/Sounds/Custom/ExoMechs/TeslaShoot1.ogg
     ares-plasma.ogg       <- calamity/Sounds/Custom/ExoMechs/ExoPlasmaShoot.ogg
     ares-gauss.ogg        <- calamity/Sounds/Custom/ExoMechs/AresGaussNukeArmCharge.ogg
     ares-charge.ogg       <- calamity/Sounds/Custom/ExoMechs/AresLaserArmCharge.ogg
     nuke-boom.ogg         <- calamity/Sounds/Custom/ExoMechs/AresGaussNukeExplosion.ogg
     twins-laser.ogg       <- calamity/Sounds/Custom/ExoMechs/ArtemisShotgunLaser.ogg
     twins-plasma.ogg      <- calamity/Sounds/Custom/ExoMechs/ExoPlasmaExplosion1.ogg
     twins-dash.ogg        <- calamity/Sounds/Custom/ExoMechs/ArtemisApolloDash.ogg
     twins-flame.ogg       <- calamity/Sounds/Custom/FlamethrowerTurret.ogg
     beam-start.ogg        <- calamity/Sounds/Custom/ExoMechs/AresCircleLaserStart.ogg
     beam-end.ogg          <- calamity/Sounds/Custom/ExoMechs/AresCircleLaserEnd.ogg
     twins-missile.ogg     <- calamity/Sounds/Custom/ExoMechs/ApolloMissileLaunch.ogg
     twins-charge.ogg      <- calamity/Sounds/Custom/ExoMechs/ArtemisApolloDashTelegraph.ogg
     twins-bounce.ogg      <- calamity/Sounds/Custom/ExoMechs/ApolloArtemisTargetSelection.ogg
     twins-box.ogg         <- calamity/Sounds/Custom/Codebreaker/ArtemisApolloIconHover.ogg
     draedon-talk.ogg      <- calamity/Sounds/Custom/Codebreaker/DraedonTalk1.ogg
     draedon-talk2.ogg     <- calamity/Sounds/Custom/Codebreaker/DraedonTalk2.ogg
     draedon-talk3.ogg     <- calamity/Sounds/Custom/Codebreaker/DraedonTalk3.ogg
     kit-tick.ogg          <- calamity/Sounds/Custom/Codebreaker/DialogOptionHover.ogg
     kit-snap.ogg          <- calamity/Sounds/Custom/SwiftSlice.ogg
     hit.ogg               <- calamity/Sounds/NPCHit/ThanatosHitOpen1.ogg
     hit-closed.ogg        <- calamity/Sounds/NPCHit/ThanatosHitClosed1.ogg
     hurt.ogg              <- calamity/Sounds/Custom/RoverDriveHit.ogg
     shield.ogg            <- calamity/Sounds/NPCHit/ShieldHit1.ogg
     boom.ogg              <- calamity/Sounds/Custom/ExoMechs/ExoPlasmaExplosion2.ogg
     title.ogg             <- calamity/Sounds/Custom/Codebreaker/ExoMechsIconSelect.ogg

   Wrath of the Machines (Lucille Karma, MIT):
     thanatos-charge.ogg   <- wotm/Assets/Sounds/Custom/Hades/DashChargeUp.ogg
     thanatos-slam.ogg     <- wotm/Assets/Sounds/Custom/Hades/GroundImpact.ogg
     thanatos-spit.ogg     <- wotm/Assets/Sounds/Custom/Hades/SideLaserBurst.ogg
     mine-beep.ogg         <- wotm/Assets/Sounds/Custom/Hades/MineWarning.ogg
     mine-boom.ogg         <- wotm/Assets/Sounds/Custom/Hades/MineExplode1.ogg
     ares-katana.ogg       <- wotm/Assets/Sounds/Custom/Ares/Slash.ogg
     ares-unsheathe.ogg    <- wotm/Assets/Sounds/Custom/Ares/EnergyKatanaUnsheathe.ogg
     ares-laugh.ogg        <- wotm/Assets/Sounds/Custom/Ares/Laugh.ogg
     nuke-fly.ogg          <- wotm/Assets/Sounds/Custom/Ares/LiveNuclearReaction.ogg
     twins-lens.ogg        <- wotm/Assets/Sounds/Custom/ExoTwins/LensEject.ogg
     twins-gatling.ogg     <- wotm/Assets/Sounds/Custom/ExoTwins/GatlingLaserFireLoop.ogg
     twins-gatling-start.ogg <- wotm/Assets/Sounds/Custom/ExoTwins/GatlingLaserFireStart.ogg
     twins-brake.ogg       <- wotm/Assets/Sounds/Custom/ExoTwins/GatlingLaserFireEnd.ogg
     twins-clash.ogg       <- wotm/Assets/Sounds/Custom/ExoTwins/DeathAnimationCollision.ogg
     beam-charge.ogg       <- wotm/Assets/Sounds/Custom/Hades/DeathrayChargeUp.ogg
     duo-feed.ogg          <- wotm/Assets/Sounds/Custom/Ares/HadesElectrify.ogg
     portal-open.ogg       <- wotm/Assets/Sounds/Custom/ExoTwins/PortalWarpHeavy.ogg
     portal-pass.ogg       <- wotm/Assets/Sounds/Custom/ExoTwins/PortalWarp1.ogg
     pulse-push.ogg        <- wotm/Assets/Sounds/Custom/Ares/PulseCannonFire.ogg
     holo-in.ogg           <- wotm/Assets/Sounds/Custom/ExoTwins/HolographicGlintTeleport.ogg
     flash.ogg             <- wotm/Assets/Sounds/Custom/ExoTwins/LaserGraze1.ogg
     bat.ogg (low layer)   <- wotm/Assets/Sounds/Custom/Hades/GroundImpact.ogg

   Infernum Mode (Javyz, MIT):
     thanatos-dash.ogg     <- infernum/Assets/Sounds/Custom/AEW/WyrmElectricCharge.ogg
     holo-break.ogg        <- infernum/Assets/Sounds/Custom/Twins/TwinsForcefieldExplosion.ogg
     twins-shatter.ogg     <- infernum/Assets/Sounds/Custom/Providence/ProvidenceCrystalPillarShatter.ogg
     kit-whoosh.ogg        <- infernum/Assets/Sounds/Custom/Signus/SignusSlash.ogg
     bat.ogg (clang layer) <- infernum/Assets/Sounds/Custom/CeaselessVoid/CeaselessVoidMetalBreak.ogg
     dead.ogg              <- infernum/Assets/Sounds/Custom/ExoMechs/ExoMechImpendingDeathSound.ogg

   Original synthesis (this repo, scripts/exo/audio.mjs via ffmpeg aevalsrc):
     twins-glint-orange.ogg <- synth:rising-metallic-flick
     twins-glint-green.ogg  <- synth:low-held-bell
*/

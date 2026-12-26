#!/usr/bin/env node
/* Build and verify Supreme Calamitas sound effects in audio/act4/scal/.
   Reads data-only .ogg files from ~/.cache/exo-ref (override with EXO_REF),
   trims silence, mono-mixes to 32 kHz Vorbis q3, normalises to the 4-tier
   loudness hierarchy (-26 / -22 / -18 / -14 LUFS, RMS/peak for <0.4s clips),
   and applies short fades with a -1 dBFS limiter (no clipping).

   Usage:
     node scripts/scal/audio.mjs --list | xargs -P 8 -I{} node scripts/scal/audio.mjs --one {}
     node scripts/scal/audio.mjs              # build all audio/act4/scal/*.ogg
     node scripts/scal/audio.mjs --check      # verify Ev coverage, files, size
     node scripts/scal/audio.mjs --measure <file>
*/
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '../..');
const REF = process.env.EXO_REF || path.join(os.homedir(), '.cache/exo-ref');
const OUT = path.join(ROOT, 'audio/act4/scal');
const TYPES_TS = path.join(ROOT, 'js/scal/gfx/types.ts');
const AUDIO_TS = path.join(ROOT, 'js/scal/audio.ts');

const SAMPLE_RATE = 32000;
const QUALITY = '3';
const MAX_BYTES = 2.5 * 1024 * 1024;

/* Loudness tiers (LUFS, or RMS dBFS for clips < 0.40s) */
const TIER = {
  small: -26,
  cast: -22,
  loop: -20,
  burst: -18,
  beat: -14,
};

/* One entry per output file in audio/act4/scal/.
   All sources are Calamity (fan-approved) or Infernum (MIT). Never WotG. */
export const ASSETS = [
  // Great beats (-14 LUFS)
  { out: 'wake.ogg',         ev: 'wake',        tier: 'beat',  src: 'calamity/Sounds/Custom/SupremeCalamitasSpawn.ogg', dur: 4.5, fadeOut: 0.4 },
  { out: 'phase.ogg',        ev: 'phase',       tier: 'beat',  src: 'calamity/Sounds/Custom/SCalSounds/SCalRumble.ogg', dur: 3.8, fadeOut: 0.4 },
  { out: 'bros-spawn.ogg',   ev: 'brosSpawn',   tier: 'beat',  src: 'infernum/Assets/Sounds/Custom/SupremeCalamitas/SCalBrothersSpawn.ogg', dur: 4.5, fadeOut: 0.45 },
  { out: 'worm-spawn.ogg',   ev: 'wormSpawn',   tier: 'beat',  src: 'calamity/Sounds/Custom/SCalSounds/SepulcherSpawn.ogg', dur: 3.8, fadeOut: 0.4 },
  { out: 'desperation.ogg',  ev: 'desperation', tier: 'beat',  src: 'calamity/Sounds/Custom/SCalAltarSummon.ogg', dur: 4.5, fadeOut: 0.5 },
  { out: 'win.ogg',          ev: 'win',         tier: 'beat',  src: 'calamity/Sounds/Custom/SCalSounds/SCalEndBH.ogg', dur: 2.5, fadeOut: 0.35 },

  // Lifecycle / player / impacts
  { out: 'intro.ogg',        ev: 'intro',       tier: 'cast',  src: 'infernum/Assets/Sounds/Custom/Providence/ProvidenceSpawnSuspense.ogg', dur: 2.2, fadeOut: 0.3 },
  { out: 'break.ogg',        ev: 'break',       tier: 'burst', src: 'calamity/Sounds/Custom/CalamitasClone/BulletHellEnding.ogg', dur: 2.0, fadeOut: 0.3 },
  { out: 'break-beat.ogg',   ev: 'breakBeat',   tier: 'small', src: 'calamity/Sounds/Custom/TickingTimerReverb.ogg', dur: 0.35, fadeOut: 0.08 },
  { out: 'death.ogg',        ev: 'death',       tier: 'burst', src: 'calamity/Sounds/Custom/SCalSounds/SupremeCalamitasGiveUp.ogg', dur: 3.0, fadeOut: 0.45 },
  { out: 'hurt.ogg',         ev: 'hurt',        tier: 'cast',  src: 'calamity/Sounds/Custom/DefenseDamage.ogg', dur: 0.55, fadeOut: 0.1 },
  { out: 'hit-1.ogg',        ev: 'hit',         tier: 'small', src: 'calamity/Sounds/Custom/CalamitasClone/CataclysmHit1.ogg', dur: 0.32, fadeOut: 0.06 },
  { out: 'hit-2.ogg',        ev: 'hit',         tier: 'small', src: 'calamity/Sounds/Custom/CalamitasClone/CataclysmHit2.ogg', dur: 0.32, fadeOut: 0.06 },
  { out: 'crit.ogg',         ev: 'crit',        tier: 'cast',  src: 'calamity/Sounds/Custom/BloodPactCrit.ogg', dur: 0.55, fadeOut: 0.1 },
  { out: 'graze.ogg',        ev: 'graze',       tier: 'small', src: 'calamity/Sounds/Custom/SwiftSlice.ogg', dur: 0.18, fadeOut: 0.04, pitch: 1.33 },

  // Shots & projectiles
  { out: 'cast.ogg',         ev: 'cast',        tier: 'cast',  src: 'infernum/Assets/Sounds/Custom/SupremeCalamitas/CalamitousEnergyBurst.ogg', dur: 1.1, fadeOut: 0.2 },
  { out: 'shoot-1.ogg',      ev: 'shoot',       tier: 'small', src: 'calamity/Sounds/Custom/BrimstoneElemental/BrimstoneDartRing1.ogg', dur: 0.42, fadeOut: 0.08 },
  { out: 'shoot-2.ogg',      ev: 'shoot',       tier: 'small', src: 'calamity/Sounds/Custom/BrimstoneElemental/BrimstoneDartRing2.ogg', dur: 0.42, fadeOut: 0.08 },
  { out: 'shoot-3.ogg',      ev: 'shoot',       tier: 'small', src: 'calamity/Sounds/Custom/BrimstoneElemental/BrimstoneDartRing3.ogg', dur: 0.42, fadeOut: 0.08 },
  { out: 'hellblast.ogg',    ev: 'hellblast',   tier: 'cast',  src: 'calamity/Sounds/Custom/SCalSounds/BrimstoneHellblastSound.ogg', dur: 0.78, fadeOut: 0.1 },
  { out: 'fireblast.ogg',    ev: 'fireblast',   tier: 'cast',  src: 'calamity/Sounds/Custom/SCalSounds/BrimstoneShoot.ogg', dur: 0.56, fadeOut: 0.08 },
  { out: 'gigablast.ogg',    ev: 'gigablast',   tier: 'burst', src: 'calamity/Sounds/Custom/SCalSounds/BrimstoneBigShoot.ogg', dur: 1.35, fadeOut: 0.18 },
  { out: 'fire-burst.ogg',   ev: 'fireBurst',   tier: 'burst', src: 'calamity/Sounds/Custom/SCalSounds/BrimstoneFireblastImpact.ogg', dur: 1.05, fadeOut: 0.15 },
  { out: 'giga-burst.ogg',   ev: 'gigaBurst',   tier: 'burst', src: 'calamity/Sounds/Custom/SCalSounds/BrimstoneGigablastImpact.ogg', dur: 1.55, fadeOut: 0.22 },
  { out: 'bomb-arm.ogg',     ev: 'bombArm',     tier: 'cast',  src: 'infernum/Assets/Sounds/Custom/AEW/WyrmElectricCharge.ogg', dur: 0.95, fadeOut: 0.12 },
  { out: 'bomb-burst-1.ogg', ev: 'bombBurst',   tier: 'burst', src: 'calamity/Sounds/Custom/CalamitasClone/CalClone_Explosion1.ogg', dur: 1.1, fadeOut: 0.18 },
  { out: 'bomb-burst-2.ogg', ev: 'bombBurst',   tier: 'burst', src: 'calamity/Sounds/Custom/CalamitasClone/CalClone_Explosion2.ogg', dur: 1.1, fadeOut: 0.18 },
  { out: 'arrow.ogg',        ev: 'arrow',       tier: 'small', src: 'infernum/Assets/Sounds/Item/PunctusThrow.ogg', dur: 0.45, fadeOut: 0.08 },

  // Beams, rays, bolts, pillars, rends, slashes
  { out: 'beam-charge.ogg',  ev: 'beamCharge',  tier: 'cast',  src: 'infernum/Assets/Sounds/Custom/CalShadow/EntropyRayCharge.ogg', dur: 1.6, fadeOut: 0.15 },
  { out: 'beam-fire.ogg',    ev: 'beamFire',    tier: 'burst', src: 'infernum/Assets/Sounds/Custom/CalShadow/EntropyRayFire.ogg', dur: 1.8, fadeOut: 0.25 },
  { out: 'beam-loop.ogg',    ev: 'beamLoop',    tier: 'loop',  src: 'calamity/Sounds/Custom/SCalSounds/BrimstoneMonsterDrone.ogg', dur: 2.0, loop: true },
  { out: 'beam-end.ogg',     ev: 'beamEnd',     tier: 'cast',  src: 'infernum/Assets/Sounds/Custom/CalShadow/CalamitasShadowDissipate.ogg', dur: 1.1, fadeOut: 0.25 },
  { out: 'ray-warn.ogg',     ev: 'rayWarn',     tier: 'cast',  src: 'infernum/Assets/Sounds/Custom/Destroyer/DestroyerLaserTelegraph.ogg', dur: 0.75, fadeOut: 0.12 },
  { out: 'ray-fire.ogg',     ev: 'rayFire',     tier: 'burst', src: 'infernum/Assets/Sounds/Custom/BrimstoneElemental/BrimstoneLaser.ogg', dur: 1.1, fadeOut: 0.18 },
  { out: 'bolt-warn.ogg',    ev: 'boltWarn',    tier: 'cast',  src: 'calamity/Sounds/Custom/LightningTelegraph.ogg', dur: 0.8, fadeOut: 0.12 },
  { out: 'bolt-strike-1.ogg',ev: 'boltStrike',  tier: 'burst', src: 'infernum/Assets/Sounds/Custom/ThunderStrike.ogg', dur: 1.6, fadeOut: 0.25 },
  { out: 'bolt-strike-2.ogg',ev: 'boltStrike',  tier: 'burst', src: 'calamity/Sounds/Custom/LightningStrike.ogg', dur: 1.4, fadeOut: 0.22 },
  { out: 'pillar-warn.ogg',  ev: 'pillarWarn',  tier: 'cast',  src: 'calamity/Sounds/Custom/CalamitasClone/BrimstoneFlamethrowerCast.ogg', dur: 0.85, fadeOut: 0.14 },
  { out: 'pillar-rise.ogg',  ev: 'pillarRise',  tier: 'burst', src: 'infernum/Assets/Sounds/Custom/Ravager/RavagerFlamePillarErupt.ogg', dur: 1.4, fadeOut: 0.22 },
  { out: 'rend-warn.ogg',    ev: 'rendWarn',    tier: 'cast',  src: 'calamity/Sounds/Custom/DevourerRiftBuilding.ogg', dur: 0.85, fadeOut: 0.12 },
  { out: 'rend-cut.ogg',     ev: 'rendCut',     tier: 'burst', src: 'calamity/Sounds/Custom/DevourerRiftOpen.ogg', layer: 'calamity/Sounds/Custom/ScissorGuillotineSnap.ogg', dur: 1.2, fadeOut: 0.2 },
  { out: 'player-slash.ogg',        ev: 'slash',       tier: 'cast',  src: 'infernum/Assets/Sounds/Custom/Signus/SignusSlash.ogg', dur: 0.55, fadeOut: 0.1 },

  // Movement, hexes, box, shield
  { out: 'tele-out.ogg',     ev: 'teleOut',     tier: 'small', src: 'infernum/Assets/Sounds/Custom/CalShadow/CalamitasShadowTeleport.ogg', dur: 0.7, fadeOut: 0.15 },
  { out: 'tele-in.ogg',      ev: 'teleIn',      tier: 'small', src: 'calamity/Sounds/Custom/BrimstoneElemental/Teleport.ogg', dur: 0.65, fadeOut: 0.12 },
  { out: 'dash-wind.ogg',    ev: 'dashWind',    tier: 'cast',  src: 'infernum/Assets/Sounds/Custom/Signus/SignusCharge.ogg', dur: 0.7, fadeOut: 0.12 },
  { out: 'dash-go-1.ogg',    ev: 'dashGo',      tier: 'burst', src: 'calamity/Sounds/Custom/SCalSounds/SCalDash.ogg', dur: 1.15, fadeOut: 0.18 },
  { out: 'dash-go-2.ogg',    ev: 'dashGo',      tier: 'burst', src: 'calamity/Sounds/Custom/CalamitasClone/CalCloneDash1.ogg', dur: 1.0, fadeOut: 0.16 },
  { out: 'hex-set.ogg',      ev: 'hexSet',      tier: 'cast',  src: 'calamity/Sounds/Custom/WeaponEnchant.ogg', dur: 0.9, fadeOut: 0.16 },
  { out: 'hex-close.ogg',    ev: 'hexClose',    tier: 'small', src: 'calamity/Sounds/Custom/RedJewelModeShift.ogg', dur: 0.55, fadeOut: 0.1 },
  { out: 'box-close.ogg',    ev: 'boxClose',    tier: 'cast',  src: 'infernum/Assets/Sounds/Custom/Providence/ProvidenceDoorShatter.ogg', dur: 1.1, fadeOut: 0.2 },
  { out: 'box-open.ogg',     ev: 'boxOpen',     tier: 'small', src: 'calamity/Sounds/Custom/CalamitasClone/BulletHellEnd.ogg', dur: 1.0, fadeOut: 0.2 },
  { out: 'shield-up.ogg',    ev: 'shieldUp',    tier: 'cast',  src: 'calamity/Sounds/Custom/CryogenShieldRegenerate.ogg', dur: 0.85, fadeOut: 0.15, pitch: 0.84 },
  { out: 'shield-hit-1.ogg', ev: 'shieldHit',   tier: 'cast',  src: 'calamity/Sounds/NPCHit/ShieldHit1.ogg', dur: 0.25, fadeOut: 0.04 },
  { out: 'shield-hit-2.ogg', ev: 'shieldHit',   tier: 'cast',  src: 'calamity/Sounds/NPCHit/ShieldHit2.ogg', dur: 0.25, fadeOut: 0.04 },
  { out: 'shield-hit-3.ogg', ev: 'shieldHit',   tier: 'cast',  src: 'calamity/Sounds/NPCHit/ShieldHit3.ogg', dur: 0.25, fadeOut: 0.04 },
  { out: 'shield-down.ogg',  ev: 'shieldDown',  tier: 'cast',  src: 'infernum/Assets/Sounds/Custom/Twins/TwinsForcefieldExplosion.ogg', dur: 1.0, fadeOut: 0.2 },

  // Cast: worm, hearts, brothers, seekers
  { out: 'worm-dash.ogg',    ev: 'wormDash',    tier: 'burst', src: 'calamity/Sounds/Custom/DevourerAttack.ogg', dur: 1.0, fadeOut: 0.18 },
  { out: 'worm-die.ogg',     ev: 'wormDie',     tier: 'burst', src: 'calamity/Sounds/NPCKilled/SepulcherDeath.ogg', dur: 2.6, fadeOut: 0.35 },
  { out: 'heart-die.ogg',    ev: 'heartDie',    tier: 'burst', src: 'calamity/Sounds/Custom/DevilMaskBreak.ogg', dur: 0.9, fadeOut: 0.18 },
  { out: 'bro-hit-1.ogg',    ev: 'broHit',      tier: 'cast',  src: 'calamity/Sounds/Custom/SCalSounds/BrothersHurt1.ogg', dur: 0.58, fadeOut: 0.08 },
  { out: 'bro-hit-2.ogg',    ev: 'broHit',      tier: 'cast',  src: 'calamity/Sounds/Custom/SCalSounds/BrothersHurt2.ogg', dur: 0.58, fadeOut: 0.08 },
  { out: 'bro-die-1.ogg',    ev: 'broDie',      tier: 'burst', src: 'calamity/Sounds/Custom/SCalSounds/BrothersDeath1.ogg', dur: 1.45, fadeOut: 0.22 },
  { out: 'bro-die-2.ogg',    ev: 'broDie',      tier: 'burst', src: 'calamity/Sounds/Custom/SCalSounds/BrothersDeath2.ogg', dur: 1.45, fadeOut: 0.22 },
  { out: 'bro-punch.ogg',    ev: 'broPunch',    tier: 'burst', src: 'infernum/Assets/Sounds/Custom/Golem/GolemGroundHit.ogg', dur: 0.95, fadeOut: 0.18 },
  { out: 'bro-slash.ogg',    ev: 'broSlash',    tier: 'burst', src: 'calamity/Sounds/Custom/SCalSounds/CatastropheResonanceSlash.ogg', dur: 0.78, fadeOut: 0.12 },
  { out: 'seek-spawn.ogg',   ev: 'seekSpawn',   tier: 'cast',  src: 'calamity/Sounds/Custom/BrimstoneElemental/BrimstoneSpawn.ogg', dur: 1.1, fadeOut: 0.2 },
  { out: 'seek-shoot-1.ogg', ev: 'seekShoot',   tier: 'small', src: 'calamity/Sounds/Custom/BrimstoneElemental/Hellfireball1.ogg', dur: 0.45, fadeOut: 0.08 },
  { out: 'seek-shoot-2.ogg', ev: 'seekShoot',   tier: 'small', src: 'calamity/Sounds/Custom/BrimstoneElemental/Hellfireball2.ogg', dur: 0.45, fadeOut: 0.08 },
  { out: 'seek-die.ogg',     ev: 'seekDie',     tier: 'burst', src: 'calamity/Sounds/Custom/CalamitasClone/CataclysmDeath.ogg', dur: 0.85, fadeOut: 0.18, pitch: 1.26 },

  // Demon, souls, lava, bones, gravity, eye, darken, player soul
  { out: 'demon-spawn.ogg',  ev: 'demonSpawn',  tier: 'burst', src: 'infernum/Assets/Sounds/Custom/SupremeCalamitas/HydraSpawn.ogg', dur: 2.6, fadeOut: 0.35 },
  { out: 'demon-charge.ogg', ev: 'demonCharge', tier: 'burst', src: 'infernum/Assets/Sounds/Custom/SupremeCalamitas/HydraCharge.ogg', dur: 1.6, fadeOut: 0.22 },
  { out: 'souls-loose.ogg',  ev: 'soulsLoose',  tier: 'burst', src: 'infernum/Assets/Sounds/Custom/Polterghast/PolterSoulVortexShoot.ogg', dur: 1.3, fadeOut: 0.22 },
  { out: 'lava-warn.ogg',    ev: 'lavaWarn',    tier: 'cast',  src: 'infernum/Assets/Sounds/Custom/Leviathan/LeviathanRumble.ogg', dur: 1.1, fadeOut: 0.2 },
  { out: 'lava-rise.ogg',    ev: 'lavaRise',    tier: 'burst', src: 'infernum/Assets/Sounds/Custom/Providence/ProvidenceLavaEruption.ogg', dur: 1.5, fadeOut: 0.25 },
  { out: 'bone-warn.ogg',    ev: 'boneWarn',    tier: 'cast',  src: 'infernum/Assets/Sounds/Custom/CeaselessVoid/CeaselessVoidChain1.ogg', dur: 0.55, fadeOut: 0.1 },
  { out: 'bone-go.ogg',      ev: 'boneGo',      tier: 'cast',  src: 'infernum/Assets/Sounds/Custom/Skeletron/DarkMagicSkullShoot.ogg', dur: 0.65, fadeOut: 0.12 },
  { out: 'gravity.ogg',      ev: 'gravity',     tier: 'cast',  src: 'calamity/Sounds/Custom/GravistarSlam.ogg', dur: 0.85, fadeOut: 0.15 },
  { out: 'eye-open.ogg',     ev: 'eyeOpen',     tier: 'cast',  src: 'calamity/Sounds/Custom/AstralBeaconUse.ogg', dur: 0.8, fadeOut: 0.15 },
  { out: 'eye-fire.ogg',     ev: 'eyeFire',     tier: 'burst', src: 'infernum/Assets/Sounds/Custom/PlasmaBlast.ogg', dur: 1.1, fadeOut: 0.2 },
  { out: 'darken.ogg',       ev: 'darken',      tier: 'cast',  src: 'infernum/Assets/Sounds/Custom/CeaselessVoid/CeaselessVoidSwirl.ogg', dur: 1.3, fadeOut: 0.25 },
  { out: 'soul-fire.ogg',    ev: 'soulFire',    tier: 'small', src: 'infernum/Assets/Sounds/Custom/Polterghast/PolterSoulShoot.ogg', dur: 0.4, fadeOut: 0.08 },
  { out: 'soul-beam.ogg',    ev: 'soulBeam',    tier: 'burst', src: 'infernum/Assets/Sounds/Custom/AEW/TerminusLaserbeam.ogg', dur: 1.3, fadeOut: 0.22 },
];

function probeDuration(file) {
  const s = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]).toString().trim();
  return parseFloat(s) || 0;
}

function measureAudio(file) {
  const dur = probeDuration(file);
  const res = spawnSync('ffmpeg', [
    '-hide_banner', '-nostats', '-i', file,
    '-af', 'ebur128=peak=true:framelog=quiet,volumedetect',
    '-f', 'null', '-',
  ], { encoding: 'utf8' });
  const out = res.stderr || '';
  const lufsM = out.match(/I:\s*(-?\d+(?:\.\d+)?)\s*LUFS/);
  const tpM = out.match(/Peak:\s*(-?\d+(?:\.\d+)?)\s*dBFS/);
  const rmsM = out.match(/mean_volume:\s*(-?\d+(?:\.\d+)?)\s*dB/);
  const peakM = out.match(/max_volume:\s*(-?\d+(?:\.\d+)?)\s*dB/);
  return {
    dur,
    lufs: lufsM ? parseFloat(lufsM[1]) : -70,
    tp: tpM ? parseFloat(tpM[1]) : (peakM ? parseFloat(peakM[1]) : -99),
    rms: rmsM ? parseFloat(rmsM[1]) : -70,
    peak: peakM ? parseFloat(peakM[1]) : -99,
  };
}

function encodeOne(a) {
  fs.mkdirSync(OUT, { recursive: true });
  const srcPath = path.join(REF, a.src);
  if (!fs.existsSync(srcPath)) throw new Error(`Missing source: ${srcPath}`);
  const dst = path.join(OUT, a.out);
  const target = TIER[a.tier];
  const tmp = path.join(os.tmpdir(), `scal-pre-${process.pid}-${a.out}.wav`);

  try {
    if (a.loop) {
      // Seamless loop: take 2.25s from middle of drone, crossfade last 0.25s over first 0.25s
      const loopDur = a.dur || 2.0;
      const xfade = 0.25;
      const startAt = 0.6;
      execFileSync('ffmpeg', [
        '-y', '-loglevel', 'error', '-i', srcPath,
        '-filter_complex',
        `[0:a]aformat=sample_rates=${SAMPLE_RATE}:channel_layouts=mono,atrim=${startAt}:${startAt + loopDur + xfade},asetpts=PTS-STARTPTS,asplit=2[a][b];` +
        `[a]atrim=0:${loopDur},asetpts=PTS-STARTPTS,afade=t=in:st=0:d=${xfade}[head];` +
        `[b]atrim=${loopDur}:${loopDur + xfade},asetpts=PTS-STARTPTS,afade=t=out:st=0:d=${xfade}[tail];` +
        `[head][tail]amix=inputs=2:duration=first:normalize=0`,
        '-ac', '1', '-ar', String(SAMPLE_RATE), tmp,
      ]);
    } else if (a.layer) {
      const layerPath = path.join(REF, a.layer);
      if (!fs.existsSync(layerPath)) throw new Error(`Missing layer: ${layerPath}`);
      const dur = a.dur || 1.2;
      const fo = a.fadeOut || 0.2;
      execFileSync('ffmpeg', [
        '-y', '-loglevel', 'error', '-i', srcPath, '-i', layerPath,
        '-filter_complex',
        `[0:a]aformat=sample_rates=${SAMPLE_RATE}:channel_layouts=mono,silenceremove=start_periods=1:start_threshold=-55dB:start_silence=0.01,atrim=0:${dur},asetpts=PTS-STARTPTS,volume=1.0[a];` +
        `[1:a]aformat=sample_rates=${SAMPLE_RATE}:channel_layouts=mono,silenceremove=start_periods=1:start_threshold=-55dB:start_silence=0.01,atrim=0:${dur},asetpts=PTS-STARTPTS,volume=0.85[b];` +
        `[a][b]amix=inputs=2:duration=first:normalize=0,afade=t=in:st=0:d=0.004,afade=t=out:st=${Math.max(0.05, dur - fo).toFixed(3)}:d=${fo.toFixed(3)}`,
        '-ac', '1', '-ar', String(SAMPLE_RATE), tmp,
      ]);
    } else {
      const filters = [
        `aformat=sample_rates=${SAMPLE_RATE}:channel_layouts=mono`,
        'silenceremove=start_periods=1:start_threshold=-55dB:start_silence=0.01',
      ];
      if (a.pitch) {
        const sr = Math.round(SAMPLE_RATE * a.pitch);
        filters.push(`asetrate=${sr}`, `aresample=${SAMPLE_RATE}`);
      }
      if (a.dur) filters.push(`atrim=0:${a.dur}`, 'asetpts=PTS-STARTPTS');
      filters.push('afade=t=in:st=0:d=0.004');
      execFileSync('ffmpeg', [
        '-y', '-loglevel', 'error', '-i', srcPath,
        '-af', filters.join(','),
        '-ac', '1', '-ar', String(SAMPLE_RATE), tmp,
      ]);
      // Apply fade-out based on actual post-trim duration so short clips fade cleanly
      const actualDur = probeDuration(tmp);
      const fo = Math.min(a.fadeOut || 0.08, actualDur * 0.45);
      if (fo > 0.01 && actualDur > fo + 0.02) {
        const tmp2 = tmp + '.f.wav';
        execFileSync('ffmpeg', [
          '-y', '-loglevel', 'error', '-i', tmp,
          '-af', `afade=t=out:st=${(actualDur - fo).toFixed(3)}:d=${fo.toFixed(3)}`,
          tmp2,
        ]);
        fs.renameSync(tmp2, tmp);
      }
    }

    const m = measureAudio(tmp);
    let db;
    if (m.dur >= 0.40 && m.lufs > -55) {
      db = target - m.lufs;
    } else {
      // Short clip (<0.40s) or ebur128 gated: match RMS to target tier, capped to avoid clipping
      db = target - m.rms;
      if (m.peak + db > -2.5) db = -2.5 - m.peak;
    }
    db = Math.max(-24, Math.min(24, db));

    execFileSync('ffmpeg', [
      '-y', '-loglevel', 'error', '-i', tmp,
      '-af', `volume=${db.toFixed(2)}dB,alimiter=limit=0.79:level=false:attack=2:release=40`,
      '-ac', '1', '-ar', String(SAMPLE_RATE),
      '-c:a', 'libvorbis', '-q:a', QUALITY, dst,
    ]);
    const sz = fs.statSync(dst).size;
    console.log(`${a.out.padEnd(20)} ${String(sz).padStart(6)} B  tier=${a.tier.padEnd(5)} (${target} dB)  <- ${a.src}`);
  } finally {
    if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
  }
}

function parseEvNames() {
  const src = fs.readFileSync(TYPES_TS, 'utf8');
  const m = src.match(/export type Ev =([\s\S]*?);/);
  if (!m) throw new Error('Could not parse Ev union from js/scal/gfx/types.ts');
  return [...m[1].matchAll(/'([a-zA-Z0-9_]+)'/g)].map((x) => x[1]);
}

function parseMapFiles() {
  const src = fs.readFileSync(AUDIO_TS, 'utf8');
  const m = src.match(/export const FILES:\s*Record<Ev,\s*readonly string\[\]>\s*=\s*\{([\s\S]*?)\};/);
  if (!m) throw new Error('Could not parse FILES from js/scal/audio.ts');
  const map = {};
  for (const line of m[1].matchAll(/([a-zA-Z0-9_]+)\s*:\s*\[([^\]]+)\]/g)) {
    map[line[1]] = [...line[2].matchAll(/'([^']+)'/g)].map((x) => x[1]);
  }
  return map;
}

function runCheck() {
  const evs = parseEvNames();
  const map = parseMapFiles();
  let bad = 0;

  for (const ev of evs) {
    if (!map[ev] || map[ev].length === 0) {
      console.error(`UNMAPPED Ev: ${ev}`);
      bad++;
    }
  }
  const allFiles = new Set(['beam-loop.ogg']);
  for (const files of Object.values(map)) for (const f of files) allFiles.add(f);

  let totalBytes = 0;
  for (const f of [...allFiles].sort()) {
    const p = path.join(OUT, f);
    if (!fs.existsSync(p)) {
      console.error(`MISSING FILE: audio/act4/scal/${f}`);
      bad++;
    } else {
      const sz = fs.statSync(p).size;
      if (sz === 0) { console.error(`EMPTY FILE: ${f}`); bad++; }
      totalBytes += sz;
    }
  }
  if (totalBytes > MAX_BYTES) {
    console.error(`OVER BUDGET: ${(totalBytes / 1048576).toFixed(2)} MB > 2.50 MB`);
    bad++;
  }
  console.log(`Checked ${evs.length} Ev names, ${allFiles.size} files, ${(totalBytes / 1048576).toFixed(2)} MB (${totalBytes} B).`);
  if (bad) process.exit(1);
  console.log('scal audio check ok');
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  if (args.includes('--list')) {
    for (const a of ASSETS) console.log(a.out);
  } else if (args.includes('--one')) {
    const name = args[args.indexOf('--one') + 1];
    const a = ASSETS.find((x) => x.out === name);
    if (!a) { console.error(`Unknown asset: ${name}`); process.exit(1); }
    encodeOne(a);
  } else if (args.includes('--measure')) {
    const name = args[args.indexOf('--measure') + 1];
    const p = path.join(OUT, name);
    const m = measureAudio(p);
    console.log(JSON.stringify({ out: name, bytes: fs.statSync(p).size, ...m }));
  } else if (args.includes('--check')) {
    runCheck();
  } else {
    for (const a of ASSETS) encodeOne(a);
    const total = ASSETS.reduce((n, a) => n + fs.statSync(path.join(OUT, a.out)).size, 0);
    console.log(`Built ${ASSETS.length} files (${(total / 1048576).toFixed(2)} MB) in audio/act4/scal/`);
  }
}

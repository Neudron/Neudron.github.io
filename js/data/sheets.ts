/* sheets.js — the sprite manifest for Act IV.
   ───────────────────────────────────────────────────────────────────
   RE-SOURCED 2026-08-24. Every entry below used to be measured by
   alpha-thresholding pixel rows and guessing at divisors, because the
   only art on hand was rip-site output with no frame counts attached.
   That whole apparatus is gone. Every Calamity file here is now copied
   BYTE-FOR-BYTE from the mod's own public repository, filename
   unchanged, and every `frames`/`w`/`h`/`fw`/`fh` is read straight out
   of the `.cs` that ships beside it — `Main.npcFrameCount[Type]` for
   NPCs, `Main.projFrames[Type]` for projectiles, both in the same
   directory as the PNG.

     git clone --depth 1 https://github.com/CalamityTeam/CalamityModPublic
     commit: see _sources/calamity-src-commit.txt (1a8cebd, 2026-08-24)

   RENAMING WAS THE BUG. The previous manifest renamed files for
   brevity (`scal-forcefield.png` for `ForcefieldTexture.png`,
   `scal-head.png` for `HoodlessHeadIcon.png`) and that is what let
   PROJECTILE art get used to draw an NPC BODY without anyone
   noticing: the brothers were drawn from `SupremeCataclysmFist.png` /
   `SupremeCatastropheSlash.png` — their own thrown attacks — because
   nothing on disk said `SupremeCataclysm.png` (their actual body)
   existed. Every `src` below keeps the mod's filename verbatim so a
   file's name is still true once it is sitting in this folder.

   THE ENTITY TRAP. Three different NPCs in the mod are called some
   form of "Calamitas". Only one is this fight:
     NPCs/SupremeCalamitas/  — Supreme Witch, Calamitas, THE BOSS. ✅
     NPCs/CalClone/          — Calamitas Clone, an earlier, different
                                boss. Never this fight. ❌
     NPCs/TownNPCs/          — the witch who moves in after SCal dies.
                                Used for the pre-fight `witch` portrait
                                only, deliberately (rooms-a.js has her
                                as an ordinary NPC before the reveal —
                                see js/act4/rooms-a.js:238). ❌ for
                                anything fight-related.
   Every fight sprite below has a `from:` starting with
   `NPCs/SupremeCalamitas/` or `Projectiles/Boss/`. If a future entry
   doesn't, that is a sign it came from the wrong directory.

   `fw`/`fh` are the CELL size, not the drawn sprite — cells are
   padded. `fps` is the animation rate the game plays them at; 0 means
   the frame is chosen by state (a phase, a direction) rather than by
   a clock. `cols` is for sheets with more than one column — see the
   note on `scal` below for why that field exists at all.            */

(function () {
  'use strict';
  var NEU = window.NEU = window.NEU || {};

  var IMG = 'img/act4/';
  var TV = IMG + 'deltarune/tvtime/';

  NEU.sheets = {

    /* ── Supreme Witch, Calamitas ────────────────────────────────
       NPCs/SupremeCalamitas/SupremeCalamitas.cs:276 —
       Main.npcFrameCount[Type] = 21. NPC.width = NPC.height = 44 is
       Terraria's collision box for tile/knockback purposes; it is not
       used here, because this fight's soul-touches-her mechanic is a
       custom stand-in for Terraria's ranged combat and was never a
       contact fight in the source game.

       TWO COLUMNS. The file is 120 wide and holds two 60px-wide pose
       sets side by side. `fw` used to be 120, so the blitter drew
       BOTH poses at once and she rendered as a double exposure of two
       overlapping women — which is what "Calamitas has no sprite"
       actually looked like on screen. `cols` makes the second half
       addressable; the mod's own FrameAnimationType enum (same file,
       line ~49) assigns row bands: 0 UpwardDraft (idle), 1
       FasterUpwardDraft (charge/dash — ALSO the dart-burst hover,
       confirmed at line ~2223, `FrameType = FasterUpwardDraft` under
       `ai[1]==0`), 2 Casting, 3 BlastCast (gigablast), 4
       BlastPunchCast (phase-2 gigablast), 5 OutwardHandCast
       (hellblast, confirmed line ~2461), 6 PunchHandCast (phase-2
       hellblast). Phase 2 is the same art drawn a second time with a
       'lighter' composite — that is how the mod itself shows it too,
       not an invented shortcut. */
    scal:      { src: IMG + 'calamity/SupremeCalamitas.png',
                 from: 'NPCs/SupremeCalamitas/SupremeCalamitas.png',
                 w: 120, h: 1260, frames: 21, cols: 2, fw: 60, fh: 60, fps: 12 },
    scalHood:  { src: IMG + 'calamity/SupremeCalamitasHooded.png',
                 from: 'NPCs/SupremeCalamitas/SupremeCalamitasHooded.png',
                 w: 120, h: 1302, frames: 21, cols: 2, fw: 60, fh: 62, fps: 12,
                 note: 'the hooded intro pose' },
    /* her two portrait icons — used by the talk-box FACE map in
       sans.js, not by the fight canvas */
    scalFace:     { src: IMG + 'calamity/HoodlessHeadIcon.png',
                 from: 'NPCs/SupremeCalamitas/HoodlessHeadIcon.png',
                 w: 36, h: 40, frames: 1, fw: 36, fh: 40, fps: 0 },
    scalFaceHood: { src: IMG + 'calamity/HoodedHeadIcon.png',
                 from: 'NPCs/SupremeCalamitas/HoodedHeadIcon.png',
                 w: 36, h: 40, frames: 1, fw: 36, fh: 40, fps: 0 },

    /* her projectiles — Projectiles/Boss/. Each `.cs` sets its own
       hitbox via Projectile.width/height, separate from the sprite
       cell; those real hitboxes are what B6 (fair-hitbox pass) reads,
       converted at ~0.67 site-px per Terraria-px (the ratio the
       existing 224 Terraria px ≈ 150 site px proximity trigger uses). */
    dart:      { src: IMG + 'calamity/BrimstoneBarrage.png',
                 from: 'Projectiles/Boss/BrimstoneBarrage.cs',
                 w: 18,  h: 176,  frames: 4,  fw: 18,  fh: 44, fps: 14,
                 hitTerraria: { w: 18, h: 44 } },
    hellblast: { src: IMG + 'calamity/BrimstoneHellblast2.png',
                 from: 'Projectiles/Boss/BrimstoneHellblast2.cs',
                 w: 54,  h: 176,  frames: 4,  fw: 54,  fh: 44, fps: 14,
                 hitTerraria: { w: 40, h: 40 } },
    fireblast: { src: IMG + 'calamity/SCalBrimstoneFireblast.png',
                 from: 'Projectiles/Boss/SCalBrimstoneFireblast.cs',
                 w: 36,  h: 250,  frames: 5,  fw: 36,  fh: 50, fps: 12,
                 hitTerraria: { w: 36, h: 36 },
                 note: 'inertia 100, homeSpeed 9; bursts within 224px or after 4s (both confirmed in-file)' },
    gigablast: { src: IMG + 'calamity/SCalBrimstoneGigablast.png',
                 from: 'Projectiles/Boss/SCalBrimstoneGigablast.cs',
                 w: 52,  h: 492,  frames: 6,  fw: 52,  fh: 82, fps: 12,
                 hitTerraria: { w: 50, h: 50 } },
    /* W3c: the Infernum port's own projectiles (InfernumMode @399342f,
       BossAIs/SupremeCalamitas/). DemonicBomb.png is byte-identical to
       the gigablast above, so bombs reuse that sheet. Frame counts are
       each .cs file's Main.projFrames. */
    scalArrow: { src: IMG + 'calamity/CondemnationArrowSCal.png',
                 from: 'Infernum CondemnationArrowSCal.cs',
                 w: 26,  h: 90,   frames: 1,  fw: 26,  fh: 90, fps: 0 },
    scalFlame: { src: IMG + 'calamity/AcceleratingDarkMagicFlame.png',
                 from: 'Infernum AcceleratingDarkMagicFlame.cs:15',
                 w: 64,  h: 330,  frames: 5,  fw: 64,  fh: 66, fps: 12 },
    scalDemon: { src: IMG + 'calamity/SuicideBomberDemonHostile.png',
                 from: 'Infernum SuicideBomberDemonHostile.cs:41',
                 w: 72,  h: 744,  frames: 12, fw: 72,  fh: 62, fps: 12 },
    scalSoul:  { src: IMG + 'calamity/RedirectingDarkSoul.png',
                 from: 'Infernum RedirectingDarkSoul.cs:16',
                 w: 80,  h: 232,  frames: 4,  fw: 80,  fh: 58, fps: 12 },
    scalRay:   { src: IMG + 'calamity/BrimstoneRayMid.png',
                 from: 'ExtraTextures/Lasers/BrimstoneRayMid.png',
                 w: 26,  h: 30,   frames: 1,  fw: 26,  fh: 30, fps: 0 },
    scalRayEnd:{ src: IMG + 'calamity/BrimstoneRayEnd.png',
                 from: 'ExtraTextures/Lasers/BrimstoneRayEnd.png',
                 w: 26,  h: 22,   frames: 1,  fw: 26,  fh: 22, fps: 0 },

    /* the brothers — real NPC bodies, not their thrown attacks.
       NPCs/SupremeCalamitas/SupremeCataclysm.cs:61 — frameCount 9;
       CurrentFrame runs 0-21 (idle loops 0-11, punch lerps to 21;
       line ~131/137), unpacked as xFrame = CurrentFrame/9 (0-2, three
       columns), yFrame = CurrentFrame%9 (0-8, nine rows) — line
       ~140-141. 636/3 = 212, 1872/9 = 208.
       SupremeCatastrophe.cs:54 — frameCount 8; CurrentFrame 0-15
       (idle 0-5, slash lerps to 15), xFrame = CurrentFrame/8 (0-1,
       two columns), yFrame = CurrentFrame%8 (0-7, eight rows).
       800/2 = 400, 1840/8 = 230.
       Real NPC.width/height for both is 120 (used for the strike-reach
       check in boss-scal.js, replacing the old sprite-derived guess
       now that the source states it directly). Glow masks stack
       additively via `glowKeys`, the same path Polterghast already
       uses for its phase glows. */
    cataclysm:     { src: IMG + 'calamity/SupremeCataclysm.png',
                 from: 'NPCs/SupremeCalamitas/SupremeCataclysm.cs',
                 w: 636, h: 1872, frames: 9, cols: 3, fw: 212, fh: 208, fps: 10, lin: true, idle: 12, atk: [12, 21],
                 hitTerraria: { w: 120, h: 120 } },
    cataclysmGlow: { src: IMG + 'calamity/SupremeCataclysmGlow.png',
                 from: 'NPCs/SupremeCalamitas/SupremeCataclysmGlow.png',
                 w: 636, h: 1872, frames: 9, cols: 3, fw: 212, fh: 208, fps: 10 },
    catastrophe:     { src: IMG + 'calamity/SupremeCatastrophe.png',
                 from: 'NPCs/SupremeCalamitas/SupremeCatastrophe.cs',
                 w: 800, h: 1840, frames: 8, cols: 2, fw: 400, fh: 230, fps: 10, lin: true, idle: 6, atk: [6, 15],
                 hitTerraria: { w: 120, h: 120 } },
    catastropheGlow: { src: IMG + 'calamity/SupremeCatastropheGlow.png',
                 from: 'NPCs/SupremeCalamitas/SupremeCatastropheGlow.png',
                 w: 800, h: 1840, frames: 8, cols: 2, fw: 400, fh: 230, fps: 10 },
    /* their thrown attacks — Projectiles/Boss/*.cs, projFrames 4 each.
       Pose identified 2026-08-17 by rendering both files at 4x onto a
       checkerboard with the cell grid drawn over them and read by eye
       (no script for this is kept): SupremeCatastropheSlash.png is
       a bar along the BOTTOM of its cell hooking upward — the lower
       jaw of the pincer; SupremeCatastropheSlashAlt.png is a bar
       along the TOP curving down — the upper jaw. That reading is
       kept; only the manifest keys changed, from the pose-guess names
       (`slashTop`/`slashBot`) to the mod's own filenames. */
    cataclysmFist:    { src: IMG + 'calamity/SupremeCataclysmFist.png',
                 from: 'Projectiles/Boss/SupremeCataclysmFist.cs',
                 w: 126, h: 224,  frames: 4,  fw: 126, fh: 56, fps: 16,
                 hitTerraria: { w: 126, h: 54 } },
    catastropheSlash:    { src: IMG + 'calamity/SupremeCatastropheSlash.png',
                 from: 'Projectiles/Boss/SupremeCatastropheSlash.cs',
                 w: 168, h: 240,  frames: 4,  fw: 168, fh: 60, fps: 16,
                 hitTerraria: { w: 100, h: 60 },
                 note: 'seen 2026-08-17: bar along the bottom, hooking up — the lower jaw' },

    /* the spawn gate — the heart on the worm's body.
       NPCs/SupremeCalamitas/BrimstoneHeart.cs:22 — frameCount 6.
       The FILE IS 370px TALL, NOT 372. The previous manifest padded a
        370-row rip-site file to 372 on the theory that six frames must
       divide evenly; they do not, in the mod's own math. Terraria's
       core AI loop computes `frameHeight = texture.Height /
       npcFrameCount` with ORDINARY INTEGER DIVISION and calls
       `FindFrame(frameHeight)` — see BrimstoneHeart.cs:97 — so
       370 / 6 = 61 with 4 leftover pixels simply left undrawn at the
       bottom. That is normal Terraria sheet layout, not damage. The
       372px file and pad-sheet.mjs step are gone; this is the file
       exactly as the mod ships it. */
    heart:     { src: IMG + 'calamity/BrimstoneHeart.png',
                 from: 'NPCs/SupremeCalamitas/BrimstoneHeart.cs',
                 w: 44,  h: 370,  frames: 6,  fw: 44,  fh: 61, fps: 10 },
    /* the OTHER heart sprite — the one that actually rides the worm's
       body in the mod (BrimstoneHeart is the free-floating spawn-gate
       heart; this is SepulcherBodyEnergyBall, alternated with
       SepulcherBody along the segment chain). Previously copied to
       disk but absent from every manifest — the worm has never drawn
       its real body-heart art until now.
       NPCs/SupremeCalamitas/SepulcherBodyEnergyBall.cs:23 — frameCount 5. */
    sepulHeart: { src: IMG + 'calamity/SepulcherBodyEnergyBall.png',
                 from: 'NPCs/SupremeCalamitas/SepulcherBodyEnergyBall.cs',
                 w: 12, h: 65, frames: 5, fw: 12, fh: 13, fps: 8 },
    /* the same orb art at the 0.8x the released orbs were drawn at, baked
       to an integer-scale sheet (SepulcherBodyEnergyBall at 18x19/frame). */

    /* the Sepulcher — the worm she hides behind.
       NPCs/SupremeCalamitas/SepulcherHead.cs:45-48 — NPC.damage = 0,
       NPC.width = 62, NPC.height = 64 (the sprite file is 62x88, baked down to 39x55 for integer-scale draws; the
       hitbox is smaller than the art). `NPC.damage = 0` is not a
       simplification — the mod's own worm deals NO contact damage,
       full stop. sepMaxSpeed = 20 (line 202) is a lunge, not a drift.
       minLength = 51, maxLength = 52 (lines 22-23): the mod spawns
       50-51 body segments; here 6 stand in for readability at this
       screen size. All single-frame, no `.cs` frame count needed. */
    sepulcher: { src: IMG + 'calamity/SepulcherHead.png',
                 from: 'NPCs/SupremeCalamitas/SepulcherHead.cs',
                 w: 39,  h: 55,   frames: 1,  fw: 39,  fh: 55, fps: 0 },
    sepulBody: { src: IMG + 'calamity/SepulcherBody.png',
                 from: 'NPCs/SupremeCalamitas/SepulcherBody.png',
                 w: 45,  h: 40,   frames: 1,  fw: 45,  fh: 40, fps: 0 },
    sepulBodyAlt: { src: IMG + 'calamity/SepulcherBodyAlt.png',
                 from: 'NPCs/SupremeCalamitas/SepulcherBodyAlt.png',
                 w: 47,  h: 45,   frames: 1,  fw: 47,  fh: 45, fps: 0 },
    sepulTail: { src: IMG + 'calamity/SepulcherTail.png',
                 from: 'NPCs/SupremeCalamitas/SepulcherTail.cs',
                 w: 30,  h: 30,   frames: 1,  fw: 30,  fh: 30, fps: 0 },
    /* arms — the mod spawns these every 4 body segments (SepulcherArm.cs);
       present on disk since the original rip but wired into no
       manifest until now, so the worm has never had them. */
    sepulArm:     { src: IMG + 'calamity/SepulcherArm.png',
                 from: 'NPCs/SupremeCalamitas/SepulcherArm.png',
                 w: 11,  h: 34,   frames: 1,  fw: 11,  fh: 34, fps: 0 },
    sepulForearm: { src: IMG + 'calamity/SepulcherForearm.png',
                 from: 'NPCs/SupremeCalamitas/SepulcherForearm.png',
                 w: 10,  h: 33,   frames: 1,  fw: 10,  fh: 33, fps: 0 },
    sepulHand:    { src: IMG + 'calamity/SepulcherHand.png',
                 from: 'NPCs/SupremeCalamitas/SepulcherHand.png',
                 w: 19,  h: 26,   frames: 1,  fw: 19,  fh: 26, fps: 0 },

    /* a real SCal attack this fight does not implement yet (Phase 7).
       NPCs/SupremeCalamitas/SoulSeekerSupreme.cs:35 — frameCount 6. */
    soulSeeker:     { src: IMG + 'calamity/SoulSeekerSupreme.png',
                 from: 'NPCs/SupremeCalamitas/SoulSeekerSupreme.cs',
                 w: 96,  h: 780,  frames: 6,  fw: 96,  fh: 130, fps: 10 },
    soulSeekerGlow: { src: IMG + 'calamity/SoulSeekerSupremeGlow.png',
                 from: 'NPCs/SupremeCalamitas/SoulSeekerSupremeGlow.png',
                 w: 96,  h: 780,  frames: 6,  fw: 96,  fh: 130, fps: 10 },

    /* the drop */
    ashes:     { src: IMG + 'calamity/AshesofAnnihilation.png',
                 from: 'Items/Materials/AshesofAnnihilation.png',
                 w: 56,  h: 360,  frames: 6,  fw: 56,  fh: 60, fps: 8 },

    /* her shield (the boss is "shielded" behind it while invincible —
       the mod summons ForcefieldTexture + the top/bottom arcs around
       the charge telegraph, from SupremeCalamitas.cs) */
    scalShield: { src: IMG + 'calamity/ForcefieldTexture.png',
                 from: 'NPCs/SupremeCalamitas/ForcefieldTexture.png',
                 w: 72,  h: 72,   frames: 1,  fw: 72,  fh: 72,  fps: 0 },
    scalShieldTop: { src: IMG + 'calamity/SupremeShieldTop.png',
                 from: 'NPCs/SupremeCalamitas/SupremeShieldTop.png',
                 w: 76,  h: 86,   frames: 1,  fw: 76,  fh: 86,  fps: 0 },
    scalShieldBot: { src: IMG + 'calamity/SupremeShieldBottom.png',
                 from: 'NPCs/SupremeCalamitas/SupremeShieldBottom.png',
                 w: 50,  h: 42,   frames: 1,  fw: 50,  fh: 42,  fps: 0 },

    /* the rage / TP meters. UI/Rippers/RipperUI.cs:56-62 names these
       files directly. Rage is the mod's own Rage meter, used as-is.
       TP ("a TP feature similar to Deltarune") has no Calamity
       equivalent by that name — the nearest real analogue is the
       mod's Adrenaline meter (same build-a-bar-for-a-payoff shape),
       so the TP bar draws Adrenaline's real art rather than a
       renamed, unsourced placeholder. RipperUI.cs:25/27 — both
       animations are 10 frames (`RageAnimFrames`/`AdrenAnimFrames`). */
    rageBar:   { src: IMG + 'calamity/RageBar.png',
                 from: 'UI/Rippers/RageBar.png',
                 w: 80,  h: 36,   frames: 1, fw: 80,  fh: 36,  fps: 0 },
    rageBorder:{ src: IMG + 'calamity/RageBarBorder.png',
                 from: 'UI/Rippers/RageBarBorder.png',
                 w: 104, h: 36,   frames: 1, fw: 104, fh: 36,  fps: 0 },
    rageAnim:  { src: IMG + 'calamity/RageFullAnimation.png',
                 from: 'UI/Rippers/RageFullAnimation.png',
                 w: 152, h: 380,  frames: 10, fw: 152, fh: 38,  fps: 0 },
    tpBar:     { src: IMG + 'calamity/AdrenalineBar.png',
                 from: 'UI/Rippers/AdrenalineBar.png',
                 w: 80,  h: 36,   frames: 1, fw: 80,  fh: 36,  fps: 0 },
    /* The border strip is 12 cells of 40px (contact sheet, 2026-08-24),
       and it is a FILL animation — the cell shown tracks the meter
       value — so it never advances on its own clock. */
    tpBorder:  { src: IMG + 'calamity/AdrenalineBarBorder.png',
                 from: 'UI/Rippers/AdrenalineBarBorder.png',
                 w: 104, h: 480,  frames: 12, fw: 104, fh: 40,  fps: 0 },
    tpAnim:    { src: IMG + 'calamity/AdrenalineFullAnimation.png',
                 from: 'UI/Rippers/AdrenalineFullAnimation.png',
                 w: 172, h: 700,  frames: 10, fw: 172, fh: 70,  fps: 0 },

    /* ── Polterghast ─────────────────────────────────────────────
       Three files, identical geometry: body, glowmask, second
       glowmask. Drawn stacked — body normal, glows additive — which
       is how the phase changes read without any new art.
       NPCs/Polterghast/Polterghast.cs — frames unchanged by the
       re-source (file bytes refreshed from source, geometry already
       correct). */
    polter:    { src: IMG + 'calamity/Polterghast.png',
                 from: 'NPCs/Polterghast/Polterghast.cs',
                 w: 90, h: 1800, frames: 12, fw: 90, fh: 150, fps: 10 },
    polterG1:  { src: IMG + 'calamity/PolterghastGlow.png',
                 from: 'NPCs/Polterghast/PolterghastGlow.png',
                 w: 90, h: 1800, frames: 12, fw: 90, fh: 150, fps: 10 },
    polterG2:  { src: IMG + 'calamity/PolterghastGlow2.png',
                 from: 'NPCs/Polterghast/PolterghastGlow2.png',
                 w: 90, h: 1800, frames: 12, fw: 90, fh: 150, fps: 10 },
    hook:      { src: IMG + 'calamity/PolterghastHook.png',
                 from: 'NPCs/Polterghast/PolterghastHook.cs',
                 w: 44, h: 88,   frames: 2,  fw: 44, fh: 44,  fps: 8 },
    chain:     { src: IMG + 'calamity/PolterghastChain.png',
                 from: 'NPCs/Polterghast/PolterghastChain.png',
                 w: 20, h: 26,   frames: 1,  fw: 20, fh: 26,  fps: 0 },

    /* his projectiles — all single-frame, rotated in code.
       Projectiles/Boss/*.cs — none of these set Main.projFrames, so
       Terraria defaults each to a single frame. */
    pShot:     { src: IMG + 'calamity/PhantomHookShot.png',
                 from: 'Projectiles/Boss/PhantomHookShot.cs',
                 w: 14, h: 28, frames: 1, fw: 14, fh: 28, fps: 0 },
    pBlast:    { src: IMG + 'calamity/PhantomBlast.png',
                 from: 'Projectiles/Boss/PhantomBlast.cs',
                 w: 18, h: 24, frames: 1, fw: 18, fh: 24, fps: 0 },
    pShotHi:   { src: IMG + 'calamity/PhantomGhostShot.png',
                 from: 'Projectiles/Boss/PhantomGhostShot.cs',
                 w: 14, h: 28, frames: 1, fw: 14, fh: 28, fps: 0 },
    /* alias — boss-polt asks for the potent shot by this name */
    potentShot:{ src: IMG + 'calamity/PhantomGhostShot.png',
                 from: 'Projectiles/Boss/PhantomGhostShot.cs',
                 w: 14, h: 28, frames: 1, fw: 14, fh: 28, fps: 0 },
    pBlastHi:  { src: IMG + 'calamity/PhantomBlast2.png',
                 from: 'Projectiles/Boss/PhantomBlast2.cs',
                 w: 18, h: 24, frames: 1, fw: 18, fh: 24, fps: 0 },
    pOrb:      { src: IMG + 'calamity/PhantomMine.png',
                 from: 'Projectiles/Boss/PhantomMine.cs',
                 w: 30, h: 30, frames: 1, fw: 30, fh: 30, fps: 0 },

    /* ── items ───────────────────────────────────────────────────
       Not yet re-sourced — see js/data/sheets.js history / the bug
       plan's Phase 0d. This machine has no local Terraria, Undertale
       or Deltarune install and no UndertaleModTool/TExtract to run
       against one, so these four plus the Undertale/Deltarune set
       below are UNCHANGED rip-site files pending a session with
       access to the actual game data. Left in place rather than
       deleted, since deleting them with nothing to replace them
       would just trade a wrong-provenance sprite for a missing one. */
    recall:    { src: IMG + 'terraria/recall-potion.png', w: 16, h: 16, frames: 1, fw: 16, fh: 16, fps: 0 },
    axe:       { src: IMG + 'terraria/axe.png',           w: 34, h: 30, frames: 1, fw: 34, fh: 30, fps: 0 },
    slot:      { src: IMG + 'terraria/slot.png',          w: 52, h: 52, frames: 1, fw: 52, fh: 52, fps: 0 },

    /* The mushroom NPCs of the act (rooms-a/d). Undertale's own Mushroom
       Dance sprites, 28x35 cells, three columns x five rows: col 0 rest and
       wind-up (prep, rows 0-4), col 1 dance (mid, rows 0-3, row 4 holds),
       col 2 react (end, rows 0-2, rows 3-4 hold). The inventory icon stays
       terraria/mushroom.png; see img/act4/CREDITS.md for provenance. */
    mushroom:  { src: IMG + 'undertale/mushroom-dance.png', w: 84, h: 175, frames: 5, cols: 3, fw: 28, fh: 35, fps: 0 },

    /* ── characters and set dressing — same caveat as above ──────*/
    /* TV TIME, extracted Deltarune Ch3 art. These are HORIZONTAL strips, one row of
       cols frames (width = fw * cols), drawn by quiz.js; ax/ay is the sprite's
       anchor (foot) inside a native-size frame. */
    tvTenPodium: { src: TV + 'tenna-podium.png', w: 440, h: 133, frames: 1, cols: 5, fw: 88,  fh: 133, fps: 0, ax: 55, ay: 133 },
    tvTenPoint:  { src: TV + 'tenna-point.png',  w: 82,  h: 121, frames: 1, fw: 82,  fh: 121, fps: 0, ax: 49, ay: 121 },
    tvTenCheer:  { src: TV + 'tenna-cheer.png',  w: 595, h: 121, frames: 1, cols: 5, fw: 119, fh: 121, fps: 8, ax: 66, ay: 121 },
    tvTenShrug:  { src: TV + 'tenna-shrug.png',  w: 94,  h: 121, frames: 1, fw: 94,  fh: 121, fps: 0, ax: 40, ay: 121 },
    tvTenShock:  { src: TV + 'tenna-shock.png',  w: 66,  h: 125, frames: 1, fw: 66,  fh: 125, fps: 0, ax: 30, ay: 125 },
    tvTenBow:    { src: TV + 'tenna-bow.png',    w: 225, h: 144, frames: 1, cols: 3, fw: 75,  fh: 144, fps: 7, ax: 44, ay: 144 },
    tvFaces:     { src: TV + 'faces.png',        w: 576, h: 56,  frames: 1, cols: 8, fw: 72,  fh: 56,  fps: 0 },
    tvStatic:    { src: TV + 'face-static.png', w: 189, h: 24,  frames: 1, cols: 7, fw: 27,  fh: 24,  fps: 12 },
    tvMini:      { src: TV + 'mini.png',        w: 400, h: 136, frames: 1, fw: 400, fh: 136, fps: 0 },
    tvShootBg:   { src: TV + 'shoot-bg.png',    w: 320, h: 160, frames: 1, fw: 320, fh: 160, fps: 0 },
    armchair:  { src: IMG + 'undertale/armchair.png',    w: 45, h: 83,  frames: 1, fw: 45, fh: 83,  fps: 0 },
    corridor:  { src: IMG + 'undertale/newhome-corridor.png', w: 743, h: 76, frames: 1, fw: 743, fh: 76, fps: 0 },
    /* room dressing (t: 'decor'): spr_plant_dark, spr_npc_bench */
    plant:     { src: IMG + 'undertale/plant.png',  w: 16, h: 34, frames: 1, fw: 16, fh: 34, fps: 0 },
    bench:     { src: IMG + 'deltarune/bench.png',  w: 39, h: 25, frames: 1, fw: 39, fh: 25, fps: 0 },
    /* Act I (index.html <img>s, sans.js): Undertale spr_sans_d_0 /
       spr_sans_shrug1_0 / spr_sans_sleep_0 trimmed 25x32 -> 23x30, and
       spr_face_sans_0 trimmed 40x40 -> 36x33. img/act123 cap: 400 kB. */
    sansIdle:  { src: 'img/act123/sans-idle.png',  w: 23, h: 30, frames: 1, fw: 23, fh: 30, fps: 0 },
    sansShrug: { src: 'img/act123/sans-shrug.png', w: 23, h: 30, frames: 1, fw: 23, fh: 30, fps: 0 },
    sansSleep: { src: 'img/act123/sans-sleep.png', w: 23, h: 30, frames: 1, fw: 23, fh: 30, fps: 0 },
    sansFace:  { src: 'img/act123/sans-face.png',  w: 36, h: 33, frames: 1, fw: 36, fh: 33, fps: 0 },
    /* Act II (dark.js). YOU: Undertale spr_mainchara{d,u,l,r}, 20x30.
       cols = down, up, left, right; rows = steps (l/r have 2 in the
       game, repeated). Frame comes from distance walked, so fps 0. */
    youWalk:    { src: 'img/act123/you-walk.png',    w: 80, h: 120, frames: 4, cols: 4, fw: 20, fh: 30, fps: 0 },
    /* Deltarune ch1 bg_darkdoor_open floor (40x40 crop, tiles),
       ch2 spr_shortcut_door, ch1 bg_darktiles1 hole + pebbles. */
    darkFloor:  { src: 'img/act123/dark-floor.png',  w: 40, h: 40,  frames: 1, fw: 40, fh: 40, fps: 0 },
    darkDoor:   { src: 'img/act123/dark-door.png',   w: 36, h: 52,  frames: 1, fw: 36, fh: 52, fps: 0 },
    darkDebris: { src: 'img/act123/dark-debris.png', w: 40, h: 72,  frames: 2, fw: 40, fh: 36, fps: 0 },
    /* Act III sleep room (index.html <img>s, game.css rug): the floor
       lamp cut from bg_sansroom, spr_bookshelf, and bg_sansroom's
       7x10 carpet repeat. */
    sleepLamp:  { src: 'img/act123/sleep-lamp.png',  w: 17, h: 43,  frames: 1, fw: 17, fh: 43, fps: 0 },
    sleepShelf: { src: 'img/act123/sleep-shelf.png', w: 52, h: 57,  frames: 1, fw: 52, fh: 57, fps: 0 },
    sleepRug:   { src: 'img/act123/sleep-rug.png',   w: 7,  h: 10,  frames: 1, fw: 7,  fh: 10, fps: 0 },

    /* Gigapack bursts (unTied, attribution) — one-shot strips for boss
       impacts and the finale, re-sliced from the pack's horizontal rows
       into the site's vertical-strip convention. Drawn through
       NEU.fxBurst with p in [0,1]; falls back to nothing (callers keep
       their own juice/glow under it). */
    fxGigBoomO:{ src: IMG + 'vfx/GigBoomO.png', w: 64, h: 512, frames: 8,  fw: 64, fh: 64, fps: 0 },
    fxGigBoomV:{ src: IMG + 'vfx/GigBoomV.png', w: 96, h: 960, frames: 10, fw: 96, fh: 96, fps: 0 },
    fxGigHitY: { src: IMG + 'vfx/GigHitY.png',  w: 96, h: 672, frames: 7,  fw: 96, fh: 96, fps: 0 },
    fxGigHitV: { src: IMG + 'vfx/GigHitV.png',  w: 80, h: 480, frames: 6,  fw: 80, fh: 80, fps: 0 },
    fxGigCast: { src: IMG + 'vfx/GigCast.png',  w: 32, h: 448, frames: 14, fw: 32, fh: 32, fps: 0 },
    fxGigNova: { src: IMG + 'vfx/GigNova.png',  w: 32, h: 576, frames: 18, fw: 32, fh: 32, fps: 0 },
    fxGigMend: { src: IMG + 'vfx/GigMend.png',  w: 64, h: 1024, frames: 16, fw: 64, fh: 64, fps: 0 },
    fxGigWard: { src: IMG + 'vfx/GigWard.png',  w: 64, h: 1152, frames: 18, fw: 64, fh: 64, fps: 0 },
    fxGigBrim: { src: IMG + 'vfx/GigBrim.png',  w: 64, h: 1152, frames: 18, fw: 64, fh: 64, fps: 0 },
    fxGigOK:   { src: IMG + 'vfx/GigOK.png',    w: 40, h: 2400, frames: 60, fw: 40, fh: 40, fps: 0 },
    fxGigNO:   { src: IMG + 'vfx/GigNO.png',    w: 40, h: 2400, frames: 60, fw: 40, fh: 40, fps: 0 },
    fxGigRankA:{ src: IMG + 'vfx/GigRankA.png', w: 40, h: 2400, frames: 60, fw: 40, fh: 40, fps: 0 },
    fxGigRankB:{ src: IMG + 'vfx/GigRankB.png', w: 40, h: 2400, frames: 60, fw: 40, fh: 40, fps: 0 },
    fxGigRankC:{ src: IMG + 'vfx/GigRankC.png', w: 40, h: 2400, frames: 60, fw: 40, fh: 40, fps: 0 },
    fxGigRankS:{ src: IMG + 'vfx/GigRankS.png', w: 40, h: 2400, frames: 60, fw: 40, fh: 40, fps: 0 },
    fxGigThumb:{ src: IMG + 'vfx/GigThumb.png', w: 40, h: 2400, frames: 60, fw: 40, fh: 40, fps: 0 },
    /* gigapack looping smoke (ambient wisps) + bdragon holy strip (paladin
       smite). Holy is row 2 of sheet 00 re-sliced vertical; BDragon free
       tier = non-commercial only, fine while neu.ac stays free. */
    fxGigSmoke:{ src: IMG + 'vfx/GigSmoke.png', w: 64, h: 1024, frames: 16, fw: 64, fh: 64, fps: 5 },
    fxHolySmite:{ src: IMG + 'vfx/FxHoly.png',  w: 64, h: 832,  frames: 13, fw: 64, fh: 64, fps: 0 },

    /* FNF Week 6 pixel arrows (funkin.assets @724eba9, week6/images/weeb/pixelUI), OWNER-APPROVED FAN USE, NOT CLEARED.
       fnfArrows: 68x85 = 4 lane columns (left, down, up, right) x 5 rows of 17x17: row 0 static, row 1 note
       and first press pose, row 2 second press pose, rows 3/4 confirm. fnfEnds: 72x6 = 18 px per lane, 9 px body then 9 px cap.
       fps 0: rhythm.ts picks the cell; its own procedural sheet is the synchronous fallback until decode. */
    fnfArrows:{ src: IMG + 'fan/fnf-week6/arrows-pixels.png', w: 68, h: 85, frames: 5, cols: 4, fw: 17, fh: 17, fps: 0 },
    fnfEnds:  { src: IMG + 'fan/fnf-week6/arrowEndsNew.png', w: 72, h: 6, frames: 1, cols: 4, fw: 18, fh: 6, fps: 0 },

    /* One PNG per frame, sorted by trailing number — `cols`/`lin` cannot
       express that, so `seq` carries a filename template. NEU.seqReady
       resolves it through the SAME NEU.sheetImg cache: still one blitter,
       no second loader. `src` points at the first frame so the file-exists
       gate has a real path to check. fps 0: the caller owns the clock. */
    fanBox:  { src: IMG + 'fan/deltarune/box/frame-000.png',  seq: IMG + 'fan/deltarune/box/frame-%03d.png',
               w: 320, h: 240, frames: 1, seqFrames: 46,  fw: 320, fh: 240, fps: 0 },
    fanBg:   { src: IMG + 'fan/deltarune/bg/frame-000.png',   seq: IMG + 'fan/deltarune/bg/frame-%03d.png',
               w: 320, h: 240, frames: 1, seqFrames: 100, fw: 320, fh: 240, fps: 0 },
    fanIntro:{ src: IMG + 'fan/deltarune/intro/frame-000.png', seq: IMG + 'fan/deltarune/intro/frame-%03d.png',
               w: 320, h: 240, frames: 1, seqFrames: 158, fw: 320, fh: 240, fps: 0 }
  };

  /* THE DUNGEON (B5): its own map because none of these files ship yet, and fixes7 wants
     every NEU.sheets file on disk. Terraria's own sheets under their own names, drawn 1:1
     (Terraria art is already 2x2 per art pixel, so a 16 px tile is 8x8 art). Blocks frame
     on an 18 px stride (16 + 2 gutter), walls on 36 (32 + 4, drawn at -8,-8). Until the
     user drops a file in, that thing draws as a magenta box. The full list,
       with what each frame is for, is .opencode/plans/dungeon-sprites.md. `hit` is the
       NPC's own width/height (NPC.SetDefaults), in world px. */
  NEU.dgSheets = {
    dgBlue:    { src: IMG + 'terraria/Tiles_41.png',  w: 288, h: 270,  frames: 15, cols: 16, fw: 18, fh: 18, fps: 0 },
    dgGreen:   { src: IMG + 'terraria/Tiles_43.png',  w: 288, h: 270,  frames: 15, cols: 16, fw: 18, fh: 18, fps: 0 },
    dgPink:    { src: IMG + 'terraria/Tiles_44.png',  w: 288, h: 270,  frames: 15, cols: 16, fw: 18, fh: 18, fps: 0 },
    dgCrackB:  { src: IMG + 'terraria/Tiles_481.png', w: 288, h: 270,  frames: 15, cols: 16, fw: 18, fh: 18, fps: 0 },
    dgCrackG:  { src: IMG + 'terraria/Tiles_482.png', w: 288, h: 270,  frames: 15, cols: 16, fw: 18, fh: 18, fps: 0 },
    dgCrackP:  { src: IMG + 'terraria/Tiles_483.png', w: 288, h: 270,  frames: 15, cols: 16, fw: 18, fh: 18, fps: 0 },
    dgGrass:   { src: IMG + 'terraria/Tiles_2.png',   w: 288, h: 1980, frames: 110, cols: 16, fw: 18, fh: 18, fps: 0 },
    dgSpike:   { src: IMG + 'terraria/Tiles_48.png',  w: 234, h: 90,   frames: 5, cols: 13, fw: 18, fh: 18, fps: 0 },
    dgChain:   { src: IMG + 'terraria/Tiles_214.png', w: 234, h: 90,   frames: 5, cols: 13, fw: 18, fh: 18, fps: 0 },
    dgShelf:   { src: IMG + 'terraria/Tiles_19.png',  w: 486, h: 1260, frames: 70, cols: 27, fw: 18, fh: 18, fps: 0 },
    dgLantern: { src: IMG + 'terraria/Tiles_42.png',  w: 70,  h: 2016, frames: 56, fw: 70, fh: 36, fps: 0 },
    dgCandle:  { src: IMG + 'terraria/Tiles_49.png',  w: 36,  h: 22,   frames: 1, cols: 2, fw: 18, fh: 22, fps: 0 },
    dgBanner:  { src: IMG + 'terraria/Tiles_91.png',  w: 1998, h: 162, frames: 3, cols: 111, fw: 18, fh: 54, fps: 0 },
    dgBooks:   { src: IMG + 'terraria/Tiles_101.png', w: 1996, h: 142, frames: 2, fw: 1996, fh: 71, fps: 0 },
    dgPot:     { src: IMG + 'terraria/Tiles_28.png',  w: 108, h: 1332, frames: 37, cols: 3, fw: 36, fh: 36, fps: 0 },
    dgWallB:   { src: IMG + 'terraria/Wall_7.png',    w: 468, h: 180,  frames: 5, cols: 13, fw: 36, fh: 36, fps: 0 },
    dgWallG:   { src: IMG + 'terraria/Wall_98.png',   w: 468, h: 180,  frames: 5, cols: 13, fw: 36, fh: 36, fps: 0 },
    dgWallP:   { src: IMG + 'terraria/Wall_97.png',   w: 468, h: 180,  frames: 5, cols: 13, fw: 36, fh: 36, fps: 0 },
    dgKeeper:  { src: IMG + 'terraria/NPC_37.png',    w: 40,  h: 1176, frames: 21, fw: 40, fh: 56, fps: 0, hit: { w: 18, h: 40 } },
    /* the church's own foes: scripts/dungeon/build-foes.mjs paints them and prints these lines. A row is a frame, faces right; columns: the figure, its rim in front, its rim
       behind, what glows. clips: name: [first row, how many] */
    chSkull: { src: IMG + 'church/skull.png', w: 256, h: 896, frames: 16, cols: 4, fw: 64, fh: 56, hit: { w: 26, h: 28 }, clips: { idle: [0,4], warn: [4,3], hit: [7,3], hurt: [10,1], die: [11,5] } },
    chBones: { src: IMG + 'church/bones.png', w: 384, h: 1840, frames: 23, cols: 4, fw: 96, fh: 80, hit: { w: 18, h: 40 }, clips: { idle: [0,3], walk: [3,6], warn: [9,3], hit: [12,3], rest: [15,2], hurt: [17,1], die: [18,5] } },
    chCantor: { src: IMG + 'church/cantor.png', w: 352, h: 1360, frames: 17, cols: 4, fw: 88, fh: 80, hit: { w: 18, h: 40 }, clips: { idle: [0,4], warn: [4,3], hit: [7,2], rest: [9,2], hurt: [11,1], die: [12,5] } },
    chNecro: { src: IMG + 'church/necro.png', w: 416, h: 2112, frames: 22, cols: 4, fw: 104, fh: 96, hit: { w: 18, h: 40 }, clips: { idle: [0,4], warn: [4,3], hit: [7,3], blink: [10,4], rest: [14,2], hurt: [16,1], die: [17,5] } },
    chShade: { src: IMG + 'church/shade.png', w: 288, h: 1024, frames: 16, cols: 4, fw: 72, fh: 64, hit: { w: 19, h: 44 }, clips: { idle: [0,4], cower: [4,2], warn: [6,2], hit: [8,2], rest: [10,2], die: [12,4] } },
    chCenser: { src: IMG + 'church/censer.png', w: 224, h: 1176, frames: 21, cols: 4, fw: 56, fh: 56, hit: { w: 28, h: 28 }, clips: { swing: [0,21] } },
    chSexton: { src: IMG + 'church/sexton.png', w: 576, h: 3536, frames: 34, cols: 4, fw: 144, fh: 104, hit: { w: 32, h: 44 }, clips: { idle: [0,4], guard: [4,4], walk: [8,6], hammer: [14,5], charge: [19,6], toll: [25,5], stagger: [30,3], hurt: [33,1] } },
    chMaul: { src: IMG + 'church/maul.png', w: 288, h: 576, frames: 8, cols: 4, fw: 72, fh: 72, hit: { w: 22, h: 22 }, clips: { spin: [0,8] } },
    chArmour: { src: IMG + 'church/armour.png', w: 256, h: 3136, frames: 49, cols: 4, fw: 64, fh: 64, hit: { w: 16, h: 16 }, clips: { helm: [0,8], pauldron: [8,8], cuirass: [16,8], maul: [24,8], gauntlet: [32,8], greave: [40,8], tabard: [48,1] } },
    dgSkullG:  { src: IMG + 'terraria/NPC_289.png',   w: 52,  h: 384,  frames: 6, fw: 52, fh: 64, fps: 0, hit: { w: 40, h: 40 } },
    dgBonesR:  { src: IMG + 'terraria/NPC_269.png',   w: 46,  h: 842,  frames: 20, fw: 46, fh: 42, fps: 0, hit: { w: 18, h: 40 } },
    dgBonesH:  { src: IMG + 'terraria/NPC_277.png',   w: 50,  h: 842,  frames: 20, fw: 50, fh: 42, fps: 0, hit: { w: 18, h: 40 } },
    dgDiabol:  { src: IMG + 'terraria/NPC_285.png',   w: 42,  h: 168,  frames: 3, fw: 42, fh: 56, fps: 0, hit: { w: 18, h: 40 } },
    dgBoneLee: { src: IMG + 'terraria/NPC_287.png',   w: 44,  h: 896,  frames: 16, fw: 44, fh: 56, fps: 0, hit: { w: 18, h: 40 } },
    dgSpirit:  { src: IMG + 'terraria/NPC_288.png',   w: 28,  h: 102,  frames: 3, fw: 28, fh: 34, fps: 0, hit: { w: 20, h: 20 } },
    dgSniper:  { src: IMG + 'terraria/NPC_291.png',   w: 68,  h: 1260, frames: 21, fw: 68, fh: 60, fps: 0, hit: { w: 18, h: 40 } },
    dgTactic:  { src: IMG + 'terraria/NPC_292.png',   w: 60,  h: 1260, frames: 21, fw: 60, fh: 60, fps: 0, hit: { w: 18, h: 40 } },
    dgCommando:{ src: IMG + 'terraria/NPC_293.png',   w: 60,  h: 1200, frames: 20, fw: 60, fh: 60, fps: 0, hit: { w: 18, h: 40 } },
    dgFxBullet:{ src: IMG + 'vfx/FxBullet.png', w: 8,  h: 8,   frames: 1, fw: 8,  fh: 8,  fps: 0 },
    dgFxPellet:{ src: IMG + 'vfx/FxPellet.png', w: 8,  h: 8,   frames: 1, fw: 8,  fh: 8,  fps: 0 },
    dgFxSoul:  { src: IMG + 'vfx/FxSoul.png',   w: 12, h: 12,  frames: 1, fw: 12, fh: 12, fps: 0 },
    dgFxFlame: { src: IMG + 'vfx/FxFlame.png',  w: 12, h: 12,  frames: 1, fw: 12, fh: 12, fps: 0 },
    dgFxGhost: { src: IMG + 'vfx/FxGhost.png',  w: 12, h: 12,  frames: 1, fw: 12, fh: 12, fps: 0 },
    dgFxBolt:  { src: IMG + 'vfx/FxBolt.png',   w: 16, h: 16,  frames: 1, fw: 16, fh: 16, fps: 0 },
    dgFxFire:  { src: IMG + 'vfx/FxFire.png',   w: 128,h: 32,  frames: 4, fw: 32, fh: 32, fps: 0 },
    dgFxBoom:  { src: IMG + 'vfx/FxBoom.png',   w: 48, h: 48,  frames: 1, fw: 48, fh: 48, fps: 0 },
    dgLink:    { src: IMG + 'terraria/Chain.png',     w: 12,  h: 12,   frames: 1, fw: 12, fh: 12, fps: 0 },
    dgWheel:   { src: IMG + 'terraria/NPC_72.png',    w: 34,  h: 144,  frames: 4, fw: 34, fh: 36, fps: 0, hit: { w: 30, h: 30 } },
    dgSign:    { src: IMG + 'terraria/Tiles_55.png',  w: 180, h: 36,   frames: 1, cols: 5, fw: 36, fh: 36, fps: 0 },
    dgWarlock: { src: IMG + 'calamity/RenegadeWarlock.png', from: 'NPCs/Crags/RenegadeWarlock.png (npcFrameCount 4, 18x40)',
                 w: 30, h: 200, frames: 4, fw: 30, fh: 50, fps: 0, hit: { w: 18, h: 40 } },
    dgPhantom: { src: IMG + 'calamity/PhantomSpirit.png', from: 'NPCs/NormalNPCs/PhantomSpirit.png (npcFrameCount 3, 16x16)',
                 w: 16, h: 84, frames: 3, fw: 16, fh: 28, fps: 0, hit: { w: 16, h: 16 } },
    dgPhantomS:{ src: IMG + 'calamity/PhantomSpiritS.png', from: 'NPCs/NormalNPCs/PhantomSpiritS.png (sad, npcFrameCount 5, 32x80)',
                 w: 32, h: 400, frames: 5, fw: 32, fh: 80, fps: 0, hit: { w: 32, h: 80 } },
    dgPhantomM:{ src: IMG + 'calamity/PhantomSpiritM.png', from: 'NPCs/NormalNPCs/PhantomSpiritM.png (angry, npcFrameCount 5, 32x80)',
                 w: 32, h: 400, frames: 5, fw: 32, fh: 80, fps: 0, hit: { w: 32, h: 80 } },
    dgPhantomL:{ src: IMG + 'calamity/PhantomSpiritL.png', from: 'NPCs/NormalNPCs/PhantomSpiritL.png (happy, shoots, npcFrameCount 5, 32x80)',
                 w: 32, h: 400, frames: 5, fw: 32, fh: 80, fps: 0, hit: { w: 32, h: 80 } }
  };

  /* ── ONE blitter, and one image cache ──────────────────────────────
     This lives here rather than in engine.js because the manifest is
     what defines the contract, and because three modules need it
     against three different canvases: engine.js for entities,
     boss-scal.js and boss-polt.js for their own fights.

     It replaces four copies of the same frame formula and three copies
     of the same `img()` cache — and the copies are why `cols` did not
     exist: every one of them hardcoded a source x of 0, so a sheet with
     two columns had no way to say so and Calamitas drew both of her
     pose sets on top of each other.

     `o` accepts: frame (else the fps clock), col, scale, rot, glow,
     anchor ('feet' | 'centre'), alpha. Returns false when the image is
     not ready, so callers keep their own fallback. */
  var imgs = {};
  NEU.sheetImg = function (src) {
    if (imgs[src]) return imgs[src];
    var i: any = new Image();
    i.onerror = function () { i.__failed = true; };
    i.src = src;
    imgs[src] = i;
    return i;
  };

  NEU.sheetReady = function (sh) {
    if (!sh) return null;
    var im = NEU.sheetImg(sh.src);
    return (im.complete && im.naturalWidth && !im.__failed) ? im : null;
  };

  /* Filename-sorted frame sequences. Same cache, same ready contract as a
     grid sheet; only the source is per frame instead of a cell inside one
     file. Returns null until the requested frame has loaded, so callers
     keep their own fallback exactly as they do for a grid sheet. */
  function pad3(n) { n = n | 0; return (n < 10 ? '00' : n < 100 ? '0' : '') + n; }
  NEU.seqReady = function (sh, fr) {
    if (!sh || !sh.seq) return null;
    var im = NEU.sheetImg(sh.seq.replace('%03d', pad3(fr)));
    return (im.complete && im.naturalWidth && !im.__failed) ? im : null;
  };

  NEU.sheetDraw = function (ctx, key, x, y, o) {
    o = o || {};
    var sh = NEU.sheets[key];
    if (!sh) return false;
    /* a sequence is one frame per file, so its grid `frames` stays 1 and
       the loop length lives in seqFrames */
    var n = sh.seq ? (sh.seqFrames || 1) : (sh.frames || 1);
    var cols = sh.cols || 1;
    var clock = sh.fps ? (((o.now === undefined ? Date.now() : o.now) / (1000 / sh.fps)) | 0) : 0;
    /* cols is the whole point: source x moves across the sheet instead
       of being pinned at 0 */
    var col = ((o.col || 0) % cols + cols) % cols, fr, L;
    if (sh.lin) {
      /* column-major cells: frame L runs down column 0, then column 1 */
      L = (o.frame === undefined || o.frame === null) ? (clock % sh.idle) : (o.frame | 0);
      col = ((L / n) | 0) % cols; fr = L % n;
    } else {
      fr = (o.frame === undefined || o.frame === null) ? clock % n : (((o.frame % n) + n) % n);
    }
    var im, sxi, syi;
    if (sh.seq) {
      im = NEU.seqReady(sh, fr);
      if (!im) return false;
      sxi = 0; syi = 0;                 /* each file is already one frame */
    } else {
      im = NEU.sheetReady(sh);
      if (!im) return false;
      sxi = col * sh.fw; syi = fr * sh.fh;
    }
    var sc = o.scale || 1, fl = sc < 0;
    if (fl) sc = -sc;
    var dw = sh.fw * sc, dh = sh.fh * sc;
    ctx.save();
    ctx.translate(x, y);
    if (o.rot) ctx.rotate(o.rot);
    if (fl) ctx.scale(-1, 1);
    if (o.alpha !== undefined) ctx.globalAlpha = o.alpha;
    var dx = (-dw / 2) | 0;
    var dy = (o.anchor === 'feet' ? -dh : -dh / 2) | 0;
    ctx.drawImage(im, sxi, syi, sh.fw, sh.fh, dx, dy, dw | 0, dh | 0);
    if (o.glow) {
      /* the same art added over itself — what phase 2 is, and what the
         game does too */
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = (o.alpha === undefined ? 1 : o.alpha) * 0.5;
      ctx.drawImage(im, sxi, syi, sh.fw, sh.fh, dx, dy, dw | 0, dh | 0);
    }
    /* Separate glowmask FILES stacked additively on the same frame —
       Polterghast escalates by adding one per phase, which is how the
       fight shows a phase change without any new art. */
    if (o.glowKeys) {
      ctx.globalCompositeOperation = 'lighter';
      for (var g = 0; g < o.glowKeys.length; g++) {
        var gs = NEU.sheets[o.glowKeys[g]], gi = NEU.sheetReady(gs);
        if (!gi) continue;
        ctx.globalAlpha = 0.55;
        ctx.drawImage(gi, (col % (gs.cols || 1)) * gs.fw,
                      (fr % (gs.frames || 1)) * gs.fh, gs.fw, gs.fh,
                      dx, dy, dw | 0, dh | 0);
      }
    }
    ctx.restore();
    return true;
  };

  /* One-shot burst strips (Gigapack fxGig*): p in [0,1] walks the frames
     once, alpha fades over the last third. Returns false until the image
     is ready so callers keep their procedural burst underneath. */
  NEU.fxBurst = function (ctx, key, x, y, p, scale) {
    var sh = NEU.sheets[key], im;
    if (!sh || p === undefined || p < 0 || p > 1) return false;
    im = NEU.sheetReady(sh);
    if (!im) return false;
    var n = sh.frames || 1;
    var fr = Math.min(n - 1, (p * n) | 0);
    var sc = (scale || 1);
    var dw = sh.fw * sc, dh = sh.fh * sc;
    ctx.save();
    ctx.globalAlpha = p > 0.66 ? Math.max(0, (1 - p) / 0.34) : 1;
    ctx.drawImage(im, 0, fr * sh.fh, sh.fw, sh.fh,
                  ((x - dw / 2) | 0), ((y - dh / 2) | 0), dw | 0, dh | 0);
    ctx.restore();
    return true;
  };

  function pixiFrame(container, im, key, sx, sy, sw, sh, x, y, w, h, alpha, rotation, flip, blend) {
    var gfx = NEU.gfx, pixi = gfx.pixi;
    var texture = gfx.texture('shared/sheets/' + key + '/' + sx + '/' + sy + '/' + sw + '/' + sh, function () {
      var canvas = document.createElement('canvas'); canvas.width = sw; canvas.height = sh;
      var bc = canvas.getContext('2d');
      if (bc) { bc.imageSmoothingEnabled = false; bc.drawImage(im, sx, sy, sw, sh, 0, 0, sw, sh); }
      return canvas;
    });
    if (texture && texture.source) texture.source.scaleMode = 'nearest';
    var sprite = new pixi.Sprite(texture);
    sprite.position.set(x, y); sprite.rotation = rotation || 0;
    sprite.scale.set((flip ? -1 : 1) * w / sw, h / sh); sprite.alpha = alpha;
    if (blend) sprite.blendMode = 'add';
    container.addChild(sprite);
    return sprite;
  }
  NEU.sheetDrawPixi = function (container, key, x, y, o) {
    o = o || {};
    var sh = NEU.sheets[key]; if (!sh) return false;
    var n = sh.seq ? (sh.seqFrames || 1) : (sh.frames || 1), cols = sh.cols || 1;
    var clock = sh.fps ? (((o.now === undefined ? Date.now() : o.now) / (1000 / sh.fps)) | 0) : 0;
    var col = ((o.col || 0) % cols + cols) % cols, fr, L;
    if (sh.lin) { L = (o.frame === undefined || o.frame === null) ? (clock % sh.idle) : (o.frame | 0); col = ((L / n) | 0) % cols; fr = L % n; }
    else fr = (o.frame === undefined || o.frame === null) ? clock % n : (((o.frame % n) + n) % n);
    var im = sh.seq ? NEU.seqReady(sh, fr) : NEU.sheetReady(sh); if (!im) return false;
    var sx = sh.seq ? 0 : col * sh.fw, sy = sh.seq ? 0 : fr * sh.fh;
    var scale = o.scale || 1, flip = scale < 0; scale = Math.abs(scale);
    var dw = sh.fw * scale, dh = sh.fh * scale, dx = (-dw / 2) | 0, dy = (o.anchor === 'feet' ? -dh : -dh / 2) | 0;
    var parent = new NEU.gfx.pixi.Container(); parent.position.set(x, y); parent.rotation = o.rot || 0; if (flip) parent.scale.x = -1; container.addChild(parent);
    var imageKey = sh.seq ? sh.seq.replace('%03d', pad3(fr)) : sh.src;
    pixiFrame(parent, im, imageKey, sx, sy, sh.fw, sh.fh, dx, dy, dw | 0, dh | 0, o.alpha === undefined ? 1 : o.alpha, 0, false, false);
    if (o.glow) pixiFrame(parent, im, imageKey, sx, sy, sh.fw, sh.fh, dx, dy, dw | 0, dh | 0, (o.alpha === undefined ? 1 : o.alpha) * 0.5, 0, false, true);
    if (o.glowKeys) for (var g = 0; g < o.glowKeys.length; g++) {
      var gs = NEU.sheets[o.glowKeys[g]], gi = NEU.sheetReady(gs); if (!gi) continue;
      pixiFrame(parent, gi, gs.src, (col % (gs.cols || 1)) * gs.fw, (fr % (gs.frames || 1)) * gs.fh, gs.fw, gs.fh, dx, dy, dw | 0, dh | 0, 0.55, 0, false, true);
    }
    return true;
  };
  NEU.fxBurstPixi = function (container, key, x, y, p, scale) {
    var sh = NEU.sheets[key]; if (!sh || p === undefined || p < 0 || p > 1) return false;
    var im = NEU.sheetReady(sh); if (!im) return false;
    var fr = Math.min((sh.frames || 1) - 1, (p * (sh.frames || 1)) | 0), dw = sh.fw * (scale || 1), dh = sh.fh * (scale || 1);
    pixiFrame(container, im, sh.src, 0, fr * sh.fh, sh.fw, sh.fh, (x - dw / 2) | 0, (y - dh / 2) | 0, dw | 0, dh | 0, p > 0.66 ? Math.max(0, (1 - p) / 0.34) : 1, 0, false, false);
    return true;
  };

  /* Terraria-px -> site-px hitbox conversion. The site's arena is 700
     wide against the mod's much larger world, and the one fixed point
     of reference already in this file is the 224 Terraria px == 150
     site px proximity trigger on the fireblast/gigablast burst (both
     confirmed directly in SCalBrimstoneFireblast.cs /
     SCalBrimstoneGigablast.cs). 150 / 224 = 0.6696. B6 (fair hitboxes)
     reads `hitTerraria` off a manifest entry through this rather than
     re-deriving a ratio per entity. */
  NEU.TERRARIA_PX = 150 / 224;
  NEU.hitRadius = function (key, inset) {
    var sh = NEU.sheets[key];
    if (!sh || !sh.hitTerraria) return null;
    var w = sh.hitTerraria.w * NEU.TERRARIA_PX, h = sh.hitTerraria.h * NEU.TERRARIA_PX;
    return Math.min(w, h) / 2 * (inset === undefined ? 1 : inset);
  };

  /* SOURCE-ONLY. Big atlases that crops come out of. They must NEVER
     be referenced at runtime and must NEVER be deployed — the Tenna
     sheet alone is 1.6 MB, four times the weight of the entire rest
     of the site. Listed here so the build check can assert they are
     absent from the deploy.

     STILL RIP-SITE SOURCED (see the "items"/"characters" comment
     above) — unlike the Calamity set, these have no code-paired
     source available from this machine. */
  NEU.sheetSources = [
    'deltarune/sr-Tenna-273063.png',
    'deltarune/sr-Board_Games-274913.png',
    'deltarune/sr-Card_Castle-110766.png',
    'deltarune/sr-Purple_Cliffs-273345.png',
    'deltarune/sr-Scarlet_Forest-110841.png',
    'deltarune/sr-Tree_Tiles-111897.png',
    'deltarune/sr-Great_Board-110849.png',
    'deltarune/sr-Mancountry-273193.png',
    'undertale/sr-Undertale-Home_and_New_Home-76337.png',
    'undertale/sr-Undertale-Papyrus_and_Sans_House-77169.png',
    'terraria/sr-Terraria-Inventory_Back.png',
    'terraria/sr-Terraria-Item_10-IronAxe.png',
    'terraria/sr-Terraria-Item_5-Mushroom.png',
    'terraria/sr-Terraria-Item_662-RecallPotion.png'
  ];
})();

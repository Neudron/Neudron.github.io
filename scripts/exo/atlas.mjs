/* Source sheets -> img/act4/exo/*.png at half size (they are exact 2x pixel art, so nothing is lost; the run fails if one is not).
   node scripts/exo/atlas.mjs   sources: ~/.cache/exo-ref (Calamity Mod public repo, Wrath of the Machines). Add a line, run again. */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
const REF = process.env.HOME + '/.cache/exo-ref/', C = REF + 'calamity/NPCs/ExoMechs/', W = REF + 'wotm/Content/NPCs/ExoMechs/', OUT = path.resolve(import.meta.dirname, '../../img/act4/exo');
const LIST = {
  'th-head': W + 'Hades/HadesHead', 'th-head-glow': W + 'Hades/HadesHeadGlow', 'th-jaw-l': W + 'Hades/HadesJawLeft', 'th-jaw-r': W + 'Hades/HadesJawRight',
  'th-body1': C + 'Thanatos/ThanatosBody1', 'th-body1-glow': C + 'Thanatos/ThanatosBody1Glow', 'th-body2': C + 'Thanatos/ThanatosBody2', 'th-body2-glow': C + 'Thanatos/ThanatosBody2Glow',
  'th-tail': C + 'Thanatos/ThanatosTail', 'th-tail-glow': C + 'Thanatos/ThanatosTailGlow',
  ...Object.fromEntries(['Body1Part1', 'Body1Part2', 'Body1Part3', 'Body1Part4', 'Body2Part1', 'Body2Part2', 'Body2Part3'].flatMap((p) => ['Left', 'Right'].map((d) => ['th-plate-' + p.toLowerCase() + '-' + d[0].toLowerCase(), W + 'Hades/Plates/Hades' + p + d]))),
  'th-spine1': W + 'Hades/Plates/HadesBody1Spine', 'th-spine2': W + 'Hades/Plates/HadesBody2Spine',
  'ar-body': C + 'Ares/AresBody', 'ar-body-glow': C + 'Ares/AresBodyGlow', 'ar-body-rgb': W + 'Ares/Glowmasks/Body', 'ar-skull': W + 'Ares/AresSkull',
  ...Object.fromEntries(['AresArmTopPart1', 'AresArmTopPart2', 'AresArmTopPart2Glow', 'AresArmTopSegment', 'AresArmTopSegmentGlow', 'AresArmTopShoulder', 'AresArmTopShoulderGlow', 'AresBottomArmConnector', 'AresBottomArmPart1', 'AresBottomArmPart1Glow', 'AresBottomArmPart2', 'AresBottomArmPart2Glow', 'AresBottomArmShoulder', 'AresBottomArmShoulderGlow', 'AresLaserCannon', 'AresLaserCannonGlow', 'AresTeslaCannon', 'AresTeslaCannonGlow', 'AresPlasmaFlamethrower', 'AresPlasmaFlamethrowerGlow', 'AresGaussNuke', 'AresGaussNukeGlow'].map((n) => ['ar-' + n.slice(4).replace(/([a-z\d])([A-Z])/g, '$1-$2').toLowerCase(), C + 'Ares/' + n])),
  'ar-pulse-cannon': W + 'Ares/AresPulseCannon', 'ar-pulse-cannon-glow': W + 'Ares/AresPulseCannonGlow', 'ar-katana': W + 'Ares/AresEnergyKatana', 'ar-katana-glow': W + 'Ares/AresEnergyKatanaGlow',
  'artemis': W + 'ArtemisAndApollo/Textures/Artemis', 'artemis-glow': W + 'ArtemisAndApollo/Textures/ArtemisGlow', 'artemis-dead': W + 'ArtemisAndApollo/Textures/ArtemisDestroyed',
  'apollo': W + 'ArtemisAndApollo/Textures/Apollo', 'apollo-glow': W + 'ArtemisAndApollo/Textures/ApolloGlow', 'apollo-dead': W + 'ArtemisAndApollo/Textures/ApolloDestroyed',
  'draedon': C + 'Draedon', 'draedon-glow': C + 'DraedonGlowmask', 'draedon-projector': C + 'DraedonProjector', 'draedon-projector-glow': C + 'DraedonProjectorGlowmask', 'draedon-holo': C + 'HologramDraedon',
  ...Object.fromEntries(['ApolloMissile', 'ApolloPlasmaFireball', 'AresMissile', 'GaussNuke', 'GaussNukeGlow', 'HadesMine', 'HadesMissile', 'HadesMissileGlow', 'LingeringPlasmaFireball', 'SmallCannonLaser', 'SmallHadesSegmentExplosion', 'SmallTeslaSphere'].map((n) => ['p-' + n.replace(/([a-z\d])([A-Z])/g, '$1-$2').toLowerCase(), W + 'Projectiles/' + n]))
};
fs.mkdirSync(OUT, { recursive: true }); let bytes = 0;
for (const [name, src] of Object.entries(LIST)) {
  const f = src + '.png', o = path.join(OUT, name + '.png'); if (!fs.existsSync(f)) { console.log('MISSING', f); process.exitCode = 1; continue; }
  const d = execFileSync('magick', [f, '-background', 'black', '-alpha', 'remove', '(', '+clone', '-sample', '50%', '-sample', '200%', ')', '-metric', 'AE', '-compare', '-format', '%[distortion]', 'info:']).toString();
  if (Number(d) > 0) { console.log('NOT 2x', name, d); process.exitCode = 1; }
  execFileSync('magick', [f, '-sample', '50%', '-define', 'png:compression-level=9', '-strip', o]); bytes += fs.statSync(o).size;
}
console.log(Object.keys(LIST).length, 'sheets', (bytes / 1024).toFixed(0) + 'K');

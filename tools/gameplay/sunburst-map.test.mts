// End-to-end verification of SUNBURST CANYON (2400×2400 m desert map):
// terrain decode, all 13 POIs & colliders, breakable glass, ladders, ziplines, canyon thermal updraft,
// desert Tuk-Tuks & Helipads, loot spots, 12 Desert Mythics, and a live headless Battle Royale match!
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { POIS, WEAPONS } from "../../shared/world/map";
import { setActiveMap, SUNBURST_POIS } from "../../shared/world/maps";
import { Terrain } from "../../shared/world/terrain";
import { decodeTerrainFile, terrainRocks } from "../../shared/world/terrain-gen";
import { buildStaticWorld } from "../../shared/sim/static-world";
import { makeHit } from "../../shared/sim/world";
import { SUNBURST_POIS_DATA, SUNBURST_POI_BY_ID } from "../../shared/pois/sunburst/index";
import { lootSpots } from "../../shared/sim/loot-spots";
import { fleetSpots, isletSpots } from "../../shared/sim/tuk-spots";
import { heliPads, heliIslet } from "../../shared/sim/heli-spots";
import { activeZipLines, stepZip, zipAttach, ZIP, ZIP_ST, type ZipRider } from "../../shared/sim/zipline";
import { inUpdraft, updraftLift, UPDRAFT } from "../../shared/sim/updraft";
import { mythicIndexOfPoi, MYTHICS } from "../../shared/sim/mythic";
import { hotDropPoi } from "../../shared/sim/events-dyn";
import { Match, Phase } from "../../shared/sim/match";
import { glassPanes } from "../../shared/sim/glass";
import { bananaStands } from "../../shared/sim/economy";
import { currentSpread, makePlayer, makeInput, PS, SK, B as BTN } from "../../shared/sim/player";
import { stepPlayer } from "../../shared/sim/player.hot";
import { DT, WEAPON_DEFS } from "../../shared/sim/const";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

// 1. Activate Sunburst Canyon & load baked sunburst.bin
setActiveMap("sunburst-canyon");
assert.equal(POIS.length, 13, "Sunburst Canyon should have 13 POIs (12 named + lobby-islet)");
assert.equal(POIS[POIS.length - 1].id, "lobby-islet", "lobby-islet must remain last in POIS");

const binPath = path.join(root, "public/assets/terrain/sunburst.bin");
const raw = fs.readFileSync(binPath);
const td = decodeTerrainFile(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer);
assert.equal(td.res, 1201, "expected 1201×1201 terrain grid");
const terrain = new Terrain(td.heights, td.biome);

// Verify Emerald Oasis water basin is underwater and Mesa Citadel plateau is at 56 m
assert.ok(terrain.height(0, 40) < -1.5, `Emerald Oasis center should be underwater, got ${terrain.height(0, 40)}`);
assert.ok(Math.abs(terrain.height(-520, -600) - 56) < 0.1, `Mesa Citadel pad should be 56 m, got ${terrain.height(-520, -600)}`);
assert.ok(Math.abs(terrain.height(-420, -240) - 24) < 0.1, `Banana Pyramid pad should be 24 m, got ${terrain.height(-420, -240)}`);

// 2. Build deterministic StaticWorld + loot + vehicles + traversal
const { world, boxes, hash, climbs } = await buildStaticWorld(terrain, td);
assert.ok(boxes.length > 500, `expected >500 static colliders on Sunburst Canyon, got ${boxes.length}`);
assert.ok(hash !== 0, "worldHash must be non-zero");
assert.ok(climbs.length >= 4, `expected ≥4 climbable desert ladders, got ${climbs.length}`);
const panes = glassPanes(world);
assert.ok(panes.n >= 20, `expected ≥20 breakable glass panes, got ${panes.n}`);
console.log(`PASS  sunburst static world (${boxes.length} boxes, ${climbs.length} ladders, ${panes.n} glass panes, hash ${hash.toString(16)})`);

// 3. Ziplines (express speed + full ADS/scope/shooting verification), Thermal Updraft, Vehicles, Mythics & Hot Drop
const zips = activeZipLines();
assert.equal(zips.length, 6, "expected 6 Sunburst Canyon ziplines");
assert.ok(ZIP.VMIN >= 13.0 && ZIP.VMAX >= 46.0, `expected express zipline speeds, got VMIN=${ZIP.VMIN} VMAX=${ZIP.VMAX}`);
{
  // Verify a real downhill ride on the Mesa Citadel -> Banana Pyramid zipline reaches high express speed cleanly!
  const L = zips[1];
  const rider: ZipRider = {
    st: 0, x: L.ax, y: L.ya + 0.1, z: L.az, vx: 0, vy: 0, vz: 0,
    grounded: true, crouch: false, sprint: false, slope: false, swim: false, scoped: false,
    coyote: 0, jumpBuf: 0, airT: 0, fallV: 0,
  };
  assert.equal(zipAttach(rider), true, "rider should attach to Mesa -> Pyramid zipline pole");
  assert.equal(rider.st, ZIP_ST);
  let maxSpd = 0;
  for (let i = 0; i < 2400 && rider.st === ZIP_ST; i++) {
    stepZip(rider, 0, DT, 1, 2);
    maxSpd = Math.max(maxSpd, Math.hypot(rider.vx, rider.vy, rider.vz));
  }
  assert.ok(maxSpd > 17.0, `expected express downhill zip speed > 17.0 m/s, got ${maxSpd.toFixed(2)}`);
  assert.equal(rider.st, 0, "rider should arrive cleanly at far zipline pole");

  // Verify full aiming (ADS + sniper scope), accurate moving-tier spread, weapon firing, and minigun spin-up while riding PS.Zip!
  const p = makePlayer(0, 0, "zip-tester", false);
  p.x = L.ax; p.y = L.ya + 0.1; p.z = L.az;
  p.st = PS.Ground; p.grounded = true; p.infAmmo = true;
  p.slots[0] = { kind: SK.Weapon, id: WEAPONS.indexOf("ar"), rarity: 2, count: 1, mag: 30 };
  p.slots[1] = { kind: SK.Weapon, id: WEAPONS.indexOf("sniper"), rarity: 3, count: 1, mag: 4 };
  p.slots[2] = { kind: SK.Weapon, id: WEAPONS.indexOf("minigun"), rarity: 3, count: 1, mag: 80 };
  p.active = 0;
  const inp = makeInput();
  inp.buttons = BTN.USE;
  stepPlayer(p, inp, world, DT);
  assert.equal(p.st, PS.Zip, "player should attach to zipline via stepPlayer");
  // Aim + fire AR on zipline
  inp.buttons = BTN.SCOPE | BTN.FIRE;
  stepPlayer(p, inp, world, DT);
  assert.equal(p.st, PS.Zip);
  assert.equal(p.ads, true, "AR ADS must work while riding a zipline");
  assert.ok(p.fired > 0, "AR must fire while riding a zipline");
  const arZipSpread = currentSpread(p, WEAPON_DEFS.ar);
  assert.ok(arZipSpread < WEAPON_DEFS.ar.spread[2] * WEAPON_DEFS.ar.ads, `zipline ADS spread should use moving tier, got ${arZipSpread.toFixed(3)}`);
  // Switch to sniper, finish swap, and scope on zipline
  inp.slot = 1; inp.buttons = BTN.SCOPE;
  for (let i = 0; i < 40 && p.st === PS.Zip; i++) stepPlayer(p, inp, world, DT);
  assert.equal(p.st, PS.Zip);
  assert.equal(p.scoped, true, "Sniper scope must work while riding a zipline");
  assert.equal(p.ads, true, "Sniper ADS must stay active while scoped on a zipline");
  // Switch to Banana Shredder minigun, spin up & fire on zipline
  inp.slot = 2; inp.buttons = BTN.FIRE;
  let miniFired = false;
  for (let i = 0; i < 100 && p.st === PS.Zip; i++) {
    stepPlayer(p, inp, world, DT);
    if (p.fired > 0) miniFired = true;
  }
  assert.ok(miniFired, "Minigun spin-up & firing must work while riding a zipline");
}
assert.equal(UPDRAFT.x, -40);
assert.equal(UPDRAFT.z, -340);
assert.equal(inUpdraft(-40, 12, -340), true, "Redrock Canyon floor should trigger thermal updraft");
assert.ok(updraftLift(-40, 20, -340) > 0.8, "Thermal updraft should provide strong vertical lift");

const tuks = fleetSpots(world, 42);
const helis = heliPads(world, 42);
assert.ok(tuks.length >= 6, `expected ≥6 desert Tuk-Tuks, got ${tuks.length}`);
assert.ok(helis.length >= 2, `expected ≥2 desert Helipads, got ${helis.length}`);
assert.ok(isletSpots(world).length >= 1, "Sunburst warmup islet should have a Tuk-Tuk");
assert.ok(heliIslet(world).length >= 1, "Sunburst warmup islet should have a Helicopter");

for (let i = 0; i < SUNBURST_POIS.length - 1; i++) {
  const mk = mythicIndexOfPoi(i);
  assert.ok(mk >= 16 && mk < MYTHICS.length, `POI ${SUNBURST_POIS[i].id} missing desert mythic`);
}
const hd = hotDropPoi(42);
assert.ok(hd >= 0 && hd < SUNBURST_POIS.length - 1, `invalid hotDropPoi ${hd}`);

const ls = lootSpots(world);
assert.ok(ls.spots.length >= 150, `expected ≥150 canonical desert loot spots, got ${ls.spots.length}`);

// 3b. Verify ALL 12 Banana Stands spawn at easily reachable ground level (never atop pyramid apex, skull, or bastion roof!)
const stands = bananaStands(world);
assert.equal(stands.length, 12, `expected 12 Sunburst Banana Stands, got ${stands.length}`);
for (const s of stands) {
  const p = POIS[s.poi];
  const gh = terrain.height(s.x, s.z);
  assert.ok(Math.abs(s.y - gh) < 2.2, `Banana Stand at ${p.id} is too high above ground: y=${s.y.toFixed(2)} terrain=${gh.toFixed(2)}`);
}
// 3b2. Verify ZERO floating buildings/obelisks across ALL 13 Sunburst POIs!
// Every interior room must either sit directly on terrain OR be anchored by a solid foundation/bastion collider underneath all 4 corners.
for (const poi of SUNBURST_POIS_DATA) {
  for (const r of poi.INTERIOR_ROOMS) {
    const cy = Math.cos(r.yaw), sy = Math.sin(r.yaw);
    for (const sx of [-0.45, 0.45]) for (const sz of [-0.45, 0.45]) {
      const cx = r.x + sx * r.w * cy + sz * r.d * sy;
      const cz = r.z - sx * r.w * sy + sz * r.d * cy;
      const gh = terrain.height(cx, cz);
      const gap = r.y - gh;
      if (gap <= 0.35) continue;
      // Check if a solid foundation/bastion collider covers this corner down into the terrain!
      const supported = poi.colliders.some((b) =>
        Math.abs(b.c[0] - cx) <= b.h[0] + 0.6 &&
        Math.abs(b.c[2] - cz) <= b.h[2] + 0.6 &&
        b.c[1] + b.h[1] >= r.y - 0.15 &&
        b.c[1] - b.h[1] <= gh + 0.35
      );
      assert.ok(supported, `FLOATING building corner in ${poi.id} at (${cx.toFixed(1)}, ${cz.toFixed(1)}): floor y=${r.y.toFixed(2)}, terrain=${gh.toFixed(2)}, gap=${gap.toFixed(2)}`);
    }
  }
}
// Verify Lobby Islet obelisks, stalls & arch gate all sit solidly grounded on the 2.50 m sandbar!
{
  const isletPoi = SUNBURST_POI_BY_ID["lobby-islet"];
  for (const pc of isletPoi.pieces) {
    if (pc.mat === "hieroglyph" || pc.mat === "sandstone") {
      const bottom = pc.y - pc.h * 0.5;
      const gh = terrain.height(pc.x, pc.z);
      if (bottom <= gh + 0.35) continue;
      // Upper shaft / architrave must rest directly on a grounded pedestal or pillar collider below it!
      const onSupport = isletPoi.colliders.some((b) =>
        Math.abs(b.c[0] - pc.x) <= b.h[0] + pc.w * 0.5 &&
        Math.abs(b.c[2] - pc.z) <= b.h[2] + pc.d * 0.5 &&
        b.c[1] + b.h[1] >= bottom - 0.3 &&
        b.c[1] - b.h[1] <= gh + 0.35
      );
      assert.ok(onSupport, `FLOATING lobby-islet stone piece (${pc.mat}) at (${pc.x.toFixed(1)}, ${pc.z.toFixed(1)}): bottom=${bottom.toFixed(2)} > terrain=${gh.toFixed(2)}`);
    }
  }
}
// Verify ZERO floating / exposed-bottom terrain rocks across Sunburst Canyon
{
  const rocks = terrainRocks(td);
  assert.ok(rocks.length >= 150, `expected >=150 Sunburst terrain rocks, got ${rocks.length}`);
  for (const r of rocks) {
    if (r.kind === "stack") continue;
    const bot = r.y - r.sy * 0.5;
    const c = Math.cos(r.yaw), s = Math.sin(r.yaw);
    let minG = Infinity;
    for (const dx of [-r.sx * 0.42, 0, r.sx * 0.42]) {
      for (const dz of [-r.sz * 0.42, 0, r.sz * 0.42]) {
        minG = Math.min(minG, terrain.height(r.x + dx * c + dz * s, r.z - dx * s + dz * c));
      }
    }
    assert.ok(bot <= minG + 0.05, `FLOATING Sunburst rock (${r.kind}) at (${r.x.toFixed(1)}, ${r.z.toFixed(1)}): bottom=${bot.toFixed(2)} > minGround=${minG.toFixed(2)}`);
  }
}
// Verify Bone Ridge 2.0 rich detail counts (sculpted skeleton + excavation outpost)
assert.ok(SUNBURST_POI_BY_ID["bone-ridge"].pieces.length >= 260, `expected rich Bone Ridge 2.0 (>=260 pieces), got ${SUNBURST_POI_BY_ID["bone-ridge"].pieces.length}`);
console.log(`PASS  sunburst grounding & Bone Ridge 2.0 (${SUNBURST_POI_BY_ID["bone-ridge"].pieces.length} pieces, 0 floating buildings/obelisks)`);
console.log(`PASS  sunburst traversal, stands & loot (${zips.length} zips, ${stands.length} ground stands, ${tuks.length} tuks, ${helis.length} helis, ${ls.spots.length} loot spots)`);

// 3c. Real physics walkability check: walk a Kong capsule from bottom to top of EVERY major Sunburst staircase!
function walkStairTest(label: string, x0: number, y0: number, z0: number, x1: number, z1: number, minTopY: number) {
  const p = makePlayer(1, 0, "tester", false);
  p.st = PS.Ground; p.x = x0; p.y = y0 + 0.05; p.z = z0; p.grounded = true;
  const inp = makeInput();
  let maxY = p.y;
  for (let tick = 0; tick < 600; tick++) {
    const dx = x1 - p.x, dz = z1 - p.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.8 && p.y >= minTopY) break;
    // Note: in player.hot.ts forward (mz=+1) moves along (-sin(yaw), -cos(yaw))
    inp.yaw = Math.atan2(-dx, -dz);
    inp.mx = 0; inp.mz = 1; inp.buttons = BTN.SPRINT;
    stepPlayer(p, inp, world, DT);
    if (p.y > maxY) maxY = p.y;
  }
  assert.ok(maxY >= minTopY, `staircase "${label}" blocked! reached maxY=${maxY.toFixed(2)} (pos=${p.x.toFixed(1)},${p.y.toFixed(2)},${p.z.toFixed(1)}) < target ${minTopY}`);
}
walkStairTest("Banana Pyramid East", -420 + 38.5, 24, -240, -420 + 4.4, -240, 46.8);
walkStairTest("Banana Pyramid West", -420 - 38.5, 24, -240, -420 - 4.4, -240, 46.8);
walkStairTest("Mesa Citadel NW Bastion", -520 - 16, 56, -600 - 33.5, -520 - 34, -600 - 33.5, 64.6);
walkStairTest("Mesa Citadel SE Bastion", -520 + 16, 56, -600 + 33.5, -520 + 34, -600 + 33.5, 64.6);
walkStairTest("Mesa Citadel West Rampart", -520 - 27.5, 56, -600, -520 - 35.5, -600, 59.5);
walkStairTest("Dune Refinery Catwalk", 490 + 15.8, 16, -290 - 10, 490 - 1, -290 - 10, 26.2);
walkStairTest("Solar Spire Deck", 220 + 24, 32, -560, 220 + 6.5, -560, 41.9);
walkStairTest("Skyship Wreck Ramp", -540, 10, 290 - 47, -540, 290 - 20, 22.2);
walkStairTest("Scorpion Arch West Crown", -220 - 50, 22, 490, -220 - 6, 490, 39.4);
walkStairTest("Scorpion Arch East Crown", -220 + 50, 22, 490, -220 + 6, 490, 39.4);
walkStairTest("Bone Ridge East Gantry", -740 + 16, 18, -60 + 1, -740 + 16, -60 - 12, 22.2);
walkStairTest("Bone Ridge West Gantry", -740 - 16, 18, -60 + 1, -740 - 16, -60 - 12, 22.2);
walkStairTest("Bone Ridge East -> Ribcage Bridge", -740 + 15.2, 22.38, -60 - 15, -740 + 4, -60 - 15, 23.85);
walkStairTest("Bone Ridge West -> Ribcage Bridge", -740 - 15.2, 22.38, -60 - 15, -740 - 4, -60 - 15, 23.85);
walkStairTest("Redrock North Bastion Stairs", -40 + 28, terrain.height(-40 + 28, -340 - 43), -340 - 43, -40 + 28, -340 - 59, 26.2);
walkStairTest("Redrock South Bastion Stairs", -40 - 24, terrain.height(-40 - 24, -340 + 21), -340 + 21, -40 - 24, -340 + 49, 26.2);
walkStairTest("Redrock Bridge South Rim Walk-On", -40 + 18, terrain.height(-40 + 18, -340 + 79), -340 + 79, -40 + 18, -340 + 68, 19.7);
// Building exterior roofStairs (Mesa Citadel Keep: lx=-8, lz=-8, w=21, d=16, h=5.5, yaw=0 -> +X wall at x=-520+3.55)
walkStairTest("Building roofStairs (Citadel Keep)", -520 + 3.55, 56, -600 - 14.5, -520 + 3.55, -600 - 3.8, 61.6);
console.log("PASS  sunburst staircase physics walkability (18/18 staircases climbed to top)");

// 3d. Real physics ladder climb check: walk from ground/deck into EVERY Sunburst tower ladder, grab, climb & mantle cleanly onto top platform!
const LADDER_NAMES = [
  "Sunburst Bazaar Minaret",
  "Cactus Gulch Water Tower",
  "Mirage Docks Lighthouse",
  "Dune Refinery Derrick (Lower)",
  "Dune Refinery Derrick (Upper)",
  "Solar Spire Summit",
  "Bone Ridge Water Tower",
  "Mesa Citadel NE Bastion",
  "Mesa Citadel SW Bastion",
];
assert.equal(world.climbs.length, LADDER_NAMES.length, `expected ${LADDER_NAMES.length} climbable tower ladders, got ${world.climbs.length}`);
for (let i = 0; i < world.climbs.length; i++) {
  const c = world.climbs[i], name = LADDER_NAMES[i];
  const gh = terrain.height(c.x + c.nx * 1.6, c.z + c.nz * 1.6);
  const startDist = c.y0 > gh + 2.5 ? 0.72 : 1.8;
  const p = makePlayer(2 + i, 0, "climber", false);
  p.st = PS.Ground; p.x = c.x + c.nx * startDist; p.y = c.y0 + 0.05; p.z = c.z + c.nz * startDist; p.grounded = true;
  const inp = makeInput();
  // Forward (-sin yaw, -cos yaw) pointing straight into the ladder face (-nx, -nz)
  inp.yaw = Math.atan2(c.nx, c.nz);
  inp.pitch = 0.2;
  let grabbed = false, mantled = false, landed = false;
  for (let tick = 0; tick < 800; tick++) {
    if (!landed) {
      inp.mz = 1; inp.mx = 0; inp.buttons = BTN.SPRINT;
      stepPlayer(p, inp, world, DT);
      if (p.st === PS.Climb) grabbed = true;
      if (p.st === PS.Mantle) mantled = true;
      if (mantled && p.st === PS.Ground && p.grounded && p.y >= c.y1 - 0.3) landed = true;
    } else {
      // Stop pushing once on the platform and verify we stay solidly grounded on top (never pushed back off!)
      inp.mz = 0; inp.mx = 0; inp.buttons = 0;
      for (let s = 0; s < 20; s++) stepPlayer(p, inp, world, DT);
      break;
    }
  }
  assert.ok(grabbed, `ladder "${name}" UNREACHABLE from bottom (startDist=${startDist}, end=${p.x.toFixed(2)},${p.y.toFixed(2)},${p.z.toFixed(2)})`);
  assert.ok(mantled, `ladder "${name}" failed to reach top lip (y=${p.y.toFixed(2)} vs y1=${c.y1})`);
  assert.ok(landed && p.grounded && Math.abs(p.y - c.y1) <= 0.30, `ladder "${name}" failed to land on top platform! st=${p.st} grounded=${p.grounded} y=${p.y.toFixed(2)} vs y1=${c.y1} pos=(${p.x.toFixed(2)},${p.z.toFixed(2)})`);
}
console.log(`PASS  sunburst tower ladder physics climbability (${world.climbs.length}/${world.climbs.length} towers climbed & topped out cleanly)`);

// 3e. Solid dome collision check: every Sunburst dome must have solid colliders AND block a player from walking through!
{
  const domePieces = SUNBURST_POIS_DATA.flatMap((poi) => poi.pieces.filter((pc) => pc.shape === "dome"));
  assert.ok(domePieces.length >= 10, `expected ≥10 Sunburst domes, got ${domePieces.length}`);
  for (const d of domePieces) {
    assert.equal(d.collide, true, `dome at (${d.x.toFixed(1)}, ${d.y.toFixed(1)}, ${d.z.toFixed(1)}) has collide=false!`);
  }
  // Walk a player on the Mesa Citadel Keep rooftop straight toward the central copper dome — must be blocked outside its radius!
  const keepDome = SUNBURST_POI_BY_ID["mesa-citadel"].pieces.find((pc) => pc.shape === "dome")!;
  const p = makePlayer(99, 0, "dome-tester", false);
  const startR = keepDome.w * 0.5 + 2.2;
  p.st = PS.Ground; p.x = keepDome.x + startR; p.y = keepDome.y - 0.5; p.z = keepDome.z; p.grounded = true;
  const inp = makeInput();
  inp.yaw = Math.atan2(1, 0); // -X toward dome center
  inp.mz = 1; inp.buttons = BTN.SPRINT;
  for (let i = 0; i < 120; i++) stepPlayer(p, inp, world, DT);
  const distToCenter = Math.hypot(p.x - keepDome.x, p.z - keepDome.z);
  assert.ok(distToCenter >= keepDome.w * 0.45, `player walked through rooftop dome! dist=${distToCenter.toFixed(2)} < ${(keepDome.w * 0.45).toFixed(2)}`);
  // Also drop a player directly onto the Emerald Oasis Shrine dome crown — must land on top of the dome, not fall through!
  const oasisDome = SUNBURST_POI_BY_ID["emerald-oasis"].pieces.find((pc) => pc.shape === "dome")!;
  const p2 = makePlayer(100, 0, "dome-drop", false);
  p2.st = PS.Ground; p2.x = oasisDome.x; p2.y = oasisDome.y + oasisDome.h + 1.5; p2.z = oasisDome.z; p2.grounded = false;
  const inp2 = makeInput();
  for (let i = 0; i < 120; i++) stepPlayer(p2, inp2, world, DT);
  assert.ok(p2.grounded && p2.y >= oasisDome.y + oasisDome.h * 0.85, `player fell through Oasis Shrine dome! y=${p2.y.toFixed(2)} vs apex ${(oasisDome.y + oasisDome.h).toFixed(2)}`);
  console.log(`PASS  sunburst solid domes (${domePieces.length}/${domePieces.length} domes solid, rooftop walk blocked at r=${distToCenter.toFixed(2)}m, shrine crown landed at y=${p2.y.toFixed(2)}m)`);
}

// 3f. Exact circular (non-square) collision around round structures: domes, water towers & refinery silos!
{
  const checkDiagApproach = (label: string, cx: number, cz: number, floorY: number, visualR: number, startOff: number) => {
    const p = makePlayer(101, 0, "round-tester", false);
    const invSqrt2 = Math.SQRT1_2;
    p.st = PS.Ground; p.x = cx + startOff * invSqrt2; p.y = floorY + 0.05; p.z = cz + startOff * invSqrt2; p.grounded = true;
    const inp = makeInput();
    // Walk straight inward along 45° diagonal (-1, -1) toward center (cx, cz)
    inp.yaw = Math.atan2(1, 1);
    inp.mz = 1; inp.buttons = BTN.SPRINT;
    for (let i = 0; i < 160; i++) stepPlayer(p, inp, world, DT);
    const r = Math.hypot(p.x - cx, p.z - cz);
    const expectedR = visualR + 0.38; // PLAYER_R ≈ 0.38 m
    const oldSquareCornerR = visualR * Math.SQRT2 + 0.38;
    assert.ok(r >= visualR + 0.25 && r <= expectedR + 0.20,
      `${label}: diagonal walk stopped at r=${r.toFixed(2)}m (expected ~${expectedR.toFixed(2)}m, old square AABB corner was ${oldSquareCornerR.toFixed(2)}m)`);
    return r;
  };
  // 1) Cactus Gulch water tower barrel (w=5.8 -> r=2.90m, platform top y=11+11.3=22.3m)
  const gulchTank = SUNBURST_POI_BY_ID["cactus-gulch"].pieces.find((pc) => pc.shape === "cyl" && pc.w > 5.0)!;
  const rTank = checkDiagApproach("Cactus Gulch Water Tower", gulchTank.x, gulchTank.z, 11 + 11.3, gulchTank.w * 0.5, 4.4);
  // 2) Emerald Oasis villa rooftop dome + drum (w=5.9 drum -> r=2.95m)
  const oasisVillaDrum = SUNBURST_POI_BY_ID["emerald-oasis"].pieces.find((pc) => pc.shape === "cyl" && Math.abs(pc.w - 5.9) < 0.25)!;
  const rDome = checkDiagApproach("Emerald Oasis Villa Dome", oasisVillaDrum.x, oasisVillaDrum.z, oasisVillaDrum.y - oasisVillaDrum.h * 0.5, oasisVillaDrum.w * 0.5, 5.2);
  // 3) Dune Refinery giant 13.5 m silo (r=6.75m -> old square corner stuck out 2.80 m into thin air!)
  const silo = SUNBURST_POI_BY_ID["dune-refinery"].pieces.find((pc) => pc.shape === "cyl" && pc.w > 13.0)!;
  const rSilo = checkDiagApproach("Dune Refinery Silo", silo.x, silo.z, 16, silo.w * 0.5, 11.5);
  // 4) Bullet raycast grazing outside the 45° diagonal curve of the silo (inside the old square AABB!) must NOT hit invisible air
  const hit = makeHit();
  const sR = silo.w * 0.5;
  const graze = sR + 0.25;
  const gx = silo.x + graze * Math.SQRT1_2, gz = silo.z + graze * Math.SQRT1_2;
  world.raycast(gx - 8 * Math.SQRT1_2, silo.y, gz + 8 * Math.SQRT1_2, Math.SQRT1_2, 0, -Math.SQRT1_2, 16, hit, true);
  assert.ok(!hit.hit || Math.hypot(hit.x - silo.x, hit.z - silo.z) > sR + 1.5,
    `bullet hit phantom square corner of silo! hit at dist=${Math.hypot(hit.x - silo.x, hit.z - silo.z).toFixed(2)}m vs R=${sR.toFixed(2)}m`);
  // Direct ray into the silo curved wall must hit right at radius sR with radial normal!
  world.raycast(silo.x + 12 * Math.SQRT1_2, silo.y, silo.z + 12 * Math.SQRT1_2, -Math.SQRT1_2, 0, -Math.SQRT1_2, 16, hit, true);
  assert.ok(hit.hit && Math.abs(Math.hypot(hit.x - silo.x, hit.z - silo.z) - sR) < 0.05,
    `direct diagonal ray missed silo wall! hit=${hit.hit} r=${Math.hypot(hit.x - silo.x, hit.z - silo.z).toFixed(2)} vs ${sR.toFixed(2)}`);
  console.log(`PASS  sunburst exact circular colliders (water-tower r=${rTank.toFixed(2)}m, oasis-dome r=${rDome.toFixed(2)}m, silo r=${rSilo.toFixed(2)}m, raycast exact)`);
}

// 4. Headless Battle Royale Match simulation on Sunburst Canyon!
const match = new Match({ seed: 42, mode: "trios", world, warmupS: 2, humans: [] });
match.startNow();
let sawPlane = false, sawPlay = false;
const totalTicks = Math.round(95 / DT);
for (let t = 0; t < totalTicks; t++) {
  match.ev.reset();
  match.step(DT);
  if (match.phase === Phase.Plane) sawPlane = true;
  if (match.phase === Phase.Play) sawPlay = true;
}
assert.ok(sawPlane, "match never entered Plane phase");
assert.ok(sawPlay, "match never entered Play phase");
let finiteOk = true, armed = 0;
for (const p of match.players) {
  if (!Number.isFinite(p.x) || !Number.isFinite(p.y) || !Number.isFinite(p.z)) finiteOk = false;
  if (p.slots.some((s) => s.kind === 1)) armed++;
}
assert.ok(finiteOk, "found non-finite player coordinates during Sunburst Canyon match");
assert.ok(armed >= 20, `expected ≥20 armed bots after landing on Sunburst Canyon, got ${armed}`);
console.log(`PASS  sunburst headless match (phase=${match.phase}, armed=${armed}/${match.players.length}, chests=${match.chests.length}, vehs=${match.vehs.list.length})`);

// 5. Switch back to Kong Island cleanly
setActiveMap("kong-island");
assert.equal(POIS.length, 17, "switching back to kong-island must restore 17 POIs");
console.log("PASS  map switch roundtrip (sunburst-canyon -> kong-island)");

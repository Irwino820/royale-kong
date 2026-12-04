// Bake Sunburst Canyon far impostors (KRFI v1) directly from shared/pois/sunburst/index.ts.
// Writes public/assets/far-sunburst/<id>.bin, index.json, and provenance.json.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as THREE from "three";
import { MeshoptSimplifier } from "meshoptimizer";
import { SUNBURST_POIS_DATA, type DesertMat, type PieceShape } from "../../shared/pois/sunburst/index";
import { binHash } from "./far-hash.mts";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const OUT_DIR = path.join(root, "public/assets/far-sunburst");
fs.mkdirSync(OUT_DIR, { recursive: true });

const MAT_HEX: Record<DesertMat, number> = {
  sandstone: 0xd9b378, hieroglyph: 0xe2c184, gold: 0xf4be32, adobe: 0xe3c396,
  terracotta: 0xcf6c42, awning: 0xd85d3c, timber: 0xc99f70, darkwood: 0x6f4728,
  crate: 0xb67e42, metal: 0xbec5cc, rust: 0xba6a40, solar: 0x204778,
  glass: 0x7bc2d0, redrock: 0xb85530, bone: 0xe6ddc8, cactus: 0x3b8c42,
  canvas: 0xe5cfa8, glow: 0xffd258, turquoise: 0x1c8c94, crimson: 0xad282c,
  copper: 0xbe7040, iron: 0x3a3f45, plaster: 0xefe1c8, water: 0x2ec8cf,
  rug: 0x9c2c30, sandbag: 0xb0946a, fire: 0xd65410, chrome: 0xdbe2ea,
};

const GEOS: Record<PieceShape, THREE.BufferGeometry> = {
  box: new THREE.BoxGeometry(1, 1, 1),
  cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 10),
  cone: new THREE.ConeGeometry(0.5, 1, 10),
  pyramid: new THREE.ConeGeometry(0.7071, 1, 4),
  sphere: new THREE.SphereGeometry(0.5, 10, 8),
  dome: new THREE.SphereGeometry(0.5, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.5),
  torus: new THREE.TorusGeometry(0.5, 0.045, 5, 12),
};

const hexToLin = (hex: number): [number, number, number] => [
  Math.pow(((hex >> 16) & 255) / 255, 2.2),
  Math.pow(((hex >> 8) & 255) / 255, 2.2),
  Math.pow((hex & 255) / 255, 2.2),
];

function encodeKrfi(pos: number[], col: number[], idx: number[]): Buffer {
  const n = pos.length / 3;
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) {
    lo[c] = Math.min(lo[c], pos[i * 3 + c]);
    hi[c] = Math.max(hi[c], pos[i * 3 + c]);
  }
  const size = lo.map((v, c) => Math.max(hi[c] - v, 1e-3));
  const wide = n > 65535, head = 40, posB = n * 6, colOff = head + Math.ceil(posB / 4) * 4, idxOff = colOff + n * 4;
  const buf = Buffer.alloc(idxOff + idx.length * (wide ? 4 : 2));
  buf.write("KRFI", 0, "ascii");
  buf.writeUInt32LE(1, 4);
  buf.writeUInt32LE(n, 8);
  buf.writeUInt32LE(idx.length, 12);
  for (let c = 0; c < 3; c++) { buf.writeFloatLE(lo[c], 16 + c * 4); buf.writeFloatLE(size[c], 28 + c * 4); }
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) {
    buf.writeUInt16LE(Math.round(((pos[i * 3 + c] - lo[c]) / size[c]) * 65535), head + (i * 3 + c) * 2);
  }
  const srgb = (v: number) => Math.round(Math.min(1, Math.max(0, Math.pow(Math.max(0, v), 1 / 2.2))) * 255);
  for (let i = 0; i < n; i++) {
    for (let c = 0; c < 3; c++) buf.writeUInt8(srgb(col[i * 3 + c]), colOff + i * 4 + c);
    buf.writeUInt8(255, colOff + i * 4 + 3);
  }
  for (let i = 0; i < idx.length; i++) {
    if (wide) buf.writeUInt32LE(idx[i], idxOff + i * 4);
    else buf.writeUInt16LE(idx[i], idxOff + i * 2);
  }
  return buf;
}

await MeshoptSimplifier.ready;
const TARGET_TRIS = 6000;
const m4 = new THREE.Matrix4(), vPos = new THREE.Vector3(), quat = new THREE.Quaternion(), scl = new THREE.Vector3(), eul = new THREE.Euler(0, 0, 0, "YXZ"), tmp = new THREE.Vector3();
const index: { version: number; pois: Record<string, { hash: string; bin: string; tris: number; bytes: number }> } = { version: 1, pois: {} };

for (const poi of SUNBURST_POIS_DATA) {
  if (poi.id === "lobby-islet") continue;
  const rawPos: number[] = [], rawCol: number[] = [], rawIdx: number[] = [];
  for (const p of poi.pieces) {
    if (p.mat === "glass" || p.mat === "fire") continue;
    // Skip tiny trim pieces invisible from >250 m away
    if (Math.max(p.w, p.h, p.d) < 0.7 && p.w * p.h * p.d < 0.15) continue;
    const g = GEOS[p.shape];
    const P = g.attributes.position as THREE.BufferAttribute;
    const I = g.index!;
    const rgb = hexToLin(MAT_HEX[p.mat]);
    vPos.set(p.x, p.y, p.z);
    if (p.yaw || p.pitch || p.roll) { eul.set(p.pitch ?? 0, p.yaw ?? 0, p.roll ?? 0, "YXZ"); quat.setFromEuler(eul); }
    else quat.identity();
    scl.set(p.w, p.h, p.d);
    m4.compose(vPos, quat, scl);
    const base = rawPos.length / 3;
    for (let i = 0; i < P.count; i++) {
      tmp.fromBufferAttribute(P, i).applyMatrix4(m4);
      rawPos.push(tmp.x, tmp.y, tmp.z);
      rawCol.push(rgb[0], rgb[1], rgb[2]);
    }
    for (let i = 0; i < I.count; i++) rawIdx.push(base + I.getX(i));
  }
  // Weld identical position+colour vertices
  const keys = new Map<string, number>(), remap = new Uint32Array(rawPos.length / 3);
  const wPos: number[] = [], wCol: number[] = [];
  for (let i = 0; i < remap.length; i++) {
    const k = `${Math.round(rawPos[i * 3] * 200)},${Math.round(rawPos[i * 3 + 1] * 200)},${Math.round(rawPos[i * 3 + 2] * 200)}|${Math.round(rawCol[i * 3] * 255)},${Math.round(rawCol[i * 3 + 1] * 255)},${Math.round(rawCol[i * 3 + 2] * 255)}`;
    let j = keys.get(k);
    if (j === undefined) {
      j = keys.size; keys.set(k, j);
      wPos.push(rawPos[i * 3], rawPos[i * 3 + 1], rawPos[i * 3 + 2]);
      wCol.push(rawCol[i * 3], rawCol[i * 3 + 1], rawCol[i * 3 + 2]);
    }
    remap[i] = j;
  }
  const tri: number[] = [];
  for (let t = 0; t < rawIdx.length; t += 3) {
    const a = remap[rawIdx[t]], b = remap[rawIdx[t + 1]], c = remap[rawIdx[t + 2]];
    if (a !== b && b !== c && a !== c) tri.push(a, b, c);
  }
  const P32 = new Float32Array(wPos), C32 = new Float32Array(wCol);
  const srcTris = tri.length / 3;
  const kept = srcTris > TARGET_TRIS
    ? MeshoptSimplifier.simplifyWithAttributes(new Uint32Array(tri), P32, 3, C32, 3, [0.5, 0.5, 0.5], null, TARGET_TRIS * 3, 0.004, ["Permissive"])[0]
    : new Uint32Array(tri);
  const used = new Map<number, number>(), fPos: number[] = [], fCol: number[] = [], fIdx: number[] = [];
  for (const v of kept) {
    let n = used.get(v);
    if (n === undefined) { n = used.size; used.set(v, n); fPos.push(P32[v * 3], P32[v * 3 + 1], P32[v * 3 + 2]); fCol.push(C32[v * 3], C32[v * 3 + 1], C32[v * 3 + 2]); }
    fIdx.push(n);
  }
  const bin = encodeKrfi(fPos, fCol, fIdx);
  fs.writeFileSync(path.join(OUT_DIR, `${poi.id}.bin`), bin);
  const bh = binHash(bin);
  index.pois[poi.id] = { hash: bh, bin: bh, tris: fIdx.length / 3, bytes: bin.length };
  console.log(`${poi.id}: ${srcTris} → ${fIdx.length / 3} tris (${(bin.length / 1024).toFixed(1)} KB)`);
}

fs.writeFileSync(path.join(OUT_DIR, "index.json"), JSON.stringify(index, null, 2) + "\n");
fs.writeFileSync(path.join(OUT_DIR, "provenance.json"), JSON.stringify({
  source: "Baked by tools/world/bake-far-sunburst.mts from this repository's own Sunburst Canyon POI definitions (shared/pois/sunburst/index.ts): merged, simplified geometry with each desert material's colour baked into vertex colours.",
  licence: "MIT (the project's own work, see LICENSE)",
  regenerate: "npx tsx tools/world/bake-far-sunburst.mts",
}, null, 2) + "\n");
console.log("Wrote public/assets/far-sunburst/ (" + Object.keys(index.pois).length + " POIs)");

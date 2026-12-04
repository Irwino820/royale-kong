// Full-screen Toon loading screen shown when entering a match while remaining POIs, textures,
// shaders, or weapon/actor prefabs finish streaming & warming up. Matches #kr-loading in index.html
// and adapts automatically to the active map (Kong Island vs Sunburst Canyon).
import { POIS } from "../../shared/world/map";
import { activeMapInfo, isSunburst } from "../../shared/world/maps";

const STYLE_ID = "kr-preparing-style";

interface LoadTip {
  eyebrow: string;
  title: string;
  text: string;
}

const COMMON_TIPS: readonly LoadTip[] = [
  { eyebrow: "Combat tip", title: "Headshots count", text: "Aim for the crown — headshots deal maximum bonus damage at every range." },
  { eyebrow: "Arsenal tip", title: "Banana Shredder", text: "Hold Aim to pre-spin the barrels before peeking a corner for instant fire." },
  { eyebrow: "Tactical tip", title: "Hot Drop POI", text: "Look for the golden zone on the map — double Banana Cash on chests and eliminations." },
  { eyebrow: "Utility tip", title: "Smoke & Grapple", text: "Pop Smoke to break sniper sightlines, or Vine Grapple onto high roofs to flank." },
  { eyebrow: "Squad tip", title: "Tactical Pings", text: "Middle-click to mark loot or enemies. Double-tap to broadcast a danger alert." },
  { eyebrow: "Resurgence", title: "Stay in the fight", text: "While a squadmate survives, eliminated kongs redeploy from the sky automatically." },
];

const KONG_TIPS: readonly LoadTip[] = [
  { eyebrow: "Kong Island", title: "Volcano High Ground", text: "Ripe Peak towers over the jungle — grab a zipline or glider for fast rotations." },
  { eyebrow: "Kong Island", title: "Mango Market", text: "Every flat town roof has an interior stair house. Watch skylights and alleys." },
];

const SUNBURST_TIPS: readonly LoadTip[] = [
  { eyebrow: "Sunburst Canyon", title: "Thermal Updraft", text: "Dive into Redrock Canyon's glowing thermal geyser to launch sky-high on your glider." },
  { eyebrow: "Sunburst Canyon", title: "Express Ziplines", text: "Desert ziplines run 30% faster — and you can aim and fire while riding across gorges." },
  { eyebrow: "Sunburst Canyon", title: "Emerald Oasis", text: "Rich loot rings the turquoise lagoon, but the open piers draw crossfire from every villa." },
];

const CSS = `
#kr-preparing{
  --kong-bg:#071422;--kong-surface-raised:#17405A;--kong-outline:#04101A;
  --kong-text:#FFF8E7;--kong-text-muted:#A9C6DA;--kong-accent:#FFD21A;
  --kong-accent-light:#FFE45C;--kong-accent-shade:#F2B800;
  --kong-font-display:"Lilita One","Arial Black",sans-serif;
  --kong-font-ui:"Nunito","Segoe UI",sans-serif;
  --tu:max(0.5px,min(calc(100vh / 1080),calc(100vw / 1920)));
  position:fixed;inset:0;z-index:95;overflow:hidden;background:var(--kong-bg);color:var(--kong-text);
  font-family:var(--kong-font-ui);font-variant-numeric:tabular-nums;pointer-events:auto;
  user-select:none;-webkit-user-select:none;opacity:0;transition:opacity 220ms ease;
}
#kr-preparing.in{opacity:1}
#kr-preparing.out{opacity:0;pointer-events:none}
#kr-preparing *,#kr-preparing *::before,#kr-preparing *::after{box-sizing:border-box}
#kr-preparing .krp-bg{
  position:absolute;inset:-2%;background:var(--kong-bg) center/cover no-repeat;
  animation:krp-drift 36s ease-in-out infinite alternate;
}
#kr-preparing[data-map="kong"] .krp-bg{background-image:url('/assets/ui/loading.webp')}
@media (min-width:2600px),(min-resolution:1.5dppx) and (min-width:1700px){
  #kr-preparing[data-map="kong"] .krp-bg{background-image:url('/assets/ui/loading-4k.webp')}
}
#kr-preparing[data-map="sunburst"] .krp-bg{background-image:url('/assets/ui/maps/keyart-sunburst.webp')}
@keyframes krp-drift{from{transform:scale(1) translate(0,0)}to{transform:scale(1.06) translate(-1.2%,-0.8%)}}
#kr-preparing .krp-shade{
  position:absolute;inset:0;
  background:linear-gradient(180deg,rgba(7,20,34,.28) 0%,rgba(7,20,34,.18) 38%,rgba(7,20,34,.82) 76%,rgba(7,20,34,.97) 100%);
}
#kr-preparing[data-map="sunburst"] .krp-shade{
  background:linear-gradient(180deg,rgba(32,16,8,.28) 0%,rgba(22,14,12,.16) 38%,rgba(14,18,28,.82) 76%,rgba(7,20,34,.97) 100%);
}
#kr-preparing .krp-logo{
  position:absolute;left:calc(64 * var(--tu));top:calc(48 * var(--tu));width:calc(300 * var(--tu));height:auto;
  -webkit-user-drag:none;pointer-events:none;
  filter:drop-shadow(calc(3 * var(--tu)) 0 0 var(--kong-outline)) drop-shadow(calc(-3 * var(--tu)) 0 0 var(--kong-outline))
    drop-shadow(0 calc(3 * var(--tu)) 0 var(--kong-outline)) drop-shadow(0 calc(-3 * var(--tu)) 0 var(--kong-outline))
    drop-shadow(0 calc(6 * var(--tu)) 0 var(--kong-outline));
}
#kr-preparing .krp-badge{
  position:absolute;right:calc(64 * var(--tu));top:calc(52 * var(--tu));
  display:grid;gap:calc(2 * var(--tu));padding:calc(12 * var(--tu)) calc(22 * var(--tu));text-align:right;
  background:rgba(14,42,61,.9);border:calc(4 * var(--tu)) solid var(--kong-outline);
  border-radius:calc(18 * var(--tu));box-shadow:0 calc(6 * var(--tu)) 0 var(--kong-outline);
}
#kr-preparing .krp-badge-k{
  font-weight:900;font-size:max(10px,calc(13 * var(--tu)));letter-spacing:.16em;text-transform:uppercase;color:var(--kong-accent);
}
#kr-preparing .krp-badge-v{
  font-family:var(--kong-font-display);font-weight:400;font-size:max(16px,calc(26 * var(--tu)));letter-spacing:.03em;
  text-transform:uppercase;color:var(--kong-text);line-height:1.05;
}
#kr-preparing .krp-badge-s{
  font-weight:700;font-size:max(10px,calc(14 * var(--tu)));letter-spacing:.06em;color:var(--kong-text-muted);
}
#kr-preparing .krp-dock{position:absolute;inset:0}
#kr-preparing .krp-copy{
  position:absolute;left:calc(64 * var(--tu));right:calc(560 * var(--tu));bottom:calc(150 * var(--tu));
  display:grid;justify-items:start;gap:calc(12 * var(--tu));
}
#kr-preparing .krp-eyebrow{
  margin:0;font-weight:900;font-size:max(11px,calc(16 * var(--tu)));line-height:1.35;letter-spacing:.14em;
  text-transform:uppercase;color:var(--kong-text-muted);display:flex;align-items:center;gap:calc(16 * var(--tu));
}
#kr-preparing .krp-eyebrow::before{content:"";flex:none;width:calc(40 * var(--tu));height:max(2px,calc(2 * var(--tu)));background:var(--kong-accent)}
#kr-preparing .krp-headline{
  margin:0;font-family:var(--kong-font-display);font-weight:400;font-size:calc(94 * var(--tu));line-height:.94;
  letter-spacing:.01em;text-transform:uppercase;color:var(--kong-text);
  -webkit-text-stroke:calc(6 * var(--tu)) var(--kong-outline);paint-order:stroke fill;
  text-shadow:0 calc(7 * var(--tu)) 0 var(--kong-outline);
}
#kr-preparing .krp-stage-row{
  display:flex;align-items:center;gap:calc(12 * var(--tu));min-height:calc(30 * var(--tu));
}
#kr-preparing .krp-dot{
  width:calc(10 * var(--tu));height:calc(10 * var(--tu));border-radius:999px;background:var(--kong-accent);
  box-shadow:0 0 calc(12 * var(--tu)) rgba(255,210,26,.7);animation:krp-pulse 1.1s ease-in-out infinite;flex:none;
}
@keyframes krp-pulse{0%,100%{transform:scale(1);opacity:1}50%{transform:scale(.72);opacity:.5}}
#kr-preparing .krp-phase{
  font-weight:800;font-size:max(12px,calc(20 * var(--tu)));line-height:1.4;letter-spacing:.18em;
  text-transform:uppercase;color:var(--kong-text);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;
}
#kr-preparing .krp-meter{
  position:absolute;left:calc(64 * var(--tu));right:calc(560 * var(--tu));bottom:calc(96 * var(--tu));height:calc(20 * var(--tu));
}
#kr-preparing .krp-pct{
  position:absolute;right:0;bottom:calc(22 * var(--tu));font-weight:900;font-size:max(14px,calc(26 * var(--tu)));
  line-height:1.2;color:var(--kong-accent);text-shadow:0 calc(3 * var(--tu)) 0 var(--kong-outline);
}
#kr-preparing .krp-bar{
  position:absolute;inset:0;overflow:hidden;border-radius:999px;background:var(--kong-outline);
  border:calc(3 * var(--tu)) solid var(--kong-outline);box-shadow:0 calc(5 * var(--tu)) 0 var(--kong-outline);
}
#kr-preparing .krp-bar i{
  position:absolute;inset:0;display:block;border-radius:999px;
  background:linear-gradient(180deg,var(--kong-accent-light) 0%,var(--kong-accent) 55%,var(--kong-accent-shade) 100%);
  transform:translateX(-100%);transition:transform 220ms cubic-bezier(.22,1,.36,1);will-change:transform;
}
#kr-preparing .krp-bar i::after{
  content:"";position:absolute;inset:0;
  background:linear-gradient(105deg,transparent 35%,rgba(255,255,255,.38) 50%,transparent 65%);
  animation:krp-sheen 1.8s linear infinite;
}
@keyframes krp-sheen{from{transform:translateX(-100%)}to{transform:translateX(100%)}}
#kr-preparing .krp-note{
  position:absolute;left:calc(64 * var(--tu));bottom:calc(46 * var(--tu));margin:0;
  font-weight:700;font-size:max(11px,calc(15 * var(--tu)));letter-spacing:.08em;text-transform:uppercase;
  color:var(--kong-text-muted);opacity:.88;
}
#kr-preparing .krp-tip{
  position:absolute;right:calc(64 * var(--tu));bottom:calc(68 * var(--tu));width:calc(420 * var(--tu));
  display:grid;gap:calc(10 * var(--tu));padding:calc(22 * var(--tu)) calc(26 * var(--tu));cursor:pointer;
  background:rgba(14,42,61,.92);border:calc(4 * var(--tu)) solid var(--kong-outline);
  border-radius:calc(22 * var(--tu));box-shadow:0 calc(7 * var(--tu)) 0 var(--kong-outline);
  transition:transform 120ms cubic-bezier(.34,1.56,.64,1),background 120ms ease;
}
#kr-preparing .krp-tip:hover{background:var(--kong-surface-raised)}
#kr-preparing .krp-tip:active{transform:translateY(calc(3 * var(--tu)))}
#kr-preparing .krp-tip:focus-visible{outline:calc(4 * var(--tu)) solid #fff;outline-offset:calc(3 * var(--tu))}
#kr-preparing .krp-tip-eb{
  margin:0;font-weight:900;font-size:max(10px,calc(14 * var(--tu)));letter-spacing:.14em;text-transform:uppercase;color:var(--kong-accent);
}
#kr-preparing .krp-tip-title{
  margin:0;font-weight:900;font-size:max(13px,calc(21 * var(--tu)));letter-spacing:.06em;text-transform:uppercase;color:var(--kong-text);
}
#kr-preparing .krp-tip-text{
  margin:0;font-weight:600;font-size:max(12px,calc(18 * var(--tu)));line-height:1.45;color:var(--kong-text-muted);
}
#kr-preparing .krp-dashes{display:flex;gap:calc(6 * var(--tu));margin-top:calc(4 * var(--tu))}
#kr-preparing .krp-dashes span{width:calc(18 * var(--tu));height:max(2px,calc(3 * var(--tu)));border-radius:999px;background:rgba(238,234,223,.25);transition:background 180ms ease}
#kr-preparing .krp-dashes span.on{background:var(--kong-accent)}
#kr-preparing.calm .krp-bg,#kr-preparing.calm .krp-dot,#kr-preparing.calm .krp-bar i::after{animation:none}
#kr-preparing.calm{transition:none}
@media (prefers-reduced-motion:reduce){
  #kr-preparing .krp-bg,#kr-preparing .krp-dot,#kr-preparing .krp-bar i::after{animation:none}
  #kr-preparing{transition:none}
}
@media (max-width:720px){
  #kr-preparing{--tu:min(calc(100vw / 520),0.85px)}
  #kr-preparing .krp-logo{left:16px;top:16px;width:calc(220 * var(--tu))}
  #kr-preparing .krp-badge{right:16px;top:16px;padding:8px 14px}
  #kr-preparing .krp-dock{inset:auto 0 0 0;display:flex;flex-direction:column;gap:14px;padding:0 16px 20px}
  #kr-preparing .krp-dock > *{position:relative;inset:auto;width:auto}
  #kr-preparing .krp-tip{order:-1;padding:16px 18px}
  #kr-preparing .krp-headline{font-size:min(calc(86 * var(--tu)),11vw)}
  #kr-preparing .krp-meter{margin-top:26px}
}
`;

function prettyPoi(slug: string): string {
  const clean = slug.replace(/^poi:/, "");
  const found = POIS.find((p) => p.id === clean);
  if (found) return found.name;
  return clean.replace(/[-_]+/g, " ").trim().toUpperCase();
}

function formatStage(kr: Record<string, unknown>, mapName: string): { label: string; sub: number } {
  if (kr.streamed) {
    if (kr.warmDone === true) return { label: "ENTERING MATCH", sub: 1 };
    return { label: "WARMING WEAPONS & GEAR", sub: 0.96 };
  }
  const raw = String(kr.streamStage ?? "");
  if (!raw || raw === "done") return { label: `LOADING ${mapName}`, sub: 0 };
  if (raw === "afterBuild") return { label: "FINALIZING ARENA LIGHTING", sub: 0.92 };
  const m = raw.match(/^(build|integrate):(?:poi:)?([^:]+)(?::(.+))?$/);
  if (m) {
    const [, kind, modId, subPhase] = m;
    const target = prettyPoi(modId);
    if (subPhase === "textures") return { label: `LOADING ${target} TEXTURES`, sub: 0.45 };
    if (subPhase === "compile") return { label: `WARMING ${target} SHADERS`, sub: 0.72 };
    if (subPhase === "draw" || subPhase === "first-use") return { label: `PREPARING ${target}`, sub: 0.88 };
    return { label: kind === "integrate" ? `STREAMING ${target}` : `BUILDING ${target}`, sub: kind === "integrate" ? 0.35 : 0.15 };
  }
  return { label: `PREPARING ${prettyPoi(raw)}`, sub: 0.25 };
}

function prefersCalm(): boolean {
  try {
    const raw = localStorage.getItem("kr-preferences-v1");
    if (raw && JSON.parse(raw)?.reducedMotion === true) return true;
  } catch { /* ignore */ }
  return false;
}

export function prepareCard(kr: Record<string, unknown>) {
  const info = activeMapInfo();
  const desert = isSunburst();
  const tips: readonly LoadTip[] = [...(desert ? SUNBURST_TIPS : KONG_TIPS), ...COMMON_TIPS];

  let style = document.getElementById(STYLE_ID) as HTMLStyleElement | null;
  if (!style) {
    style = document.createElement("style");
    style.id = STYLE_ID;
    style.textContent = CSS;
    document.head.appendChild(style);
  }

  const el = document.createElement("div");
  el.id = "kr-preparing";
  el.dataset.map = info.slug;
  if (prefersCalm()) el.classList.add("calm");

  el.innerHTML = `
    <div class="krp-bg"></div>
    <div class="krp-shade"></div>
    <img class="krp-logo" src="/assets/ui/toon/kong-royale-lockup.svg" alt="Kong Royale" width="300" height="112" draggable="false" />
    <div class="krp-badge">
      <span class="krp-badge-k">ARENA</span>
      <span class="krp-badge-v"></span>
      <span class="krp-badge-s"></span>
    </div>
    <div class="krp-dock">
      <div class="krp-copy">
        <p class="krp-eyebrow"></p>
        <h1 class="krp-headline"></h1>
        <div class="krp-stage-row"><span class="krp-dot" aria-hidden="true"></span><div class="krp-phase" data-t></div></div>
      </div>
      <div class="krp-meter">
        <div class="krp-pct" data-pct aria-hidden="true">0%</div>
        <div class="krp-bar" role="progressbar" aria-label="Loading arena" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><i></i></div>
      </div>
      <p class="krp-note">Loading textures &amp; shaders for smooth gameplay</p>
      <aside class="krp-tip" tabindex="0" aria-label="Gameplay tip. Click or press Enter for next tip.">
        <p class="krp-tip-eb"></p>
        <p class="krp-tip-title"></p>
        <p class="krp-tip-text"></p>
        <div class="krp-dashes" aria-hidden="true"></div>
      </aside>
    </div>
  `;

  (el.querySelector(".krp-badge-v") as HTMLElement).textContent = info.name;
  (el.querySelector(".krp-badge-s") as HTMLElement).textContent = info.subtitle;
  (el.querySelector(".krp-eyebrow") as HTMLElement).textContent = `BATTLE ROYALE · 50 PLAYERS · ${info.name}`;
  (el.querySelector(".krp-headline") as HTMLElement).textContent = desert ? "PREPARING SUNBURST CANYON" : "PREPARING KONG ISLAND";

  document.body.appendChild(el);
  requestAnimationFrame(() => el.classList.add("in"));

  const bar = el.querySelector(".krp-bar i") as HTMLElement;
  const barBox = el.querySelector(".krp-bar") as HTMLElement;
  const pctEl = el.querySelector("[data-pct]") as HTMLElement;
  const txt = el.querySelector("[data-t]") as HTMLElement;
  const tipBox = el.querySelector(".krp-tip") as HTMLElement;
  const tipEb = el.querySelector(".krp-tip-eb") as HTMLElement;
  const tipTitle = el.querySelector(".krp-tip-title") as HTMLElement;
  const tipText = el.querySelector(".krp-tip-text") as HTMLElement;
  const dashes = el.querySelector(".krp-dashes") as HTMLElement;

  let tipIdx = Math.floor(Math.random() * tips.length);
  let tipPaused = false;
  for (let i = 0; i < tips.length; i++) dashes.appendChild(document.createElement("span"));

  const showTip = () => {
    const t = tips[tipIdx % tips.length];
    tipEb.textContent = t.eyebrow;
    tipTitle.textContent = t.title;
    tipText.textContent = t.text;
    for (let i = 0; i < dashes.children.length; i++) {
      dashes.children[i].className = i === tipIdx % tips.length ? "on" : "";
    }
  };
  const nextTip = () => { tipIdx = (tipIdx + 1) % tips.length; showTip(); };
  showTip();

  const tipTimer = window.setInterval(() => { if (!tipPaused) nextTip(); }, 3600);
  tipBox.addEventListener("click", nextTip);
  tipBox.addEventListener("pointerenter", () => { tipPaused = true; });
  tipBox.addEventListener("pointerleave", () => { tipPaused = false; });
  tipBox.addEventListener("focus", () => { tipPaused = true; });
  tipBox.addEventListener("blur", () => { tipPaused = false; });
  tipBox.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); nextTip(); }
  });

  const total = Math.max(1, (kr.streamTotal as number | undefined) ?? 1);
  let bestK = 0.04;
  let removed = false;

  const set = () => {
    if (removed) return;
    const { label, sub } = formatStage(kr, info.name);
    let k: number;
    if (kr.streamed) {
      k = kr.warmDone === true ? 1 : 0.96;
    } else {
      const pending = ((kr.streamPending as (() => string[]) | undefined)?.() ?? []).length;
      const doneCount = Math.max(0, total - pending);
      const frac = (doneCount + sub * 0.85) / (total + 1);
      k = Math.min(0.95, Math.max(0.05, frac));
    }
    if (k > bestK) bestK = k;
    const pct = Math.round(bestK * 100);
    bar.style.transform = `translateX(${((bestK - 1) * 100).toFixed(2)}%)`;
    barBox.setAttribute("aria-valuenow", String(pct));
    pctEl.textContent = `${pct}%`;
    txt.textContent = label;
  };
  set();

  const remove = () => {
    if (removed) return;
    removed = true;
    clearInterval(tipTimer);
    // Show 100% briefly as it fades out, and release pointer events immediately so gameplay input never blocks
    bar.style.transform = "translateX(0%)";
    barBox.setAttribute("aria-valuenow", "100");
    pctEl.textContent = "100%";
    txt.textContent = "ENTERING MATCH";
    el.classList.remove("in");
    el.classList.add("out");
    const done = () => el.remove();
    if (el.classList.contains("calm") || matchMedia("(prefers-reduced-motion: reduce)").matches) {
      done();
    } else {
      window.setTimeout(done, 250);
    }
  };

  return { set, remove };
}

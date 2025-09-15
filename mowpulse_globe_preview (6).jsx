import React, { useRef, useState, useEffect, useMemo } from "react";
import { createPortal } from "react-dom";
import { ComposableMap, Geographies, Geography, Sphere, Marker } from "react-simple-maps";
import { geoDistance, geoContains } from "d3-geo";

// ================= helpers =================
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const rScale = (plays) => clamp(Math.sqrt(Math.max(0, Number(plays) || 0)), 4, 16);
export const degPerPixelX = (w) => 180 / Math.max(1, w);
export const degPerPixelY = (h) => 180 / Math.max(1, h);
export const isFrontHemisphere = (rotate, lat, lon) => geoDistance([lon, lat], [-rotate[0], -rotate[1]]) < Math.PI / 2 - 0.01;
export const withinUSA = (lat, lon) => lat >= 24 && lat <= 49 && lon >= -125 && lon <= -66;
export const computeFollowUplift = ({ platforms = [], creatives = [], geos = [], durationDays = 7 } = {}) => {
  const p = platforms.length, c = creatives.length, g = geos.length;
  let u = 0.12 * p + 0.08 * c + 0.02 * g + (durationDays >= 14 ? 0.03 : 0);
  u = clamp(u, 0.05, 0.85);
  const base = 2.5;
  const cpa = Math.max(0.6, +((base * (1 - u * 0.4))).toFixed(2));
  return { upliftPct: u, cpa };
};

const WORLD_110M = "https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json";
const US_STATES_10M = "https://cdn.jsdelivr.net/npm/us-atlas@3/states-10m.json";

// ================= demo pins =================
const DEMO = [
  { lat: 34.05, lon: -118.24, city: "Los Angeles, US", title: "Unicorn Girl", plays: 420, appleId: 1813180252, cats: ["Society & Culture"] },
  { lat: 40.71, lon: -74.0, city: "New York, US", title: "Dateline NBC", plays: 312, appleId: 1464919521, cats: ["True Crime", "News"] },
  { lat: 30.27, lon: -97.74, city: "Austin, US", title: "Texas True Crime", plays: 210, appleId: 1665001579, cats: ["True Crime"] },
  { lat: -33.8688, lon: 151.2093, city: "Sydney, AU", title: "Casefile: True Crime", plays: 180, appleId: 998568017, cats: ["True Crime"] },
  { lat: 43.6532, lon: -79.3832, city: "Toronto, CA", title: "Canadian True Crime", plays: 165, appleId: 1197095887, cats: ["True Crime"] },
  { lat: 25.7617, lon: -80.1918, city: "Miami, US", title: "Going Fishing", plays: 140, appleId: 1481166968, cats: ["True Crime"] },
  { lat: 50.4501, lon: 30.5234, city: "Kyiv, UA", title: "Episode 1140 — Operation Oak", plays: 120, appleId: 1540069464, cats: ["True Crime"] },
  { lat: 53.3498, lon: -6.2603, city: "Dublin, IE", title: "Who Killed Emma", plays: 110, appleId: 1560337631, cats: ["True Crime"] },
  // MUSIC
  { lat: 36.1627, lon: -86.7816, city: "Nashville, US", title: "Friday Night Karaoke", plays: 190, appleId: 1574029840, cats: ["Music"] },
  { lat: 37.7749, lon: -122.4194, city: "San Francisco, US", title: "", plays: 150, appleId: 1696154359, cats: ["Music"] },
  { lat: 41.8781, lon: -87.6298, city: "Chicago, US", title: "", plays: 175, appleId: 1047970546, cats: ["Music"] },
];

// ================= small UI helpers =================
const join = (arr) => arr.filter(Boolean).join(" ");
const btn = (active) => join(["px-2.5 py-1.5 rounded-md border", active ? "bg-[#ff7a00] border-[#ff7a00] text-black font-semibold" : "bg-[#1b1d23] border-[#2a2f36] text-white/90"]);
const pill = (active) => join(["px-2.5 py-1.5 rounded-full border text-xs", active ? "bg-[#ff7a00] border-[#ff7a00] text-black font-semibold" : "bg-[#1b1d23] border-[#2a2f36] text-white/90"]);
const panelCls = "w-[360px] shrink-0 bg-[#16181d] border border-[#2a2f36] rounded-xl p-4 space-y-4 h-[calc(100vh-3.5rem-2rem)] overflow-y-auto";

// Lightweight tooltip (portal to body to avoid clipping)
function InfoTip({ text }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({ x: 0, y: 0, side: 'left' });
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return;
    const r = ref.current?.getBoundingClientRect();
    if (!r) return;
    const preferLeft = r.left > 260; // if достатньо місця ліворуч — показуємо ліворуч
    const side = preferLeft ? 'left' : 'right';
    const y = Math.max(8, Math.min(window.innerHeight - 8, r.top + r.height / 2));
    const x = side === 'left' ? r.left - 10 : r.right + 10;
    setPos({ x, y, side });
  }, [open]);

  const tip = open ? createPortal(
    <div
      role="tooltip"
      style={{
        position: 'fixed',
        top: pos.y,
        left: pos.x,
        transform: `translate(${pos.side === 'left' ? '-100%' : '0'}, -50%)`,
        maxWidth: 260,
        padding: '6px 8px',
        background: '#0f1116',
        color: 'rgba(255,255,255,0.9)',
        border: '1px solid #2a2f36',
        borderRadius: 6,
        boxShadow: '0 10px 30px rgba(0,0,0,.5)',
        zIndex: 9999,
        pointerEvents: 'none',
        lineHeight: 1.25,
        fontSize: 12
      }}
    >{text}</div>, document.body) : null;

  return (
    <span
      ref={ref}
      className="relative inline-flex"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={() => setOpen(false)}
      onClick={(e) => { setOpen(v => !v); e.stopPropagation(); }}
    >
      <span aria-hidden="true" className="inline-flex items-center justify-center w-5 h-5 rounded-full border border-[#2a2f36] bg-[#1b1d23] text-white/70 text-[11px]">?</span>
      {tip}
    </span>
  );
}

function PinMarker({ idx, p, meta, covers, onSelect }) {
  const CARD_W = 75, CARD_H = 100, PAD = 6, COV = CARD_W - PAD * 2;
  const clipId = `clip-${idx}`; const filterId = `sh-${idx}`;
  const cover = meta[p.appleId]?.cover || covers[p.appleId] || p.cover || 'https://placehold.co/300x300';
  return (
    <>
      <defs>
        <clipPath id={clipId}><rect x={PAD} y={PAD} width={COV} height={COV} rx={8} ry={8} /></clipPath>
        <filter id={filterId} x="-50%" y="-50%" width="200%" height="200%"><feDropShadow dx="0" dy="3" stdDeviation="3" floodOpacity="0.35" /></filter>
      </defs>
      <g onClick={() => onSelect(p)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(p); } }} role="button" tabIndex={0} className="cursor-pointer" stroke="none" style={{ outline: 'none' }} filter={`url(#${filterId})`}>
        <g transform={`translate(${-CARD_W / 2}, ${-(CARD_H + 8)})`}>
          <rect width={CARD_W} height={CARD_H} rx={9} ry={9} fill="#fff" />
          <image href={cover} x={PAD} y={PAD} width={COV} height={COV} clipPath={`url(#${clipId})`} preserveAspectRatio="xMidYMid slice" />
          <foreignObject x={PAD} y={PAD + COV + 3} width={COV} height={CARD_H - (PAD + COV + 3) - PAD} requiredExtensions="http://www.w3.org/1999/xhtml">
            <div xmlns="http://www.w3.org/1999/xhtml" style={{ fontFamily: 'system-ui, -apple-system, Segoe UI, Inter, Roboto, sans-serif' }}>
              <div style={{ fontWeight: 800, fontSize: 10, lineHeight: 1.15, color: '#111', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{meta[p.appleId]?.title || p.title || '–'}</div>
              <div style={{ fontSize: 9, color: '#6b7280', marginTop: 3, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>Top · last 24h</div>
            </div>
          </foreignObject>
        </g>
        <circle cx={0} cy={-4} r={3} fill="#ff7a00" stroke="#fff" strokeWidth={1.5} />
      </g>
    </>
  );
}

// ================= main component =================
export default function MowpulseGlobePreview() {
  // Americas on load
  const [rotate, setRotate] = useState([95, -20, 0]);
  const [view, setView] = useState('world');
  const [selected, setSelected] = useState(null);
  const [showPlanner, setShowPlanner] = useState(false);
  const [showPod, setShowPod] = useState(false);
  const MIN_SCALE = 160, MAX_SCALE = 360; const [scale, setScale] = useState(260);
  const glowSizePct = useMemo(() => { const t = clamp((scale - MIN_SCALE) / (MAX_SCALE - MIN_SCALE), 0, 1); return 80 + t * 18; }, [scale]);
  const glowBlurPx = useMemo(() => { const t = clamp((scale - MIN_SCALE) / (MAX_SCALE - MIN_SCALE), 0, 1); return Math.round(16 + t * 10); }, [scale]);

  const ALL_CATEGORIES = ["All", "True Crime", "News", "Society & Culture", "Business", "Comedy", "Education", "History", "Science", "Sports", "Technology", "TV & Film", "Kids", "Music"];
  const [catFilters, setCatFilters] = useState(["True Crime"]);
  const addCatFilter = () => setCatFilters(f => (f.length < 5 ? [...f, 'All'] : f));
  const setCatAt = (i, val) => setCatFilters(f => f.map((v, idx) => (idx === i ? val : v)));
  const removeCatAt = (i) => setCatFilters(f => f.filter((_, idx) => idx !== i));
  const filteredPins = useMemo(() => {
    return DEMO.filter(p => {
      if (!catFilters.length || catFilters.includes('All')) return true;
      const s = new Set(p.cats || []); return catFilters.some(c => s.has(c));
    });
  }, [catFilters]);

  // Covers via iTunes lookup (best-effort)
  const [covers, setCovers] = useState({});
  const [meta, setMeta] = useState({});
  useEffect(() => {
    const ids = DEMO.filter(p => p.appleId).map(p => p.appleId).join(','); if (!ids) return;
    (async () => { try { const r = await fetch(`https://itunes.apple.com/lookup?id=${ids}`); const d = await r.json(); const cMap = {}, mMap = {}; (d.results || []).forEach(it => { const id = it.collectionId || it.trackId || it.artistId; let art = it.artworkUrl1000 || it.artworkUrl600 || it.artworkUrl512 || it.artworkUrl160 || it.artworkUrl100; if (typeof art === 'string') { art = art.replace(/100x100bb\.jpg/, '600x600bb.jpg').replace(/200x200bb\.jpg/, '600x600bb.jpg').replace(/300x300bb\.jpg/, '600x600bb.jpg'); cMap[id] = art; } mMap[id] = { cover: art, title: it.collectionName || it.trackName || '', url: it.collectionViewUrl || it.trackViewUrl || '', genres: Array.isArray(it.genres) ? it.genres : (it.primaryGenreName ? [it.primaryGenreName] : []), desc: it.description || it.longDescription || '' }; }); setCovers(cMap); setMeta(mMap); } catch { } })();
  }, []);

  // interactions (drag / pinch / zoom)
  const dragRef = useRef({ down: false, sx: 0, sy: 0, start: [...rotate] });
  const areaRef = useRef(null); const ptsRef = useRef(new Map()); const pinchRef = useRef({ active: false, d0: 0, s0: 260 });
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const onPointerDown = (e) => { if (view !== 'world') return; const d = dragRef.current; d.down = true; d.sx = e.clientX; d.sy = e.clientY; d.start = [...rotate]; e.target.setPointerCapture?.(e.pointerId); ptsRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (ptsRef.current.size === 2) { const it = [...ptsRef.current.values()]; pinchRef.current = { active: true, d0: dist(it[0], it[1]), s0: scale }; d.down = false; } };
  const onPointerMove = (e) => { if (view !== 'world') return; if (ptsRef.current.has(e.pointerId)) ptsRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (pinchRef.current.active && ptsRef.current.size >= 2) { const it = [...ptsRef.current.values()]; const ratio = dist(it[0], it[1]) / Math.max(1, pinchRef.current.d0); setScale(s => clamp(pinchRef.current.s0 * ratio, MIN_SCALE, MAX_SCALE)); return; } const d = dragRef.current; if (!d.down) return; const rect = areaRef.current?.getBoundingClientRect(); const w = Math.max(1, rect?.width || 640), h = Math.max(1, rect?.height || 640); const dx = (e.clientX - d.sx) * degPerPixelX(w); const dy = (e.clientY - d.sy) * degPerPixelY(h); setRotate([d.start[0] + dx, clamp(d.start[1] - dy, -89, 89), 0]); };
  const onPointerUp = (e) => { if (view !== 'world') return; dragRef.current.down = false; if (ptsRef.current.has(e.pointerId)) ptsRef.current.delete(e.pointerId); if (ptsRef.current.size < 2) pinchRef.current.active = false; };
  const onWheel = (e) => { if (view !== 'world') return; e.preventDefault(); const f = e.deltaY < 0 ? 1.08 : 0.92; setScale(s => clamp(s * f, MIN_SCALE, MAX_SCALE)); };

  const isVisible = (lat, lon) => isFrontHemisphere(rotate, lat, lon);
  const usPins = useMemo(() => filteredPins.filter(p => withinUSA(p.lat, p.lon)), [filteredPins]);

  // planner demo state
  const ALL_PLANNER_CATS = ["True Crime", "Comedy", "Business", "News", "Music", "Tech"];
  const ALL_PLANNER_REGS = ["CA", "TX", "NY", "FL", "IL", "WA", "MA", "CO"];
  const [plannerCats, setPlannerCats] = useState(["True Crime", "Comedy"]);
  const [plannerRegs, setPlannerRegs] = useState(["CA", "TX", "NY"]);
  const [objective, setObjective] = useState('Awareness');
  const [placements, setPlacements] = useState(new Set(['Pre-roll']));
  const [perCapita, setPerCapita] = useState(true);
  const [lookAlike, setLookAlike] = useState(false);
  const [daypart, setDaypart] = useState(false);
  const toggleInArr = (val, arr, setter) => setter(prev => prev.includes(val) ? prev.filter(x => x !== val) : [...prev, val]);
  const togglePlacement = (p) => setPlacements(s => { const n = new Set(s); n.has(p) ? n.delete(p) : n.add(p); return n; });
  const estimates = useMemo(() => { const base = 120000; const reach = Math.round(base * Math.max(1, plannerCats.length) * Math.max(1, plannerRegs.length) * (perCapita ? 1.1 : 1) / 10); const cpm = (18.5 + (placements.size - 1) * 1.5).toFixed(2); return { reach, cpm }; }, [plannerCats, plannerRegs, perCapita, placements]);

  // podcasters panel (collapsible)
  const [flPlatforms, setFLPlatforms] = useState(new Set(['Apple', 'Spotify']));
  const [flCreatives, setFLCreatives] = useState(new Set(['A', 'B']));
  const [flRegs, setFLRegs] = useState(['CA', 'TX', 'NY']);
  const [flDuration, setFLDuration] = useState(7);
  const [flBudget, setFLBudget] = useState(2000);
  const [flPresets, setFLPresets] = useState([]);
  const [podSections, setPodSections] = useState({ followLift: false, spikeAlerts: false, claimShow: false });
  const togglePodSection = (k) => setPodSections(s => ({ ...s, [k]: !s[k] }));
  const toggleSet = (name, setter) => setter(prev => { const n = new Set(prev); n.has(name) ? n.delete(name) : n.add(name); return n; });
  const flEst = useMemo(() => computeFollowUplift({ platforms: [...flPlatforms], creatives: [...flCreatives], geos: flRegs, durationDays: flDuration }), [flPlatforms, flCreatives, flRegs, flDuration]);
  const flEstFollows = useMemo(() => Math.floor((Number(flBudget) || 0) / Math.max(0.01, flEst.cpa)), [flBudget, flEst]);
  const savePreset = () => { const name = prompt('Preset name:'); if (!name) return; setFLPresets(p => [...p, { name, platforms: [...flPlatforms], creatives: [...flCreatives], regs: [...flRegs], duration: flDuration, budget: flBudget }]); };
  const loadPreset = (p) => { setFLPlatforms(new Set(p.platforms || [])); setFLCreatives(new Set(p.creatives || [])); setFLRegs(Array.isArray(p.regs) ? p.regs : []); setFLDuration(Number(p.duration) || 7); setFLBudget(Number(p.budget) || 0); };
  const removePresetAt = (i) => setFLPresets(p => p.filter((_, idx) => idx !== i));

  // left panel: selected stats
  const selectedStats = useMemo(() => {
    if (!selected) return null; const inUS = withinUSA(selected.lat, selected.lon); const ctx = inUS ? usPins : filteredPins; const sorted = [...ctx].sort((a, b) => b.plays - a.plays); const rank = Math.max(1, sorted.findIndex(x => x === selected) + 1); const total = ctx.length || 1; const totalPlays = ctx.reduce((s, x) => s + (Number(x.plays) || 0), 0) || 1; const share = (Number(selected.plays) || 0) / totalPlays * 100; return { inUS, rank, total, share };
  }, [selected, usPins, filteredPins]);

  useEffect(() => { const onKey = (e) => { if (e.key === 'Escape' && view === 'us') setView('world'); }; window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey); }, [view]);

  return (
    <div className="w-full h-screen overflow-hidden bg-[#0b0b10] text-white">
      <style>{`svg:focus{outline:none} [tabindex]:focus{outline:none}`}</style>
      <header className="h-14 px-4 flex items-center gap-3 bg-[#16181d] border-b border-[#2a2f36]">
        <div className="text-xl font-extrabold tracking-tight">mowPulse</div>
        <button onClick={() => setShowPlanner(v => { const nv = !v; if (nv) setShowPod(false); return nv; })} className={join(["ml-4 px-3 h-9 rounded-lg border", showPlanner ? "bg-[#ff7a00] border-[#ff7a00] text-black font-semibold" : "bg-[#1b1d23] border-[#2a2f36] text-white/90"]) }>Campaign Planner</button>
        <button onClick={() => setShowPod(v => { const nv = !v; if (nv) setShowPlanner(false); return nv; })} className={join(["px-3 h-9 rounded-lg border", showPod ? "bg-[#ff7a00] border-[#ff7a00] text-black font-semibold" : "bg-[#1b1d23] border-[#2a2f36] text-white/90"]) }>For Podcasters</button>
        <div className="ml-auto text-xs text-[#9aa4b2]">Demo UI • no backend</div>
      </header>

      <div className="flex gap-4 p-4 h-[calc(100vh-3.5rem)] min-h-0 overflow-hidden">
        {/* left panel */}
        <aside className="w-[360px] shrink-0 bg-[#16181d] border border-[#2a2f36] rounded-xl p-4 space-y-4 overflow-hidden">
          <h2 className="text-lg font-bold">Discover</h2>
          <p className="text-sm text-[#9aa4b2]">Map the world’s podcast demand — last 24 hours, anonymized and aggregated — so you can discover growth and plan smarter promotion.</p>
          <div>
            <div className="text-xs text-[#9aa4b2] mb-2">Time Period</div>
            <div className="flex gap-2 flex-wrap">{['24h','2d','4d','7d'].map((t,i)=> <button key={t} className={join(["px-3 py-1.5 rounded-full text-sm border", i===0?"bg-[#ff7a00] border-[#ff7a00] text-black font-semibold":"bg-[#1b1d23] border-[#2a2f36] text-white/90"]) }>{t}</button>)}</div>
          </div>
          <div>
            <div className="flex items-center justify-between mb-2"><div className="text-xs text-[#9aa4b2]">Categories</div><button onClick={addCatFilter} className="w-7 h-7 rounded-md border border-[#2a2f36] bg-[#111a] text-[#ff7a00] leading-none">+</button></div>
            <div className="flex flex-col gap-2">{catFilters.map((val,i)=> (
              <div key={i} className="flex items-center gap-2">
                <select value={val} onChange={e=>setCatAt(i, e.target.value)} className="flex-1 appearance-none bg-transparent text-white/90 border border-white/20 rounded-xl px-4 py-2 focus:outline-none">
                  {ALL_CATEGORIES.map(opt=> <option key={opt} value={opt} className="bg-[#141419]">{opt}</option>)}
                </select>
                {i>0 && (<button onClick={()=>removeCatAt(i)} className="w-8 h-8 rounded-md border border-[#2a2f36] text-white/70">×</button>)}
              </div>))}
            </div>
          </div>

          {selected ? (
            <div className="mt-2 rounded-xl bg-[#0f1116] border border-[#2a2f36] p-3">
              <div className="flex gap-3 items-start">
                <img src={(meta[selected.appleId]?.cover)||covers[selected.appleId]||'https://placehold.co/100x100'} alt="cover" className="w-14 h-14 rounded-md object-cover"/>
                <div className="min-w-0 flex-1">
                  <div className="font-semibold truncate text-white text-base">{(meta[selected.appleId]?.title || selected.title || '–')}</div>
                  <div className="text-xs text-[#9aa4b2] truncate">{selected.city}</div>
                  <div className="mt-2 flex flex-wrap gap-2">{(selected.cats||[]).map((c,i)=> (<span key={i} className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] bg-[#1b1d23] border border-[#2a2f36] text-white/90">{c}</span>))}</div>
                </div>
                <button onClick={()=>setSelected(null)} className="ml-auto w-7 h-7 rounded-md border border-[#2a2f36] text-white/80">×</button>
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2 text-xs">
                <div className="rounded-lg bg-[#0b0d12] border border-[#2a2f36] p-2"><div className="text-[#9aa4b2]">Plays (24h)</div><div className="text-white font-semibold">{Number(selected.plays||0).toLocaleString()}</div></div>
                <div className="rounded-lg bg-[#0b0d12] border border-[#2a2f36] p-2"><div className="text-[#9aa4b2]">Rank {selectedStats?.inUS? '(US)':'(All)'}</div><div className="text-white font-semibold">#{selectedStats?.rank} / {selectedStats?.total}</div></div>
                <div className="rounded-lg bg-[#0b0d12] border border-[#2a2f36] p-2"><div className="text-[#9aa4b2]">Share</div><div className="text-white font-semibold">{selectedStats? selectedStats.share.toFixed(1):'0.0'}%</div></div>
              </div>
              <div className="mt-3 flex gap-2">
                <a href={(meta[selected.appleId]?.url)||`https://podcasts.apple.com/search?term=${encodeURIComponent(selected.title)}`} target="_blank" rel="noreferrer" className="flex-1 h-9 inline-flex items-center justify-center rounded-md bg-white text-black text-sm font-semibold">Listen on Apple Podcasts</a>
                <button onClick={()=>alert('Demo: Share card')} className="h-9 px-3 rounded-md bg-[#1b1d23] border border-[#2a2f36] text-white/90 text-sm">Share</button>
              </div>
            </div>
          ) : (
            <div className="text-xs text-[#9aa4b2]">Drag the globe to rotate. Cards hide when a point is behind the horizon.</div>
          )}
        </aside>

        {/* globe + right panels */}
        <section className="relative flex-1 flex items-stretch gap-4 min-h-0 overflow-hidden">
          <div className={join(["relative flex-1 rounded-2xl bg-[#05060a] min-h-0 overflow-hidden", view==='world' ? 'aspect-square max-w-[920px]' : 'h-[min(600px,70vh)]'])}>
            {view==='us' && (
              <button onClick={()=>setView('world')} title="Back to globe" className="absolute top-3 left-3 z-20 px-3 h-9 rounded-lg bg-[#1b1d23] border border-[#2a2f36] text-white/90 hover:border-white/40">← Back to Globe</button>
            )}
            {/* soft orange glow */}
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="rounded-full" style={{ width: `${glowSizePct}%`, height: `${glowSizePct}%`, background: 'radial-gradient(closest-side, rgba(255,122,0,0.22), rgba(255,122,0,0.08) 60%, rgba(255,122,0,0) 75%)', filter: `blur(${glowBlurPx}px)` }} />
            </div>
            <div ref={areaRef} className="absolute inset-0 rounded-2xl cursor-grab active:cursor-grabbing" onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onWheel={onWheel} style={{ touchAction: 'none' }}>
              {view==='world' ? (
                <ComposableMap tabIndex={-1} projection="geoOrthographic" projectionConfig={{ rotate, scale }} width={640} height={640} style={{ width: '100%', height: '100%', outline: 'none', WebkitTapHighlightColor: 'transparent' }}>
                  <Sphere fill="#0f1116" stroke="#0c0e12" strokeWidth={1} />
                  <Geographies geography={WORLD_110M}>
                    {({ geographies }) => geographies.map((geo) => (
                      <Geography key={geo.rsmKey} geography={geo} tabIndex={-1} focusable={false} fill="#ff7a00" stroke="#ff9a3e" strokeWidth={0.6} onClick={()=>{ const n=geo.properties?.name||geo.properties?.NAME||geo.properties?.ADMIN; const iso=geo.properties?.iso_a3||geo.properties?.ISO_A3||geo.properties?.ADM0_A3; if(n==='United States of America' || iso==='USA') setView('us'); }} />
                    ))}
                  </Geographies>
                  {filteredPins.filter(p=>isVisible(p.lat,p.lon)).map((p,idx)=> (
                    <Marker key={idx} coordinates={[p.lon,p.lat]}><PinMarker idx={idx} p={p} meta={meta} covers={covers} onSelect={setSelected}/></Marker>
                  ))}
                </ComposableMap>
              ) : (
                <ComposableMap projection="geoAlbersUsa" width={640} height={640} style={{ width: '85%', height: '85%', margin: '0 auto' }}>
                  <Geographies geography={US_STATES_10M}>
                    {({ geographies }) => geographies.map((geo) => { const hasPin = usPins.some(p=> geoContains(geo, [p.lon, p.lat])); return (
                      <Geography key={geo.rsmKey} geography={geo} tabIndex={-1} focusable={false} fill={hasPin? '#ff7a00' : '#a64f1a'} stroke="#ff9a3e" strokeWidth={0.7}/>
                    ); })}
                  </Geographies>
                  {usPins.map((p,idx)=> (<Marker key={idx} coordinates={[p.lon,p.lat]}><PinMarker idx={idx} p={p} meta={meta} covers={covers} onSelect={setSelected}/></Marker>))}
                </ComposableMap>
              )}
            </div>
          </div>

          {/* right: planner */}
          {showPlanner && (
            <aside className={panelCls}>
              <div className="flex items-center gap-2"><h3 className="text-lg font-bold">Campaign Planner</h3><span className="px-2 py-0.5 rounded-md text-[11px] bg-[#ff7a00] text-black font-semibold">DEMO</span><button onClick={()=>setShowPlanner(false)} aria-label="Close panel" title="Close" className="ml-auto w-8 h-8 rounded-md border border-[#2a2f36] text-white/70 hover:text-white">×</button></div>
              <div className="text-xs text-[#9aa4b2]">For Advertisers • mock only</div>
              <div><div className="text-xs text-[#9aa4b2] mb-2">Categories</div><div className="flex flex-wrap gap-2">{ALL_PLANNER_CATS.map(c=>{const a=plannerCats.includes(c);return(<button key={c} onClick={()=>toggleInArr(c,plannerCats,setPlannerCats)} className={pill(a)}>{c}</button>)})}</div></div>
              <div><div className="text-xs text-[#9aa4b2] mb-2">Regions</div><div className="flex flex-wrap gap-2">{ALL_PLANNER_REGS.map(r=>{const a=plannerRegs.includes(r);return(<button key={r} onClick={()=>toggleInArr(r,plannerRegs,setPlannerRegs)} className={pill(a)}>{r}</button>)})}</div></div>
              <div><div className="text-xs text-[#9aa4b2] mb-2">Objective</div><div className="grid grid-cols-3 gap-2">{['Awareness','Traffic','Conv.'].map(o=>(<button key={o} onClick={()=>setObjective(o)} className={btn(objective===o)}>{o}</button>))}</div></div>
              <div><div className="text-xs text-[#9aa4b2] mb-2">Budget & Flight</div><div className="rounded-lg bg-[#0f1116] border border-[#2a2f36] p-3 text-xs text-white/90 space-y-2"><div className="flex items-center gap-2"><span className="w-24 text-[#9aa4b2]">Budget</span><button className="px-2 py-1 rounded-md bg-[#1b1d23] border border-[#2a2f36]">$25,000</button></div><div className="flex items-center gap-2"><span className="w-24 text-[#9aa4b2]">Flight</span><button className="px-2 py-1 rounded-md bg-[#1b1d23] border border-[#2a2f36]">2025-03-01 → 2025-03-31</button></div></div></div>
              <div><div className="text-xs text-[#9aa4b2] mb-2">Frequency cap</div><div className="rounded-lg bg-[#0f1116] border border-[#2a2f36] p-3 text-xs text-white/90">3 impressions / user / 7 days</div></div>
              <div><div className="text-xs text-[#9aa4b2] mb-2">Placements</div><div className="grid grid-cols-3 gap-2 text-xs">{['Pre-roll','Mid-roll','Display'].map(p=>{const a=placements.has(p);return(<button key={p} onClick={()=>togglePlacement(p)} className={btn(a)}>{p}</button>)})}</div></div>
              <div><div className="text-xs text-[#9aa4b2] mb-2">Options</div><div className="space-y-2 text-xs text-white/90"><button onClick={()=>setPerCapita(v=>!v)} className="flex items-center gap-2"><span className={join(["inline-flex w-10 h-6 items-center rounded-full", perCapita? 'bg-[#ff7a00]':'bg-[#30343c]'])}><span className={join(["transition-all w-4 h-4 rounded-full bg-white", perCapita? 'ml-auto mr-1':'ml-1'])}/></span><span>Per capita (normalize)</span></button><button onClick={()=>setLookAlike(v=>!v)} className="flex items-center gap-2"><span className={join(["inline-flex w-10 h-6 items-center rounded-full", lookAlike? 'bg-[#ff7a00]':'bg-[#30343c]'])}><span className={join(["transition-all w-4 h-4 rounded-full bg-white", lookAlike? 'ml-auto mr-1':'ml-1'])}/></span><span>Look-alike geo (demo)</span></button><button onClick={()=>setDaypart(v=>!v)} className="flex items-center gap-2"><span className={join(["inline-flex w-10 h-6 items-center rounded-full", daypart? 'bg-[#ff7a00]':'bg-[#30343c]'])}><span className={join(["transition-all w-4 h-4 rounded-full bg-white", daypart? 'ml-auto mr-1':'ml-1'])}/></span><span>Daypart heatmap (demo)</span></button></div></div>
              <div><div className="text-xs text-[#9aa4b2] mb-2">Estimates</div><div className="rounded-lg bg-[#0f1116] border border-[#2a2f36] p-3 grid grid-cols-2 gap-2 text-xs"><div><div className="text-[#9aa4b2]">Estimated Reach</div><div className="text-white font-semibold">{(estimates.reach).toLocaleString()} / 7d</div></div><div><div className="text-[#9aa4b2]">CPM (model)</div><div className="text-white font-semibold">${estimates.cpm}</div></div></div></div>
              <button onClick={()=>alert('Demo: Launch with mowPod')} className="w-full h-10 rounded-lg bg-[#ff7a00] text-black font-semibold">Launch with mowPod (demo)</button>
              <div className="grid grid-cols-2 gap-2"><button onClick={()=>alert('Demo: Export CSV')} className="h-9 rounded-lg bg-[#1b1d23] border border-[#2a2f36] text-white/90 text-sm">Export CSV (demo)</button><button onClick={()=>alert('Demo: Copy API key (locked)')} className="h-9 rounded-lg bg-[#1b1d23] border border-[#2a2f36] text-white/90 text-sm">Copy API key (locked)</button></div>
            </aside>
          )}

          {/* right: podcasters */}
          {showPod && (
            <aside className={panelCls}>
              <div className="flex items-center gap-2"><h3 className="text-lg font-bold">For Podcasters</h3><span className="px-2 py-0.5 rounded-md text-[11px] bg-[#ff7a00] text-black font-semibold">DEMO</span><button onClick={()=>setShowPod(false)} aria-label="Close panel" title="Close" className="ml-auto w-8 h-8 rounded-md border border-[#2a2f36] text-white/70 hover:text-white">×</button></div>
              <div className="space-y-2">
                <button onClick={()=>togglePodSection('followLift')} aria-expanded={podSections.followLift} className="w-full flex items-center justify-between px-3 py-2 rounded-md border bg-[#0f1116] border-[#2a2f36] text-white/90">
                  <span className="text-sm font-semibold flex items-center gap-2">Follow-Lift Optimizer <InfoTip text="Optimize campaigns to increase follows; choose platforms, creatives & regions to see lift/CPA."/></span>
                  <span className="text-white/70">{podSections.followLift ? '▾' : '▸'}</span>
                </button>
              </div>
              {podSections.followLift && (
                <div>
                  <div className="text-xs text-[#9aa4b2]">Goal</div>
                  <div className="grid grid-cols-2 gap-2"><button className={btn(true)}>Follow</button><button disabled className={btn(false)}>Downloads (soon)</button></div>
                  <div className="text-xs text-[#9aa4b2] mt-2">Platforms</div>
                  <div className="grid grid-cols-3 gap-2 text-xs">{['Apple','Spotify','YouTube'].map(p=>{const a=flPlatforms.has(p);return(<button key={p} onClick={()=>toggleSet(p,setFLPlatforms)} className={btn(a)}>{p}</button>)})}</div>
                  <div className="text-xs text-[#9aa4b2] mt-2">A/B Creatives</div>
                  <div className="grid grid-cols-3 gap-2 text-xs">{['A','B','C'].map(k=>{const a=flCreatives.has(k);return(<button key={k} onClick={()=>toggleSet(k,setFLCreatives)} className={btn(a)}>Var {k}</button>)})}</div>
                  <div className="text-xs text-[#9aa4b2] mt-2">Regions</div>
                  <div className="flex flex-wrap gap-2">{ALL_PLANNER_REGS.map(r=>{const a=flRegs.includes(r);return(<button key={r} onClick={()=>toggleInArr(r,flRegs,setFLRegs)} className={pill(a)}>{r}</button>)})}</div>
                  <div className="text-xs text-[#9aa4b2] mt-2">Duration</div>
                  <div className="grid grid-cols-3 gap-2 text-xs">{[7,14,28].map(d=>(<button key={d} onClick={()=>setFLDuration(d)} className={btn(d===flDuration)}>{d}d</button>))}</div>
                  <div className="text-xs text-[#9aa4b2] mt-2">Budget</div>
                  <div className="flex items-center gap-2"><input type="number" value={flBudget} onChange={(e)=>setFLBudget(Math.max(0, Number(e.target.value)||0))} className="w-28 px-2 py-1 rounded-md bg-[#1b1d23] border border-[#2a2f36] text-white/90 text-sm"/>
                    <div className="flex gap-1">{[500,1000,2500,5000].map(b=>(<button key={b} onClick={()=>setFLBudget(b)} className={btn(false)}>${b}</button>))}</div>
                  </div>
                  <div className="text-xs text-[#9aa4b2] mt-2">Estimated impact (demo)</div>
                  <div className="rounded-lg bg-[#0f1116] border border-[#2a2f36] p-3 grid grid-cols-3 gap-2 text-xs">
                    <div><div className="text-[#9aa4b2]">Follow-lift</div><div className="text-white font-semibold">+{Math.round(flEst.upliftPct*100)}%</div></div>
                    <div><div className="text-[#9aa4b2]">Est. CPA</div><div className="text-white font-semibold">${flEst.cpa.toFixed(2)}</div></div>
                    <div><div className="text-[#9aa4b2]">Est. Follows</div><div className="text-white font-semibold">{flEstFollows.toLocaleString()}</div></div>
                  </div>
                  <div className="text-xs text-[#9aa4b2] mt-2">Presets</div>
                  <div className="flex flex-wrap gap-2"><button onClick={savePreset} className={btn(false)}>+ Save current</button>{flPresets.map((p,idx)=>(<div key={idx} className="inline-flex items-center gap-1 px-2 py-1 rounded-full border bg-[#0f1116] border-[#2a2f36] text-white/90 text-xs"><button onClick={()=>loadPreset(p)} className="underline decoration-dotted">{p.name}</button><button onClick={()=>removePresetAt(idx)} className="ml-1 text-white/70">×</button></div>))}</div>
                  <button onClick={()=>alert('Demo: Start Follow-Lift experiment')} className="w-full h-10 rounded-lg bg-[#ff7a00] text-black font-semibold mt-2">Start experiment (demo)</button>
                </div>
              )}

              {/* placeholders */}
              <div className="space-y-2 mt-3">
                <button onClick={()=>togglePodSection('spikeAlerts')} aria-expanded={podSections.spikeAlerts} className="w-full flex items-center justify-between px-3 py-2 rounded-md border bg-[#0f1116] border-[#2a2f36] text-white/90">
                  <span className="text-sm font-semibold flex items-center gap-2">Spike Alerts (soon) <InfoTip text="Be notified when a region's demand jumps by your threshold."/></span>
                  <span className="text-white/70">{podSections.spikeAlerts ? '▾' : '▸'}</span>
                </button>
                {podSections.spikeAlerts && (<div className="text-xs text-[#9aa4b2] rounded-lg bg-[#0f1116] border border-[#2a2f36] p-3">Plan: get alerts when a region spikes by your threshold.</div>)}

                <button onClick={()=>togglePodSection('claimShow')} aria-expanded={podSections.claimShow} className="w-full flex items-center justify-between px-3 py-2 rounded-md border bg-[#0f1116] border-[#2a2f36] text-white/90">
                  <span className="text-sm font-semibold flex items-center gap-2">Claim Show (soon) <InfoTip text="Verify ownership via RSS/Apple ID email to unlock private insights."/></span>
                  <span className="text-white/70">{podSections.claimShow ? '▾' : '▸'}</span>
                </button>
                {podSections.claimShow && (<div className="text-xs text-[#9aa4b2] rounded-lg bg-[#0f1116] border border-[#2a2f36] p-3">Plan: verify via RSS/Apple ID email to unlock private insights.</div>)}
              </div>
            </aside>
          )}
        </section>
      </div>
    </div>
  );
}

// ================= tiny tests =================
export const __TESTS__ = [
  { name: "rScale clamps low", in: 0, expectRange: [4, 4] },
  { name: "rScale sqrt growth", in: 16, expectRange: [4, 16] },
  { name: "degPerPixelX 360→0.5", in: 360, expect: 0.5, fn: "degPerPixelX" },
  { name: "degPerPixelY 360→0.5", in: 360, expect: 0.5, fn: "degPerPixelY" },
  { name: "degPerPixelX 720→0.25", in: 720, expect: 0.25, fn: "degPerPixelX" },
  { name: "degPerPixelY 720→0.25", in: 720, expect: 0.25, fn: "degPerPixelY" },
  { name: "withinUSA true (NY)", lat: 40.7, lon: -74.0, expect: true },
  { name: "withinUSA edge (lat 24)", lat: 24, lon: -100, expect: true },
  { name: "withinUSA false (Paris)", lat: 48.85, lon: 2.35, expect: false },
  { name: "clamp bounds", fn: "clamp", in: [10, 0, 5], expect: 5 },
  { name: "isFrontHemisphere basic", fn: "isFrontHemisphere", in: [[-90, 20, 0], 34.05, -118.24], expectType: "boolean" },
  { name: "computeFollowUplift returns keys", fn: "computeFollowUplift", in: [{ platforms:['Apple'], creatives:['A'], geos:['CA'], durationDays:7 }], expectKeys: ['upliftPct','cpa'] },
  { name: "computeFollowUplift cpa floor", fn: "computeFollowUplift", in: [{ platforms:['Apple','Spotify','YouTube'], creatives:['A','B','C'], geos:['CA','TX','NY','FL','IL'], durationDays:28 }], expectKeyRange: { key:'cpa', min:0.6, max:2.5 } }
];

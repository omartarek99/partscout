// PartScout 3D builder. Loaded on first visit to #build.
// Uses globals from index.html: DS, fetchJSON, fmtMoney, esc, $, n, ddr, cap, CATS, valueOf, state.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

/* ---------------- parts + compatibility ---------------- */
const ic = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const kit = p => Array.isArray(p.modules) ? p.modules : [1, 0];
const SLOTS = [
  {k: 'cpu', label: 'Processor', file: 'cpu.json', icon: CATS.cpu.icon, sub: CATS.cpu.sub, val: p => valueOf('cpu', p), starter: CATS.cpu.ok},
  {k: 'cooler', label: 'CPU cooler', file: 'cpu-cooler.json', icon: ic('<circle cx="12" cy="12" r="8"/><path d="M12 4c2 3 2 5 0 8M20 12c-3 2-5 2-8 0M12 20c-2-3-2-5 0-8M4 12c3-2 5-2 8 0"/>'),
    sub: p => p.size ? `${p.size} mm liquid cooler` : 'Air tower cooler' + (n(p.noise_level) ? ` · ${p.noise_level} dB` : ''), val: p => 1 / p.price, starter: p => p.price >= 20 && p.price <= 90},
  {k: 'mobo', label: 'Motherboard', file: 'motherboard.json', icon: ic('<rect x="3" y="3" width="18" height="18" rx="2"/><rect x="7" y="7" width="5" height="5"/><path d="M15 7h2M15 10h2M7 15h10"/>'),
    sub: p => `${p.socket} · ${p.form_factor} · ${p.memory_slots} RAM slots`, val: p => 1 / p.price,
    starter: p => ['AM4', 'AM5', 'LGA1700', 'LGA1851'].includes(p.socket) && (p.form_factor === 'Mini ITX' || ['ATX', 'Micro ATX'].includes(p.form_factor) && p.memory_slots >= 4)},
  {k: 'ram', label: 'Memory', file: 'memory.json', icon: CATS.ram.icon, sub: CATS.ram.sub, val: p => valueOf('ram', p), starter: CATS.ram.ok},
  {k: 'gpu', label: 'Graphics card', file: 'video-card.json', icon: CATS.gpu.icon, sub: p => `${p.chipset} · ${p.memory} GB` + (p.length ? ` · ${p.length} mm` : ''), val: p => valueOf('gpu', p), starter: p => CATS.gpu.ok(p) && GPU_PERF.some(([r]) => r.test((p.chipset || '').toLowerCase()))},
  {k: 'ssd', label: 'Storage', file: 'internal-hard-drive.json', filter: p => p.type === 'SSD', icon: CATS.ssd.icon,
    sub: p => `${cap(p.capacity)} · ${p.interface || p.form_factor}`, val: p => valueOf('ssd', p), starter: p => p.capacity >= 1000 && /PCIe/.test(p.interface || '')},
  {k: 'psu', label: 'Power supply', file: 'power-supply.json', icon: ic('<rect x="3" y="6" width="18" height="12" rx="1.5"/><circle cx="9" cy="12" r="3.5"/><path d="M16 10h2M16 14h2"/>'),
    sub: p => `${p.wattage} W · ${p.efficiency ? '80+ ' + p.efficiency[0].toUpperCase() + p.efficiency.slice(1) : 'no 80+ rating'}${p.modular ? ' · ' + p.modular + ' modular' : ''}`,
    val: p => ({titanium: 1.3, platinum: 1.2, gold: 1.15, silver: 1.05, bronze: 1}[p.efficiency] || .8) / p.price, starter: p => p.wattage >= 550 && /gold|platinum|titanium/.test(p.efficiency || '') && p.type === 'ATX'},
  {k: 'case', label: 'Case', file: 'case.json', icon: CATS.case.icon, sub: CATS.case.sub, val: p => 1 / p.price, starter: p => p.price <= 130},
];
const S = Object.fromEntries(SLOTS.map(s => [s.k, s]));

function socketOf(cpu) {
  const a = cpu?.microarchitecture || '';
  if (/Zen [45]/.test(a)) return 'AM5';
  if (/^Zen/.test(a)) return 'AM4';
  if (/Arrow/.test(a)) return 'LGA1851';
  if (/Alder|Raptor/.test(a)) return 'LGA1700';
  if (/Comet|Rocket/.test(a)) return 'LGA1200';
  if (/Coffee|Kaby|Skylake/.test(a)) return 'LGA1151';
  return null;
}
function ddrOf(mobo) {
  const s = mobo?.socket;
  if (s === 'AM5' || s === 'LGA1851') return 5;
  if (s === 'LGA1700') return /DDR4/i.test(mobo.name) ? 4 : 5;
  if (['AM4', 'LGA1200', 'LGA1151', 'LGA1150'].includes(s)) return 4;
  return null;
}
const moboRank = m => { const f = m?.form_factor || ''; return !m ? 3 : /ITX|DTX/.test(f) ? 1 : /Micro/.test(f) ? 2 : f === 'ATX' ? 3 : 4; };
const caseRank = c => { const t = c?.type || ''; return !c ? 3 : /Mini ITX|HTPC/.test(t) ? 1 : /MicroATX/.test(t) ? 2 : /Full/.test(t) ? 4 : 3; };
const SIZE = ['', 'Mini-ITX', 'Micro-ATX', 'ATX', 'E-ATX'];
const GPU_W = [[/5090/, 575], [/4090/, 450], [/5080/, 360], [/4080/, 320], [/5070 Ti/, 300], [/4070 Ti/, 285], [/5070/, 250], [/4070/, 200],
  [/5060 Ti/, 180], [/4060 Ti/, 160], [/5060/, 145], [/4060/, 115], [/3090/, 350], [/3080/, 320], [/3070/, 220], [/3060 Ti/, 200], [/3060/, 170], [/3050/, 130],
  [/7900 XTX/, 355], [/7900/, 315], [/9070 XT/, 304], [/9070/, 220], [/7800 XT/, 263], [/7700 XT/, 245], [/9060 XT/, 160], [/7600/, 165], [/6[78]\d0/, 230],
  [/6600/, 132], [/B580/, 190], [/B570/, 150], [/A7[57]0/, 225], [/A580/, 185], [/16[56]0/, 100]];
const gpuWatts = g => !g ? 0 : (GPU_W.find(([r]) => r.test(g.chipset || g.name))?.[1] ?? 75 + (g.memory || 8) * 12);
const draw = b => b.cpu || b.gpu ? Math.round((b.cpu?.tdp || 65) * 1.25 + gpuWatts(b.gpu) + 60) : 0;
const recPsu = w => Math.ceil(w * 1.4 / 50) * 50;
const caseDepth = c => [0, 33, 40, 45, 52][caseRank(c)];

// why part p doesn't fit with the rest of build b (null = fine)
function clash(k, p, b) {
  const x = {...b, [k]: p};
  const is = (...s) => s.includes(k);
  if (is('cpu', 'mobo') && x.cpu && x.mobo && socketOf(x.cpu) && socketOf(x.cpu) !== x.mobo.socket) return k === 'mobo' ? `Needs a ${socketOf(x.cpu)} board for your CPU` : `Needs a ${x.mobo.socket} CPU for your board`;
  if (is('ram', 'mobo') && x.ram && x.mobo && ddrOf(x.mobo) && x.ram.speed?.[0] !== ddrOf(x.mobo)) return k === 'ram' ? `Board takes DDR${ddrOf(x.mobo)}` : `Board takes DDR${ddrOf(x.mobo)}, your RAM is ${ddr(x.ram.speed)}`;
  if (is('ram', 'mobo') && x.ram && x.mobo && kit(x.ram)[0] > x.mobo.memory_slots) return `${kit(x.ram)[0]} sticks but only ${x.mobo.memory_slots} slots`;
  if (is('mobo', 'case') && x.mobo && x.case && caseRank(x.case) < moboRank(x.mobo)) return `${SIZE[moboRank(x.mobo)]} board won't fit ${/^[AE]/.test(SIZE[caseRank(x.case)]) ? 'an' : 'a'} ${SIZE[caseRank(x.case)]} case`;
  if (is('gpu', 'case') && x.gpu?.length && x.case && x.gpu.length / 10 > caseDepth(x.case) - 7) return `${x.gpu.length} mm card is likely too long for this case`;
  if (k === 'psu' && draw(x) && p.wattage < draw(x)) return `Too weak: build draws ~${draw(x)} W`;
  return null;
}

/* ---------------- state ---------------- */
const KEY = 'partscout-build-v1';
let build = {};
try { build = JSON.parse(localStorage.getItem(KEY)) || {}; } catch {}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(build)); } catch {} };
const rowsCache = {};
const rows = k => rowsCache[k] ||= fetchJSON(DS + S[k].file).then(all => all.filter(p => n(p.price) && p.price > 0 && p.name && (!S[k].filter || S[k].filter(p))))
  .catch(e => { delete rowsCache[k]; throw e; });

/* ---------------- part photos (live, Wikipedia API) ----------------
   No free API has a photo of every exact product, so each part gets a real photo of its
   family (its GPU series, CPU generation, RAM type, board size...). Titles are tried in order. */
function photoTitles(k, p) {
  const a = p.microarchitecture || '', c = p.chipset || '';
  return {
    cpu: () => [{'Arrow Lake': 'Arrow Lake (microprocessor)'}[a] || a.replace(' Refresh', ''), /AMD/.test(p.name) ? 'Ryzen' : 'Raptor Lake'],
    gpu: () => [/RTX (\d)0/.test(c) ? `GeForce RTX ${c.match(/RTX (\d)0/)[1]}0 series` : /GTX 16/.test(c) ? 'GeForce 16 series'
      : /RX (\d)\d{3}/.test(c) ? `Radeon RX ${c.match(/RX (\d)\d{3}/)[1]}000 series` : /Arc/.test(c) ? 'Intel Arc' : '', 'Graphics card'],
    ram: () => [`DDR${p.speed?.[0]} SDRAM`, 'DIMM'],
    ssd: () => [/M\.2/.test(p.form_factor || '') ? 'M.2' : '', 'Solid-state drive'],
    mobo: () => [{'Micro ATX': 'MicroATX', 'Mini ITX': 'Mini-ITX', ATX: 'ATX'}[p.form_factor] || '', 'ATX'],
    psu: () => ['Power supply unit (computer)'],
    case: () => ['Computer case'],
    cooler: () => [p.size ? 'Computer cooling' : 'Heat sink'],
  }[k]().filter(Boolean);
}
const photoReq = {};   // title -> Promise<url|null>
function fetchPhotos(titles) {
  const need = [...new Set(titles)].filter(t => !photoReq[t]);
  for (let i = 0; i < need.length; i += 50) {
    const chunk = need.slice(i, i + 50);
    const req = fetchJSON('https://en.wikipedia.org/w/api.php?action=query&format=json&origin=*&redirects=1&prop=pageimages&piprop=thumbnail&pithumbsize=96&titles='
      + encodeURIComponent(chunk.join('|'))).then(j => {
      const alias = {}; [...(j.query?.normalized || []), ...(j.query?.redirects || [])].forEach(r => alias[r.from] = r.to);
      const pages = Object.values(j.query?.pages || {});
      return Object.fromEntries(chunk.map(t => { let r = t; for (let n = 0; alias[r] && n < 3; n++) r = alias[r]; const src = pages.find(p => p.title === r)?.thumbnail?.source;
        // logos and diagrams aren't pictures of the part: skip to the next title
        return [t, src && !/logo|wordmark|\.svg/i.test(src) ? src : null]; }));
    });
    chunk.forEach(t => photoReq[t] = req.then(m => m[t]).catch(() => { delete photoReq[t]; return null; }));
  }
  return Promise.all(titles.map(t => photoReq[t]));
}
// swap every [data-photo] placeholder under root for its first available photo
async function hydratePhotos(root) {
  const els = [...root.querySelectorAll('[data-photo]')];
  const titles = els.flatMap(e => e.dataset.photo.split('|'));
  const urls = await fetchPhotos(titles);
  const byTitle = Object.fromEntries(titles.map((t, i) => [t, urls[i]]));
  for (const e of els) {
    const ts = e.dataset.photo.split('|'), url = ts.map(t => byTitle[t]).find(Boolean);
    if (url && e.isConnected && !e.classList.contains('exact')) { e.innerHTML = `<img src="${esc(url)}" alt="" loading="lazy">`; e.title = `Example photo: ${ts.find(t => byTitle[t])} (Wikipedia)`; e.classList.add('has-photo'); }
  }
  // then upgrade to the real product photo where Icecat has one
  els.filter(e => e.dataset.ice).forEach(e => seen.observe(e));
}
const seen = new IntersectionObserver(entries => entries.forEach(async en => {
  if (!en.isIntersecting) return;
  const e = en.target; seen.unobserve(e);
  const url = await exactPhoto(JSON.parse(e.dataset.ice));
  if (url && e.isConnected) { e.innerHTML = `<img src="${esc(url)}" alt="" loading="lazy" referrerpolicy="no-referrer">`; e.title = 'Product photo'; e.classList.add('has-photo', 'exact'); }
}), {rootMargin: '120px'});
const photoAttr = (k, p) => esc(photoTitles(k, p).join('|')) + `" data-ice="${esc(JSON.stringify({k, name: p.name, chipset: p.chipset, memory: p.memory}))}`;

/* Exact product photos: Open Icecat (free, no key) covers some brands (MSI, ASUS, Gigabyte...) when
   looked up by brand + product code. We try the part's own model name as the code and only accept a
   result whose category matches and whose title contains every word of the model. */
const ICE_CAT = {mobo: /motherboard/i, psu: /power supply/i, gpu: /graphics card/i};
const PKEY = 'partscout-photos-v2';
let exactCache = {};
try { exactCache = JSON.parse(localStorage.getItem(PKEY)) || {}; } catch {}
const exactReq = {};
let iceSlots = 4; const iceWait = [];
const iceGate = async fn => { if (iceSlots <= 0) await new Promise(r => iceWait.push(r)); iceSlots--; try { return await fn(); } finally { iceSlots++; iceWait.shift()?.(); } };
// GPU names repeat across chips ("XFX Swift OC"), so the chip is part of the key (same key as tools/save-photos.mjs)
const pkey = d => d.k === 'gpu' ? `${d.name}|${d.chipset || ''}` : d.name;
// photos saved into the site by tools/save-photos.mjs: {key: 'photos/…jpg' | '' (searched, none found)}
const savedPhotos = fetchJSON('photos/index.json').catch(() => ({}));
// cache values: url = found, '' = Icecat miss (Serper not tried yet), '-' = nothing found anywhere
async function exactPhoto(d) {
  const id = pkey(d), saved = await savedPhotos;
  if (saved[id]) return saved[id];                     // stored in the site: no API call, survives API limits
  const c = exactCache[id], key = serperKey();
  if (c || c === '' && !key || saved[id] === '' && !key) return c === '-' ? '' : c || '';
  return exactReq[id + !!key] ||= iceGate(async () => {
    let url = c === undefined && ICE_CAT[d.k] ? await icecat(d) : '';
    if (!url && key) { url = await serper(d, key); if (url === null) { delete exactReq[id + !!key]; return ''; } }  // network/key error: retry later
    exactCache[id] = url || (key ? '-' : '');
    try { localStorage.setItem(PKEY, JSON.stringify(exactCache)); } catch {}
    return url;
  });
}
async function icecat(d) {
    const [brand, ...rest] = d.name.split(' '), model = rest.join(' ');
    const codes = [model]; if (d.k === 'gpu' && d.chipset) codes.push(`${d.chipset} ${d.memory}G ${model}`);
    const need = rest.map(w => w.toLowerCase()).concat(d.k === 'gpu' && d.chipset ? [d.chipset.match(/\d{3,4}/)?.[0]].filter(Boolean) : []);
    let url = '';
    for (const code of codes) {
      try {
        const j = await fetchJSON('https://live.icecat.biz/api?lang=en&shopname=openicecat-live&Brand=' + encodeURIComponent(brand) + '&ProductCode=' + encodeURIComponent(code));
        const gi = j.data?.GeneralInfo || {}, title = (gi.Title || '').toLowerCase(), pic = j.data?.Gallery?.[0];
        if (pic && ICE_CAT[d.k].test(gi.Category?.Name?.Value || '') && need.every(w => title.includes(w))) { url = pic.LowPic || pic.Pic500x500 || pic.Pic; break; }
      } catch {}   // not in the open catalogue: Icecat answers with an error
    }
    return url;
}

/* Serper.dev (Google Images) for every other part. The user's key lives only in this browser's localStorage. */
const SKEY = 'partscout-serper-key';
const serperKey = () => { try { return localStorage.getItem(SKEY) || ''; } catch { return ''; } };
const TYPE = {cpu: 'processor', gpu: 'graphics card', mobo: 'motherboard', ram: 'memory kit', ssd: 'SSD', psu: 'power supply', case: 'PC case', cooler: 'CPU cooler'};
let keyError = '';
// returns a photo url, '' when nothing trustworthy was found, null on a key/network error
async function serper(d, key) {
  try {
    const r = await fetch('https://google.serper.dev/images', {method: 'POST', headers: {'X-API-KEY': key, 'Content-Type': 'application/json'},
      body: JSON.stringify({q: `${d.name}${d.k === 'gpu' && d.chipset ? ' ' + d.chipset : ''} ${TYPE[d.k]}`, num: 10})});
    if (!r.ok) { keyError = [401, 403].includes(r.status) ? 'Serper rejected this key.' : [402, 429].includes(r.status) ? 'Serper credits or rate limit reached.' : `Serper error ${r.status}.`; return null; }
    const {images = []} = await r.json();
    // accept only an image whose title or page names this exact part: every model word, plus the GPU chip number
    const words = d.name.toLowerCase().split(/\s+/).filter(w => w.length >= 3 && !/^\d+(gb|tb|w|mm)?$/.test(w));
    if (d.k === 'gpu') words.push(d.chipset?.match(/\d{3,4}/)?.[0]);
    const hit = images.find(i => { const t = `${i.title} ${i.link}`.toLowerCase(); return words.filter(Boolean).every(w => t.includes(w)); });
    return hit?.thumbnailUrl || hit?.imageUrl || '';
  } catch { return null; }
}

/* key dialog */
$('photosBtn').onclick = () => {
  $('kinput').value = serperKey();
  $('kstatus').textContent = serperKey() ? 'A key is saved in this browser.' : 'No key saved yet: exact photos only come from Icecat.';
  $('keys').showModal();
};
$('kclose').onclick = () => $('keys').close();
$('ksave').onclick = async () => {
  const key = $('kinput').value.trim(); if (!key) return;
  $('kstatus').textContent = 'Checking the key…'; keyError = '';
  if (await serper({k: 'cpu', name: 'AMD Ryzen 5 7600X'}, key) === null) { $('kstatus').textContent = keyError || "Couldn't reach Serper. Check your connection."; return; }
  try { localStorage.setItem(SKEY, key); } catch {}
  $('kstatus').textContent = 'Key works and is saved. Exact photos load as you scroll through parts.';
  renderSlots(); if ($('pick').open) renderPicker();
};
$('kremove').onclick = () => { try { localStorage.removeItem(SKEY); } catch {} $('kinput').value = ''; $('kstatus').textContent = 'Key removed from this browser.'; };

/* ---------------- side panels ---------------- */
function renderSlots(flash) {
  $('slots').innerHTML = SLOTS.map(s => {
    const p = build[s.k];
    return `<button class="slot ${p ? 'filled' : 'empty'}${flash === s.k ? ' flash' : ''}" data-slot="${s.k}">
      <span class="ic"${p ? ` data-photo="${photoAttr(s.k, p)}"` : ''}>${s.icon}</span>
      <span class="tx"><small>${s.label}</small><b>${p ? esc(p.name) : '+ Choose ' + s.label.toLowerCase()}</b>${p ? `<em>${esc(s.sub(p))}</em>` : ''}</span>
      ${p ? `<span class="pr mono">${fmtMoney(p.price)}</span>` : ''}</button>`;
  }).join('');
  hydratePhotos($('slots'));
  const have = SLOTS.filter(s => build[s.k]).length;
  $('pcount').textContent = `${have} / ${SLOTS.length}`;
  const total = SLOTS.reduce((t, s) => t + (build[s.k]?.price || 0), 0);
  $('total').textContent = $('sTotal').textContent = total ? fmtMoney(total) : '—';

  const w = draw(build), rec = recPsu(w), psu = build.psu?.wattage;
  $('pw').textContent = $('sWatts').textContent = w ? `~${w} W` : '—';
  $('pwbar').style.width = (w ? Math.min(100, w / (psu || rec) * 100) : 0) + '%';
  $('pwtxt').textContent = !w ? 'Add a CPU and graphics card to estimate.' : psu ? `${Math.round(w / psu * 100)}% of your ${psu} W power supply. ${rec} W recommended.` : `We recommend a ${rec} W power supply or bigger.`;

  const L = [], b = build, add = (cls, t, s) => L.push(`<li class="${cls}"><i>${{ok: '✓', warn: '!', bad: '✕', todo: '•'}[cls]}</i><span>${esc(t)}${s ? `<small>${esc(s)}</small>` : ''}</span></li>`);
  if (b.cpu && b.mobo) socketOf(b.cpu) ? (socketOf(b.cpu) === b.mobo.socket ? add('ok', 'CPU fits the motherboard', `Both use ${b.mobo.socket}`) : add('bad', 'CPU and motherboard sockets differ', `CPU needs ${socketOf(b.cpu)}, board is ${b.mobo.socket}`)) : add('warn', 'Check the CPU socket by hand', 'We could not tell this CPU\'s socket');
  if (b.ram && b.mobo) ddrOf(b.mobo) ? (b.ram.speed?.[0] === ddrOf(b.mobo) ? add('ok', `RAM type matches (DDR${ddrOf(b.mobo)})`) : add('bad', 'Wrong RAM type', `Board takes DDR${ddrOf(b.mobo)}, RAM is ${ddr(b.ram.speed)}`)) : add('warn', 'Check RAM type by hand');
  if (b.ram && b.mobo && kit(b.ram)[0] > b.mobo.memory_slots) add('bad', 'Not enough RAM slots', `${kit(b.ram)[0]} sticks, ${b.mobo.memory_slots} slots`);
  if (b.mobo && b.case) caseRank(b.case) >= moboRank(b.mobo) ? add('ok', 'Motherboard fits the case', `${SIZE[moboRank(b.mobo)]} in ${/^[AE]/.test(SIZE[caseRank(b.case)]) ? 'an' : 'a'} ${SIZE[caseRank(b.case)]} case`) : add('bad', "Motherboard won't fit the case", `${SIZE[moboRank(b.mobo)]} board needs a bigger case`);
  if (b.gpu && b.case) !b.gpu.length ? add('warn', 'Check graphics card length by hand', "We don't know this card's length") : b.gpu.length / 10 > caseDepth(b.case) - 7 ? add('warn', 'Graphics card may be too long', `${b.gpu.length} mm card; check the case's max GPU length`) : add('ok', 'Graphics card should fit', `${b.gpu.length} mm card`);
  if (w && psu) psu >= rec ? add('ok', 'Power supply has headroom', `${psu} W for ~${w} W`) : psu >= w ? add('warn', 'Power supply is tight', `${rec} W recommended`) : add('bad', 'Power supply too weak', `Needs at least ${rec} W`);
  if (b.cpu && !b.gpu && !b.cpu.graphics) add('bad', 'No video output', 'This CPU has no integrated graphics: add a graphics card');
  if (b.cpu && !b.cooler) add('warn', 'No CPU cooler yet', 'Some CPUs include one in the box; K / X models usually do not');
  if (b.cooler?.size && b.case && caseRank(b.case) === 1) add('warn', 'Check the radiator fits', 'Small cases often fit 240 mm at most');
  SLOTS.filter(s => !b[s.k] && !(s.k === 'cooler' && b.cpu)).forEach(s => add('todo', 'Choose ' + s.label.toLowerCase()));
  $('checks').innerHTML = L.join('');
  const bad = L.filter(x => x.includes('"bad"')).length, warn = L.filter(x => x.includes('"warn"')).length;
  $('cstat').textContent = bad ? `${bad} problem${bad > 1 ? 's' : ''}` : warn ? `${warn} to check` : have === SLOTS.length ? 'All good' : '';
}

/* ---------------- part picker ---------------- */
let pickSlot = null, pickShown = 60;
async function openPicker(k) {
  pickSlot = k; pickShown = 60;
  $('pTitle').textContent = 'Choose ' + S[k].label.toLowerCase();
  $('pq').value = '';
  $('plist').innerHTML = '<div class="empty">Loading parts…</div>';
  $('pick').showModal();
  try { await rows(k); } catch (e) { $('plist').innerHTML = `<div class="err" style="margin:16px">Couldn't load parts: ${esc(e.message)}</div>`; return; }
  if (pickSlot === k) renderPicker();
}
async function renderPicker() {
  const k = pickSlot, s = S[k], q = $('pq').value.toLowerCase().trim();
  const list = (await rows(k))
    .filter(p => (!$('pstarter').checked || s.starter(p)) && (!q || (p.name + ' ' + s.sub(p)).toLowerCase().includes(q)))
    .map(p => ({p, why: clash(k, p, build)}))
    .filter(x => $('pall').checked || !x.why)
    .sort((a, b) => !!a.why - !!b.why || (s.val(b.p) || 0) - (s.val(a.p) || 0));
  const cur = build[k];
  $('plist').innerHTML = (cur ? `<div class="prow"><div class="tx"><b>Current: ${esc(cur.name)}</b></div><button class="btn" data-remove>Remove</button></div>` : '') +
    (list.length ? list.slice(0, pickShown).map(({p, why}, i) => `<div class="prow${why ? ' no' : ''}"><span class="thumb" data-photo="${photoAttr(k, p)}">${s.icon}</span><div class="tx"><b>${esc(p.name)}</b><span class="sub">${esc(s.sub(p))}</span>${why ? `<div class="why">✕ ${esc(why)}</div>` : ''}</div>
      <span class="pr mono">${fmtMoney(p.price)}</span><button class="btn${why ? '' : ' primary'}" data-i="${i}">${cur?.name === p.name ? 'Selected' : 'Add'}</button></div>`).join('')
      + (list.length > pickShown ? `<div style="padding:14px;text-align:center"><button class="btn" data-more>Show more (${list.length - pickShown} left)</button></div>` : '')
      : `<div class="empty">Nothing compatible matches. Try unticking <b>Starter-friendly</b> or ticking <b>Show incompatible</b>.</div>`);
  $('plist')._list = list;
  hydratePhotos($('plist'));
}
$('plist').onclick = e => {
  if (e.target.closest('[data-more]')) { pickShown += 60; renderPicker(); return; }
  if (e.target.closest('[data-remove]')) { delete build[pickSlot]; changed(pickSlot); $('pick').close(); return; }
  const b = e.target.closest('[data-i]'); if (!b) return;
  build[pickSlot] = $('plist')._list[+b.dataset.i].p;
  changed(pickSlot); $('pick').close();
};
let pt; $('pq').oninput = () => { clearTimeout(pt); pt = setTimeout(() => { pickShown = 60; renderPicker(); }, 150); };
$('pstarter').onchange = $('pall').onchange = () => { pickShown = 60; renderPicker(); };
$('pclose').onclick = () => $('pick').close();
$('pick').addEventListener('close', () => $('slots').querySelector(`[data-slot="${pickSlot}"]`)?.focus());
$('pick').onclick = e => { if (e.target === $('pick')) $('pick').close(); };
$('slots').onclick = e => { const b = e.target.closest('[data-slot]'); if (b) openPicker(b.dataset.slot); };

/* ---------------- auto build ---------------- */
const BUDGETS = [600, 800, 1000, 1300, 1800];
// caps for the supporting parts; CPU + GPU then share whatever is left
const SHARE = {cpu: .22, mobo: .12, ram: .07, ssd: .07, case: .07, cooler: .03, psu: .08};
function renderBudgets() {
  const v = $('budget').value || 1000;
  $('budget').innerHTML = BUDGETS.map(u => `<option value="${u}"${+v === u ? ' selected' : ''}>Budget: ${fmtMoney(u, 0)}</option>`).join('');
}
const spent = (b, skip) => SLOTS.reduce((t, s) => t + (s.k !== skip && b[s.k]?.price || 0), 0);
// best part for slot k under `cap`: fastest for CPU/GPU, best value otherwise; cheapest compatible if nothing fits the cap
function choose(all, b, k, cap) {
  let fit = all[k].filter(p => !clash(k, p, b));
  // PSU: want the recommended headroom, not just the bare minimum
  if (k === 'psu' && draw(b)) { const roomy = fit.filter(p => p.wattage >= recPsu(draw(b))); if (roomy.length) fit = roomy; }
  // hot CPUs (125 W+) need a real cooler, not the cheapest tower
  if (k === 'cooler' && b.cpu?.tdp >= 125) { const big = fit.filter(p => p.price >= 35); if (big.length) fit = big; }
  const good = fit.filter(S[k].starter), pool = good.length ? good : fit;
  const score = k === 'cpu' || k === 'gpu' ? CATS[k].perf : S[k].val, under = pool.filter(p => p.price <= cap);
  return under.length ? under.reduce((a, p) => score(p) > score(a) || score(p) === score(a) && p.price < a.price ? p : a)
    : pool.reduce((a, p) => p.price < a.price ? p : a, pool[0]);
}
function autoBuild(all, budget) {
  const b = {}, set = (k, p) => p ? (b[k] = p) : delete b[k];
  set('cpu', choose(all, b, 'cpu', budget * SHARE.cpu));
  for (const k of ['mobo', 'ram', 'ssd', 'case', 'cooler']) set(k, choose(all, b, k, budget * SHARE[k]));
  set('gpu', choose(all, b, 'gpu', budget - spent(b) - budget * SHARE.psu));
  set('psu', choose(all, b, 'psu', budget - spent(b)));
  // spend what's left: bigger GPU first, then CPU; keep the upgrade only if a fitting PSU is still affordable
  for (const k of ['gpu', 'cpu', 'gpu']) {
    const left = budget - spent(b); if (left < 25) break;
    const old = {...b}, up = choose(all, b, k, b[k].price + left);
    if (!up || up === b[k] || CATS[k].perf(up) <= CATS[k].perf(b[k])) continue;
    set(k, up);
    if (b.psu.wattage < recPsu(draw(b))) set('psu', choose(all, b, 'psu', budget - spent(b, 'psu')));
    if (b.cpu.tdp >= 125 && b.cooler?.price < 35) set('cooler', choose(all, b, 'cooler', b.cooler.price + budget - spent(b)));
    if (spent(b) > budget || b.psu.wattage < recPsu(draw(b)) || k === 'cpu' && clash('mobo', b.mobo, b)) Object.assign(b, old);
  }
  // still over (a cheap-enough GPU didn't exist)? step the CPU down to make room
  if (spent(b) > budget && b.cpu) {
    const cpu = choose(all, b, 'cpu', b.cpu.price - (spent(b) - budget));
    if (cpu && cpu.price < b.cpu.price) set('cpu', cpu);
  }
  return b;
}
$('auto').onclick = async () => {
  const btn = $('auto'), budget = +$('budget').value;
  btn.disabled = true; btn.textContent = 'Picking parts…';
  try {
    const all = Object.fromEntries(await Promise.all(SLOTS.map(async s => [s.k, await rows(s.k)])));
    build = autoBuild(all, budget); changed('all');
  } catch (e) { alert("Couldn't load parts: " + e.message); }
  btn.disabled = false; btn.textContent = '⚡ Auto-build starter PC';
};
$('reset').onclick = () => { build = {}; changed('all'); };

/* ---------------- 3D scene ---------------- */
const canvas = $('scene'), stage = $('stage');
const renderer = new THREE.WebGLRenderer({canvas, antialias: true, alpha: true});
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(renderer), 0.04).texture;
const camera = new THREE.PerspectiveCamera(35, 1, 1, 500);
const HOME = new THREE.Vector3(78, 44, 62);
camera.position.copy(HOME);
const controls = new OrbitControls(camera, canvas);
controls.target.set(0, 22, 0);
controls.enableDamping = true;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
controls.autoRotate = !calm; controls.autoRotateSpeed = 0.8;
controls.minDistance = 35; controls.maxDistance = 170; controls.maxPolarAngle = Math.PI * 0.52;
scene.add(new THREE.HemisphereLight(0xffffff, 0x202024, 0.6));
const key = new THREE.DirectionalLight(0xffffff, 1.6); key.position.set(60, 90, 50); scene.add(key);
const rim = new THREE.DirectionalLight(0x8899ff, 0.6); rim.position.set(-60, 40, -60); scene.add(rim);
const glow = new THREE.PointLight(0xe5197e, 40, 60, 1.6); scene.add(glow);

// floor
const floor = new THREE.Mesh(new THREE.CircleGeometry(48, 64), new THREE.MeshStandardMaterial({color: 0x111114, roughness: .9}));
floor.rotation.x = -Math.PI / 2; floor.position.y = -0.6; scene.add(floor);
const ring = new THREE.Mesh(new THREE.RingGeometry(46, 47, 96), new THREE.MeshBasicMaterial({color: 0xe5197e, transparent: true, opacity: .35}));
ring.rotation.x = -Math.PI / 2; ring.position.y = -0.55; scene.add(ring);

// materials
const M = {
  dark: new THREE.MeshStandardMaterial({color: 0x1a1b1e, metalness: .4, roughness: .5}),
  black: new THREE.MeshStandardMaterial({color: 0x0c0c0e, metalness: .3, roughness: .6}),
  pcb: new THREE.MeshStandardMaterial({color: 0x15171a, metalness: .2, roughness: .7}),
  metal: new THREE.MeshStandardMaterial({color: 0xb9bcc4, metalness: .9, roughness: .25}),
  alu: new THREE.MeshStandardMaterial({color: 0x8d9099, metalness: .8, roughness: .35}),
  gold: new THREE.MeshStandardMaterial({color: 0xc9a14a, metalness: .9, roughness: .3}),
  glass: new THREE.MeshStandardMaterial({color: 0x9fb4cc, metalness: 0, roughness: .05, transparent: true, opacity: .12, depthWrite: false}),
  ghost: new THREE.MeshStandardMaterial({color: 0x2a2b30, transparent: true, opacity: .18, depthWrite: false}),
  rgb: new THREE.MeshStandardMaterial({color: 0xe5197e, emissive: 0xe5197e, emissiveIntensity: 2.2}),
  blade: new THREE.MeshStandardMaterial({color: 0x1d1e22, metalness: .2, roughness: .6, transparent: true, opacity: .92}),
};
for (const m of Object.values(M)) m.envMapIntensity = .45;
const box = (w, h, d, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); return o; };
/* ---------------- textures: drawn on canvas from each part's real data ---------------- */
const texCache = {};
function tex(key, w, h, draw, rx, ry) {
  const k = rx ? `${key}|${rx.toFixed(1)}|${ry.toFixed(1)}` : key;
  if (texCache[k]) return texCache[k];
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  if (rx) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); }
  return texCache[k] = t;
}
const tone = s => /white/i.test(s || '') ? '#e4e5e9' : /silver|gr[ae]y/i.test(s || '') ? '#a1a6ae' : /pink/i.test(s || '') ? '#e7a9c5' : /red/i.test(s || '') ? '#7a1418' : '#17181b';
const light = s => /white|silver|gr[ae]y|pink/i.test(s || '');
function grain(x, w, h, amt = 10) {           // powder-coat speckle
  const d = x.getImageData(0, 0, w, h), a = d.data;
  for (let i = 0; i < a.length; i += 4) { const n = (Math.random() - .5) * amt; a[i] += n; a[i + 1] += n; a[i + 2] += n; }
  x.putImageData(d, 0, 0);
}
function brushed(x, w, h, base, streak = .07) { // brushed aluminium: thin horizontal streaks
  x.fillStyle = base; x.fillRect(0, 0, w, h);
  for (let i = 0; i < h * 3; i++) { x.fillStyle = `rgba(${Math.random() < .5 ? '255,255,255' : '0,0,0'},${Math.random() * streak})`; x.fillRect(0, Math.random() * h, w, Math.random() * 1.5 + .3); }
}
function txt(x, s, px, y, size, color, weight = 700, align = 'center', font = 'Inter, Arial, sans-serif') {
  x.font = `${weight} ${size}px ${font}`; x.fillStyle = color; x.textAlign = align; x.textBaseline = 'middle'; x.fillText(s, px, y);
}
function hexHoles(x, x0, y0, w, h, r, color) {   // perforated / mesh pattern
  x.fillStyle = color;
  for (let row = 0, y = y0 + r; y < y0 + h - r; row++, y += r * 1.75)
    for (let cx = x0 + r + (row % 2) * r; cx < x0 + w - r; cx += r * 2.05) {
      x.beginPath(); for (let k = 0; k < 6; k++) { const a = Math.PI / 3 * k + Math.PI / 6; x.lineTo(cx + Math.cos(a) * r * .82, y + Math.sin(a) * r * .82); } x.fill();
    }
}
const mat = (o = {}) => new THREE.MeshStandardMaterial({envMapIntensity: .45, roughness: .6, metalness: .3, ...o});
const brandWord = p => (p?.name || '').split(' ')[0].toUpperCase();

// ---- case ----
function caseMats(c, W, H, D) {
  const col = tone(c.color), lite = light(c.color), hole = lite ? '#8b8d93' : '#040405';
  const airflow = /mesh|air|flow|meshify|lancool|4000d|h5|nr200|torrent|north/i.test(c.name);
  const finish = tex('finish' + col, 256, 256, (x, w, h) => { x.fillStyle = col; x.fillRect(0, 0, w, h); grain(x, w, h, lite ? 8 : 6); });
  const body = mat({map: finish, roughness: .75, metalness: .2});
  const meshT = tex('mesh' + col, 64, 64, (x, w, h) => { x.fillStyle = col; x.fillRect(0, 0, w, h); hexHoles(x, -8, -8, 80, 80, 7, hole); }, W / 1.6, H / 1.6);
  const front = airflow ? mat({map: meshT, bumpMap: meshT, bumpScale: 1.5, roughness: .8}) : mat({
    map: tex('front' + col + c.name, 256, 512, (x, w, h) => {
      x.fillStyle = col; x.fillRect(0, 0, w, h); grain(x, w, h, 6);
      x.fillStyle = lite ? 'rgba(0,0,0,.08)' : 'rgba(255,255,255,.05)'; x.fillRect(w * .44, 0, w * .12, h);   // centre seam
      hexHoles(x, 0, 0, w * .1, h, 5, hole); hexHoles(x, w * .9, 0, w * .1, h, 5, hole);                 // side intake slits
      txt(x, brandWord(c), w / 2, h * .93, 18, lite ? '#55575d' : '#7a7c83', 800);
    }), roughness: .4, metalness: .35});
  const top = mat({map: tex('top' + col + c.name, 256, 512, (x, w, h) => {
    x.fillStyle = col; x.fillRect(0, 0, w, h); grain(x, w, h, 6);
    x.fillStyle = lite ? '#c9cacf' : '#0d0d0f'; x.fillRect(w * .1, h * .08, w * .8, h * .72);
    hexHoles(x, w * .1, h * .08, w * .8, h * .72, 6, hole);                                       // magnetic dust filter
    x.fillStyle = '#0a0a0b'; x.beginPath(); x.arc(w * .5, h * .9, 13, 0, 7); x.fill();              // power button
    x.strokeStyle = '#e5197e'; x.lineWidth = 2; x.stroke();
    [[.28, '#1d6fe0'], [.36, '#1d6fe0'], [.66, '#111'], [.74, '#111']].forEach(([u, cl]) => { x.fillStyle = cl; x.fillRect(w * u - 6, h * .885, 12, 7); });   // USB + audio
  })});
  const rear = mat({map: tex('rear' + col, 256, 512, (x, w, h) => {
    x.fillStyle = col; x.fillRect(0, 0, w, h); grain(x, w, h, 6);
    x.fillStyle = '#060607'; x.fillRect(w * .62, h * .06, w * .3, h * .3);                         // I/O shield
    for (let i = 0; i < 10; i++) { x.fillStyle = i % 3 ? '#2b5fc8' : '#9aa0a8'; x.fillRect(w * .66 + (i % 2) * 22, h * .09 + Math.floor(i / 2) * 26, 16, 9); }
    x.fillStyle = hole; x.beginPath(); x.arc(w * .32, h * .2, w * .21, 0, 7); x.fill();             // rear fan vent
    x.fillStyle = col; hexHoles(x, w * .11, h * .06, w * .42, h * .28, 5, col);
    for (let i = 0; i < 7; i++) { x.fillStyle = lite ? '#b7b9be' : '#26272b'; x.fillRect(w * .22, h * .42 + i * 15, w * .66, 10); }   // PCIe slot covers
    x.fillStyle = '#0b0b0c'; x.fillRect(w * .12, h * .8, w * .62, h * .17);                         // PSU cut-out
    hexHoles(x, w * .14, h * .81, w * .4, h * .15, 4, '#000');
    x.fillStyle = '#1b1b1d'; x.fillRect(w * .58, h * .86, w * .12, h * .06);                        // IEC socket
  })});
  return {body, front, top, rear, airflow};
}

// ---- GPU ----
function gpuLook(p) {
  const ch = (p?.chipset || '').toUpperCase();
  const vendor = /RTX|GTX|GEFORCE/.test(ch) ? ['GEFORCE RTX', '#76b900'] : /RADEON|RX /.test(ch) ? ['RADEON', '#e4002b'] : /ARC/.test(ch) ? ['INTEL ARC', '#0071c5'] : ['GRAPHICS', '#9aa0a8'];
  return {ch, vendor, col: tone(p?.color), lite: light(p?.color), brand: brandWord(p) || 'GPU'};
}
function gpuMats(p, nf) {
  const g = gpuLook(p), key = (p?.name || '') + g.ch + nf;
  const plain = mat({color: g.col, roughness: .5});
  const fanSide = mat({roughness: .45, metalness: .35, map: tex('gfan' + key, 256, 640, (x, w, h) => {
    x.fillStyle = g.col; x.fillRect(0, 0, w, h); grain(x, w, h, 6);
    x.fillStyle = g.lite ? 'rgba(0,0,0,.08)' : 'rgba(255,255,255,.06)';               // angular shroud facets
    for (let i = 0; i < nf + 1; i++) { const y = i * h / nf; x.beginPath(); x.moveTo(0, y - 40); x.lineTo(w, y + 40); x.lineTo(w, y + 70); x.lineTo(0, y - 10); x.fill(); }
    for (let i = 0; i < nf; i++) { const cy = (i + .5) * h / nf; x.fillStyle = '#050506'; x.beginPath(); x.arc(w / 2, cy, Math.min(w, h / nf) * .47, 0, 7); x.fill(); }
    x.strokeStyle = g.vendor[1]; x.lineWidth = 3; x.beginPath(); x.moveTo(w * .06, 8); x.lineTo(w * .06, h - 8); x.stroke();
  })});
  const edge = mat({roughness: .4, metalness: .4, map: tex('gedge' + key, 1024, 128, (x, w, h) => {
    x.fillStyle = g.lite ? '#d9dade' : '#0f1012'; x.fillRect(0, 0, w, h); grain(x, w, h, 5);
    x.fillStyle = g.vendor[1]; x.fillRect(w * .3, h * .78, w * .4, 4);
    txt(x, g.vendor[0], w * .5, h * .62, 44, g.lite ? '#222' : '#f2f2f4', 800);
    txt(x, g.brand, w * .92, h * .62, 26, g.lite ? '#555' : '#8d9097', 800, 'right');
    txt(x, g.ch.replace(/GEFORCE |RADEON |INTEL /, ''), w * .08, h * .62, 22, g.vendor[1], 700, 'left');
  })});
  const back = mat({metalness: .75, roughness: .35, map: tex('gback' + key, 256, 640, (x, w, h) => {
    brushed(x, w, h, g.lite ? '#d6d8dc' : '#2a2c31');
    hexHoles(x, w * .15, h * .78, w * .7, h * .18, 6, '#08080a');                        // flow-through vent
    x.save(); x.translate(w * .5, h * .4); x.rotate(-Math.PI / 2); txt(x, g.brand, 0, 0, 46, g.lite ? '#77797f' : '#5b5e66', 900); x.restore();
  })});
  return {plain, fanSide, edge, back};
}

// ---- CPU heat-spreader with the real model etched on ----
function ihsMat(p) {
  const amd = /AMD/.test(p?.name || ''), model = (p?.name || '').replace(/^(AMD|Intel)\s*/, '').toUpperCase();
  return mat({metalness: .85, roughness: .3, map: tex('ihs' + p?.name, 512, 512, (x, w, h) => {
    const gr = x.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w * .7); gr.addColorStop(0, '#d9dbe0'); gr.addColorStop(1, '#a9acb3');
    x.fillStyle = gr; x.fillRect(0, 0, w, h); grain(x, w, h, 10);
    const ink = '#585b62';
    if (amd) { txt(x, 'AMD', w * .5, h * .24, 70, ink, 900); txt(x, 'RYZEN', w * .5, h * .38, 44, ink, 800); }
    else { txt(x, 'intel.', w * .5, h * .27, 72, ink, 600); txt(x, 'CORE', w * .5, h * .4, 40, ink, 800); }
    txt(x, model, w * .5, h * .56, Math.min(44, 900 / Math.max(8, model.length)), ink, 700);
    txt(x, amd ? '100-000000' + (p?.tdp || 65) : 'SRN' + (p?.core_count || 6) + 'K  ' + (p?.core_clock || 3) + '0GHZ', w * .5, h * .68, 26, ink, 600, 'center', 'monospace');
    txt(x, amd ? 'DIFFUSED IN TAIWAN · MADE IN CHINA' : 'X3' + (p?.tdp || 65) + 'J947  (e3)', w * .5, h * .78, 20, ink, 600, 'center', 'monospace');
  })});
}

// ---- PSU ----
function psuMats(p) {
  const eff = p?.efficiency || '', badge = {titanium: '#8fa2a4', platinum: '#cfd6dd', gold: '#d4af37', silver: '#c0c0c0', bronze: '#b0703c'}[eff] || '#e8e8e8';
  const key = (p?.name || '') + p?.wattage + eff;
  const body = mat({roughness: .8, metalness: .15, map: tex('psubody', 128, 128, (x, w, h) => { x.fillStyle = '#121214'; x.fillRect(0, 0, w, h); grain(x, w, h, 7); })});
  const label = mat({roughness: .7, metalness: .1, map: tex('psulbl' + key, 512, 300, (x, w, h) => {
    x.fillStyle = '#121214'; x.fillRect(0, 0, w, h); grain(x, w, h, 7);
    x.fillStyle = '#1b1c1f'; x.fillRect(w * .05, h * .08, w * .9, h * .84);                           // sticker
    txt(x, brandWord(p), w * .1, h * .22, 30, '#e8e8ea', 800, 'left');
    txt(x, (p?.wattage || '') + 'W', w * .1, h * .52, 96, '#f4f4f6', 900, 'left');
    x.fillStyle = badge; x.beginPath(); x.arc(w * .78, h * .5, 58, 0, 7); x.fill();                   // 80 PLUS badge
    txt(x, '80', w * .78, h * .4, 34, '#111', 900); txt(x, 'PLUS', w * .78, h * .53, 20, '#111', 800);
    txt(x, eff ? eff.toUpperCase() : 'STANDARD', w * .78, h * .65, 16, '#111', 800);
    txt(x, p?.modular ? (p.modular === 'Full' ? 'FULLY MODULAR' : p.modular.toUpperCase() + ' MODULAR') : 'NON-MODULAR', w * .1, h * .8, 20, '#8d9097', 700, 'left');
  })});
  const grill = mat({roughness: .6, metalness: .4, map: tex('psugrill', 512, 512, (x, w, h) => {
    x.fillStyle = '#121214'; x.fillRect(0, 0, w, h); grain(x, w, h, 7);
    x.strokeStyle = '#3a3b40'; x.lineWidth = 3;
    for (let r = 40; r < 230; r += 22) { x.beginPath(); x.arc(w / 2, h / 2, r, 0, 7); x.stroke(); }  // wire fan guard
    for (let k = 0; k < 4; k++) { x.beginPath(); x.moveTo(w / 2, h / 2); x.lineTo(w / 2 + Math.cos(k * Math.PI / 2 + .4) * 230, h / 2 + Math.sin(k * Math.PI / 2 + .4) * 230); x.stroke(); }
    x.fillStyle = '#1e1f23'; x.beginPath(); x.arc(w / 2, h / 2, 34, 0, 7); x.fill();
  })});
  const back = mat({roughness: .7, map: tex('psuback', 256, 160, (x, w, h) => {
    x.fillStyle = '#121214'; x.fillRect(0, 0, w, h); hexHoles(x, w * .05, h * .1, w * .55, h * .8, 7, '#000');
    x.fillStyle = '#050505'; x.fillRect(w * .68, h * .3, w * .14, h * .32); x.fillStyle = '#26272b'; x.fillRect(w * .86, h * .35, w * .07, h * .2);
  })});
  const front = mat({roughness: .7, map: tex('psufront' + p?.modular, 256, 160, (x, w, h) => {
    x.fillStyle = '#121214'; x.fillRect(0, 0, w, h); grain(x, w, h, 7);
    if (p?.modular) for (let i = 0; i < 8; i++) { x.fillStyle = '#050506'; x.fillRect(w * .08 + (i % 4) * w * .22, h * .2 + Math.floor(i / 4) * h * .38, w * .16, h * .26); }
  })});
  return {body, label, grill, back, front};
}

// ---- motherboard PCB ----
function pcbMat(m) {
  const lite = /white/i.test(m?.color || '');
  return mat({roughness: .55, metalness: .25, map: tex('pcb' + m?.name, 512, 640, (x, w, h) => {
    x.fillStyle = lite ? '#d9dbe0' : '#141619'; x.fillRect(0, 0, w, h); grain(x, w, h, 5);
    x.strokeStyle = lite ? 'rgba(0,0,0,.12)' : 'rgba(160,200,255,.08)'; x.lineWidth = 1.4;
    for (let i = 0; i < 140; i++) { let px = Math.random() * w, py = Math.random() * h; x.beginPath(); x.moveTo(px, py);
      for (let s = 0; s < 3; s++) { Math.random() < .5 ? px += (Math.random() - .5) * 120 : py += (Math.random() - .5) * 120; x.lineTo(px, py); } x.stroke(); }
    x.fillStyle = '#b8a36a'; [[.04, .04], [.9, .04], [.04, .93], [.9, .93], [.5, .5]].forEach(([u, v]) => { x.beginPath(); x.arc(w * u + 12, h * v + 12, 9, 0, 7); x.fill(); });
    const model = (m?.name || '').split(' ').slice(1).join(' ').toUpperCase();
    txt(x, model, w * .5, h * .86, Math.min(34, 900 / Math.max(10, model.length)), lite ? '#55575d' : '#c8ccd4', 800);
  })});
}

const spinners = [];
// a fan facing +z, size in cm
function fan(size, rgb = true) {
  const g = new THREE.Group(), r = size / 2;
  g.add(box(size, size, 1.2, M.black));
  const hole = new THREE.Mesh(new THREE.CylinderGeometry(r * .92, r * .92, 1.25, 40), M.pcb); hole.rotation.x = Math.PI / 2; g.add(hole);
  if (rgb) { const t = new THREE.Mesh(new THREE.TorusGeometry(r * .9, .18, 8, 48), M.rgb); t.position.z = .65; g.add(t); }
  const rot = new THREE.Group(); rot.position.z = .1;
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(r * .3, r * .3, 1, 24), M.dark); hub.rotation.x = Math.PI / 2; rot.add(hub);
  for (let i = 0; i < 7; i++) { const b = box(r * .62, r * .24, .12, M.blade, r * .55, 0, 0); b.rotation.x = .5; const a = new THREE.Group(); a.rotation.z = i / 7 * Math.PI * 2; a.add(b); rot.add(a); }
  g.add(rot); spinners.push(rot);
  return g;
}

const root = new THREE.Group(); scene.add(root);
let glassPanel = null;

function layout() {
  const cr = caseRank(build.case), [W, H, D] = [[0, 0, 0], [20, 34, 33], [21, 41, 40], [22, 47, 45], [24, 56, 52]][cr];
  const mr = Math.min(moboRank(build.mobo), 4), [bh, bw] = [[0, 0], [17, 17], [24.4, 24.4], [30.5, 24.4], [33, 30.5]][mr];
  const bx = -W / 2 + 2.6, yT = H - 3.5, zB = -D / 2 + 3.5;
  const cpuY = yT - (mr === 1 ? 6 : 8), cpuZ = zB + bw * (mr === 1 ? .38 : .5);
  return {W, H, D, bh, bw, bx, yT, zB, cpuY, cpuZ, gpuY: cpuY - (mr === 1 ? 9 : 11.5), mr};
}

function makeCase(L) {
  const g = new THREE.Group(), {W, H, D} = L, c = build.case;
  const white = /white/i.test(c?.color || ''), T = c && caseMats(c, W, H, D);
  const body = T ? T.body : M.ghost, faces = (i, m) => T ? Object.assign(Array(6).fill(body), {[i]: m}) : M.ghost;   // box faces: +x -x +y -y +z -z
  const t = .6;
  g.add(box(W, t, D, faces(2, T?.top), 0, H - t / 2, 0));             // top: dust filter + front I/O
  g.add(box(W, t, D, body, 0, t / 2, 0));                              // bottom
  g.add(box(W, H, t, faces(5, T?.rear), 0, H / 2, -D / 2 + t / 2));   // back: I/O, slot covers, vents
  g.add(box(t, H, D, body, -W / 2 + t / 2, H / 2, 0));                 // right side (behind the board)
  g.add(box(W, H, t, T ? T.front : M.ghost, 0, H / 2, D / 2 - t / 2)); // front: mesh or solid, from the model name
  for (let i = 0; i < 4; i++) g.add(box(.5, .5, D, body, (i % 2 ? 1 : -1) * (W / 2 - .25), i < 2 ? .25 : H - .25, 0)); // feet rails
  if (c) {
    glassPanel = box(.25, H - 1, D - 1, /glass/i.test(c.side_panel || '') ? M.glass : new THREE.MeshStandardMaterial({color: white ? 0xdedfe3 : 0x18191c, transparent: true, opacity: .25, depthWrite: false}), W / 2 - .2, H / 2, 0);
    glassPanel.userData.panel = true; g.add(glassPanel);
    const fans = Math.max(1, Math.min(3, Math.floor((H - 6) / 13)));
    for (let i = 0; i < fans; i++) { const f = fan(12); f.position.set(0, H - 9 - i * 13, D / 2 - 1.6); g.add(f); }
    const rear = fan(L.mr === 1 ? 9.2 : 12); rear.position.set(0, L.yT - 7, -D / 2 + 1.6); rear.rotation.y = Math.PI; g.add(rear);
  } else glassPanel = null;
  const edges = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(W, H, D)), new THREE.LineBasicMaterial({color: c ? 0x3a3b42 : 0x55565e, transparent: true, opacity: c ? .6 : .5}));
  edges.position.y = H / 2; g.add(edges);
  return g;
}

function makeMobo(L) {
  const g = new THREE.Group(), {bx, yT, zB, bh, bw, cpuY, cpuZ, gpuY} = L;
  g.add(box(.25, bh, bw, [pcbMat(build.mobo), M.pcb, M.pcb, M.pcb, M.pcb, M.pcb], bx, yT - bh / 2, zB + bw / 2));
  g.add(box(1.2, 5.5, 5.5, M.dark, bx + .7, cpuY, cpuZ));                                 // socket
  g.add(box(2.2, 4.5, 2.5, M.alu, bx + 1.2, cpuY + 1, zB + 1.6));                           // I/O shroud
  g.add(box(1.6, 2, bw * .35, M.alu, bx + .9, cpuY + 4.5, cpuZ - 1));                       // VRM heatsink
  g.add(box(1.2, 4.5, 4.5, M.alu, bx + .7, gpuY - 7, zB + bw * .7));                        // chipset
  g.add(box(.8, 1, bw * .6, M.dark, bx + .5, gpuY, zB + .5 + bw * .3));                     // PCIe slot
  const slots = Math.min(build.mobo?.memory_slots || 4, 4);
  for (let i = 0; i < slots; i++) g.add(box(.8, 13.3, .45, M.dark, bx + .5, cpuY - 1, cpuZ + 5.5 + i * .95));
  return g;
}
function makeCpu(L) {
  const g = new THREE.Group(), m = M.metal;
  g.add(box(.15, 4.5, 4.5, mat({color: 0x2c5a3b, roughness: .55}), L.bx + 1.35, L.cpuY, L.cpuZ));      // green substrate
  g.add(box(.4, 3.8, 3.8, [ihsMat(build.cpu), m, m, m, m, m], L.bx + 1.6, L.cpuY, L.cpuZ));            // heat-spreader
  return g;
}

function makeCooler(L) {
  const g = new THREE.Group(), c = build.cooler, {bx, cpuY, cpuZ, W, H, D, yT} = L;
  if (c?.size >= 240) {                                          // liquid: pump + top radiator + tubes
    const pump = new THREE.Mesh(new THREE.CylinderGeometry(3, 3, 2, 32), M.black); pump.rotation.z = Math.PI / 2; pump.position.set(bx + 2.8, cpuY, cpuZ); g.add(pump);
    const cap = new THREE.Mesh(new THREE.TorusGeometry(2.6, .2, 8, 40), M.rgb); cap.rotation.y = Math.PI / 2; cap.position.set(bx + 3.85, cpuY, cpuZ); g.add(cap);
    const len = Math.min(c.size / 10 + 2, D - 6), rz = D / 2 - 3 - len / 2;
    g.add(box(12, 2.7, len, M.black, 0, H - 2.4, rz));
    for (let i = 0; i < Math.round(c.size / 120); i++) { const f = fan(12); f.rotation.x = Math.PI / 2; f.position.set(0, H - 4.4, rz - len / 2 + 7 + i * 12); g.add(f); }
    for (const dz of [-1, 1]) {
      const pts = [new THREE.Vector3(bx + 3.5, cpuY + 2, cpuZ + dz), new THREE.Vector3(bx + 7, yT + 1, cpuZ + dz + 3), new THREE.Vector3(2, H - 3.8, rz - len / 2 + 2 + dz)];
      g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, .45, 8), M.black));
    }
  } else {                                                       // air tower
    const x0 = bx + 1.6, tall = Math.min(15.5, W - 4);
    for (let i = 0; i < 4; i++) g.add(box(tall - 1, .6, .6, M.metal, x0 + tall / 2, cpuY - 1.5 + i, cpuZ - .5 + (i % 2)));
    for (let i = 0; i < 30; i++) g.add(box(tall * .82, .07, 5, M.alu, x0 + 1.2 + tall * .45, cpuY - 6 + i * .42, cpuZ));
    g.add(box(tall * .82, .4, 5.2, c ? M.dark : M.ghost, x0 + 1.2 + tall * .45, cpuY + 6.6, cpuZ));
    const f = fan(12); f.position.set(x0 + 1.2 + tall * .45, cpuY, cpuZ + 3.2); f.rotation.z = Math.PI / 2; g.add(f);
  }
  return g;
}

function makeRam(L) {
  const g = new THREE.Group(), r = build.ram, cnt = Math.min(kit(r)[0], 4) || 2, slots = Math.min(build.mobo?.memory_slots || 4, 4);
  const at = cnt >= slots ? [...Array(slots).keys()] : cnt === 1 ? [1] : [1, 3].filter(i => i < slots).concat([0, 2]).slice(0, cnt);
  const col = /white/i.test(r?.color || '') ? new THREE.MeshStandardMaterial({color: 0xe8e8ec, metalness: .6, roughness: .3}) : M.dark;
  at.forEach(i => {
    const z = L.cpuZ + 5.5 + i * .95;
    g.add(box(3.2, 13.3, .15, M.pcb, L.bx + 2.1, L.cpuY - 1, z));
    g.add(box(3, 13.3, .55, col, L.bx + 2.2, L.cpuY - 1, z));
    g.add(box(.5, 13, .45, M.rgb, L.bx + 3.9, L.cpuY - 1, z));
    g.add(box(.6, 13.6, .2, M.gold, L.bx + .55, L.cpuY - 1, z));
  });
  return g;
}

function makeGpu(L) {
  const g = new THREE.Group(), p = build.gpu, len = Math.min((p?.length || 270) / 10, L.D - 4), h = 12.5, t = 4.6;
  const x = L.bx + .7 + h / 2, y = L.gpuY - t / 2 - .3, z = L.zB - 1 + len / 2;
  const nf = len >= 28 ? 3 : 2, fs = Math.min(9.4, (len - 1) / nf - .6), G = gpuMats(p, nf), a = M.alu;
  g.add(box(h, t - .8, len, [G.edge, G.plain, G.plain, G.fanSide, G.plain, G.plain], x, y, z));   // shroud: logo edge + fan side
  g.add(box(h, .3, len, [a, a, G.back, a, a, a], x, y + t / 2 - .15, z));                        // brushed backplate
  g.add(box(.4, .5, len - 2, M.rgb, x + h / 2, y + .8, z));                                       // RGB strip
  g.add(box(.2, t + 1, 1.2, M.metal, L.bx + 1, y, L.zB - .9));                                    // bracket
  for (let i = 0; i < nf; i++) { const f = fan(fs, false); f.rotation.x = Math.PI / 2; f.position.set(x, y - t / 2 + .1, z - len / 2 + (i + .5) * len / nf); g.add(f); }
  return g;
}

function makeSsd(L) {
  const g = new THREE.Group(), p = build.ssd;
  if (/^2\.5/.test(p?.form_factor || '')) g.add(box(10, .7, 7, M.alu, 0, 1, L.D / 2 - 6));
  else { g.add(box(.25, 2.2, 8, M.pcb, L.bx + .3, L.gpuY + 3.2, L.zB + L.bw * .45)); g.add(box(.5, 2.1, 7, M.alu, L.bx + .6, L.gpuY + 3.2, L.zB + L.bw * .45)); }
  return g;
}

function makePsu(L) {
  const g = new THREE.Group(), w = 15, h = 8.6, d = build.psu?.wattage >= 1000 ? 18 : 15;
  const P = psuMats(build.psu);   // spec label (wattage, 80 PLUS colour), fan guard, vents, modular sockets
  g.add(box(w, h, d, [P.label, P.body, P.grill, P.body, P.front, P.back], 0, h / 2 + .7, -L.D / 2 + 1 + d / 2));
  return g;
}

const MAKERS = {case: makeCase, mobo: makeMobo, cpu: makeCpu, cooler: makeCooler, ram: makeRam, gpu: makeGpu, ssd: makeSsd, psu: makePsu};
// exploded-view offsets (cm) per slot
const EXPLODE = {case: [0, 0, 0], mobo: [4, 0, 0], cpu: [12, 0, 0], cooler: [26, 4, 0], ram: [16, 2, 0], gpu: [24, -8, 0], ssd: [10, -2, 0], psu: [20, -2, 0]};
let explode = 0, explodeTarget = 0, glassHidden = false;

function rebuildScene(changedSlot) {
  spinners.length = 0;
  const shared = new Set(Object.values(M));
  root.traverse(o => { o.geometry?.dispose(); [].concat(o.material || []).forEach(m => shared.has(m) || m.dispose()); });
  root.clear();
  const L = layout();
  for (const k of Object.keys(MAKERS)) {
    if (k !== 'case' && k !== 'mobo' && !build[k]) continue;   // ghost case + board always shown as a guide
    const g = MAKERS[k](L);
    if (k === 'mobo' && !build.mobo) g.traverse(o => { if (o.isMesh) o.material = M.ghost; });
    g.userData.slot = k;
    g.userData.drop = !calm && (changedSlot === k || changedSlot === 'all') ? 1 : 0;
    root.add(g);
  }
  if (glassPanel) glassPanel.visible = !glassHidden;
  glow.position.set(0, L.H * .55, 0);
  controls.target.set(0, L.H / 2, 0);
  $('hint3d').hidden = Object.keys(build).length > 0;
  $('hint3d').textContent = 'Pick parts on the left, or hit ⚡ Auto-build, and they\'ll appear here.';
}

function changed(k) {
  save();
  renderSlots(k);
  rebuildScene(k);
  if (k !== 'all' && $('pick').open) $('pick').close();
}

/* hover + click on parts */
const ray = new THREE.Raycaster(), mouse = new THREE.Vector2();
let hovered = null;
function slotAt(e) {
  const r = canvas.getBoundingClientRect();
  mouse.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1);
  ray.setFromCamera(mouse, camera);
  for (const hit of ray.intersectObjects(root.children, true)) {
    if (hit.object.userData.panel && !glassHidden) continue;
    let o = hit.object; while (o && !o.userData.slot) o = o.parent;
    if (o && o.userData.slot !== 'case') return o.userData.slot;
    if (o) return 'case';
  }
  return null;
}
canvas.addEventListener('pointermove', e => {
  if (e.buttons) { $('tt').hidden = true; return; }
  const k = slotAt(e); hovered = k;
  canvas.style.cursor = k ? 'pointer' : 'grab';
  if (!k) { $('tt').hidden = true; return; }
  const p = build[k], r = stage.getBoundingClientRect();
  $('tt').innerHTML = `<small>${S[k].label}</small>${p ? `${esc(p.name)} · ${fmtMoney(p.price)}` : 'Click to choose'}`;
  $('tt').style.left = e.clientX - r.left + 'px'; $('tt').style.top = e.clientY - r.top + 'px'; $('tt').hidden = false;
});
canvas.addEventListener('pointerleave', () => { $('tt').hidden = true; });
let down;
canvas.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; });
canvas.addEventListener('click', e => {
  if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) return;   // was a drag
  const k = slotAt(e); if (k) openPicker(k);
});

/* toolbar */
const toggleBtn = (id, on) => { $(id).classList.toggle('on', on); $(id).setAttribute('aria-pressed', on); };
$('rot').onclick = () => { controls.autoRotate = !controls.autoRotate; toggleBtn('rot', controls.autoRotate); };
$('explode').onclick = () => { explodeTarget = explodeTarget ? 0 : 1; toggleBtn('explode', !!explodeTarget); };
$('glass').onclick = () => { glassHidden = !glassHidden; if (glassPanel) glassPanel.visible = !glassHidden; toggleBtn('glass', glassHidden); };
// back the camera off until the whole case fits, whatever the panel's shape
function fitView() {
  const H = layout().H; controls.target.set(0, H / 2, 0);
  const dist = (H * 2.3) / Math.min(1, camera.aspect * 1.15);
  camera.position.copy(HOME).normalize().multiplyScalar(dist).add(controls.target);
}
let fitted = false;
$('view').onclick = fitView;
$('rgbc').oninput = e => { const c = new THREE.Color(e.target.value); M.rgb.color.copy(c); M.rgb.emissive.copy(c); glow.color.copy(c); ring.material.color.copy(c); };
addEventListener('currency', () => { renderSlots(); renderBudgets(); if ($('pick').open) renderPicker(); });

/* render loop: only runs while the builder is visible */
let running = false, last = 0, raf;
const ease = t => 1 + 2.7 * Math.pow(t - 1, 3) + 1.7 * Math.pow(t - 1, 2);   // easeOutBack
function frame(t) {
  if (!running) return;
  raf = requestAnimationFrame(frame);
  const dt = Math.min(.05, (t - last) / 1000 || 0); last = t;
  const w = stage.clientWidth, h = stage.clientHeight;
  if (canvas.width !== Math.floor(w * renderer.getPixelRatio()) || canvas.height !== Math.floor(h * renderer.getPixelRatio())) {
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
    if (!fitted && w) { fitted = true; fitView(); }
  }
  explode += (explodeTarget - explode) * Math.min(1, dt * 6);
  for (const g of root.children) {
    const k = g.userData.slot, e = EXPLODE[k] || [0, 0, 0];
    let drop = 0;
    if (g.userData.drop) { g.userData.drop = Math.max(0, g.userData.drop - dt * 1.6); drop = 1 - ease(1 - g.userData.drop); }
    g.position.set(e[0] * explode + drop * 30, e[1] * explode + drop * 14, e[2] * explode);
  }
  if (glassPanel) glassPanel.position.x = layout().W / 2 - .2 + explode * 22;
  for (const s of spinners) s.rotation.z += dt * 9;
  controls.update();
  renderer.render(scene, camera);
}

export function show() {
  if (running) return;
  running = true; last = performance.now();
  raf = requestAnimationFrame(frame);
}
export function hide() { running = false; cancelAnimationFrame(raf); }
document.addEventListener('visibilitychange', () => { if (document.hidden) hide(); else if (location.hash === '#build') show(); });

toggleBtn('rot', controls.autoRotate);
renderBudgets();
renderSlots();
rebuildScene('all');

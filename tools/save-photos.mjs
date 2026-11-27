// Saves a real product photo for each starter-friendly part into photos/ and lists it in
// photos/index.json. The site reads that file first, so saved photos keep showing even when
// API limits run out.
//
//   node tools/save-photos.mjs                     free: Icecat only
//   $env:SERPER_KEY="..."; node tools/save-photos.mjs   also Google Images via Serper (PowerShell)
//   $env:MAX="300"; ...                             parts per category (default 150, most popular first)
//
// Safe to re-run: parts already saved, or already searched with no result, are skipped.
import fs from 'node:fs/promises';

const DS = 'https://cdn.jsdelivr.net/gh/docyx/pc-part-dataset@main/data/json/';
const KEY = process.env.SERPER_KEY || '';
const MAX = +process.env.MAX || 150;
const DIR = new URL('../photos/', import.meta.url);
const INDEX = new URL('index.json', DIR);
const n = v => typeof v === 'number' && isFinite(v);

// ponytail: copies the builder's "starter-friendly" rules (builder.js SLOTS); keep in sync if those change
const SLOTS = {
  cpu: {file: 'cpu.json', ok: p => p.core_count >= 6 && n(p.boost_clock) && /Zen [2-5]|Alder|Raptor|Arrow|Rocket|Comet/.test(p.microarchitecture || '')},
  gpu: {file: 'video-card.json', ok: p => p.memory >= 8 && /RTX [2-5]0|GTX 16|RX [5-9]\d{3}|Arc [AB]/.test(p.chipset || '')},
  mobo: {file: 'motherboard.json', ok: p => ['AM4', 'AM5', 'LGA1700', 'LGA1851'].includes(p.socket) && (p.form_factor === 'Mini ITX' || ['ATX', 'Micro ATX'].includes(p.form_factor) && p.memory_slots >= 4)},
  ram: {file: 'memory.json', ok: p => (p.speed?.[0] >= 5 || p.speed?.[1] >= 3200) && p.modules?.[0] >= 2 && p.modules[0] * p.modules[1] >= 16},
  ssd: {file: 'internal-hard-drive.json', ok: p => p.type === 'SSD' && p.capacity >= 1000 && /PCIe/.test(p.interface || '')},
  psu: {file: 'power-supply.json', ok: p => p.wattage >= 550 && /gold|platinum|titanium/.test(p.efficiency || '') && p.type === 'ATX'},
  case: {file: 'case.json', ok: p => p.price <= 130},
  cooler: {file: 'cpu-cooler.json', ok: p => p.price >= 20 && p.price <= 90},
};
const ICE_CAT = {mobo: /motherboard/i, psu: /power supply/i, gpu: /graphics card/i};
const TYPE = {cpu: 'processor', gpu: 'graphics card', mobo: 'motherboard', ram: 'memory kit', ssd: 'SSD', psu: 'power supply', case: 'PC case', cooler: 'CPU cooler'};
// same key the site uses: GPU names repeat across chips ("XFX Swift OC"), so the chip is part of it
const pkey = (k, p) => k === 'gpu' ? `${p.name}|${p.chipset || ''}` : p.name;
const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80);

async function icecat(k, p) {
  if (!ICE_CAT[k]) return '';
  const [brand, ...rest] = p.name.split(' '), model = rest.join(' ');
  const codes = [model]; if (k === 'gpu' && p.chipset) codes.push(`${p.chipset} ${p.memory}G ${model}`);
  const need = rest.map(w => w.toLowerCase()).concat(k === 'gpu' ? [p.chipset?.match(/\d{3,4}/)?.[0]].filter(Boolean) : []);
  for (const code of codes) {
    try {
      const r = await fetch(`https://live.icecat.biz/api?lang=en&shopname=openicecat-live&Brand=${encodeURIComponent(brand)}&ProductCode=${encodeURIComponent(code)}`);
      if (!r.ok) continue;
      const j = await r.json(), gi = j.data?.GeneralInfo || {}, title = (gi.Title || '').toLowerCase(), pic = j.data?.Gallery?.[0];
      if (pic && ICE_CAT[k].test(gi.Category?.Name?.Value || '') && need.every(w => title.includes(w))) return pic.LowPic || pic.Pic500x500 || pic.Pic;
    } catch {}
  }
  return '';
}

let serperOff = !KEY;
async function serper(k, p) {
  if (serperOff) return '';
  const r = await fetch('https://google.serper.dev/images', {method: 'POST', headers: {'X-API-KEY': KEY, 'Content-Type': 'application/json'},
    body: JSON.stringify({q: `${p.name}${k === 'gpu' && p.chipset ? ' ' + p.chipset : ''} ${TYPE[k]}`, num: 10})}).catch(() => null);
  if (!r) return null;
  if (!r.ok) {
    if ([401, 402, 403, 429].includes(r.status)) { serperOff = true; console.log(`\nSerper stopped (${r.status}: key rejected or credits used up). Carrying on with Icecat only.`); }
    return null;
  }
  const {images = []} = await r.json();
  const words = p.name.toLowerCase().split(/\s+/).filter(w => w.length >= 3 && !/^\d+(gb|tb|w|mm)?$/.test(w));
  if (k === 'gpu') words.push(p.chipset?.match(/\d{3,4}/)?.[0]);
  const hit = images.find(i => { const t = `${i.title} ${i.link}`.toLowerCase(); return words.filter(Boolean).every(w => t.includes(w)); });
  return hit?.thumbnailUrl || hit?.imageUrl || '';
}

async function download(url, k, p) {
  const r = await fetch(url, {headers: {'User-Agent': 'PartScout photo saver'}}).catch(() => null);
  const type = r?.ok ? r.headers.get('content-type') || '' : '';
  const ext = {'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif'}[type.split(';')[0]];
  if (!ext) return '';
  const buf = Buffer.from(await r.arrayBuffer());
  if (buf.length < 500 || buf.length > 400_000) return '';   // broken or oversized
  const rel = `${k}/${slug(pkey(k, p))}.${ext}`;
  await fs.mkdir(new URL(`${k}/`, DIR), {recursive: true});
  await fs.writeFile(new URL(rel, DIR), buf);
  return 'photos/' + rel;
}

let index = {};
try { index = JSON.parse(await fs.readFile(INDEX, 'utf8')); } catch {}
const save = () => fs.writeFile(INDEX, JSON.stringify(index, null, 1));
await fs.mkdir(DIR, {recursive: true});

let found = 0, none = 0, skipped = 0;
for (const [k, s] of Object.entries(SLOTS)) {
  const parts = (await (await fetch(DS + s.file)).json()).filter(p => n(p.price) && p.price > 0 && p.name && s.ok(p)).slice(0, MAX);
  let i = 0;
  const work = async () => {
    while (i < parts.length) {
      const p = parts[i++], id = pkey(k, p);
      // re-search earlier misses only when Serper is now available
      if (index[id] || index[id] === '' && serperOff) { skipped++; continue; }
      let url = await icecat(k, p);
      if (!url) url = await serper(k, p);
      if (url === null) continue;                        // Serper hiccup: leave unrecorded so a re-run tries again
      const path = url ? await download(url, k, p) : '';
      index[id] = path;
      path ? found++ : none++;
      process.stdout.write(`\r${k.padEnd(6)} ${i}/${parts.length}  saved ${found}  no photo ${none}  skipped ${skipped}   `);
    }
  };
  await Promise.all([work(), work(), work(), work()]);
  await save();
}
await save();
console.log(`\nDone. ${found} photos saved, ${none} parts with no trustworthy photo, ${skipped} already done. Commit the photos/ folder to publish them.`);

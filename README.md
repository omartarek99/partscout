# PartScout

Compare PC parts and build your first PC in 3D. Made for first-time builders.

- **Compare**: processors, graphics cards, laptops, cases, SSDs and RAM side by side, with spec winners, value scores, starter picks, plain-English tips and 8 currencies.
- **3D Builder**: pick a CPU, cooler, motherboard, RAM, GPU, storage, PSU and case, and watch them go into a three.js case. It checks CPU socket, RAM type, board-to-case fit, GPU length and PSU wattage, and can auto-build a starter PC for a budget.

No build step and no backend: two static files (`index.html`, `builder.js`).

## Run it

ES modules need a web server, so `file://` won't work:

```sh
python -m http.server 5179
```

Then open http://localhost:5179 (compare) or http://localhost:5179/#build (3D builder).

## Data sources

| What | Source |
|---|---|
| Part specs and prices | [docyx/pc-part-dataset](https://github.com/docyx/pc-part-dataset) via jsDelivr (a PCPartPicker snapshot with US prices; not real-time) |
| Laptops | [DummyJSON](https://dummyjson.com) (sample data) |
| Exchange rates | [ExchangeRate-API](https://www.exchangerate-api.com) open endpoint |
| Part photos | [Open Icecat](https://icecat.biz) exact photos where the brand is covered; otherwise a Wikipedia photo of the part family |
| Exact photos for every part (optional) | [Serper.dev](https://serper.dev) Google Images. Paste your own key under **📷 Photos** in the builder. The key is stored only in your browser's localStorage and is never part of this repo. |

## Saved part photos

Exact product photos are stored in `photos/` (listed in `photos/index.json`). The site uses them before calling any API, so they keep showing after an API limit runs out. To add more, run:

```sh
node tools/save-photos.mjs                       # free: Icecat only
$env:SERPER_KEY="your-key"; node tools/save-photos.mjs   # also Google Images (PowerShell)
```

It is safe to re-run: parts already saved are skipped, and it stops using Serper when its credits run out. `MAX` sets how many of the most popular starter parts per category it checks (default 150). Commit `photos/` afterwards. Product photos belong to their manufacturers and are shown to identify the parts.

Compatibility checks and performance scores are heuristics (CPU socket comes from microarchitecture, GPU power and performance from hand-kept tables). Always double-check before buying.

# WoolMilk Visualizer

A browser-based visualizer for WoolMilk distributed streaming-benchmark runs. Point it at a folder of experiment logs and explore throughput, per-batch timelines, stage breakdowns, and compression metrics — plus a visual editor for authoring WoolMilk cluster/benchmark config JSON.

Everything runs client-side. No backend, no upload — the app reads your local files directly in the browser.

**Live app: https://woolmilk-visualizer.vercel.app/** (open in a Chromium-based browser — see below).

## Quick start

Just want to use it? Open the [live app](https://woolmilk-visualizer.vercel.app/) — no install needed. The steps below are for running it locally / development.

**Prerequisites:** Node.js ≥ 20 and a Chromium-based browser (Chrome, Edge, Brave, Arc — the folder picker uses the [File System Access API](https://developer.mozilla.org/en-US/docs/Web/API/File_System_API), which Firefox/Safari don't support).

```bash
npm install
npm run dev
```

Open the printed URL (default http://localhost:5173) and click **Open folder** to load an experiments directory.

Other commands:

```bash
npm run build     # type-check + production build to dist/
npm run preview   # serve the production build
npm test          # run the vitest suite
npm run lint      # eslint
```

## Using it

1. **Open folder** — pick a directory of experiment runs (see layout below). Optionally drop in cluster / benchmark config JSON to preview the system topology.
2. **Experiments** — filterable/sortable table of every run (bps, buffering, opt mode, batch size, query tag, throughput).
3. **Experiment → Iteration** — drill into a run's iterations: aggregate metrics, per-stream batch counts, a timeline Gantt, stage breakdown, and a batch-level table.
4. **Throughput charts** — compare throughput across experiments, grouped by query / buffering / optimization mode.
5. **Config creator** — a drag-and-drop editor (source → processing → sink nodes) for building WoolMilk cluster and benchmark configs, with upload and JSON/zip download.

### Expected folder layout

```
<root>/
  20260507_182640_maxbps_buffered_comp_enc/   # <timestamp>_<params> per experiment
    itr_0/                                     # one folder per iteration
      source__127.0.0.1_8210.log               # source__<host>_<port>.log
      processing__127.0.0.1_8815.json          # processing__<host>_<port>.json
      sink__127.0.0.1_8820.json                # sink__<host>_<port>.json
    itr_1/
      ...
```

The experiment folder name encodes its parameters (bps, batch size, buffered/unbuffered, optimization mode, codec, query tag) — the app parses these to label and group runs.

## Project structure

```
src/
  main.tsx, App.tsx        App entry + route definitions
  index.css                Tailwind theme (CSS variables)

  routes/                  One component per page
    OpenFolderPage         Folder + config picker (entry screen)
    ExperimentListPage     Sortable/filterable experiment table
    ExperimentDetailPage   One experiment: stats + iteration cards
    IterationDetailPage    One iteration: metrics, timeline, batch table
    ThroughputChartsPage   Cross-experiment throughput comparison
    ConfigBuilderPage      Visual cluster/benchmark config editor

  parsers/                 Raw log/JSON files -> typed domain objects
    folderLoader           Walks the directory tree, orchestrates parsing
    sourceLog              Parses source__*.log (WM_LOG lines)
    processingJson         Parses processing__*.json
    sinkJson               Parses sink__*.json
    nodeAddress            Filename -> host:port
    experimentName         Experiment-folder name -> parameters
    configs                Detects + parses cluster / benchmark config JSON

  lib/                     Pure helpers (all unit-tested)
    experimentSummary      Per-iteration / per-experiment throughput & totals
    throughputMatrix       Groups experiments into the charts matrix
    configBuilder          Config-editor graph <-> WoolMilk JSON + validation
    parseLabels, colors, time   Label parsing, palette, formatting

  components/
    charts/                ECharts views (timeline Gantt, stage breakdown, bars)
    tables/                react-table batch table
    builder/               Config-editor nodes, inspector, panels
    Layout, ConfigPreview, IterationMetricsBox, BatchCountCards

  store/experiments.ts     Zustand store (loaded experiments + configs)
  types/                   raw (wire format), domain, configs type definitions
```

Parsers and `lib/` have colocated `*.test.ts` files — run `npm test` to exercise them.

## Tech stack

- **React 19** + **TypeScript** + **Vite**
- **Tailwind CSS v4** (dark theme via CSS variables in `index.css`)
- **Zustand** — state
- **React Router** — routing
- **ECharts** (`echarts-for-react`) — charts
- **TanStack Table** — data tables
- **React Flow** (`@xyflow/react`) — the config-creator canvas
- **Vitest** — tests

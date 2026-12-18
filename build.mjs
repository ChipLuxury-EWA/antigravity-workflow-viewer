import { build } from 'esbuild';
import { mkdirSync, writeFileSync } from 'node:fs';

const result = await build({
  entryPoints: ['src/client.js'],
  bundle: true,
  write: false,
  format: 'esm',
  minify: true,
});

const js = result.outputFiles[0].text;

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Workflow Viewer</title>
<style>
  :root {
    color-scheme: light dark;
  }
  * { box-sizing: border-box; }
  html, body {
    overflow-x: hidden;
  }
  body {
    margin: 0;
    padding: 14px;
    background: var(--color-background-primary, #141414);
    color: var(--color-text-primary, #ececec);
    font-family: var(--font-sans, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif);
    font-size: 13px;
    line-height: 1.45;
  }
  .toolbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 12px;
    flex-wrap: wrap;
  }
  .toolbar-actions {
    display: flex;
    gap: 6px;
    flex-shrink: 0;
  }
  .select {
    flex: 1;
    min-width: 140px;
    background: var(--color-background-secondary, #1e1e1e);
    color: var(--color-text-primary, #ececec);
    border: 1px solid var(--color-border-primary, #303030);
    border-radius: 8px;
    padding: 6px 10px;
    font-size: 12px;
    outline: none;
  }
  .btn {
    background: var(--color-background-secondary, #1e1e1e);
    color: var(--color-text-primary, #ececec);
    border: 1px solid var(--color-border-primary, #303030);
    border-radius: 8px;
    padding: 6px 10px;
    font-size: 12px;
    cursor: pointer;
    transition: background 0.15s ease, border-color 0.15s ease;
  }
  .btn:hover {
    background: var(--color-background-tertiary, #282828);
  }
  .btn-active {
    border-color: var(--color-border-info, #58a6ff);
    background: var(--color-background-info, rgba(56, 139, 253, 0.14));
  }
  .btn-sm {
    padding: 3px 8px;
    font-size: 11px;
  }
  .summary-label {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-bottom: 8px;
    font-size: 12px;
  }
  .status-pill {
    padding: 2px 8px;
    border-radius: 999px;
    font-weight: 600;
    font-size: 11px;
  }
  .pill-done {
    background: var(--color-background-success, rgba(46, 160, 67, 0.18));
    color: var(--color-text-success, #56d364);
  }
  .pill-run {
    background: var(--color-background-info, rgba(56, 139, 253, 0.18));
    color: var(--color-text-info, #79c0ff);
  }
  .muted {
    color: var(--color-text-secondary, #9a9a9a);
  }
  .card {
    background: var(--color-background-secondary, #1b1b1b);
    border: 1px solid var(--color-border-primary, #2c2c2c);
    border-radius: 12px;
    overflow: hidden;
  }
  .card-header {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 12px;
    padding: 14px 16px;
    border-bottom: 1px solid var(--color-border-primary, #2c2c2c);
  }
  .card-title {
    font-size: 14px;
    font-weight: 600;
    color: var(--color-text-primary, #f3f3f3);
  }
  .card-sub {
    margin-top: 2px;
    font-size: 12px;
    color: var(--color-text-secondary, #9a9a9a);
    font-variant-numeric: tabular-nums;
  }
  .token-strip {
    display: flex;
    gap: 12px;
    margin-top: 5px;
    font-size: 11px;
    color: var(--color-text-tertiary, #888);
    font-variant-numeric: tabular-nums;
  }
  .token-strip strong {
    color: var(--color-text-secondary, #bdbdbd);
    font-weight: 600;
  }
  .card-duration {
    font-size: 12px;
    font-variant-numeric: tabular-nums;
    color: var(--color-text-secondary, #9a9a9a);
    white-space: nowrap;
  }

  /* List View */
  .phases-list {
    display: flex;
    flex-direction: column;
  }
  .phase-block {
    border-bottom: 1px solid var(--color-border-secondary, #262626);
  }
  .phase-block:last-child {
    border-bottom: none;
  }
  .phase-header {
    width: 100%;
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 10px 16px;
    background: transparent;
    border: none;
    color: inherit;
    cursor: pointer;
    text-align: left;
    font-size: 13px;
  }
  .phase-header:hover {
    background: var(--color-background-tertiary, rgba(255,255,255,0.03));
  }
  .phase-left {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
  }
  .phase-name {
    font-weight: 500;
  }
  .phase-right {
    display: flex;
    align-items: center;
    gap: 10px;
    flex-shrink: 0;
  }
  .phase-tok {
    font-size: 11px;
    font-variant-numeric: tabular-nums;
    color: var(--color-text-tertiary, #888);
  }
  .phase-count {
    font-size: 12px;
    font-variant-numeric: tabular-nums;
    color: var(--color-text-secondary, #9a9a9a);
    flex-shrink: 0;
  }
  .badge {
    font-size: 10px;
    font-weight: 600;
    padding: 1px 6px;
    border-radius: 6px;
    text-transform: uppercase;
    letter-spacing: 0.03em;
    flex-shrink: 0;
  }
  .badge-serial {
    background: rgba(154, 154, 154, 0.16);
    color: var(--color-text-secondary, #b0b0b0);
  }
  .badge-pipeline {
    background: rgba(210, 153, 34, 0.18);
    color: var(--color-text-warning, #e3b341);
  }
  .badge-parallel {
    background: rgba(56, 139, 253, 0.18);
    color: var(--color-text-info, #79c0ff);
  }
  .chev {
    color: var(--color-text-tertiary, #777);
    font-size: 11px;
  }
  .phase-body {
    padding: 0 16px 12px 16px;
  }
  .col-header-grid {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 64px 52px 58px;
    gap: 8px;
    font-size: 11px;
    color: var(--color-text-tertiary, #7a7a7a);
    padding: 2px 6px 4px 22px;
  }
  .agent-row {
    border-radius: 6px;
    padding: 5px 6px;
    cursor: pointer;
  }
  .agent-row:hover {
    background: var(--color-background-tertiary, rgba(255,255,255,0.04));
  }
  .agent-grid {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 64px 52px 58px;
    align-items: center;
    gap: 8px;
  }
  .agent-left {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
  }
  .agent-role {
    font-weight: 500;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    unicode-bidi: plaintext;
  }
  .col-num {
    text-align: right;
    font-size: 12px;
    font-variant-numeric: tabular-nums;
    color: var(--color-text-secondary, #a8a8a8);
  }
  .col-right {
    text-align: right;
  }
  .agent-right {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 5px;
    flex-shrink: 0;
  }
  .agent-status {
    font-size: 11px;
    color: var(--color-text-secondary, #9a9a9a);
  }
  .icon-done { color: var(--color-text-success, #56d364); font-weight: 700; flex-shrink: 0; }
  .icon-err { color: var(--color-text-danger, #f85149); font-weight: 700; flex-shrink: 0; }
  .icon-run { color: var(--color-text-info, #79c0ff); flex-shrink: 0; }
  .agent-detail {
    margin: 6px 0 4px 20px;
    padding: 10px 12px;
    background: var(--color-background-primary, #121212);
    border: 1px solid var(--color-border-secondary, #2a2a2a);
    border-radius: 8px;
  }
  .metrics-grid {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 6px;
    margin-bottom: 8px;
  }
  .metric-chip {
    background: var(--color-background-secondary, #1a1a1a);
    border: 1px solid var(--color-border-secondary, #282828);
    border-radius: 6px;
    padding: 5px 8px;
    display: flex;
    flex-direction: column;
  }
  .metric-lbl {
    font-size: 10px;
    color: var(--color-text-tertiary, #808080);
    text-transform: uppercase;
    letter-spacing: 0.03em;
  }
  .metric-val {
    font-size: 13px;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    color: var(--color-text-primary, #f0f0f0);
  }
  .metric-sub {
    font-size: 10px;
    color: var(--color-text-tertiary, #777);
    font-variant-numeric: tabular-nums;
  }
  .meta-row {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
    font-size: 11px;
    color: var(--color-text-secondary, #9a9a9a);
    margin-bottom: 6px;
  }
  .meta-line {
    font-size: 11px;
    color: var(--color-text-secondary, #9a9a9a);
    margin-bottom: 6px;
  }
  .cid-row {
    display: flex;
    align-items: center;
    gap: 6px;
    margin-top: 6px;
    margin-bottom: 10px;
    padding: 5px 8px;
    background: var(--color-background-primary, #111317);
    border: 1px solid var(--color-border-secondary, #262a32);
    border-radius: 6px;
    font-size: 11px;
  }
  .cid-label {
    color: var(--color-text-tertiary, #888);
    white-space: nowrap;
    flex-shrink: 0;
  }
  .cid-code {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 10.5px;
    color: var(--color-text-secondary, #c9d1d9);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    min-width: 0;
    flex: 1;
    user-select: all;
  }
  .btn-copy-inline {
    background: var(--color-background-secondary, #1f232a);
    color: var(--color-text-secondary, #c9d1d9);
    border: 1px solid var(--color-border-primary, #323842);
    border-radius: 5px;
    padding: 2px 7px;
    font-size: 10px;
    cursor: pointer;
    flex-shrink: 0;
  }
  .btn-copy-inline:hover {
    background: var(--color-background-tertiary, #2b313a);
    color: var(--color-text-primary, #fff);
  }
  .io-section {
    margin-top: 8px;
  }
  .io-label {
    font-size: 10px;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: var(--color-text-tertiary, #868e96);
    margin-bottom: 4px;
  }
  .io-box {
    margin: 0;
    padding: 8px 10px;
    background: var(--color-background-primary, #111317);
    border: 1px solid var(--color-border-secondary, #262a32);
    border-radius: 7px;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 11px;
    line-height: 1.45;
    white-space: pre-wrap;
    word-break: break-word;
    max-height: 150px;
    overflow: auto;
    color: var(--color-text-primary, #e2e6ea);
    unicode-bidi: plaintext;
    user-select: text;
  }
  .io-input {
    border-left: 2.5px solid #58a6ff;
  }
  .io-output {
    border-left: 2.5px solid #3fb950;
  }
  .preview-box, .raw-pre {
    margin: 0;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 11px;
    white-space: pre-wrap;
    word-break: break-word;
    max-height: 220px;
    overflow: auto;
    color: var(--color-text-primary, #dcdcdc);
  }
  .phase-logs {
    margin-top: 8px;
    padding-left: 20px;
    font-size: 11px;
    color: var(--color-text-secondary, #9a9a9a);
  }
  .log-line {
    margin-bottom: 2px;
  }
  .no-agents {
    padding-left: 20px;
    font-size: 11px;
    color: var(--color-text-tertiary, #777);
  }

  /* Office View (Vertical Flowchart + Horizontal Parallel Lanes) */
  .office-shell {
    display: flex;
    flex-direction: column;
    background: var(--color-background-primary, #141414);
  }
  .office-legend {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: 12px;
    padding: 8px 14px;
    border-bottom: 1px solid var(--color-border-secondary, #242424);
    font-size: 10px;
    color: var(--color-text-secondary, #9a9a9a);
  }
  .leg-item {
    display: inline-flex;
    align-items: center;
    gap: 5px;
  }
  .leg-swatch {
    display: inline-block;
    width: 12px;
    height: 2px;
    border-radius: 2px;
  }
  .sw-serial { background: #7d8590; }
  .sw-pipeline { background: #d29922; }
  .sw-parallel { background: #58a6ff; }
  .sw-gate {
    width: 7px;
    height: 7px;
    transform: rotate(45deg);
    background: rgba(63, 185, 80, 0.25);
    border: 1.5px solid #3fb950;
    border-radius: 1px;
  }
  .sw-loop {
    border-top: 2px dashed #a371f7;
    background: transparent;
  }
  .office-stage {
    position: relative;
    overflow: visible;
    width: 100%;
    background-image:
      linear-gradient(rgba(255,255,255,0.025) 1px, transparent 1px),
      linear-gradient(90deg, rgba(255,255,255,0.025) 1px, transparent 1px);
    background-size: 20px 20px;
  }
  .office-canvas {
    position: relative;
    width: 100%;
    min-width: 0;
    overflow-x: clip;
    overflow-y: visible;
    padding: 20px 12px 28px 12px;
  }
  .flow-overlay-svg {
    position: absolute;
    inset: 0;
    pointer-events: none;
    z-index: 1;
  }
  .flow-nodes {
    position: relative;
    z-index: 2;
    width: 100%;
    min-width: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 44px;
  }
  .flow-phase {
    width: 100%;
    min-width: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 42px;
  }
  .phase-pill {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    max-width: calc(100% - 16px);
    padding: 6px 12px;
    border-radius: 999px;
    background: var(--color-background-secondary, #1d1f24);
    border: 1px solid var(--color-border-primary, #30343c);
    font-size: 11px;
    white-space: nowrap;
    box-shadow: 0 2px 8px rgba(0,0,0,0.22);
  }
  .phase-parallel .phase-pill {
    border-color: rgba(88, 166, 255, 0.45);
  }
  .phase-pipeline .phase-pill {
    border-color: rgba(210, 153, 34, 0.45);
  }
  .phase-pill-name {
    font-weight: 600;
    color: var(--color-text-primary, #ececec);
    overflow: hidden;
    text-overflow: ellipsis;
    min-width: 0;
  }
  .parallel-scroll-wrap {
    width: 100%;
    max-width: 100%;
    overflow-x: auto;
    overflow-y: hidden;
    display: flex;
    justify-content: safe center;
    padding: 6px 16px 12px 16px;
    scrollbar-width: thin;
    overscroll-behavior-x: contain;
  }
  .desks-lane {
    display: flex;
    align-items: center;
  }
  .lane-vertical {
    flex-direction: column;
    gap: 34px;
  }
  .lane-parallel {
    width: max-content;
    flex-shrink: 0;
    flex-direction: row;
    flex-wrap: nowrap;
    gap: 18px;
    padding: 14px 16px;
    border-radius: 14px;
    background: rgba(56, 139, 253, 0.05);
    border: 1px dashed rgba(88, 166, 255, 0.3);
  }
  .desk-card {
    position: relative;
    width: 138px;
    flex-shrink: 0;
    background: var(--color-background-secondary, #1d1d1d);
    border: 1px solid var(--color-border-secondary, #2e2e2e);
    border-radius: 10px;
    padding: 8px 8px 9px 8px;
    display: flex;
    flex-direction: column;
    align-items: center;
    cursor: pointer;
    color: inherit;
    box-shadow: 0 3px 10px rgba(0,0,0,0.24);
    transition: transform 0.14s ease, border-color 0.14s ease, background 0.14s ease;
  }
  .desk-card:hover {
    transform: translateY(-2px);
    border-color: var(--color-border-info, #58a6ff);
    background: var(--color-background-tertiary, #242424);
  }
  .desk-selected {
    border-color: var(--color-border-info, #58a6ff);
    box-shadow: 0 0 0 2px rgba(88, 166, 255, 0.3);
  }
  .desk-status-dot {
    position: absolute;
    top: 7px;
    right: 7px;
    width: 7px;
    height: 7px;
    border-radius: 50%;
  }
  .dot-done { background: #3fb950; }
  .dot-running { background: #58a6ff; animation: pulse 1.2s infinite; }
  .dot-failed, .dot-error { background: #f85149; }
  .desk-svg {
    width: 110px;
    height: 80px;
    display: block;
  }
  .desk-role {
    margin-top: 4px;
    font-size: 11px;
    font-weight: 600;
    text-align: center;
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    unicode-bidi: plaintext;
    color: var(--color-text-primary, #f0f0f0);
  }
  .desk-metrics {
    margin-top: 2px;
    font-size: 10px;
    font-variant-numeric: tabular-nums;
    color: var(--color-text-secondary, #9a9a9a);
    display: flex;
    align-items: center;
    gap: 4px;
  }
  .desk-tok {
    color: var(--color-text-info, #79c0ff);
    font-weight: 500;
  }
  .empty-desk-node {
    padding: 8px 14px;
    border-radius: 8px;
    border: 1px dashed var(--color-border-secondary, #333);
    font-size: 11px;
    color: var(--color-text-tertiary, #777);
  }

  /* Decision Diamond Gate */
  .gate-row {
    position: relative;
    width: 100%;
    display: flex;
    align-items: center;
    justify-content: center;
    min-height: 78px;
  }
  .gate-diamond-wrap {
    width: 76px;
    height: 76px;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .gate-diamond {
    width: 56px;
    height: 56px;
    transform: rotate(45deg);
    background: var(--color-background-secondary, #1a241d);
    border: 1.8px solid #3fb950;
    border-radius: 6px;
    display: flex;
    align-items: center;
    justify-content: center;
    box-shadow: 0 3px 10px rgba(0,0,0,0.28);
  }
  .diamond-warn {
    border-color: #d29922;
    background: #241f14;
  }
  .gate-diamond-inner {
    transform: rotate(-45deg);
    display: flex;
    flex-direction: column;
    align-items: center;
    line-height: 1.1;
    text-align: center;
  }
  .gate-icon {
    font-size: 10px;
    color: #3fb950;
  }
  .gate-text {
    font-size: 10px;
    font-weight: 700;
    color: var(--color-text-primary, #f0f0f0);
    white-space: nowrap;
  }
  .gate-drop-pill {
    position: absolute;
    left: calc(50% + 56px);
    padding: 4px 10px;
    border-radius: 999px;
    background: rgba(248, 81, 73, 0.14);
    border: 1px dashed #f85149;
    color: #ff7b72;
    font-size: 10px;
    font-weight: 600;
    white-space: nowrap;
  }
  .office-footer {
    padding: 10px 14px 12px 14px;
    border-top: 1px solid var(--color-border-secondary, #242424);
  }
  .inspector-backdrop {
    position: fixed;
    inset: 0;
    z-index: 50;
    background: rgba(0, 0, 0, 0.36);
    backdrop-filter: blur(2px);
    animation: fadeIn 0.12s ease-out;
  }
  .inspector-modal {
    position: fixed;
    visibility: hidden;
    width: 460px;
    max-width: calc(100vw - 24px);
    max-height: calc(100vh - 24px);
    overflow-y: auto;
    background: var(--color-background-secondary, #181a1f);
    border: 1px solid var(--color-border-info, #58a6ff);
    border-radius: 12px;
    padding: 12px 14px;
    box-shadow: 0 14px 38px rgba(0, 0, 0, 0.55), 0 0 0 1px rgba(88, 166, 255, 0.18);
    animation: popIn 0.14s ease-out;
  }
  @keyframes fadeIn {
    from { opacity: 0; }
    to { opacity: 1; }
  }
  @keyframes popIn {
    from { opacity: 0; transform: scale(0.96) translateY(-4px); }
    to { opacity: 1; transform: scale(1) translateY(0); }
  }
  @media (max-width: 360px) {
    .metrics-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }
  .inspector-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 10px;
  }
  .inspector-title {
    font-size: 13px;
    font-weight: 600;
    unicode-bidi: plaintext;
  }
  .office-hint {
    text-align: center;
    font-size: 11px;
    color: var(--color-text-tertiary, #7a7a7a);
    padding: 4px 0;
  }
  @keyframes pulse {
    0%, 100% { opacity: 1; }
    50% { opacity: 0.35; }
  }
  .screen-pulse {
    animation: pulse 1.4s ease-in-out infinite;
  }

  .modal-center-wrap {
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 16px;
  }
  .raw-modal {
    width: 720px;
    max-width: calc(100vw - 24px);
    max-height: 82vh;
    display: flex;
    flex-direction: column;
    background: var(--color-background-secondary, #181a1f);
    border: 1px solid var(--color-border-primary, #343842);
    border-radius: 12px;
    padding: 12px 14px;
    box-shadow: 0 18px 44px rgba(0, 0, 0, 0.6);
    animation: popIn 0.14s ease-out;
  }
  .raw-modal-pre {
    flex: 1;
    min-height: 0;
    max-height: calc(82vh - 64px);
    padding: 10px 12px;
    background: var(--color-background-primary, #111215);
    border: 1px solid var(--color-border-secondary, #262930);
    border-radius: 8px;
  }
  .empty {
    padding: 24px;
    text-align: center;
    color: var(--color-text-secondary, #9a9a9a);
  }
  .err {
    color: var(--color-text-danger, #f85149);
  }
</style>
</head>
<body>
  <div id="app"></div>
  <script type="module">${js}</script>
</body>
</html>
`;

mkdirSync('dist', { recursive: true });
writeFileSync('dist/app.html', html, 'utf8');
console.log('Built dist/app.html (' + html.length + ' bytes)');

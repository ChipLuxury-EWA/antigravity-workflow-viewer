import {
  App,
  applyDocumentTheme,
  applyHostStyleVariables,
} from '@modelcontextprotocol/ext-apps';

const app = new App({ name: 'Workflow Viewer', version: '1.1.0' }, {});

let state = {
  runs: [],
  selectedRunId: null,
  viewMode: 'list', // 'list' | 'office'
  expandedPhases: new Set(),
  expandedAgents: new Set(),
  selectedDeskKey: null,
  showRaw: false,
  loading: true,
  error: null,
};

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

async function copyText(text) {
  const val = String(text ?? '');
  // 1. Standard Clipboard API
  if (navigator.clipboard && navigator.clipboard.writeText) {
    try {
      await navigator.clipboard.writeText(val);
      return true;
    } catch {
      // Blocked in sandboxed iframe — fall through
    }
  }
  // 2. Legacy execCommand fallback
  try {
    const ta = document.createElement('textarea');
    ta.value = val;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    if (ok) return true;
  } catch {
    // fall through
  }
  // 3. Guaranteed local MCP server fallback (pbcopy / clip / xclip)
  try {
    const res = await app.callServerTool({
      name: 'app_copy_text',
      arguments: { text: val },
    });
    if (res?.structuredContent?.ok) return true;
  } catch {
    // fall through
  }
  return false;
}

function fmtTokens(n) {
  if (n == null || !Number.isFinite(n) || n === 0) return '—';
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 10_000) return `${(n / 1_000).toFixed(1)}K`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

function fmtExact(n) {
  if (n == null || !Number.isFinite(n)) return '0';
  return n.toLocaleString('en-US');
}

function hashStr(s) {
  let h = 0;
  const str = String(s || '');
  for (let i = 0; i < str.length; i++) {
    h = (h * 31 + str.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}

const SHIRT_PALETTE = [
  '#4f86f7',
  '#3fb97f',
  '#d29922',
  '#a371f7',
  '#f07178',
  '#39c5cf',
  '#e08a4b',
  '#7c98ff',
];

const SKIN_PALETTE = ['#f5cfa0', '#e6b88a', '#d49a6a', '#f2d9c2', '#c68642'];
const HAIR_PALETTE = ['#2b2118', '#4a3525', '#1c1c1e', '#6e4f3a', '#3d3a4b'];

function renderDeskSvg(agent, avatarSeed) {
  const h = hashStr(avatarSeed || agent.role || agent.conversationId);
  const shirt = SHIRT_PALETTE[h % SHIRT_PALETTE.length];
  const skin = SKIN_PALETTE[(h >> 3) % SKIN_PALETTE.length];
  const hair = HAIR_PALETTE[(h >> 6) % HAIR_PALETTE.length];
  const hasHeadphones = h % 3 === 0;
  const hasGlasses = h % 4 === 1;
  const hasPlant = h % 2 === 0;

  const st = (agent.status || '').toLowerCase();
  const screenGlow =
    st === 'done'
      ? '#3fb950'
      : st === 'failed' || st === 'error'
      ? '#f85149'
      : '#58a6ff';
  const screenBg =
    st === 'done'
      ? '#14261a'
      : st === 'failed' || st === 'error'
      ? '#2b1416'
      : '#132238';
  const pulseClass = st === 'running' ? 'screen-pulse' : '';

  return `
    <svg class="desk-svg" viewBox="0 0 120 88" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <!-- Floor shadow -->
      <ellipse cx="60" cy="81" rx="46" ry="4.5" fill="rgba(0,0,0,0.3)" />

      <!-- Office chair base (stem + wheels peeking under the desk) -->
      <rect x="58" y="61" width="4" height="14" rx="1.5" fill="#23262c" />
      <path d="M60 73 L45 78 M60 73 L75 78 M60 73 L60 79" stroke="#2f333c" stroke-width="2.4" stroke-linecap="round" />
      <circle cx="44" cy="79" r="2" fill="#444a56" />
      <circle cx="60" cy="80" r="2" fill="#444a56" />
      <circle cx="76" cy="79" r="2" fill="#444a56" />

      <!-- Ergonomic office chair backrest (clearly tapered with headrest & armrests) -->
      <rect x="50" y="7.5" width="20" height="7" rx="3.5" fill="#262a32" stroke="#3c424e" stroke-width="1" />
      <rect x="57.5" y="14" width="5" height="6" fill="#262a32" />
      <path d="M39 29 C39 22 46 19 60 19 C74 19 81 22 81 29 L78 51 L42 51 Z" fill="#23272f" stroke="#383e4a" stroke-width="1.1" />
      <!-- Subtle vertical mesh/stitch highlight on chair back -->
      <path d="M47 26 L46 47 M73 26 L74 47" stroke="rgba(255,255,255,0.06)" stroke-width="1" stroke-linecap="round" />
      <!-- Chair armrests -->
      <rect x="33.5" y="42" width="6.5" height="3.2" rx="1.6" fill="#3a404c" />
      <rect x="80" y="42" width="6.5" height="3.2" rx="1.6" fill="#3a404c" />

      <!-- Little agent body (wider connected torso + curved arms resting forward) -->
      <path d="M38 51 C38 36 46 31 60 31 C74 31 82 36 82 51 Z" fill="${shirt}" />
      <!-- Subtle sleeve/shoulder fold so arms feel naturally attached -->
      <path d="M45 38 C43 42 43 46 44 50 M75 38 C77 42 77 46 76 50" stroke="rgba(0,0,0,0.18)" stroke-width="1.3" stroke-linecap="round" />
      <!-- Shirt collar -->
      <path d="M54 31.5 L60 37 L66 31.5" stroke="rgba(255,255,255,0.28)" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" />

      <!-- Neck & Head -->
      <rect x="56" y="25.5" width="8" height="6.5" rx="2.5" fill="${skin}" />
      <circle cx="60" cy="20.5" r="10.2" fill="${skin}" />

      <!-- Hair -->
      <path d="M49.8 19.5 C49.8 12.2 54.2 9.5 60 9.5 C65.8 9.5 70.2 12.2 70.2 19.5 C67.8 16.2 64.4 14.8 60 14.8 C55.6 14.8 52.2 16.2 49.8 19.5 Z" fill="${hair}" />

      <!-- Headphones (optional) -->
      ${
        hasHeadphones
          ? `<path d="M48.8 20.5 C48.8 12.8 53.6 8.5 60 8.5 C66.4 8.5 71.2 12.8 71.2 20.5" stroke="#6e7681" stroke-width="2.1" fill="none" />
             <rect x="46.8" y="17" width="3.4" height="6.8" rx="1.6" fill="#8b949e" />
             <rect x="69.8" y="17" width="3.4" height="6.8" rx="1.6" fill="#8b949e" />`
          : ''
      }

      <!-- Eyes -->
      <circle cx="56.3" cy="21" r="1.2" fill="#1f2328" />
      <circle cx="63.7" cy="21" r="1.2" fill="#1f2328" />

      <!-- Glasses (optional) -->
      ${
        hasGlasses
          ? `<rect x="53.1" y="18.9" width="6.2" height="4.2" rx="1.5" stroke="#2d333b" stroke-width="1" fill="rgba(255,255,255,0.12)" />
             <rect x="60.7" y="18.9" width="6.2" height="4.2" rx="1.5" stroke="#2d333b" stroke-width="1" fill="rgba(255,255,255,0.12)" />
             <line x1="59.3" y1="21" x2="60.7" y2="21" stroke="#2d333b" stroke-width="1" />`
          : ''
      }

      <!-- Subtle smile -->
      <path d="M57.6 24.7 Q60 26.5 62.4 24.7" stroke="#5c4033" stroke-width="1.1" stroke-linecap="round" fill="none" />

      <!-- Desk legs -->
      <rect x="18" y="61" width="5" height="19" rx="1.5" fill="#2b2f36" />
      <rect x="97" y="61" width="5" height="19" rx="1.5" fill="#2b2f36" />

      <!-- Desk surface -->
      <rect x="12" y="50" width="96" height="10" rx="3" fill="#3a332c" stroke="#52483e" stroke-width="1" />
      <rect x="12" y="57.5" width="96" height="4.5" rx="1.5" fill="#2b2620" />

      <!-- Little hands resting on desk edge typing behind laptop -->
      <circle cx="44" cy="50" r="2.6" fill="${skin}" />
      <circle cx="76" cy="50" r="2.6" fill="${skin}" />

      <!-- Sleek compact laptop/monitor (lower & slightly narrower so chest/shoulders read clearly) -->
      <rect x="46" y="38.5" width="28" height="16.5" rx="2.2" fill="#1e2228" stroke="#4d5560" stroke-width="1.15" />
      <rect class="${pulseClass}" x="48.2" y="40.7" width="23.6" height="12" rx="1" fill="${screenBg}" />
      <!-- Screen code lines -->
      <line x1="50.5" y1="44" x2="61.5" y2="44" stroke="${screenGlow}" stroke-width="1.35" stroke-linecap="round" opacity="0.9" />
      <line x1="50.5" y1="47" x2="68.5" y2="47" stroke="${screenGlow}" stroke-width="1.35" stroke-linecap="round" opacity="0.55" />
      <line x1="50.5" y1="50" x2="58.5" y2="50" stroke="${screenGlow}" stroke-width="1.35" stroke-linecap="round" opacity="0.75" />
      <!-- Monitor stand -->
      <rect x="57.5" y="55" width="5" height="2.6" fill="#484f58" />
      <rect x="53" y="57" width="14" height="1.6" rx="0.8" fill="#5c6470" />

      <!-- Coffee mug on right side of desk -->
      <rect x="87" y="45.5" width="6.8" height="6.8" rx="1.5" fill="#d8dee9" />
      <path d="M93.8 47 C96.2 47 96.2 50.8 93.8 50.8" stroke="#d8dee9" stroke-width="1.2" fill="none" />
      <rect x="88.1" y="46.7" width="4.6" height="1.4" rx="0.5" fill="#6f4e37" />

      <!-- Tiny plant or notebook on left side of desk -->
      ${
        hasPlant
          ? `<rect x="23" y="47" width="8" height="5.3" rx="1.2" fill="#b86b43" />
             <circle cx="27" cy="44" r="3" fill="#3fb950" />
             <circle cx="24.3" cy="45.5" r="2.1" fill="#2ea043" />
             <circle cx="29.7" cy="45.5" r="2.1" fill="#2ea043" />`
          : `<rect x="21.5" y="49" width="13" height="3.1" rx="0.8" fill="#58a6ff" opacity="0.8" />
             <line x1="23.5" y1="50.5" x2="32.5" y2="50.5" stroke="rgba(255,255,255,0.5)" stroke-width="0.9" />`
      }
    </svg>
  `;
}

function modeBadge(mode) {
  const m = (mode || 'Serial').toLowerCase();
  let cls = 'badge-serial';
  let label = 'Serial';
  if (m === 'parallel') {
    cls = 'badge-parallel';
    label = 'Parallel';
  } else if (m === 'pipeline') {
    cls = 'badge-pipeline';
    label = 'Pipeline';
  }
  return `<span class="badge ${cls}">${label}</span>`;
}

function statusIcon(status) {
  const s = (status || '').toLowerCase();
  if (s === 'done' || s === 'completed') return '<span class="icon-done">✓</span>';
  if (s === 'error' || s === 'failed') return '<span class="icon-err">✕</span>';
  return '<span class="icon-run">●</span>';
}

function renderTokenBreakdown(agent) {
  if (!agent.hasMetrics) {
    return `<div class="meta-line muted">Token metrics unavailable (transcript.jsonl not found for this agent).</div>`;
  }
  return `
    <div class="metrics-grid">
      <div class="metric-chip">
        <span class="metric-lbl">Total</span>
        <span class="metric-val">${esc(fmtTokens(agent.totalTokens))}</span>
        <span class="metric-sub">${esc(fmtExact(agent.totalTokens))}</span>
      </div>
      <div class="metric-chip">
        <span class="metric-lbl">Input</span>
        <span class="metric-val">${esc(fmtTokens(agent.inputTokens))}</span>
        <span class="metric-sub">${esc(fmtExact(agent.inputTokens))}</span>
      </div>
      <div class="metric-chip">
        <span class="metric-lbl">Cache Read</span>
        <span class="metric-val">${esc(fmtTokens(agent.cacheReadTokens))}</span>
        <span class="metric-sub">${esc(fmtExact(agent.cacheReadTokens))}</span>
      </div>
      <div class="metric-chip">
        <span class="metric-lbl">Output</span>
        <span class="metric-val">${esc(fmtTokens(agent.outputTokens))}</span>
        <span class="metric-sub">${esc(fmtExact(agent.outputTokens))}</span>
      </div>
    </div>
    <div class="meta-row">
      ${agent.model ? `<span>Model: <strong>${esc(agent.model)}</strong></span>` : ''}
      ${agent.durationLabel ? `<span>Time: <strong>${esc(agent.durationLabel)}</strong></span>` : ''}
      ${agent.steps ? `<span>Steps: <strong>${esc(agent.steps)}</strong></span>` : ''}
    </div>
  `;
}

function formatOutputText(raw) {
  const s = String(raw ?? '').trim();
  if (!s) return '';
  if ((s.startsWith('{') && s.endsWith('}')) || (s.startsWith('[') && s.endsWith(']'))) {
    try {
      return JSON.stringify(JSON.parse(s), null, 2);
    } catch {
      return s;
    }
  }
  return s;
}

function shortId(cid) {
  const s = String(cid || '');
  return s.length > 6 ? `…${s.slice(-6)}` : s;
}

function renderCidPill(cid) {
  if (!cid) return '';
  return `<button
    class="btn btn-sm cid-pill"
    data-copy-cid="${esc(cid)}"
    data-short-label="ID ${esc(shortId(cid))}"
    title="Copy Conversation ID: ${esc(cid)}"
    type="button"
  >ID <code>${esc(shortId(cid))}</code></button>`;
}

function renderAgentDetailsBody(agent, options = {}) {
  const promptHtml = agent.inputPrompt
    ? `<div class="io-section">
         <div class="io-label">Input Prompt</div>
         <pre class="io-box io-input">${esc(agent.inputPrompt)}</pre>
       </div>`
    : '';

  const outText = formatOutputText(agent.preview);
  const outputHtml = outText
    ? `<div class="io-section">
         <div class="io-label">Output</div>
         <pre class="io-box io-output">${esc(outText)}</pre>
       </div>`
    : '';

  const inlineCid = options.showInlineCid && agent.conversationId
    ? `<div class="cid-inline-wrap">${renderCidPill(agent.conversationId)}</div>`
    : '';

  return `${renderTokenBreakdown(agent)}${inlineCid}${promptHtml}${outputHtml}`;
}

function getSelectedRun() {
  if (!state.runs.length) return null;
  return state.runs.find((r) => r.id === state.selectedRunId) || state.runs[0];
}

function renderListView(run) {
  const phasesHtml = run.phases
    .map((p, pIdx) => {
      const pKey = `${run.id}::${pIdx}`;
      const isOpen = state.expandedPhases.has(pKey);
      const doneCount = p.agents.filter((a) => a.status === 'done').length;
      const totalCount = p.agents.length;
      const counter = `${doneCount}/${totalCount}`;

      const agentsHtml = p.agents
        .map((a, aIdx) => {
          const aKey = `${pKey}::${aIdx}`;
          const aOpen = state.expandedAgents.has(aKey);
          return `
            <div class="agent-row" data-akey="${esc(aKey)}">
              <div class="agent-grid">
                <div class="agent-left">
                  ${statusIcon(a.status)}
                  <span class="agent-role">${esc(a.role)}</span>
                </div>
                <div class="col-num">${esc(fmtTokens(a.totalTokens))}</div>
                <div class="col-num">${esc(a.durationLabel || '—')}</div>
                <div class="agent-right">
                  <span class="agent-status">${esc(a.status)}</span>
                  <span class="chev">${aOpen ? '▾' : '▸'}</span>
                </div>
              </div>
              ${
                aOpen
                  ? `<div class="agent-detail">${renderAgentDetailsBody(a, { showInlineCid: true })}</div>`
                  : ''
              }
            </div>
          `;
        })
        .join('');

      const logsHtml =
        p.logs.length > 0
          ? `<div class="phase-logs">${p.logs
              .map((l) => `<div class="log-line">• ${esc(l)}</div>`)
              .join('')}</div>`
          : '';

      return `
        <div class="phase-block">
          <button class="phase-header" data-pkey="${esc(pKey)}">
            <div class="phase-left">
              <span class="phase-name">${esc(p.name)}</span>
              ${modeBadge(p.mode)}
              <span class="chev">${isOpen ? '▾' : '▸'}</span>
            </div>
            <div class="phase-right">
              ${
                p.totalTokens > 0
                  ? `<span class="phase-tok">${esc(fmtTokens(p.totalTokens))}</span>`
                  : ''
              }
              <span class="phase-count">${esc(counter)}</span>
            </div>
          </button>
          ${
            isOpen
              ? `<div class="phase-body">
                  ${
                    totalCount > 0
                      ? `<div class="col-header-grid">
                           <span>Agent</span>
                           <span class="col-num">Tokens</span>
                           <span class="col-num">Time</span>
                           <span class="col-right">Status</span>
                         </div>${agentsHtml}`
                      : '<div class="no-agents">No agents in this phase</div>'
                  }
                  ${logsHtml}
                </div>`
              : ''
          }
        </div>
      `;
    })
    .join('');

  return `<div class="phases-list">${phasesHtml}</div>`;
}

let shouldCenterOffice = false;
let officeResizeObserver = null;

function renderOfficeView(run) {
  let selectedAgent = null;

  const blocksHtml = run.phases
    .map((p, pIdx) => {
      const pKey = `${run.id}::${pIdx}`;
      const isParallel = (p.mode || '').toLowerCase() === 'parallel';
      const isPipeline = (p.mode || '').toLowerCase() === 'pipeline';
      const doneCount = p.agents.filter((a) => a.status === 'done').length;

      const desksHtml = p.agents
        .map((a, aIdx) => {
          const dKey = `${pKey}::${aIdx}`;
          const isSelected = state.selectedDeskKey === dKey;
          if (isSelected) selectedAgent = a;

          return `
            <button
              class="desk-card ${isSelected ? 'desk-selected' : ''}"
              data-dkey="${esc(dKey)}"
              data-phase-idx="${pIdx}"
              data-agent-idx="${aIdx}"
            >
              <div class="desk-status-dot dot-${esc((a.status || 'done').toLowerCase())}"></div>
              ${renderDeskSvg(a, isParallel ? p.name : (a.role || a.conversationId))}
              <div class="desk-role" title="${esc(a.role)}">${esc(a.role)}</div>
              <div class="desk-metrics">
                <span class="desk-tok">${esc(fmtTokens(a.totalTokens))} tok</span>
                <span class="desk-sep">·</span>
                <span class="desk-time">${esc(a.durationLabel || '—')}</span>
              </div>
            </button>
          `;
        })
        .join('');

      let gateHtml = '';
      if (p.gate && p.gate.isDecision) {
        const g = p.gate;
        const dropped = (g.filteredCount || 0) + (g.rejectedCount || 0);
        const dropLabel =
          g.rejectedCount > 0 && g.filteredCount === 0
            ? `Rejected ×${g.rejectedCount}`
            : `Filtered ×${dropped}`;
        const centerLabel =
          g.approvedCount > 0
            ? `${g.approvedCount} Pass`
            : g.failedAgents > 0
            ? `${g.failedAgents} Fail`
            : 'Gate';

        gateHtml = `
          <div class="gate-row" data-gate-phase="${pIdx}">
            <div class="gate-diamond-wrap" data-gate-node="${pIdx}" title="Decision Gate: ${esc(p.name)}">
              <div class="gate-diamond ${g.failedAgents > 0 ? 'diamond-warn' : ''}">
                <div class="gate-diamond-inner">
                  <span class="gate-icon">◇</span>
                  <span class="gate-text">${esc(centerLabel)}</span>
                </div>
              </div>
            </div>
            ${
              dropped > 0
                ? `<div class="gate-drop-pill" data-gate-drop="${pIdx}">${esc(dropLabel)}</div>`
                : ''
            }
          </div>
        `;
      }

      const modeClass = isParallel
        ? 'phase-parallel'
        : isPipeline
        ? 'phase-pipeline'
        : 'phase-serial';

      return `
        <div class="flow-phase ${modeClass}" data-flow-phase="${pIdx}" data-mode="${esc(p.mode || 'Serial')}">
          <div class="phase-pill" data-phase-pill="${pIdx}">
            <span class="phase-pill-name">${esc(p.name)}</span>
            ${modeBadge(p.mode)}
            ${
              p.totalTokens > 0
                ? `<span class="phase-tok">${esc(fmtTokens(p.totalTokens))}</span>`
                : ''
            }
            <span class="phase-count">${doneCount}/${p.agents.length}</span>
          </div>
          ${
            isParallel
              ? `<div class="parallel-scroll-wrap" data-parallel-scroll="${pIdx}">
                   <div class="desks-lane lane-parallel" data-phase-lane="${pIdx}">
                     ${desksHtml || '<div class="empty-desk-node" data-phase-empty="' + pIdx + '">No agents</div>'}
                   </div>
                 </div>`
              : `<div class="desks-lane lane-vertical" data-phase-lane="${pIdx}">
                   ${desksHtml || '<div class="empty-desk-node" data-phase-empty="' + pIdx + '">No agents</div>'}
                 </div>`
          }
        </div>
        ${gateHtml}
      `;
    })
    .join('');

  const modalHtml = selectedAgent
    ? `
      <div class="inspector-backdrop" id="inspector-backdrop">
        <div class="inspector-modal" id="inspector-modal" role="dialog" aria-modal="true" aria-label="${esc(selectedAgent.role)}">
          <div class="inspector-header">
            <div class="agent-left">
              ${statusIcon(selectedAgent.status)}
              <span class="inspector-title">${esc(selectedAgent.role)}</span>
            </div>
            <div class="toolbar-actions">
              ${renderCidPill(selectedAgent.conversationId)}
              <button class="btn btn-sm" id="btn-close-inspector">Close</button>
            </div>
          </div>
          ${renderAgentDetailsBody(selectedAgent)}
        </div>
      </div>
    `
    : '';

  return `
    <div class="office-shell">
      <div class="office-legend">
        <span class="leg-item"><span class="leg-swatch sw-serial"></span>Serial</span>
        <span class="leg-item"><span class="leg-swatch sw-pipeline"></span>Pipeline</span>
        <span class="leg-item"><span class="leg-swatch sw-parallel"></span>Parallel (split)</span>
        <span class="leg-item"><span class="leg-swatch sw-gate"></span>Decision Gate</span>
        <span class="leg-item"><span class="leg-swatch sw-loop"></span>Review Loop</span>
      </div>
      <div class="office-stage" id="office-stage">
        <div class="office-canvas" id="office-canvas">
          <svg class="flow-overlay-svg" id="flow-overlay-svg" aria-hidden="true"></svg>
          <div class="flow-nodes">
            ${blocksHtml}
          </div>
        </div>
      </div>
      <div class="office-footer">
        <div class="office-hint">Click any desk to inspect tokens, model, and output.</div>
      </div>
      ${modalHtml}
    </div>
  `;
}

function positionInspectorModal() {
  const modal = document.getElementById('inspector-modal');
  if (!modal || !state.selectedDeskKey) return;

  const anchor = Array.from(document.querySelectorAll('.desk-card')).find(
    (el) => el.getAttribute('data-dkey') === state.selectedDeskKey
  );
  if (!anchor) return;

  const pad = 12;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const aRect = anchor.getBoundingClientRect();
  const mRect = modal.getBoundingClientRect();

  // Horizontal: center over the clicked desk, clamped inside viewport
  let left = aRect.left + aRect.width / 2 - mRect.width / 2;
  left = Math.max(pad, Math.min(left, vw - mRect.width - pad));

  // Vertical: prefer right below the desk; if it overflows bottom, place above; else clamp
  let top = aRect.bottom + 10;
  if (top + mRect.height > vh - pad) {
    const above = aRect.top - mRect.height - 10;
    if (above >= pad) {
      top = above;
    } else {
      top = Math.max(pad, Math.min(aRect.top, vh - mRect.height - pad));
    }
  }

  modal.style.left = `${Math.round(left)}px`;
  modal.style.top = `${Math.round(top)}px`;
  modal.style.visibility = 'visible';
}

function drawFlowArrows(run, centerScroll) {
  const stage = document.getElementById('office-stage');
  const canvas = document.getElementById('office-canvas');
  const svg = document.getElementById('flow-overlay-svg');
  if (!stage || !canvas || !svg || !run) return;

  const cRect = canvas.getBoundingClientRect();
  const w = Math.ceil(cRect.width);
  const h = Math.ceil(cRect.height);

  svg.setAttribute('width', String(w));
  svg.setAttribute('height', String(h));
  svg.setAttribute('viewBox', `0 0 ${w} ${h}`);

  const rel = (el) => {
    const r = el.getBoundingClientRect();
    return {
      left: r.left - cRect.left,
      right: r.right - cRect.left,
      top: r.top - cRect.top,
      bottom: r.bottom - cRect.top,
      cx: r.left - cRect.left + r.width / 2,
      cy: r.top - cRect.top + r.height / 2,
      width: r.width,
      height: r.height,
    };
  };

  const markers = `
    <defs>
      <marker id="arr-serial" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="10" markerHeight="10" orient="auto-start-reverse" markerUnits="userSpaceOnUse">
        <path d="M 1 1.8 L 8.8 5 L 1 8.2 z" fill="#7d8590" />
      </marker>
      <marker id="arr-pipeline" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="10" markerHeight="10" orient="auto-start-reverse" markerUnits="userSpaceOnUse">
        <path d="M 1 1.8 L 8.8 5 L 1 8.2 z" fill="#d29922" />
      </marker>
      <marker id="arr-parallel" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="10" markerHeight="10" orient="auto-start-reverse" markerUnits="userSpaceOnUse">
        <path d="M 1 1.8 L 8.8 5 L 1 8.2 z" fill="#58a6ff" />
      </marker>
      <marker id="arr-pass" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="10" markerHeight="10" orient="auto-start-reverse" markerUnits="userSpaceOnUse">
        <path d="M 1 1.8 L 8.8 5 L 1 8.2 z" fill="#3fb950" />
      </marker>
      <marker id="arr-drop" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="10" markerHeight="10" orient="auto-start-reverse" markerUnits="userSpaceOnUse">
        <path d="M 1 1.8 L 8.8 5 L 1 8.2 z" fill="#f85149" />
      </marker>
      <marker id="arr-loop" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="10" markerHeight="10" orient="auto-start-reverse" markerUnits="userSpaceOnUse">
        <path d="M 1 1.8 L 8.8 5 L 1 8.2 z" fill="#a371f7" />
      </marker>
    </defs>
  `;

  const parts = [markers];
  const addPath = (d, color, markerId, opts = {}) => {
    const dash = opts.dashed ? 'stroke-dasharray="5 4"' : '';
    const sw = opts.width || 1.8;
    const op = opts.opacity != null ? opts.opacity : 0.9;
    const cap = markerId ? 'butt' : 'round';
    parts.push(
      `<path d="${d}" fill="none" stroke="${color}" stroke-width="${sw}" stroke-linecap="${cap}" stroke-linejoin="round" opacity="${op}" ${dash} ${
        markerId ? `marker-end="url(#${markerId})"` : ''
      } />`
    );
  };
  const addDot = (x, y, color) => {
    parts.push(`<circle cx="${x}" cy="${y}" r="3.2" fill="${color}" />`);
  };
  const addLabel = (x, y, text, color) => {
    const padX = 6;
    const estW = Math.max(36, text.length * 6.2 + padX * 2);
    parts.push(`
      <g>
        <rect x="${x - estW / 2}" y="${y - 9}" width="${estW}" height="18" rx="9" fill="#16181d" stroke="${color}" stroke-width="1" opacity="0.95" />
        <text x="${x}" y="${y + 3.5}" text-anchor="middle" font-size="10" font-weight="600" fill="${color}" font-family="-apple-system, BlinkMacSystemFont, sans-serif">${esc(text)}</text>
      </g>
    `);
  };

  // Connect arrays of bottom anchor points -> arrays of top anchor points smoothly
  const connectPoints = (fromPts, toPts, color, markerId, label) => {
    if (!fromPts.length || !toPts.length) return;
    if (fromPts.length === 1 && toPts.length === 1) {
      const a = fromPts[0];
      const b = toPts[0];
      const tipY = b.y - 4;
      const midY = (a.y + tipY) / 2;
      if (Math.abs(a.x - b.x) < 2) {
        addPath(`M ${a.x} ${a.y} L ${b.x} ${tipY}`, color, markerId);
      } else {
        const leadY = Math.max(a.y + 4, tipY - 10);
        const cY = (a.y + leadY) / 2;
        addPath(
          `M ${a.x} ${a.y} C ${a.x} ${cY}, ${b.x} ${cY}, ${b.x} ${leadY} L ${b.x} ${tipY}`,
          color,
          markerId
        );
      }
      if (label) addLabel((a.x + b.x) / 2, midY, label, color);
      return;
    }

    if (fromPts.length === 1 && toPts.length > 1) {
      // Fan-out (1 -> N) with crisp vertical lead-in before each arrowhead
      const a = fromPts[0];
      const minToY = Math.min(...toPts.map((p) => p.y));
      const splitY = a.y + Math.min(20, (minToY - a.y) * 0.35);
      addPath(`M ${a.x} ${a.y} L ${a.x} ${splitY}`, color, null);
      addDot(a.x, splitY, color);
      for (const b of toPts) {
        const tipY = b.y - 4;
        const leadY = Math.max(splitY + 4, tipY - 12);
        const ctrlY = (splitY + leadY) / 2;
        if (Math.abs(a.x - b.x) < 2) {
          addPath(`M ${a.x} ${splitY} L ${b.x} ${tipY}`, color, markerId);
        } else {
          addPath(
            `M ${a.x} ${splitY} C ${a.x} ${ctrlY}, ${b.x} ${ctrlY}, ${b.x} ${leadY} L ${b.x} ${tipY}`,
            color,
            markerId
          );
        }
      }
      if (label) addLabel(a.x, (a.y + splitY) / 2, label, color);
      return;
    }

    if (fromPts.length > 1 && toPts.length === 1) {
      // Fan-in (N -> 1)
      const b = toPts[0];
      const maxFromY = Math.max(...fromPts.map((p) => p.y));
      const mergeY = b.y - Math.min(20, (b.y - maxFromY) * 0.35);
      for (const a of fromPts) {
        const ctrlY = (a.y + mergeY) / 2;
        addPath(
          `M ${a.x} ${a.y} C ${a.x} ${ctrlY}, ${b.x} ${ctrlY}, ${b.x} ${mergeY}`,
          color,
          null
        );
      }
      addDot(b.x, mergeY, color);
      addPath(`M ${b.x} ${mergeY} L ${b.x} ${b.y - 3}`, color, markerId);
      if (label) addLabel(b.x, (mergeY + b.y) / 2, label, color);
      return;
    }

    // N -> M via shared midpoint junction
    const avgX =
      (fromPts.reduce((s, p) => s + p.x, 0) / fromPts.length +
        toPts.reduce((s, p) => s + p.x, 0) / toPts.length) /
      2;
    const maxFromY = Math.max(...fromPts.map((p) => p.y));
    const minToY = Math.min(...toPts.map((p) => p.y));
    const midY = (maxFromY + minToY) / 2;
    for (const a of fromPts) {
      addPath(`M ${a.x} ${a.y} C ${a.x} ${midY}, ${avgX} ${midY}, ${avgX} ${midY}`, color, null);
    }
    addDot(avgX, midY, color);
    for (const b of toPts) {
      addPath(`M ${avgX} ${midY} C ${avgX} ${midY}, ${b.x} ${midY}, ${b.x} ${b.y - 3}`, color, markerId);
    }
    if (label) addLabel(avgX, midY, label, color);
  };

  const getPhaseDesks = (pIdx) => {
    const nodes = Array.from(canvas.querySelectorAll(`.desk-card[data-phase-idx="${pIdx}"]`));
    if (nodes.length) return nodes.map(rel);
    const empty = canvas.querySelector(`[data-phase-empty="${pIdx}"]`);
    return empty ? [rel(empty)] : [];
  };

  const getPhasePill = (pIdx) => {
    const el = canvas.querySelector(`[data-phase-pill="${pIdx}"]`);
    return el ? rel(el) : null;
  };

  let loopLane = 0;

  for (let i = 0; i < run.phases.length; i++) {
    const p = run.phases[i];
    const mode = (p.mode || 'Serial').toLowerCase();
    const isParallel = mode === 'parallel';
    const isPipeline = mode === 'pipeline';
    const desks = getPhaseDesks(i);
    const pill = getPhasePill(i);
    const laneColor = isParallel ? '#58a6ff' : isPipeline ? '#d29922' : '#7d8590';
    const laneMarker = isParallel ? 'arr-parallel' : isPipeline ? 'arr-pipeline' : 'arr-serial';

    // Connect phase pill down to first desk (or fan-out to all parallel desks)
    if (pill && desks.length) {
      const entryPts = isParallel
        ? desks.map((d) => ({ x: d.cx, y: d.top }))
        : [{ x: desks[0].cx, y: desks[0].top }];
      connectPoints(
        [{ x: pill.cx, y: pill.bottom }],
        entryPts,
        laneColor,
        laneMarker,
        isParallel && desks.length > 1 ? `×${desks.length} parallel` : ''
      );
    }

    // Internal vertical arrows for Serial / Pipeline phases
    if (!isParallel && desks.length > 1) {
      for (let j = 0; j < desks.length - 1; j++) {
        const a = desks[j];
        const b = desks[j + 1];
        addPath(
          `M ${a.cx} ${a.bottom} L ${b.cx} ${b.top - 3}`,
          laneColor,
          laneMarker
        );
      }
    }

    // Determine outgoing points from this phase's desks
    let exitPts = [];
    if (desks.length) {
      exitPts = isParallel
        ? desks.map((d) => ({ x: d.cx, y: d.bottom }))
        : [{ x: desks[desks.length - 1].cx, y: desks[desks.length - 1].bottom }];
    }

    const gateEl = canvas.querySelector(`[data-gate-node="${i}"]`);
    const dropEl = canvas.querySelector(`[data-gate-drop="${i}"]`);
    let outColor = laneColor;
    let outMarker = laneMarker;
    let outLabel = '';

    // If this phase has a Decision Diamond gate
    if (gateEl) {
      const g = rel(gateEl);
      connectPoints(exitPts, [{ x: g.cx, y: g.top }], laneColor, laneMarker);

      // Side branch for filtered/rejected items
      if (dropEl) {
        const dr = rel(dropEl);
        addPath(
          `M ${g.right} ${g.cy} L ${dr.left - 3} ${dr.cy}`,
          '#f85149',
          'arr-drop',
          { dashed: true }
        );
      }

      exitPts = [{ x: g.cx, y: g.bottom }];
      outColor = '#3fb950';
      outMarker = 'arr-pass';
      outLabel = p.gate?.approvedCount > 0 ? 'Approved' : 'Pass';
    }

    // Connect to next phase's pill
    if (i < run.phases.length - 1) {
      const nextPill = getPhasePill(i + 1);
      if (nextPill && exitPts.length) {
        connectPoints(
          exitPts,
          [{ x: nextPill.cx, y: nextPill.top }],
          outColor,
          outMarker,
          outLabel
        );
      }
    }

    // Draw curved dashed Review / Feedback loopback arrow if detected
    if (p.gate && p.gate.feedbackTargetPhaseIdx != null) {
      const targetIdx = p.gate.feedbackTargetPhaseIdx;
      const targetPill = getPhasePill(targetIdx);
      const sourceBox = gateEl ? rel(gateEl) : desks[0];
      if (targetPill && sourceBox) {
        const gutterX = Math.max(16, 36 - loopLane * 14);
        loopLane++;
        const startX = sourceBox.left;
        const startY = sourceBox.cy;
        const endX = targetPill.left - 4;
        const endY = targetPill.cy;
        const r = 14;
        const d = `M ${startX} ${startY} L ${gutterX + r} ${startY} Q ${gutterX} ${startY} ${gutterX} ${
          startY - r
        } L ${gutterX} ${endY + r} Q ${gutterX} ${endY} ${gutterX + r} ${endY} L ${endX} ${endY}`;
        addPath(d, '#a371f7', 'arr-loop', { dashed: true, width: 1.9 });
        addLabel(gutterX + 46, (startY + endY) / 2, `↩ ${p.gate.feedbackLabel || 'Review'}`, '#a371f7');
      }
    }
  }

  svg.innerHTML = parts.join('');

  if (centerScroll) {
    canvas.querySelectorAll('.parallel-scroll-wrap').forEach((wrap) => {
      if (wrap.scrollWidth > wrap.clientWidth) {
        wrap.scrollLeft = (wrap.scrollWidth - wrap.clientWidth) / 2;
      }
    });
    // Re-read coordinates once centered if any lane scrolled
    if (centerScroll === 'once') {
      requestAnimationFrame(() => drawFlowArrows(run, false));
    }
  }
}

function render() {
  const root = document.getElementById('app');
  if (!root) return;

  // Preserve horizontal scroll positions of parallel lanes across re-renders
  const savedLaneScrolls = new Map();
  document.querySelectorAll('.parallel-scroll-wrap').forEach((wrap) => {
    const idx = wrap.getAttribute('data-parallel-scroll');
    if (idx != null) savedLaneScrolls.set(idx, wrap.scrollLeft);
  });

  if (state.loading && !state.runs.length) {
    root.innerHTML = `<div class="empty">Loading workflow runs...</div>`;
    return;
  }

  if (state.error) {
    root.innerHTML = `
      <div class="toolbar">
        <span class="title-sm">Workflow Viewer</span>
        <button class="btn" id="btn-refresh">Refresh</button>
      </div>
      <div class="empty err">${esc(state.error)}</div>
    `;
    document.getElementById('btn-refresh')?.addEventListener('click', refreshRuns);
    return;
  }

  const run = getSelectedRun();
  if (!run) {
    root.innerHTML = `
      <div class="toolbar">
        <span class="title-sm">Workflow Viewer</span>
        <button class="btn" id="btn-refresh">Refresh</button>
      </div>
      <div class="empty">No <code>run_workflow</code> runs found yet in <code>~/.gemini/antigravity/brain/</code>.</div>
    `;
    document.getElementById('btn-refresh')?.addEventListener('click', refreshRuns);
    return;
  }

  const optionsHtml = state.runs
    .map(
      (r) =>
        `<option value="${esc(r.id)}" ${r.id === run.id ? 'selected' : ''}>${esc(
          r.title
        )} (${esc(r.updatedLabel)})</option>`
    )
    .join('');

  const tokenSummary =
    run.totalTokens > 0
      ? ` · ${fmtTokens(run.totalTokens)} tokens`
      : '';

  const tokenStrip =
    run.totalTokens > 0
      ? `<div class="token-strip">
           <span>In: <strong>${esc(fmtTokens(run.totalInputTokens))}</strong></span>
           <span>Cache: <strong>${esc(fmtTokens(run.totalCacheReadTokens))}</strong></span>
           <span>Out: <strong>${esc(fmtTokens(run.totalOutputTokens))}</strong></span>
         </div>`
      : '';

  const isOffice = state.viewMode === 'office';

  root.innerHTML = `
    <div class="toolbar">
      <select id="run-select" class="select">${optionsHtml}</select>
      <div class="toolbar-actions">
        <button class="btn ${isOffice ? 'btn-active' : ''}" id="btn-office">${
          isOffice ? 'List View' : 'Office View'
        }</button>
        <button class="btn ${state.showRaw ? 'btn-active' : ''}" id="btn-raw">Raw Log</button>
        <button class="btn" id="btn-refresh">Refresh</button>
      </div>
    </div>

    <div class="summary-label">
      <span class="status-pill ${run.status === 'Running' ? 'pill-run' : 'pill-done'}">${esc(
        run.status
      )}</span>
      <span class="muted">${esc(run.updatedLabel)}</span>
    </div>

    <div class="card">
      <div class="card-header">
        <div>
          <div class="card-title">${esc(run.title)}</div>
          <div class="card-sub">${run.totalAgents} agents · ${run.phases.length} phases${esc(
            tokenSummary
          )}</div>
          ${tokenStrip}
        </div>
        <div class="card-duration">${esc(run.duration || '—')}</div>
      </div>

      ${isOffice ? renderOfficeView(run) : renderListView(run)}
    </div>

    ${
      state.showRaw
        ? `<div class="inspector-backdrop modal-center-wrap" id="raw-backdrop">
            <div class="raw-modal" role="dialog" aria-modal="true" aria-label="Raw Output and Log">
              <div class="inspector-header">
                <span class="inspector-title">Raw Output / Log</span>
                <div class="toolbar-actions">
                  <button class="btn btn-sm" id="btn-copy-raw">Copy</button>
                  <button class="btn btn-sm" id="btn-close-raw">Close</button>
                </div>
              </div>
              <pre class="raw-pre raw-modal-pre">${esc(run.rawText || '')}</pre>
            </div>
          </div>`
        : ''
    }
  `;

  document.getElementById('run-select')?.addEventListener('change', (e) => {
    state.selectedRunId = e.target.value;
    state.selectedDeskKey = null;
    shouldCenterOffice = true;
    autoExpandFirstRun();
    render();
  });

  document.getElementById('btn-office')?.addEventListener('click', () => {
    state.viewMode = state.viewMode === 'list' ? 'office' : 'list';
    if (state.viewMode === 'office') shouldCenterOffice = true;
    render();
  });

  document.getElementById('btn-refresh')?.addEventListener('click', refreshRuns);
  document.getElementById('btn-raw')?.addEventListener('click', () => {
    state.showRaw = !state.showRaw;
    if (state.showRaw) state.selectedDeskKey = null;
    render();
  });

  document.getElementById('btn-close-raw')?.addEventListener('click', () => {
    state.showRaw = false;
    render();
  });

  document.getElementById('raw-backdrop')?.addEventListener('click', (e) => {
    if (e.target && e.target.id === 'raw-backdrop') {
      state.showRaw = false;
      render();
    }
  });

  document.getElementById('btn-copy-raw')?.addEventListener('click', async () => {
    const btn = document.getElementById('btn-copy-raw');
    if (!btn) return;
    const orig = btn.textContent;
    const ok = await copyText(run.rawText || '');
    btn.textContent = ok ? 'Copied!' : 'Failed';
    if (ok) btn.classList.add('cid-copied');
    setTimeout(() => {
      btn.textContent = orig;
      btn.classList.remove('cid-copied');
    }, 1400);
  });

  document.querySelectorAll('.phase-header').forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.getAttribute('data-pkey');
      if (state.expandedPhases.has(key)) state.expandedPhases.delete(key);
      else state.expandedPhases.add(key);
      render();
    });
  });

  document.querySelectorAll('.agent-row').forEach((row) => {
    row.addEventListener('click', (e) => {
      if (e.target && e.target.closest && e.target.closest('[data-copy-cid], .io-box')) return;
      const key = row.getAttribute('data-akey');
      if (state.expandedAgents.has(key)) state.expandedAgents.delete(key);
      else state.expandedAgents.add(key);
      render();
    });
  });

  document.querySelectorAll('[data-copy-cid]').forEach((btn) => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const val = btn.getAttribute('data-copy-cid') || '';
      const origHtml = btn.innerHTML;
      const ok = await copyText(val);
      btn.textContent = ok ? 'Copied!' : 'Failed';
      if (ok) btn.classList.add('cid-copied');
      setTimeout(() => {
        btn.innerHTML = origHtml;
        btn.classList.remove('cid-copied');
      }, 1200);
    });
  });

  document.querySelectorAll('.desk-card').forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.getAttribute('data-dkey');
      state.selectedDeskKey = state.selectedDeskKey === key ? null : key;
      render();
    });
  });

  document.getElementById('btn-close-inspector')?.addEventListener('click', () => {
    state.selectedDeskKey = null;
    render();
  });

  document.getElementById('inspector-backdrop')?.addEventListener('click', (e) => {
    if (e.target && e.target.id === 'inspector-backdrop') {
      state.selectedDeskKey = null;
      render();
    }
  });

  if (officeResizeObserver) {
    officeResizeObserver.disconnect();
    officeResizeObserver = null;
  }

  if (isOffice) {
    const centerNow = shouldCenterOffice ? 'once' : false;
    shouldCenterOffice = false;

    if (!centerNow && savedLaneScrolls.size > 0) {
      document.querySelectorAll('.parallel-scroll-wrap').forEach((wrap) => {
        const idx = wrap.getAttribute('data-parallel-scroll');
        if (idx != null && savedLaneScrolls.has(idx)) {
          wrap.scrollLeft = savedLaneScrolls.get(idx);
        }
      });
    }

    requestAnimationFrame(() => {
      drawFlowArrows(run, centerNow);
      positionInspectorModal();
    });
    let scrollRaf = null;
    const onLaneScroll = () => {
      if (scrollRaf) return;
      scrollRaf = requestAnimationFrame(() => {
        scrollRaf = null;
        drawFlowArrows(run, false);
        positionInspectorModal();
      });
    };
    document.querySelectorAll('.parallel-scroll-wrap').forEach((wrap) => {
      wrap.addEventListener('scroll', onLaneScroll, { passive: true });
    });
    const stageEl = document.getElementById('office-stage');
    if (stageEl && typeof ResizeObserver !== 'undefined') {
      officeResizeObserver = new ResizeObserver(() => {
        drawFlowArrows(run, false);
        positionInspectorModal();
      });
      officeResizeObserver.observe(stageEl);
    }
  }
}

function autoExpandFirstRun() {
  const run = getSelectedRun();
  if (!run) return;
  run.phases.forEach((_, idx) => {
    state.expandedPhases.add(`${run.id}::${idx}`);
  });
}

async function refreshRuns() {
  state.loading = true;
  state.error = null;
  render();
  try {
    const res = await app.callServerTool({
      name: 'app_list_workflows',
      arguments: {},
    });
    const data = res?.structuredContent;
    if (data?.runs) {
      state.runs = data.runs;
      if (!state.selectedRunId && state.runs.length) {
        state.selectedRunId = state.runs[0].id;
        autoExpandFirstRun();
      }
    }
  } catch (err) {
    state.error = err?.message || String(err);
  } finally {
    state.loading = false;
    render();
  }
}

app.ontoolinput = () => {
  state.loading = true;
  render();
};

app.ontoolresult = (result) => {
  state.loading = false;
  state.error = null;
  const data = result?.structuredContent;
  if (data?.runs) {
    state.runs = data.runs;
    if (state.runs.length) {
      state.selectedRunId = state.runs[0].id;
      autoExpandFirstRun();
    }
  }
  render();
};

app.onhostcontextchanged = (ctx) => {
  if (ctx?.theme) applyDocumentTheme(ctx.theme);
  if (ctx?.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
};

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (state.showRaw) {
      state.showRaw = false;
      render();
    } else if (state.selectedDeskKey) {
      state.selectedDeskKey = null;
      render();
    }
  }
});

await app.connect();
const ctx = app.getHostContext();
if (ctx?.theme) applyDocumentTheme(ctx.theme);
if (ctx?.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
render();

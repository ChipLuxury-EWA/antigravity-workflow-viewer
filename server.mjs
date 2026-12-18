import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { homedir, platform } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

const __dirname = dirname(fileURLToPath(import.meta.url));
const APP_URI = 'ui://workflow-viewer/app.html';
const APP_HTML_PATH = join(__dirname, 'dist', 'app.html');
const BRAIN_DIR = join(homedir(), '.gemini', 'antigravity', 'brain');

function inferMode(phaseName) {
  const lower = phaseName.toLowerCase();
  if (lower.includes('parallel')) return 'Parallel';
  if (lower.includes('pipeline')) return 'Pipeline';
  return 'Serial';
}

function formatDuration(sec) {
  if (sec == null || !Number.isFinite(sec) || sec < 0) return '';
  const s = Math.round(sec);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  const rem = s % 60;
  if (m < 60) return rem > 0 ? `${m}m${rem}s` : `${m}m`;
  const h = Math.floor(m / 60);
  const remM = m % 60;
  return `${h}h${remM}m`;
}

function friendlyModel(raw) {
  if (!raw) return '';
  const s = String(raw).toLowerCase();
  if (s.includes('neon')) return 'Gemini 4 Neon';
  if (s.includes('carbon')) return 'Gemini 4 Carbon';
  if (s.includes('hydrogen')) return 'Gemini 4 Hydrogen';
  if (s.includes('flash')) return 'Gemini Flash';
  if (s.includes('pro')) return 'Gemini Pro';
  return raw;
}

const metricsCache = new Map();

function loadAgentMetrics(conversationId) {
  if (!conversationId) return null;
  const transcriptPath = join(
    BRAIN_DIR,
    conversationId,
    '.system_generated',
    'logs',
    'transcript.jsonl'
  );
  if (!existsSync(transcriptPath)) return null;

  let st;
  try {
    st = statSync(transcriptPath);
  } catch {
    return null;
  }

  const cached = metricsCache.get(conversationId);
  if (cached && cached.mtimeMs === st.mtimeMs && cached.size === st.size) {
    return cached.data;
  }

  if (st.size > 25_000_000) return null;

  let inputTokens = 0;
  let cacheReadTokens = 0;
  let outputTokens = 0;
  let steps = 0;
  let model = '';
  let inputPrompt = '';
  let finishOutput = '';
  let minTs = Infinity;
  let maxTs = -Infinity;

  try {
    const raw = readFileSync(transcriptPath, 'utf8');
    const lines = raw.split(/\r?\n/);
    for (const line of lines) {
      if (!line.trim()) continue;
      let obj;
      try {
        obj = JSON.parse(line);
      } catch {
        continue;
      }
      steps++;
      if (obj.created_at) {
        const t = Date.parse(obj.created_at);
        if (Number.isFinite(t)) {
          if (t < minTs) minTs = t;
          if (t > maxTs) maxTs = t;
        }
      }
      if (!model && obj.model) {
        model = friendlyModel(obj.model);
      }
      if (!inputPrompt && obj.type === 'USER_INPUT' && typeof obj.content === 'string') {
        const m = obj.content.match(/<USER_REQUEST>\s*([\s\S]*?)\s*<\/USER_REQUEST>/);
        let txt = (m ? m[1] : obj.content).trim();
        txt = txt
          .replace(/\n*When you are done, call the finish tool with your result\.?\s*$/i, '')
          .trim();
        inputPrompt = txt.slice(0, 2000);
      }
      if (obj.type === 'PLANNER_RESPONSE' && Array.isArray(obj.tool_calls)) {
        for (const tc of obj.tool_calls) {
          if (tc?.name === 'finish' && tc?.args?.result != null) {
            const rawRes = String(tc.args.result);
            if (!rawRes.includes('<truncated ')) {
              finishOutput = rawRes.slice(0, 2500);
            }
          }
        }
      }
      if (typeof obj.input_tokens === 'number') inputTokens += obj.input_tokens;
      if (typeof obj.cache_read_tokens === 'number') cacheReadTokens += obj.cache_read_tokens;
      if (typeof obj.output_tokens === 'number') outputTokens += obj.output_tokens;
    }
  } catch {
    return null;
  }

  const totalTokens = inputTokens + cacheReadTokens + outputTokens;
  const durationSec =
    minTs !== Infinity && maxTs !== -Infinity ? Math.max(0, (maxTs - minTs) / 1000) : null;

  const data = {
    inputTokens,
    cacheReadTokens,
    outputTokens,
    totalTokens,
    durationSec,
    durationLabel: formatDuration(durationSec),
    model,
    steps,
    inputPrompt,
    finishOutput,
  };

  metricsCache.set(conversationId, { mtimeMs: st.mtimeMs, size: st.size, data });
  return data;
}

function parseWorkflowText(text, fallbackTitle, mtimeMs, sourceId) {
  const lines = text.split(/\r?\n/);
  let title = fallbackTitle;
  let duration = '';
  let status = 'Running';

  for (const line of lines.slice(0, 10)) {
    const durMatch = line.match(/^Duration:\s*(.+)$/);
    if (durMatch) duration = durMatch[1].trim();
    const wfMatch = line.match(/^Workflow\s+"(.+?)"\s+(completed|failed)\.?$/);
    if (wfMatch) {
      title = wfMatch[1];
      status = wfMatch[2] === 'completed' ? 'Finished' : 'Failed';
    }
  }

  const phases = [];
  let currentPhase = null;
  let inLogs = false;

  for (const line of lines) {
    if (line === 'Logs:') {
      inLogs = true;
      continue;
    }
    if (line === 'Output:') {
      inLogs = false;
      break;
    }
    const phaseMatch = line.match(/^- \[phase\]\s+(.+)$/);
    if (phaseMatch) {
      inLogs = true;
      currentPhase = {
        name: phaseMatch[1].trim(),
        mode: inferMode(phaseMatch[1]),
        agents: [],
        logs: [],
        totalTokens: 0,
      };
      phases.push(currentPhase);
      continue;
    }

    if (!inLogs && !currentPhase) continue;

    const agentMatch = line.match(
      /^- \[agent:([^\]]+)\]\s+(.+?):\s+(done|failed|error|running)\s+\(([^)]+)\):\s*(.*)$/
    );
    if (agentMatch) {
      if (!currentPhase) {
        currentPhase = { name: 'Execution', mode: 'Serial', agents: [], logs: [], totalTokens: 0 };
        phases.push(currentPhase);
      }
      const conversationId = agentMatch[4];
      const metrics = loadAgentMetrics(conversationId);
      currentPhase.agents.push({
        type: agentMatch[1],
        role: agentMatch[2].trim(),
        status: agentMatch[3],
        conversationId,
        preview: (metrics?.finishOutput || agentMatch[5] || '').slice(0, 2500),
        inputPrompt: metrics?.inputPrompt || '',
        inputTokens: metrics?.inputTokens ?? 0,
        cacheReadTokens: metrics?.cacheReadTokens ?? 0,
        outputTokens: metrics?.outputTokens ?? 0,
        totalTokens: metrics?.totalTokens ?? 0,
        hasMetrics: Boolean(metrics),
        durationSec: metrics?.durationSec ?? null,
        durationLabel: metrics?.durationLabel ?? '',
        model: metrics?.model ?? '',
        steps: metrics?.steps ?? 0,
      });
      if (metrics?.totalTokens) {
        currentPhase.totalTokens += metrics.totalTokens;
      }
      continue;
    }

    if (line.startsWith('- ') && currentPhase) {
      currentPhase.logs.push(line.slice(2).trim());
    }
  }

  if (phases.length === 0) return null;

  let totalAgents = 0;
  let totalTokens = 0;
  let totalInputTokens = 0;
  let totalCacheReadTokens = 0;
  let totalOutputTokens = 0;

  for (const p of phases) {
    for (const a of p.agents) {
      totalAgents++;
      totalTokens += a.totalTokens || 0;
      totalInputTokens += a.inputTokens || 0;
      totalCacheReadTokens += a.cacheReadTokens || 0;
      totalOutputTokens += a.outputTokens || 0;
    }
  }

  // Detect decision gates (Filter / Review / Verify / Approve) and feedback loops
  const firstSeenConvPhase = new Map();
  for (let i = 0; i < phases.length; i++) {
    const p = phases[i];
    const lowerName = p.name.toLowerCase();
    const joinedLogs = p.logs.join('\n').toLowerCase();

    let approvedCount = 0;
    let filteredCount = 0;
    let rejectedCount = 0;

    for (const line of p.logs) {
      const mApp = line.match(/approved\s+(\d+)/i);
      if (mApp) approvedCount = Math.max(approvedCount, parseInt(mApp[1], 10));
      if (/^filtered out\b/i.test(line)) filteredCount++;
      const mFilt = line.match(/filtered(?:\s+out)?\s+(\d+)/i);
      if (mFilt) filteredCount = Math.max(filteredCount, parseInt(mFilt[1], 10));
      if (/\b(rejected|declined|failed check|needs revision)\b/i.test(line)) rejectedCount++;
    }

    const failedAgents = p.agents.filter(
      (a) => a.status === 'failed' || a.status === 'error'
    ).length;

    const isDecisionByName = /\b(filter|review|verify|gate|check|approve|audit|qa|validate)\b/i.test(
      lowerName
    );
    const isDecision =
      filteredCount > 0 ||
      rejectedCount > 0 ||
      (isDecisionByName && (approvedCount > 0 || failedAgents > 0 || i < phases.length - 1));

    // Check for feedback/review loop back to an earlier phase
    let feedbackTargetPhaseIdx = null;
    let feedbackLabel = '';

    // 1. Re-used conversationId from an earlier phase (persistent agent review turn)
    for (const a of p.agents) {
      if (a.conversationId && firstSeenConvPhase.has(a.conversationId)) {
        const prevIdx = firstSeenConvPhase.get(a.conversationId);
        if (prevIdx < i) {
          feedbackTargetPhaseIdx = prevIdx;
          feedbackLabel = 'Review return';
          break;
        }
      } else if (a.conversationId) {
        firstSeenConvPhase.set(a.conversationId, i);
      }
    }

    // 2. Explicit retry / send-back / review log message
    if (
      feedbackTargetPhaseIdx === null &&
      i > 0 &&
      /\b(retry|re-run|loop back|send back|returned for review|needs revision)\b/i.test(joinedLogs)
    ) {
      feedbackTargetPhaseIdx = i - 1;
      feedbackLabel = 'Retry / Review';
    }

    // 3. Review/Verify phase with rejected/failed items returning to previous fix/draft/build phase
    if (
      feedbackTargetPhaseIdx === null &&
      i > 0 &&
      /\b(review|verify|audit|qa|critic)\b/i.test(lowerName) &&
      (rejectedCount > 0 || failedAgents > 0)
    ) {
      feedbackTargetPhaseIdx = i - 1;
      feedbackLabel = 'Review feedback';
    }

    p.gate =
      isDecision || feedbackTargetPhaseIdx !== null
        ? {
            isDecision,
            approvedCount: approvedCount || (isDecision && filteredCount === 0 && rejectedCount === 0 ? p.agents.filter((a) => a.status === 'done').length : 0),
            filteredCount,
            rejectedCount,
            failedAgents,
            feedbackTargetPhaseIdx,
            feedbackLabel,
          }
        : null;
  }

  if (status === 'Running' && duration) status = 'Finished';

  const d = new Date(mtimeMs);
  const updatedLabel = `${d.toISOString().slice(0, 10)} ${d.toTimeString().slice(0, 5)}`;

  return {
    id: sourceId,
    title,
    duration,
    status,
    updatedLabel,
    mtimeMs,
    totalAgents,
    totalTokens,
    totalInputTokens,
    totalCacheReadTokens,
    totalOutputTokens,
    phases,
    rawText: text.slice(0, 24000),
  };
}

function loadWorkflowRuns() {
  if (!existsSync(BRAIN_DIR)) return [];
  const runs = [];
  const seenTitlesByConv = new Set();

  let convDirs = [];
  try {
    convDirs = readdirSync(BRAIN_DIR);
  } catch {
    return [];
  }

  for (const conv of convDirs) {
    const sysDir = join(BRAIN_DIR, conv, '.system_generated');
    if (!existsSync(sysDir)) continue;

    // 1. Prefer steps/*/output.txt (has Duration + Workflow title)
    const stepsDir = join(sysDir, 'steps');
    if (existsSync(stepsDir)) {
      try {
        for (const stepName of readdirSync(stepsDir)) {
          const outFile = join(stepsDir, stepName, 'output.txt');
          if (!existsSync(outFile)) continue;
          const st = statSync(outFile);
          if (st.size > 2_000_000) continue;
          const txt = readFileSync(outFile, 'utf8');
          if (!txt.includes('- [phase]') && !txt.includes('Workflow "')) continue;
          const parsed = parseWorkflowText(
            txt,
            `Workflow (${conv.slice(0, 8)} / step ${stepName})`,
            st.mtimeMs,
            `${conv}:step:${stepName}`
          );
          if (parsed) {
            runs.push(parsed);
            seenTitlesByConv.add(`${conv}::${parsed.phases.map((p) => p.name).join('|')}`);
          }
        }
      } catch {
        // ignore unreadable step dir
      }
    }

    // 2. Fallback to tasks/task-*.log
    const tasksDir = join(sysDir, 'tasks');
    if (existsSync(tasksDir)) {
      try {
        for (const fname of readdirSync(tasksDir)) {
          if (!fname.endsWith('.log')) continue;
          const logFile = join(tasksDir, fname);
          const st = statSync(logFile);
          if (st.size > 2_000_000) continue;
          const txt = readFileSync(logFile, 'utf8');
          if (!txt.includes('- [phase]')) continue;
          const parsed = parseWorkflowText(
            txt,
            `Workflow (${conv.slice(0, 8)} / ${fname.replace('.log', '')})`,
            st.mtimeMs,
            `${conv}:task:${fname}`
          );
          if (parsed) {
            const sig = `${conv}::${parsed.phases.map((p) => p.name).join('|')}`;
            if (!seenTitlesByConv.has(sig)) {
              runs.push(parsed);
            }
          }
        }
      } catch {
        // ignore unreadable task dir
      }
    }
  }

  runs.sort((a, b) => b.mtimeMs - a.mtimeMs);
  return runs.slice(0, 20);
}

const server = new McpServer(
  { name: 'workflow-viewer', version: '1.1.0' },
  { capabilities: { resources: {}, tools: {} } }
);

server.registerResource(
  'workflow-viewer-app',
  APP_URI,
  {
    title: 'Workflow Viewer App',
    description: 'Visual phase & agent viewer for run_workflow runs with Office View and token usage',
    mimeType: 'text/html;profile=mcp-app',
    _meta: { ui: { prefersBorder: false } },
  },
  async () => ({
    contents: [
      {
        uri: APP_URI,
        mimeType: 'text/html;profile=mcp-app',
        text: readFileSync(APP_HTML_PATH, 'utf8'),
      },
    ],
  })
);

server.registerTool(
  'open_workflow_viewer',
  {
    title: 'Workflow Viewer',
    description:
      'Open the visual Workflow Viewer showing phases (Serial / Parallel / Pipeline), token usage, and Office View for run_workflow runs.',
    inputSchema: {},
    _meta: {
      ui: { resourceUri: APP_URI },
      'com.google.antigravity/ui': {
        entrypoints: [
          { type: 'aux_pane', title: 'Workflow Viewer' },
          { type: 'global', title: 'Workflow Viewer' },
        ],
      },
    },
  },
  async () => {
    const runs = loadWorkflowRuns();
    return {
      content: [{ type: 'text', text: `Loaded ${runs.length} workflow run(s).` }],
      structuredContent: { runs },
    };
  }
);

server.registerTool(
  'app_list_workflows',
  {
    title: 'Refresh Workflow Runs',
    description: 'Internal app-only tool to refresh run_workflow logs and token metrics.',
    inputSchema: {},
    _meta: {
      ui: { visibility: ['app'] },
    },
  },
  async () => {
    const runs = loadWorkflowRuns();
    return {
      content: [{ type: 'text', text: `Loaded ${runs.length} workflow run(s).` }],
      structuredContent: { runs },
    };
  }
);

function copyToSystemClipboard(text) {
  const os = platform();
  const candidates =
    os === 'darwin'
      ? [['pbcopy', []]]
      : os === 'win32'
      ? [['clip', []]]
      : [
          ['wl-copy', []],
          ['xclip', ['-selection', 'clipboard']],
          ['xsel', ['--clipboard', '--input']],
        ];

  for (const [cmd, args] of candidates) {
    try {
      const res = spawnSync(cmd, args, { input: text, encoding: 'utf8', timeout: 2000 });
      if (res.status === 0 && !res.error) return true;
    } catch {
      // try next tool
    }
  }
  return false;
}

server.registerTool(
  'app_copy_text',
  {
    title: 'Copy Text to Clipboard',
    description: 'Internal app-only tool to copy text to the OS clipboard when iframe clipboard-write is blocked.',
    inputSchema: {
      text: z.string(),
    },
    _meta: {
      ui: { visibility: ['app'] },
    },
  },
  async ({ text }) => {
    const ok = copyToSystemClipboard(text || '');
    return {
      content: [{ type: 'text', text: ok ? 'Copied.' : 'Copy failed.' }],
      structuredContent: { ok },
    };
  }
);

const transport = new StdioServerTransport();
await server.connect(transport);

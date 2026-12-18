# Workflow Viewer — Antigravity MCP App Plugin

A lightweight, native-feeling **MCP App** plugin for **Google Antigravity Desktop** that visualizes `run_workflow` executions with phase grouping, real token & duration metrics, and an interactive **Office View** flowchart.

## Features

- **List View:** Clean, collapsible phase cards (`Serial`, `Pipeline`, `Parallel` badges, `done/total` counters) with per-agent **Tokens**, **Time**, and **Status** columns.
- **Real Token & Duration Metrics:** Automatically reads each agent's `transcript.jsonl` from `~/.gemini/antigravity/brain/<conversation_id>/.system_generated/logs/` to compute total tokens plus `Input`, `Cache Read`, and `Output` breakdowns, model name, step count, and elapsed duration.
- **Office View (Vertical Flowchart):**
  - **Top-to-bottom** flow for `Serial` and `Pipeline` phases with crisp SVG arrows.
  - **Horizontal parallel rows** with isolated horizontal scrolling (only when overflowing the viewport) and dynamic fan-out / fan-in SVG curves.
  - **Decision Gate diamonds (`◇`)** for filter/review/verify phases showing approved counts and dashed side branches for filtered/rejected items.
  - **Review / Feedback loop arrows (`↩`)** automatically detected when an agent conversation is resumed across phases or logs a retry/review return.
  - **Miniature desk illustrations** (inline SVG, deterministic avatar per role — unified avatar across parallel agents in the same phase).
- **Floating Inspector Modal:** Click any agent's desk in Office View to open a popover right beside it with full token breakdown, model, duration, conversation ID, and output preview.
- **Raw Log Modal:** Click **Raw Log** to inspect the raw workflow log/JSON in a centered modal with one-click **Copy**.
- **Theme-Aware:** Uses Antigravity's host CSS style variables (`@modelcontextprotocol/ext-apps`) for seamless light and dark mode support.

## Installation

1. Clone this repository into your Antigravity plugins directory:

   ```bash
   git clone https://github.com/ChipLuxury-EWA/antigravity-workflow-viewer.git ~/.gemini/config/plugins/workflow-viewer
   ```

2. Install dependencies:

   ```bash
   cd ~/.gemini/config/plugins/workflow-viewer
   npm install
   ```

   *(Optional — only needed if you modify `src/client.js` or `build.mjs`)*:
   ```bash
   npm run build
   ```

3. Restart the `workflow-viewer_viewer` MCP server from **Plugins** in Antigravity Desktop (or restart the app).

4. Open **Workflow Viewer** from the side pane **`+` → Plugins → Workflow Viewer**, or from the left sidebar.

## Requirements

- **Node.js** 18+ (tested on Node.js 24)
- **Google Antigravity Desktop** (with MCP Apps support)

## Project Structure

```text
workflow-viewer/
├── plugin.json        # Antigravity plugin manifest (name, displayName, logo)
├── mcp_config.json    # MCP server command (${PLUGIN_ROOT}/server.mjs)
├── package.json       # Dependencies & build script
├── server.mjs         # MCP server reading run_workflow logs & transcript.jsonl
├── build.mjs          # Bundles src/client.js + CSS into single-file dist/app.html
├── src/
│   └── client.js      # MCP App UI (List View, Office View, SVG arrows, modals)
├── dist/
│   └── app.html       # Self-contained HTML bundle served at ui://workflow-viewer/app.html
└── assets/
    └── logo.svg       # Plugin icon
```

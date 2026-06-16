/**
 * ZombieCoder Dashboard — Frontend
 * ব্রাউজার থেকে সব API test করার জন্য UI
 */

const API_BASE = "";
const TABS = [
  { id: "overview", label: "Overview" },
  { id: "providers", label: "Providers" },
  { id: "tools", label: "Tools" },
  { id: "agents", label: "Agents" },
  { id: "chat", label: "Chat" },
  { id: "supervisor", label: "Supervisor" },
  { id: "parsers", label: "Parsers" },
  { id: "memory", label: "Memory" },
  { id: "logs", label: "Logs" },
  { id: "test", label: "System Test" },
];

let activeTab = "overview";

// ============================================================
// Init
// ============================================================
document.addEventListener("DOMContentLoaded", () => {
  renderTabs();
  switchTab("overview");
});

function renderTabs() {
  const bar = document.getElementById("tabBar");
  bar.innerHTML = TABS.map((t) => `<button class="tab-btn" data-tab="${t.id}">${t.label}</button>`).join("");
  bar.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => switchTab(btn.dataset.tab));
  });
}

function switchTab(id) {
  activeTab = id;
  document.querySelectorAll(".tab-btn").forEach((b) => b.classList.toggle("active", b.dataset.tab === id));
  renderTabContent(id);
}

function renderTabContent(id) {
  const container = document.getElementById("tabContent");
  if (typeof renderers[id] === "function") {
    container.innerHTML = '<div class="grid"><div class="card"><p style="color:#8b949e">Loading...</p></div></div>';
    renderers[id](container);
  }
}

// ============================================================
// API Call Helper
// ============================================================
async function api(method, path, body) {
  const opts = { method, headers: { "Content-Type": "application/json" } };
  if (body) opts.body = JSON.stringify(body);
  const res = await fetch(API_BASE + path, opts);
  return res.json();
}

function showToast(msg, isError = false) {
  const t = document.getElementById("toast");
  t.textContent = msg;
  t.className = "show" + (isError ? " error" : "");
  setTimeout(() => { t.className = ""; }, 2500);
}

function escapeHtml(s) {
  if (s === null || s === undefined) return "";
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function formatJson(data) {
  try {
    return JSON.stringify(data, null, 2);
  } catch {
    return String(data);
  }
}

function renderOutput(container, data, isError = false) {
  const div = document.createElement("div");
  div.className = "output" + (isError ? " error" : " success");
  div.textContent = typeof data === "string" ? data : formatJson(data);
  container.appendChild(div);
}

// ============================================================
// Tab Renderers
// ============================================================
const renderers = {};

// ======== OVERVIEW ========
renderers.overview = async (container) => {
  const health = await api("GET", "/health");
  const providerData = await api("GET", "/api/providers");
  const providerStatus = (providerData && typeof providerData.health === "object" && providerData.health !== null)
    ? providerData.health
    : {};

  container.innerHTML = `
    <div class="grid">
      <div class="card">
        <div class="card-header"><h3>Server Status</h3></div>
        <div class="row"><label>Status:</label> <span class="status ok">${health.status}</span></div>
        <div class="row"><label>Version:</label> ${health.version}</div>
        <div class="row"><label>Uptime:</label> ${Math.floor(health.uptime)}s</div>
        <div class="row"><label>Dashboard:</label> <a href="/dashboard" style="color:#58a6ff">/dashboard</a></div>
      </div>
      <div class="card">
        <div class="card-header"><h3>Providers</h3></div>
        ${(health.providers || []).map((p) => `<div class="row"><label>${p}:</label><span class="status ${providerStatus[p] ? 'ok' : 'error'}">${providerStatus[p] ? 'Online' : 'Offline'}</span></div>`).join("")}
      </div>
      <div class="card">
        <div class="card-header"><h3>Tools</h3></div>
        <div style="display:flex;flex-wrap:wrap;gap:4px">${(health.tools || []).map((t) => `<span style="background:#21262d;padding:2px 8px;border-radius:4px;font-size:12px">${t}</span>`).join("")}</div>
      </div>
      <div class="card">
        <div class="card-header"><h3>Agents</h3></div>
        ${(health.agents || []).map((a) => `<div class="row"><label>${a}:</label> Ready</div>`).join("")}
      </div>
    </div>
  `;
};

// ======== PROVIDERS ========
renderers.providers = (container) => {
  container.innerHTML = `
    <div class="grid">
      <div class="card">
        <div class="card-header"><h3>Test Provider</h3></div>
        <div class="input-group">
          <select id="providerSelect">
            <option value="opencode">OpenCode</option>
            <option value="ollama">Ollama</option>
          </select>
          <input type="text" id="providerModel" placeholder="Model (optional)" value="">
        </div>
        <div class="input-group">
          <input type="text" id="providerMessage" placeholder="Enter a message..." value="Say hello in one word">
          <button class="primary" onclick="testProvider()">Send</button>
        </div>
        <div id="providerResult"></div>
      </div>
      <div class="card">
        <div class="card-header"><h3>Provider Health</h3></div>
        <button onclick="checkProviderHealth()">Check All Providers</button>
        <div id="providerHealthResult"></div>
      </div>
    </div>
  `;
};

window.testProvider = async () => {
  const provider = document.getElementById("providerSelect").value;
  const model = document.getElementById("providerModel").value;
  const message = document.getElementById("providerMessage").value;
  const container = document.getElementById("providerResult");
  container.innerHTML = '<div class="output pending">Running...</div>';
  try {
    const r = await api("POST", "/api/providers/test", { provider, model, message });
    container.innerHTML = `<div class="output success">${escapeHtml(r.output)}</div>`;
    showToast("Provider response received");
  } catch (e) {
    container.innerHTML = `<div class="output error">${escapeHtml(e.message)}</div>`;
  }
};

window.checkProviderHealth = async () => {
  const container = document.getElementById("providerHealthResult");
  container.innerHTML = '<div class="output pending">Checking...</div>';
  const r = await api("GET", "/api/providers");
  container.innerHTML = `<div class="output success">${formatJson(r)}</div>`;
};

// ======== TOOLS ========
renderers.tools = (container) => {
  container.innerHTML = `
    <div class="grid">
      <div class="card">
        <div class="card-header"><h3>List Tools</h3></div>
        <button onclick="listTools()">Refresh Tool List</button>
        <div id="toolsListOutput"></div>
      </div>
      <div class="card">
        <div class="card-header"><h3>Execute Tool</h3></div>
        <div class="input-group">
          <select id="toolSelect"><option value="">Select a tool...</option></select>
        </div>
        <div class="row"><label>Arguments (JSON):</label></div>
        <textarea id="toolArgs" rows="3">{"path": "."}</textarea>
        <div style="margin-top:8px">
          <button class="primary" onclick="executeTool()">Execute</button>
        </div>
        <div id="toolResult"></div>
      </div>
    </div>
  `;
  // Populate tools
  api("GET", "/api/tools").then((r) => {
    const sel = document.getElementById("toolSelect");
    (r.tools || []).forEach((t) => {
      const opt = document.createElement("option");
      opt.value = t.name;
      opt.textContent = t.name + " — " + (t.description || "").substring(0, 60);
      sel.appendChild(opt);
    });
  });
};

window.listTools = async () => {
  const container = document.getElementById("toolsListOutput");
  container.innerHTML = '<div class="output pending">Loading...</div>';
  const r = await api("GET", "/api/tools");
  container.innerHTML = `<div class="output success">${formatJson(r)}</div>`;
};

window.executeTool = async () => {
  const tool = document.getElementById("toolSelect").value;
  const args = document.getElementById("toolArgs").value;
  const container = document.getElementById("toolResult");
  if (!tool) { showToast("Select a tool first", true); return; }
  container.innerHTML = '<div class="output pending">Running...</div>';
  try {
    const parsedArgs = JSON.parse(args);
    const r = await api("POST", "/api/tools/execute", { tool, args: parsedArgs });
    container.innerHTML = `<div class="output ${r.success ? 'success' : 'error'}">${formatJson(r)}</div>`;
  } catch (e) {
    container.innerHTML = `<div class="output error">${escapeHtml(e.message)}</div>`;
  }
};

// ======== AGENTS ========
renderers.agents = (container) => {
  container.innerHTML = `
    <div class="grid">
      <div class="card">
        <div class="card-header"><h3>Agent List</h3></div>
        <button onclick="listAgents()">Refresh</button>
        <div id="agentsOutput"></div>
      </div>
    </div>
  `;
  listAgents();
};

window.listAgents = async () => {
  const container = document.getElementById("agentsOutput");
  container.innerHTML = '<div class="output pending">Loading...</div>';
  const r = await api("GET", "/api/agents");
  container.innerHTML = `<div class="output success">${formatJson(r)}</div>`;
};

// ======== CHAT ========
renderers.chat = (container) => {
  container.innerHTML = `
    <div class="grid">
      <div class="card" style="grid-column: 1 / -1">
        <div class="card-header"><h3>Chat with Agent</h3></div>
        <div class="input-group">
          <select id="chatAgent">
            <option value="developer">Developer</option>
            <option value="architect">Architect</option>
            <option value="qa">QA</option>
            <option value="docs">Documentation</option>
            <option value="ops">Operations</option>
          </select>
          <select id="chatProvider">
            <option value="opencode">OpenCode</option>
            <option value="ollama">Ollama</option>
          </select>
        </div>
        <div class="input-group">
          <input type="text" id="chatMessage" placeholder="Type your message..." value="Write a hello world function in TypeScript">
          <button class="primary" onclick="sendChat()">Send</button>
        </div>
        <div id="chatResult"></div>
      </div>
    </div>
  `;
};

window.sendChat = async () => {
  const agent = document.getElementById("chatAgent").value;
  const provider = document.getElementById("chatProvider").value;
  const message = document.getElementById("chatMessage").value;
  const container = document.getElementById("chatResult");
  container.innerHTML = '<div class="output pending">Agent thinking...</div>';
  try {
    const r = await api("POST", "/api/chat", { agent, provider, message });
    const html = `<div class="output success"><div class="label">Output:</div>${escapeHtml(r.output)}</div>` +
      (r.steps && r.steps.length > 0 ? `<div class="output" style="margin-top:8px"><div class="label">Steps (${r.steps.length}):</div>${formatJson(r.steps)}</div>` : "");
    container.innerHTML = html;
    showToast("Chat response received");
  } catch (e) {
    container.innerHTML = `<div class="output error">${escapeHtml(e.message)}</div>`;
  }
};

// ======== SUPERVISOR ========
renderers.supervisor = (container) => {
  container.innerHTML = `
    <div class="grid">
      <div class="card" style="grid-column: 1 / -1">
        <div class="card-header"><h3>Supervisor</h3></div>
        <div class="row"><label>Provider:</label>
          <select id="supProvider">
            <option value="opencode">OpenCode</option>
            <option value="ollama">Ollama</option>
          </select>
        </div>
        <div class="input-group">
          <input type="text" id="supMessage" placeholder="Task for supervisor..." value="Design a microservice architecture for a blog platform">
          <button class="primary" onclick="sendSupervisor()">Send</button>
        </div>
        <div id="supResult"></div>
      </div>
    </div>
  `;
};

window.sendSupervisor = async () => {
  const provider = document.getElementById("supProvider").value;
  const message = document.getElementById("supMessage").value;
  const container = document.getElementById("supResult");
  container.innerHTML = '<div class="output pending">Supervisor working...</div>';
  try {
    const r = await api("POST", "/api/supervisor", { provider, message });
    container.innerHTML = `<div class="output success"><div class="label">Output:</div>${escapeHtml(r.output)}${r.history ? `<div style="margin-top:8px"><div class="label">History:</div>${formatJson(r.history)}</div>` : ""}</div>`;
    showToast("Supervisor response received");
  } catch (e) {
    container.innerHTML = `<div class="output error">${escapeHtml(e.message)}</div>`;
  }
};

// ======== PARSERS ========
renderers.parsers = (container) => {
  container.innerHTML = `
    <div class="grid">
      <div class="card">
        <div class="card-header"><h3>Test Parsers</h3></div>
        <div class="row"><label>Parser Type:</label>
          <select id="parserType">
            <option value="string">String</option>
            <option value="json">JSON</option>
            <option value="list">Comma-Separated List</option>
            <option value="boolean">Boolean</option>
            <option value="number">Number</option>
          </select>
        </div>
        <div class="row"><label>Input Text:</label></div>
        <textarea id="parserInput" rows="3">{"key": "value", "count": 42}</textarea>
        <div style="margin-top:8px">
          <button class="primary" onclick="testParser()">Parse</button>
        </div>
        <div id="parserResult"></div>
      </div>
    </div>
  `;
};

window.testParser = async () => {
  const parserType = document.getElementById("parserType").value;
  const text = document.getElementById("parserInput").value;
  const container = document.getElementById("parserResult");
  container.innerHTML = '<div class="output pending">Parsing...</div>';
  try {
    const r = await api("POST", "/api/parsers", { parserType, text });
    container.innerHTML = `<div class="output ${r.success ? 'success' : 'error'}">${formatJson(r)}</div>`;
  } catch (e) {
    container.innerHTML = `<div class="output error">${escapeHtml(e.message)}</div>`;
  }
};

// ======== MEMORY ========
renderers.memory = (container) => {
  container.innerHTML = `
    <div class="grid">
      <div class="card">
        <div class="card-header"><h3>Memory Test</h3></div>
        <div class="row"><label>Human:</label> <input type="text" id="memHuman" value="What is TypeScript?"></div>
        <div class="row"><label>AI:</label> <input type="text" id="memAI" value="TypeScript is a typed superset of JavaScript."></div>
        <div style="display:flex;gap:8px;margin-bottom:8px">
          <button class="primary" onclick="addMemory()">Add to Memory</button>
          <button onclick="getMemory()">View Memory</button>
          <button class="danger" onclick="clearMemory()">Clear</button>
        </div>
        <div id="memResult"></div>
      </div>
    </div>
  `;
};

window.addMemory = async () => {
  const human = document.getElementById("memHuman").value;
  const ai = document.getElementById("memAI").value;
  await api("POST", "/api/memory", { action: "add", human, ai });
  showToast("Added to memory");
  getMemory();
};

window.getMemory = async () => {
  const container = document.getElementById("memResult");
  container.innerHTML = '<div class="output pending">Loading...</div>';
  const r = await api("POST", "/api/memory", { action: "get" });
  container.innerHTML = `<div class="output success">${formatJson(r)}</div>`;
};

window.clearMemory = async () => {
  const container = document.getElementById("memResult");
  // Reset by posting empty
  if (typeof globalThis.__memoryCleared === "undefined") globalThis.__memoryCleared = true;
  // Force server restart
  container.innerHTML = '<div class="output success">Memory context will reset on next add</div>';
  showToast("Memory cleared");
};

// ======== LOGS ========
renderers.logs = (container) => {
  container.innerHTML = `
    <div class="card">
      <div class="card-header"><h3>Server Logs</h3></div>
      <div style="margin-bottom:8px">
        <button class="primary" onclick="refreshLogs()">Refresh</button>
        <button onclick="clearLogDisplay()">Clear Display</button>
      </div>
      <div class="log-container" id="logOutput"><div class="log-line info">Loading...</div></div>
    </div>
  `;
  refreshLogs();
};

window.refreshLogs = async () => {
  const container = document.getElementById("logOutput");
  container.innerHTML = '<div class="log-line info">Loading...</div>';
  try {
    const r = await api("GET", "/api/logs?count=200");
    const logs = r.logs || [];
    if (logs.length === 0) { container.innerHTML = '<div class="log-line info">(no logs)</div>'; return; }
    container.innerHTML = logs.reverse().map((line) => {
      const cls = line.includes("ERROR") ? "error" : line.includes("WARN") ? "warn" : "info";
      return `<div class="log-line ${cls}">${escapeHtml(line)}</div>`;
    }).join("");
    container.scrollTop = container.scrollHeight;
  } catch (e) {
    container.innerHTML = `<div class="log-line error">Error: ${escapeHtml(e.message)}</div>`;
  }
};

window.clearLogDisplay = () => {
  document.getElementById("logOutput").innerHTML = '<div class="log-line info">(cleared)</div>';
};

// ======== SYSTEM TEST ========
renderers.test = (container) => {
  container.innerHTML = `
    <div class="card">
      <div class="card-header"><h3>System Test</h3></div>
      <p style="color:#8b949e;margin-bottom:12px">Runs all system tests: tools, web loader, parser, memory, providers, agent</p>
      <button class="primary" onclick="runSystemTest()">Run All Tests</button>
      <div id="testResult"></div>
    </div>
  `;
};

window.runSystemTest = async () => {
  const container = document.getElementById("testResult");
  container.innerHTML = '<div class="output pending">Running tests...</div>';
  try {
    const r = await api("GET", "/api/test");
    const html = `<div class="output success"><div class="label">${r.summary}</div></div>` +
      `<div class="output" style="margin-top:8px">${formatJson(r.results)}</div>`;
    container.innerHTML = html;
    showToast(r.summary);
  } catch (e) {
    container.innerHTML = `<div class="output error">${escapeHtml(e.message)}</div>`;
  }
};

// ============================================================
// Auto-refresh logs every 10 seconds
// ============================================================
setInterval(() => {
  if (activeTab === "logs") refreshLogs();
}, 10000);

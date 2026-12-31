#!/usr/bin/env node
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, openSync, closeSync, rmSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(SCRIPT_DIR, "../../../..");
const VERIFY_BASE_DIR = path.join(REPO_ROOT, ".verify-runs");

const ERROR_HOOK_SCRIPT = `(() => {
  if (window.__h5VerifyHooked) return;
  window.__h5VerifyHooked = true;
  window.__h5VerifyErrors = [];
  window.__h5VerifyLongTasks = [];
  try {
    if (typeof PerformanceObserver === "function") {
      const po = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          window.__h5VerifyLongTasks.push({
            startTime: Math.round(entry.startTime),
            duration: Math.round(entry.duration * 10) / 10,
          });
        }
      });
      po.observe({ type: "longtask", buffered: true });
    }
  } catch {
    // longtask observer is optional
  }
  window.addEventListener("error", (event) => {
    window.__h5VerifyErrors.push({
      kind: "error",
      message: String(event.message || (event.error && event.error.message) || "unknown error"),
    });
  });
  window.addEventListener("unhandledrejection", (event) => {
    window.__h5VerifyErrors.push({
      kind: "unhandledrejection",
      message: String(event.reason && event.reason.message ? event.reason.message : event.reason),
    });
  });
  const origError = console.error.bind(console);
  console.error = (...args) => {
    window.__h5VerifyErrors.push({
      kind: "console.error",
      message: args.map((item) => (typeof item === "string" ? item : JSON.stringify(item))).join(" "),
    });
    origError(...args);
  };
})();`;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getRunDir(runId) {
  if (!/^[a-zA-Z0-9._-]{1,64}$/.test(runId)) {
    throw new Error(`Invalid --run-id "${runId}": use [a-zA-Z0-9._-] only`);
  }
  return path.join(VERIFY_BASE_DIR, runId);
}

function getStatePath(runId) {
  return path.join(getRunDir(runId), "state.json");
}

async function readRunState(runId) {
  const statePath = getStatePath(runId);
  if (!existsSync(statePath)) {
    throw new Error(
      `No active run state found at ${statePath}. Run "launch --run-id ${runId}" first.`,
    );
  }
  return JSON.parse(await readFile(statePath, "utf8"));
}

function findFreePort(preferredPort) {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.on("error", (err) => {
      if (preferredPort !== 0) {
        findFreePort(0).then(resolve, reject);
        return;
      }
      reject(err);
    });
    server.listen(preferredPort, "127.0.0.1", () => {
      const address = server.address();
      const port = typeof address === "object" && address ? address.port : preferredPort;
      server.close(() => resolve(port));
    });
  });
}

function findBrowserExecutable() {
  const envPath = process.env.CHROME_PATH?.trim();
  if (envPath && existsSync(envPath)) {
    return envPath;
  }
  const candidates =
    process.platform === "win32"
      ? [
          "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
          "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
          "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
          "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
        ]
      : process.platform === "darwin"
        ? [
            "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
            "/Applications/Chromium.app/Contents/MacOS/Chromium",
          ]
        : [
            "/usr/bin/google-chrome",
            "/usr/bin/google-chrome-stable",
            "/usr/bin/chromium",
            "/usr/bin/chromium-browser",
          ];

  for (const candidate of candidates) {
    if (existsSync(candidate)) {
      return candidate;
    }
  }
  throw new Error(
    "No Chrome/Chromium/Edge binary found. Set CHROME_PATH to a Chromium-based executable.",
  );
}

function isPidAlive(pid) {
  if (typeof pid !== "number" || !Number.isInteger(pid) || pid <= 0) {
    return false;
  }
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

function killPidTree(pid) {
  if (typeof pid !== "number" || !Number.isInteger(pid) || pid <= 0) {
    return;
  }
  if (!isPidAlive(pid)) {
    return;
  }
  if (process.platform === "win32") {
    spawnSync("taskkill", ["/PID", String(pid), "/T", "/F"], {
      stdio: "ignore",
      windowsHide: true,
    });
    return;
  }
  try {
    process.kill(-pid, "SIGTERM");
  } catch {
    try {
      process.kill(pid, "SIGTERM");
    } catch {
      // Ignore already exited processes.
    }
  }
}

function spawnDetached(command, args, options) {
  const outFd = openSync(options.logFile, "a");
  const child = spawn(command, args, {
    cwd: options.cwd,
    env: options.env,
    detached: true,
    stdio: ["ignore", outFd, outFd],
    windowsHide: true,
  });
  child.unref();
  closeSync(outFd);
  if (!child.pid) {
    throw new Error(`Failed to spawn ${command}`);
  }
  return child.pid;
}

async function waitForHttp(url, predicate, timeoutMs = 20_000) {
  const deadline = Date.now() + timeoutMs;
  let lastError = "timeout";
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url);
      const text = await response.text();
      if (predicate(response.status, text)) {
        return { status: response.status, text };
      }
      lastError = `status=${response.status}`;
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
    }
    await sleep(250);
  }
  throw new Error(`Timed out waiting for ${url} (${lastError})`);
}

async function connectCdp(wsUrl) {
  const ws = new WebSocket(wsUrl);
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("CDP WebSocket connect timeout")), 10_000);
    ws.addEventListener("open", () => {
      clearTimeout(timer);
      resolve();
    });
    ws.addEventListener("error", (event) => {
      clearTimeout(timer);
      reject(new Error(`CDP WebSocket error: ${String(event.message || "connection failed")}`));
    });
  });

  let nextId = 1;
  const pending = new Map();
  const listeners = new Map();

  ws.addEventListener("message", (event) => {
    const msg = JSON.parse(String(event.data));
    if (typeof msg.id === "number") {
      const entry = pending.get(msg.id);
      if (entry) {
        pending.delete(msg.id);
        if (msg.error) {
          entry.reject(new Error(msg.error.message || JSON.stringify(msg.error)));
        } else {
          entry.resolve(msg.result);
        }
      }
    } else if (typeof msg.method === "string") {
      const set = listeners.get(msg.method);
      if (set) {
        for (const fn of set) {
          fn(msg.params);
        }
      }
    }
  });

  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const id = nextId++;
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error(`CDP command timed out: ${method}`));
      }, 15_000);
      pending.set(id, {
        resolve: (value) => {
          clearTimeout(timer);
          resolve(value);
        },
        reject: (err) => {
          clearTimeout(timer);
          reject(err);
        },
      });
      ws.send(JSON.stringify({ id, method, params }));
    });

  const on = (method, fn) => {
    let set = listeners.get(method);
    if (!set) {
      set = new Set();
      listeners.set(method, set);
    }
    set.add(fn);
    return () => set.delete(fn);
  };

  const evaluate = async (expression) => {
    const res = await send("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (res.exceptionDetails) {
      throw new Error(
        res.exceptionDetails.exception?.description ||
          res.exceptionDetails.text ||
          "Browser evaluation failed",
      );
    }
    return res.result?.value;
  };

  const close = () => {
    try {
      ws.close();
    } catch {
      // Ignore close errors.
    }
  };

  return { send, on, evaluate, close };
}

function resolveArtifactPath(state, rawOut) {
  if (path.isAbsolute(rawOut)) {
    return rawOut;
  }
  return path.join(state.evidenceDir, rawOut);
}

async function handleLaunch(argv) {
  const parsed = parseArgs({
    args: argv,
    strict: true,
    options: {
      "run-id": { type: "string" },
      "api-port": { type: "string" },
      "web-port": { type: "string" },
      "cdp-port": { type: "string" },
      driver: { type: "string" },
      "admin-key": { type: "string" },
      "auth-mode": { type: "string" },
      "token-secret": { type: "string" },
    },
  });

  const runId = parsed.values["run-id"] || `run-${Date.now()}`;
  const runDir = getRunDir(runId);
  const statePath = getStatePath(runId);
  if (existsSync(statePath)) {
    throw new Error(
      `Run "${runId}" already has an active state file. Run "cleanup --run-id ${runId}" or pick another --run-id.`,
    );
  }

  const distIndex = path.join(REPO_ROOT, "apps", "h5-player", "dist", "index.html");
  if (!existsSync(distIndex)) {
    throw new Error(
      `Built production bundle missing at ${distIndex}. Run "pnpm --filter @h5-games/h5-player build" before launching verification.`,
    );
  }

  const driver = parsed.values.driver || "postgres-redis";
  if (driver !== "postgres-redis" && driver !== "memory") {
    throw new Error(`Invalid --driver "${driver}": expected postgres-redis or memory`);
  }

  const apiPort = await findFreePort(
    parsed.values["api-port"] ? Number(parsed.values["api-port"]) : 0,
  );
  const webPort = await findFreePort(
    parsed.values["web-port"] ? Number(parsed.values["web-port"]) : 0,
  );
  const cdpPort = await findFreePort(
    parsed.values["cdp-port"] ? Number(parsed.values["cdp-port"]) : 0,
  );
  const adminApiKey =
    parsed.values["admin-key"] ||
    process.env.ADMIN_API_KEY ||
    "h5g-verify-admin-key-2026";
  const authMode = parsed.values["auth-mode"] || "signed";
  if (authMode !== "signed" && authMode !== "compat") {
    throw new Error(`Invalid --auth-mode "${authMode}": expected signed or compat`);
  }
  const participantTokenSecret =
    parsed.values["token-secret"] ||
    process.env.PARTICIPANT_TOKEN_SECRET ||
    "h5g-verify-participant-secret-2026";

  const logsDir = path.join(runDir, "logs");
  const evidenceDir = path.join(runDir, "evidence");
  const chromeProfileDir = path.join(runDir, "chrome-profile");
  mkdirSync(logsDir, { recursive: true });
  mkdirSync(evidenceDir, { recursive: true });
  mkdirSync(chromeProfileDir, { recursive: true });

  const apiRequire = createRequire(
    path.join(REPO_ROOT, "apps", "api", "package.json"),
  );
  const tsxCli = path.join(
    path.dirname(apiRequire.resolve("tsx/package.json")),
    "dist",
    "cli.mjs",
  );

  const webRequire = createRequire(
    path.join(REPO_ROOT, "apps", "h5-player", "package.json"),
  );
  const viteCli = path.join(
    path.dirname(webRequire.resolve("vite/package.json")),
    "bin",
    "vite.js",
  );

  const chromeBin = findBrowserExecutable();

  let apiPid = 0;
  let webPid = 0;
  let chromePid = 0;

  try {
    apiPid = spawnDetached(process.execPath, [tsxCli, "src/index.ts"], {
      cwd: path.join(REPO_ROOT, "apps", "api"),
      env: {
        ...process.env,
        PORT: String(apiPort),
        HOST: "127.0.0.1",
        STORE_DRIVER: driver,
        ADMIN_API_KEY: adminApiKey,
        PARTICIPANT_AUTH_MODE: authMode,
        PARTICIPANT_TOKEN_SECRET: participantTokenSecret,
        DATABASE_URL:
          process.env.DATABASE_URL ||
          "postgresql://h5games:h5games_dev@127.0.0.1:5432/h5games",
        REDIS_URL: process.env.REDIS_URL || "redis://127.0.0.1:6379",
      },
      logFile: path.join(logsDir, "api.log"),
    });

    await waitForHttp(
      `http://127.0.0.1:${apiPort}/health`,
      (status, text) => status === 200 && text.includes('"@h5-games/api"'),
      35_000,
    );
    await waitForHttp(
      `http://127.0.0.1:${apiPort}/api/activities`,
      (status, text) => {
        if (status !== 200) return false;
        const body = JSON.parse(text);
        return Array.isArray(body.activities) && body.activities.length > 0;
      },
      15_000,
    );

    webPid = spawnDetached(
      process.execPath,
      [
        viteCli,
        "preview",
        "--host",
        "127.0.0.1",
        "--port",
        String(webPort),
        "--strictPort",
      ],
      {
        cwd: path.join(REPO_ROOT, "apps", "h5-player"),
        env: {
          ...process.env,
          VITE_API_TARGET: `http://127.0.0.1:${apiPort}`,
        },
        logFile: path.join(logsDir, "web.log"),
      },
    );

    await waitForHttp(
      `http://127.0.0.1:${webPort}/`,
      (status) => status === 200,
      15_000,
    );
    await waitForHttp(
      `http://127.0.0.1:${webPort}/workbench.html`,
      (status) => status === 200,
      15_000,
    );
    await waitForHttp(
      `http://127.0.0.1:${webPort}/api/activities`,
      (status) => status === 200,
      15_000,
    );

    chromePid = spawnDetached(
      chromeBin,
      [
        "--headless=new",
        ...(process.env.CI === "true" ? ["--no-sandbox"] : []),
        "--remote-debugging-address=127.0.0.1",
        `--remote-debugging-port=${cdpPort}`,
        `--remote-allow-origins=http://127.0.0.1:${cdpPort}`,
        `--user-data-dir=${chromeProfileDir}`,
        "--no-first-run",
        "--no-default-browser-check",
        "--disable-crash-reporter",
        "--disable-gpu",
        "--disable-background-networking",
        "--window-size=390,844",
        "about:blank",
      ],
      {
        cwd: runDir,
        env: process.env,
        logFile: path.join(logsDir, "chrome.log"),
      },
    );

    const targetsResp = await waitForHttp(
      `http://127.0.0.1:${cdpPort}/json/list`,
      (status, text) => {
        if (status !== 200) return false;
        const list = JSON.parse(text);
        return Array.isArray(list) && list.some((t) => t.type === "page" && t.webSocketDebuggerUrl);
      },
      20_000,
    );
    const targets = JSON.parse(targetsResp.text);
    const pageTarget = targets.find((t) => t.type === "page" && t.webSocketDebuggerUrl);
    if (!pageTarget) {
      throw new Error("Chrome started without an inspectable page target");
    }

    const state = {
      runId,
      apiPort,
      webPort,
      cdpPort,
      apiUrl: `http://127.0.0.1:${apiPort}`,
      webUrl: `http://127.0.0.1:${webPort}`,
      wsUrl: pageTarget.webSocketDebuggerUrl,
      driver,
      authMode,
      adminApiKey,
      apiPid,
      webPid,
      chromePid,
      evidenceDir,
      startedAt: new Date().toISOString(),
    };
    await writeFile(statePath, `${JSON.stringify(state, null, 2)}\n`, "utf8");
    process.stdout.write(
      `${JSON.stringify(
        {
          ok: true,
          runId,
          driver,
          authMode,
          apiUrl: state.apiUrl,
          webUrl: state.webUrl,
          evidenceDir: state.evidenceDir,
          pids: { apiPid, webPid, chromePid },
        },
        null,
        2,
      )}\n`,
    );
  } catch (err) {
    for (const logName of ["api.log", "web.log", "chrome.log"]) {
      const logPath = path.join(logsDir, logName);
      if (existsSync(logPath)) {
        const content = (await readFile(logPath, "utf8")).trim();
        if (content.length > 0) {
          process.stderr.write(
            `--- ${logName} ---\n${content.slice(-2000)}\n`,
          );
        }
      }
    }
    killPidTree(chromePid);
    killPidTree(webPid);
    killPidTree(apiPid);
    throw err;
  }
}

async function handleDoctor(argv) {
  const parsed = parseArgs({
    args: argv,
    strict: true,
    options: { "run-id": { type: "string" } },
  });
  const runId = parsed.values["run-id"];
  if (!runId) {
    throw new Error("Missing required --run-id");
  }

  const state = await readRunState(runId);
  const checks = [];

  checks.push({
    name: "pids_alive",
    ok:
      isPidAlive(state.apiPid) &&
      isPidAlive(state.webPid) &&
      isPidAlive(state.chromePid),
    detail: {
      apiPid: isPidAlive(state.apiPid),
      webPid: isPidAlive(state.webPid),
      chromePid: isPidAlive(state.chromePid),
    },
  });

  const healthRes = await fetch(`${state.apiUrl}/health`);
  const healthJson = await healthRes.json();
  checks.push({
    name: "api_health",
    ok:
      healthRes.status === 200 &&
      healthJson.ok === true &&
      healthJson.service === "@h5-games/api" &&
      healthJson.driver === state.driver &&
      healthJson.authMode === (state.authMode ?? "compat"),
    detail: healthJson,
  });

  const actRes = await fetch(`${state.webUrl}/api/activities`);
  const actJson = await actRes.json();
  checks.push({
    name: "web_proxy_activities",
    ok:
      actRes.status === 200 &&
      Array.isArray(actJson.activities) &&
      actJson.activities.length >= 5,
    detail: { count: actJson.activities?.length ?? 0 },
  });

  const indexHtml = await (await fetch(`${state.webUrl}/`)).text();
  checks.push({
    name: "c_end_html_isolated",
    ok: !indexHtml.includes("workbench-") && indexHtml.includes("player-"),
    detail: { hasPlayer: indexHtml.includes("player-"), hasWorkbench: indexHtml.includes("workbench-") },
  });

  const unauthRedeem = await fetch(`${state.apiUrl}/api/admin/redeem/verify`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ code: "CF-0000-0000", operatorId: "doctor" }),
  });
  checks.push({
    name: "admin_auth_fail_closed",
    ok: unauthRedeem.status === 401,
    detail: { status: unauthRedeem.status },
  });

  const guestAuthRes = await fetch(`${state.webUrl}/api/auth/guest`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ hostEnv: "browser" }),
  });
  const guestAuthJson = await guestAuthRes.json();
  checks.push({
    name: "guest_signed_token_issue",
    ok:
      guestAuthRes.status === 200 &&
      typeof guestAuthJson.token === "string" &&
      guestAuthJson.token.startsWith("h5p."),
    detail: {
      status: guestAuthRes.status,
      hasSignedPrefix:
        typeof guestAuthJson.token === "string" &&
        guestAuthJson.token.startsWith("h5p."),
    },
  });

  if (state.authMode === "signed") {
    const spoofedSession = await fetch(
      `${state.apiUrl}/api/activities/act-spring-wheel/sessions`,
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-participant-id": "spoofed_doctor_user",
        },
        body: JSON.stringify({}),
      },
    );
    checks.push({
      name: "signed_auth_rejects_spoofed_header",
      ok: spoofedSession.status === 401,
      detail: { status: spoofedSession.status },
    });
  }

  const cdpTargets = await (await fetch(`http://127.0.0.1:${state.cdpPort}/json/list`)).json();
  checks.push({
    name: "cdp_reachable",
    ok: Array.isArray(cdpTargets) && cdpTargets.some((t) => t.webSocketDebuggerUrl === state.wsUrl),
    detail: { targets: Array.isArray(cdpTargets) ? cdpTargets.length : 0 },
  });

  const ok = checks.every((item) => item.ok);
  process.stdout.write(`${JSON.stringify({ ok, runId, checks }, null, 2)}\n`);
  if (!ok) {
    process.exitCode = 1;
  }
}

function getViewportMetrics(viewport) {
  return viewport === "desktop"
    ? { width: 1280, height: 860, deviceScaleFactor: 1, mobile: false }
    : { width: 390, height: 844, deviceScaleFactor: 2, mobile: true };
}

async function handleBrowser(argv) {
  const action = argv[0];
  const rest = argv.slice(1);
  if (!action) {
    throw new Error(
      "Missing browser action. Expected: goto, wait, click, fill, read, snapshot, screenshot, errors, clear-storage",
    );
  }

  const parsed = parseArgs({
    args: rest,
    strict: true,
    options: {
      "run-id": { type: "string" },
      url: { type: "string" },
      viewport: { type: "string" },
      selector: { type: "string" },
      value: { type: "string" },
      attr: { type: "string" },
      out: { type: "string" },
      "timeout-ms": { type: "string" },
      "duration-ms": { type: "string" },
    },
  });

  const runId = parsed.values["run-id"];
  if (!runId) {
    throw new Error("Missing required --run-id");
  }
  const state = await readRunState(runId);
  const cdp = await connectCdp(state.wsUrl);

  try {
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");

    const effectiveViewport =
      parsed.values.viewport || state.viewport || "mobile";
    await cdp.send(
      "Emulation.setDeviceMetricsOverride",
      getViewportMetrics(effectiveViewport),
    );

    if (action === "goto") {
      const rawUrl = parsed.values.url || "/";
      const targetUrl = rawUrl.startsWith("http")
        ? rawUrl
        : `${state.webUrl}${rawUrl.startsWith("/") ? rawUrl : `/${rawUrl}`}`;

      state.viewport = effectiveViewport;
      await writeFile(getStatePath(runId), `${JSON.stringify(state, null, 2)}\n`, "utf8");

      await cdp.send("Page.addScriptToEvaluateOnNewDocument", {
        source: ERROR_HOOK_SCRIPT,
      });

      const loaded = new Promise((resolve) => {
        const off = cdp.on("Page.loadEventFired", () => {
          off();
          resolve();
        });
      });

      await cdp.send("Page.navigate", { url: targetUrl });
      await Promise.race([loaded, sleep(10_000)]);
      await cdp.evaluate(ERROR_HOOK_SCRIPT);
      const currentUrl = await cdp.evaluate("window.location.href");
      process.stdout.write(`${JSON.stringify({ ok: true, action, url: currentUrl, viewport: effectiveViewport })}\n`);
      return;
    }

    if (action === "clear-storage") {
      await cdp.evaluate(`(() => { localStorage.clear(); sessionStorage.clear(); return true; })()`);
      process.stdout.write(`${JSON.stringify({ ok: true, action })}\n`);
      return;
    }

    if (action === "wait") {
      const selector = parsed.values.selector;
      if (!selector) {
        throw new Error("Missing required --selector");
      }
      const timeoutMs = Number(parsed.values["timeout-ms"] || "12000");
      const deadline = Date.now() + timeoutMs;
      while (Date.now() < deadline) {
        const found = await cdp.evaluate(
          `(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return false; const style = window.getComputedStyle(el); return style.display !== "none" && style.visibility !== "hidden"; })()`,
        );
        if (found) {
          process.stdout.write(`${JSON.stringify({ ok: true, action, selector })}\n`);
          return;
        }
        await sleep(150);
      }
      throw new Error(`Timed out waiting for selector: ${selector}`);
    }

    if (action === "click") {
      const selector = parsed.values.selector;
      if (!selector) {
        throw new Error("Missing required --selector");
      }
      const result = await cdp.evaluate(`(() => {
        const el = document.querySelector(${JSON.stringify(selector)});
        if (!el) return { ok: false, reason: "not_found" };
        if ("disabled" in el && el.disabled) return { ok: false, reason: "disabled" };
        el.scrollIntoView({ block: "center", inline: "center" });
        el.click();
        return { ok: true, tag: el.tagName.toLowerCase(), text: (el.innerText || "").trim().slice(0, 80) };
      })()`);
      if (!result?.ok) {
        throw new Error(`Click failed on ${selector}: ${result?.reason || "unknown"}`);
      }
      process.stdout.write(`${JSON.stringify({ ...result, action, selector })}\n`);
      return;
    }

    if (action === "fill") {
      const selector = parsed.values.selector;
      const value = parsed.values.value ?? "";
      if (!selector) {
        throw new Error("Missing required --selector");
      }
      const result = await cdp.evaluate(`(() => {
        const el = document.querySelector(${JSON.stringify(selector)});
        if (!el) return { ok: false, reason: "not_found" };
        el.focus();
        const proto = el instanceof HTMLTextAreaElement
          ? HTMLTextAreaElement.prototype
          : HTMLInputElement.prototype;
        const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
        if (setter) {
          setter.call(el, ${JSON.stringify(value)});
        } else {
          el.value = ${JSON.stringify(value)};
        }
        el.dispatchEvent(new Event("input", { bubbles: true }));
        el.dispatchEvent(new Event("change", { bubbles: true }));
        return { ok: true, length: el.value.length };
      })()`);
      if (!result?.ok) {
        throw new Error(`Fill failed on ${selector}: ${result?.reason || "unknown"}`);
      }
      process.stdout.write(`${JSON.stringify({ ...result, action, selector })}\n`);
      return;
    }

    if (action === "read") {
      const selector = parsed.values.selector;
      const attr = parsed.values.attr;
      if (!selector) {
        throw new Error("Missing required --selector");
      }
      const value = await cdp.evaluate(`(() => {
        const el = document.querySelector(${JSON.stringify(selector)});
        if (!el) return null;
        const attrName = ${JSON.stringify(attr ?? null)};
        if (attrName) return el.getAttribute(attrName);
        return (el.innerText || el.textContent || "").trim();
      })()`);
      if (value === null) {
        throw new Error(`Read failed: selector not found (${selector})`);
      }
      process.stdout.write(`${JSON.stringify({ ok: true, action, selector, attr: attr ?? null, value })}\n`);
      return;
    }

    if (action === "snapshot") {
      const outPath = resolveArtifactPath(state, parsed.values.out || "snapshot.json");
      await mkdir(path.dirname(outPath), { recursive: true });
      const snapshot = await cdp.evaluate(`(() => {
        const shell = document.querySelector("[data-testid='activity-shell']");
        const anchors = [...document.querySelectorAll("[data-testid]")].map((el) => ({
          testId: el.getAttribute("data-testid"),
          tag: el.tagName.toLowerCase(),
          role: el.getAttribute("role"),
          shellState: el.getAttribute("data-shell-state"),
          outcome: el.getAttribute("data-outcome"),
          prizeStatus: el.getAttribute("data-prize-status"),
          verifyStatus: el.getAttribute("data-verify-status"),
          errorCode: el.getAttribute("data-error-code"),
          text: (el.innerText || "").trim().replace(/\\s+/g, " ").slice(0, 120),
        }));
        return {
          capturedAt: new Date().toISOString(),
          url: window.location.href,
          title: document.title,
          shellState: shell ? shell.getAttribute("data-shell-state") : null,
          activityId: shell ? shell.getAttribute("data-activity-id") : null,
          engineId: shell ? shell.getAttribute("data-engine-id") : null,
          anchors,
          errors: window.__h5VerifyErrors || [],
        };
      })()`);
      await writeFile(outPath, `${JSON.stringify(snapshot, null, 2)}\n`, "utf8");
      process.stdout.write(`${JSON.stringify({ ok: true, action, out: outPath, anchorCount: snapshot.anchors.length })}\n`);
      return;
    }

    if (action === "screenshot") {
      const outPath = resolveArtifactPath(state, parsed.values.out || "screenshot.png");
      await mkdir(path.dirname(outPath), { recursive: true });
      const { data } = await cdp.send("Page.captureScreenshot", {
        format: "png",
      });
      await writeFile(outPath, Buffer.from(data, "base64"));
      process.stdout.write(`${JSON.stringify({ ok: true, action, out: outPath })}\n`);
      return;
    }

    if (action === "errors") {
      const errors = (await cdp.evaluate("window.__h5VerifyErrors || []")) || [];
      process.stdout.write(`${JSON.stringify({ ok: errors.length === 0, count: errors.length, errors }, null, 2)}\n`);
      if (errors.length > 0) {
        process.exitCode = 1;
      }
      return;
    }

    if (action === "perf") {
      const durationMs = Math.max(
        200,
        Math.min(10000, Number.parseInt(parsed.values["duration-ms"] || "1500", 10) || 1500),
      );
      const metrics = await cdp.evaluate(`(async () => {
        const durationMs = ${durationMs};
        const longTasksBefore = (window.__h5VerifyLongTasks || []).length;
        const deltas = [];
        let last = performance.now();
        const start = last;
        await new Promise((resolve) => {
          function tick(now) {
            const dt = now - last;
            if (deltas.length > 0 || dt > 0) {
              deltas.push(dt);
            }
            last = now;
            if (now - start >= durationMs) {
              resolve();
              return;
            }
            requestAnimationFrame(tick);
          }
          requestAnimationFrame(tick);
        });
        const sorted = [...deltas].sort((a, b) => a - b);
        const frameCount = deltas.length;
        const totalMs = deltas.reduce((acc, v) => acc + v, 0);
        const avgFrameMs = frameCount > 0 ? totalMs / frameCount : 0;
        const p95FrameMs =
          frameCount > 0 ? sorted[Math.min(frameCount - 1, Math.floor(frameCount * 0.95))] : 0;
        const maxFrameMs = frameCount > 0 ? sorted[frameCount - 1] : 0;
        const jankFramesOver33ms = deltas.filter((v) => v > 33.4).length;
        const fps = totalMs > 0 ? (frameCount * 1000) / totalMs : 0;

        const allLongTasks = window.__h5VerifyLongTasks || [];
        const windowLongTasks = allLongTasks.slice(longTasksBefore);
        const maxLongTaskMs = windowLongTasks.reduce((m, t) => Math.max(m, t.duration || 0), 0);

        const imgEntries = performance
          .getEntriesByType("resource")
          .filter((e) => e.initiatorType === "img" || /\\.(jpg|jpeg|png|webp)(\\?|$)/i.test(e.name));
        const imageTransferBytes = imgEntries.reduce(
          (acc, e) => acc + (e.transferSize || e.encodedBodySize || 0),
          0,
        );

        return {
          capturedAt: new Date().toISOString(),
          url: window.location.href,
          durationMs: Math.round(totalMs),
          frameCount,
          fps: Math.round(fps * 10) / 10,
          avgFrameMs: Math.round(avgFrameMs * 10) / 10,
          p95FrameMs: Math.round(p95FrameMs * 10) / 10,
          maxFrameMs: Math.round(maxFrameMs * 10) / 10,
          jankFramesOver33ms,
          longTaskCount: windowLongTasks.length,
          totalLongTaskCount: allLongTasks.length,
          maxLongTaskMs: Math.round(maxLongTaskMs * 10) / 10,
          imageResourceCount: imgEntries.length,
          imageTransferKB: Math.round((imageTransferBytes / 1024) * 10) / 10,
        };
      })()`);
      if (parsed.values.out) {
        const outPath = resolveArtifactPath(state, parsed.values.out);
        await mkdir(path.dirname(outPath), { recursive: true });
        await writeFile(outPath, `${JSON.stringify(metrics, null, 2)}\n`, "utf8");
      }
      process.stdout.write(`${JSON.stringify({ ok: true, action, ...metrics }, null, 2)}\n`);
      return;
    }

    throw new Error(`Unknown browser action "${action}"`);
  } finally {
    cdp.close();
  }
}

async function handleCleanup(argv) {
  const parsed = parseArgs({
    args: argv,
    strict: true,
    options: { "run-id": { type: "string" } },
  });
  const runId = parsed.values["run-id"];
  if (!runId) {
    throw new Error("Missing required --run-id");
  }

  const runDir = getRunDir(runId);
  const statePath = getStatePath(runId);
  const evidenceDir = path.join(runDir, "evidence");

  if (existsSync(statePath)) {
    const state = JSON.parse(await readFile(statePath, "utf8"));
    killPidTree(state.chromePid);
    killPidTree(state.webPid);
    killPidTree(state.apiPid);
    await sleep(300);
    rmSync(statePath, { force: true });
  }

  rmSync(path.join(runDir, "chrome-profile"), {
    recursive: true,
    force: true,
    maxRetries: 10,
    retryDelay: 250,
  });
  rmSync(path.join(runDir, "logs"), {
    recursive: true,
    force: true,
    maxRetries: 5,
    retryDelay: 150,
  });

  process.stdout.write(
    `${JSON.stringify(
      {
        ok: true,
        runId,
        evidencePreserved: existsSync(evidenceDir),
        evidenceDir,
      },
      null,
      2,
    )}\n`,
  );
}

async function main() {
  const [command, ...rest] = process.argv.slice(2);
  if (!command || command === "--help" || command === "-h") {
    process.stdout.write(
      [
        "control-h5-games.mjs: isolated launch, doctor, CDP browser driver, and cleanup for @h5-games",
        "",
        "Commands:",
        "  launch  --run-id <id> [--driver postgres-redis|memory] [--auth-mode signed|compat] [--api-port <p>] [--web-port <p>] [--cdp-port <p>] [--admin-key <k>]",
        "  doctor  --run-id <id>",
        "  browser <goto|wait|click|fill|read|snapshot|screenshot|errors|perf|clear-storage> --run-id <id> [options]",
        "  cleanup --run-id <id>",
      ].join("\n") + "\n",
    );
    return;
  }

  if (command === "launch") {
    await handleLaunch(rest);
  } else if (command === "doctor") {
    await handleDoctor(rest);
  } else if (command === "browser") {
    await handleBrowser(rest);
  } else if (command === "cleanup") {
    await handleCleanup(rest);
  } else {
    throw new Error(`Unknown command "${command}"`);
  }
}

main().catch((err) => {
  process.stderr.write(`Error: ${err instanceof Error ? err.message : String(err)}\n`);
  process.exitCode = 1;
});

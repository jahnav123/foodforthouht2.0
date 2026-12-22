// Swiggy BreakBox — Localhost OAuth 2.1 + PKCE Bridge for Swiggy Food MCP
// Runs zero-dependency on Node 18+ (uses built-in http, crypto, fetch).
// Tokens are kept strictly IN MEMORY ONLY (never written to disk or logged).

import http from "node:http";
import crypto from "node:crypto";
import { URL } from "node:url";

const PORT = Number(process.env.PORT || 8787);
const HOST = process.env.HOST || "127.0.0.1";
const REDIRECT_URI = process.env.REDIRECT_URI || `http://${HOST}:${PORT}/callback`;

const MCP_URL = process.env.SWIGGY_MCP_URL || "https://mcp.swiggy.com/food";
const AUTH_BASE = "https://mcp.swiggy.com/auth";
const REGISTER_URL = `${AUTH_BASE}/register`;
const AUTHORIZE_URL = `${AUTH_BASE}/authorize`;
const TOKEN_URL = `${AUTH_BASE}/token`;
const SCOPES = "mcp:tools mcp:resources mcp:prompts";

// In-memory state only (cleared on restart or /auth/logout)
const session = {
  clientId: process.env.SWIGGY_CLIENT_ID || null,
  clientSecret: process.env.SWIGGY_CLIENT_SECRET || null,
  pendingAuth: new Map(), // state -> { codeVerifier, createdAt }
  accessToken: null,
  refreshToken: null,
  expiresAt: 0,
  mcpSessionId: null,
  mcpInitialized: false,
  tools: [],
  lastError: null,
  recentCalls: []
};

function base64Url(buf) {
  return buf.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function generatePkce() {
  const verifier = base64Url(crypto.randomBytes(32));
  const challenge = base64Url(crypto.createHash("sha256").update(verifier).digest());
  return { verifier, challenge };
}

function isAllowedOrigin(origin) {
  if (!origin) return false;
  return (
    origin.startsWith("chrome-extension://") ||
    origin.startsWith("http://localhost") ||
    origin.startsWith("http://127.0.0.1")
  );
}

function setCors(req, res) {
  const origin = req.headers.origin;
  if (isAllowedOrigin(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
  }
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
}

function sendJson(req, res, statusCode, payload) {
  setCors(req, res);
  res.writeHead(statusCode, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(payload, null, 2));
}

function sendHtml(res, statusCode, title, bodyHtml) {
  res.writeHead(statusCode, { "Content-Type": "text/html; charset=utf-8" });
  res.end(`<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${title}</title>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #F7F5F2; color: #1C1E21; display: grid; place-items: center; min-height: 100vh; margin: 0; padding: 20px; }
  .box { background: #fff; border: 1px solid #E6E8EC; border-radius: 18px; padding: 28px; max-width: 480px; box-shadow: 0 12px 32px rgba(0,0,0,0.08); }
  .badge { display: inline-block; padding: 4px 10px; border-radius: 999px; font-size: 12px; font-weight: 700; background: #E9F8F2; color: #128056; margin-bottom: 10px; }
  .badge.err { background: #FEF3F2; color: #D92D20; }
  h1 { font-size: 20px; margin: 0 0 8px; }
  p { font-size: 13.5px; line-height: 1.5; color: #4B5563; margin: 0 0 12px; }
  pre { background: #F8F9FB; border: 1px solid #E6E8EC; border-radius: 10px; padding: 10px; font-size: 11.5px; overflow-x: auto; white-space: pre-wrap; word-break: break-word; }
  button { border: none; background: #FC8019; color: #fff; font-weight: 700; padding: 10px 16px; border-radius: 10px; cursor: pointer; font-size: 13px; }
</style>
</head>
<body><div class="box">${bodyHtml}</div></body>
</html>`);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on("data", (chunk) => {
      total += chunk.length;
      if (total > 2_000_000) {
        reject(new Error("Request body too large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      if (chunks.length === 0) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
      } catch (err) {
        reject(new Error("Invalid JSON body"));
      }
    });
    req.on("error", reject);
  });
}

function recordCall(name, ok, latencyMs, note) {
  session.recentCalls.unshift({
    time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
    name,
    ok,
    latencyMs,
    note
  });
  if (session.recentCalls.length > 25) session.recentCalls.pop();
}

async function ensureClientRegistered() {
  if (session.clientId) return session.clientId;
  const res = await fetch(REGISTER_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      client_name: "Swiggy BreakBox Local Prototype",
      redirect_uris: [REDIRECT_URI],
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
      scope: SCOPES
    })
  });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`Dynamic registration failed (${res.status}): ${text}`);
  }
  const data = JSON.parse(text);
  if (!data.client_id) {
    throw new Error(`Dynamic registration returned no client_id: ${text}`);
  }
  session.clientId = data.client_id;
  session.clientSecret = data.client_secret || null;
  return session.clientId;
}

async function refreshTokenIfNeeded() {
  if (!session.accessToken) throw new Error("Not authenticated with Swiggy MCP");
  if (session.expiresAt && Date.now() < session.expiresAt - 30_000) return session.accessToken;
  if (!session.refreshToken || !session.clientId) return session.accessToken;

  const body = new URLSearchParams({
    grant_type: "refresh_token",
    refresh_token: session.refreshToken,
    client_id: session.clientId
  });
  if (session.clientSecret) body.set("client_secret", session.clientSecret);

  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body
  });
  if (!res.ok) {
    session.accessToken = null;
    session.mcpInitialized = false;
    throw new Error(`Token refresh failed (${res.status}). Please reconnect.`);
  }
  const data = await res.json();
  session.accessToken = data.access_token;
  if (data.refresh_token) session.refreshToken = data.refresh_token;
  session.expiresAt = Date.now() + (Number(data.expires_in || 3600) * 1000);
  return session.accessToken;
}

function parseSseOrJson(contentType, rawText) {
  if (!rawText || !rawText.trim()) return null;
  if ((contentType || "").includes("text/event-stream") || rawText.trimStart().startsWith("event:") || rawText.trimStart().startsWith("data:")) {
    const messages = [];
    for (const line of rawText.split(/\r?\n/)) {
      if (!line.startsWith("data:")) continue;
      const chunk = line.slice(5).trim();
      if (!chunk || chunk === "[DONE]") continue;
      try {
        messages.push(JSON.parse(chunk));
      } catch {
        // ignore partial/non-JSON SSE keepalives
      }
    }
    return messages.length > 0 ? messages[messages.length - 1] : null;
  }
  return JSON.parse(rawText);
}

async function mcpRpc(method, params = {}, isNotification = false) {
  const token = await refreshTokenIfNeeded();
  const id = isNotification ? undefined : crypto.randomUUID();
  const headers = {
    "Content-Type": "application/json",
    "Accept": "application/json, text/event-stream",
    "Authorization": `Bearer ${token}`
  };
  if (session.mcpSessionId) {
    headers["mcp-session-id"] = session.mcpSessionId;
  }

  const payload = isNotification
    ? { jsonrpc: "2.0", method, params }
    : { jsonrpc: "2.0", id, method, params };

  const res = await fetch(MCP_URL, {
    method: "POST",
    headers,
    body: JSON.stringify(payload)
  });

  const newSessionId = res.headers.get("mcp-session-id");
  if (newSessionId) session.mcpSessionId = newSessionId;

  const rawText = await res.text();
  if (!res.ok) {
    throw new Error(`MCP ${method} failed (${res.status}): ${rawText.slice(0, 500)}`);
  }
  if (isNotification) return null;

  const parsed = parseSseOrJson(res.headers.get("content-type"), rawText);
  if (parsed?.error) {
    throw new Error(`MCP ${method} error: ${parsed.error.message || JSON.stringify(parsed.error)}`);
  }
  return parsed?.result ?? parsed;
}

async function ensureMcpInitialized() {
  if (session.mcpInitialized && session.tools.length > 0) return;
  await mcpRpc("initialize", {
    protocolVersion: "2025-03-26",
    capabilities: {},
    clientInfo: { name: "swiggy-breakbox-bridge", version: "1.0.0" }
  });
  try {
    await mcpRpc("notifications/initialized", {}, true);
  } catch {
    // Some HTTP MCP servers do not require notification ack
  }
  session.mcpInitialized = true;
  const listRes = await mcpRpc("tools/list", {});
  session.tools = Array.isArray(listRes?.tools) ? listRes.tools : [];
}

function clearAuth() {
  session.accessToken = null;
  session.refreshToken = null;
  session.expiresAt = 0;
  session.mcpSessionId = null;
  session.mcpInitialized = false;
  session.tools = [];
  session.lastError = null;
  session.pendingAuth.clear();
}

const server = http.createServer(async (req, res) => {
  try {
    const reqUrl = new URL(req.url || "/", `http://${HOST}:${PORT}`);
    const pathname = reqUrl.pathname;

    if (req.method === "OPTIONS") {
      setCors(req, res);
      res.writeHead(204);
      res.end();
      return;
    }

    if (pathname === "/health" && req.method === "GET") {
      return sendJson(req, res, 200, { ok: true, mcpUrl: MCP_URL, redirectUri: REDIRECT_URI });
    }

    if (pathname === "/api/status" && req.method === "GET") {
      return sendJson(req, res, 200, {
        connected: Boolean(session.accessToken),
        mcpInitialized: session.mcpInitialized,
        mcpUrl: MCP_URL,
        redirectUri: REDIRECT_URI,
        toolsCount: session.tools.length,
        toolNames: session.tools.map((t) => t.name),
        lastError: session.lastError,
        recentCalls: session.recentCalls.slice(0, 10)
      });
    }

    if (pathname === "/auth/start" && req.method === "GET") {
      session.lastError = null;
      const clientId = await ensureClientRegistered();
      const { verifier, challenge } = generatePkce();
      const state = base64Url(crypto.randomBytes(16));
      session.pendingAuth.set(state, { codeVerifier: verifier, createdAt: Date.now() });

      // Prune stale states older than 15 minutes
      for (const [k, v] of session.pendingAuth.entries()) {
        if (Date.now() - v.createdAt > 15 * 60_000) session.pendingAuth.delete(k);
      }

      const authUrl = new URL(AUTHORIZE_URL);
      authUrl.searchParams.set("response_type", "code");
      authUrl.searchParams.set("client_id", clientId);
      authUrl.searchParams.set("redirect_uri", REDIRECT_URI);
      authUrl.searchParams.set("scope", SCOPES);
      authUrl.searchParams.set("state", state);
      authUrl.searchParams.set("code_challenge", challenge);
      authUrl.searchParams.set("code_challenge_method", "S256");

      res.writeHead(302, { Location: authUrl.toString() });
      res.end();
      return;
    }

    if (pathname === "/callback" && req.method === "GET") {
      const oauthErr = reqUrl.searchParams.get("error");
      if (oauthErr) {
        const desc = reqUrl.searchParams.get("error_description") || oauthErr;
        session.lastError = desc;
        return sendHtml(res, 400, "Swiggy MCP Connection Failed", `
          <span class="badge err">Auth Error</span>
          <h1>Could not connect to Swiggy MCP</h1>
          <p>${desc}</p>
          <p>Close this tab and try again from the BreakBox side panel.</p>
        `);
      }

      const code = reqUrl.searchParams.get("code");
      const state = reqUrl.searchParams.get("state");
      const pending = state ? session.pendingAuth.get(state) : null;
      if (!code || !pending) {
        return sendHtml(res, 400, "Invalid Callback", `
          <span class="badge err">Invalid State</span>
          <h1>Authorization session expired or invalid</h1>
          <p>Please restart sign-in from the Swiggy BreakBox side panel.</p>
        `);
      }
      session.pendingAuth.delete(state);

      const tokenBody = new URLSearchParams({
        grant_type: "authorization_code",
        code,
        redirect_uri: REDIRECT_URI,
        client_id: session.clientId,
        code_verifier: pending.codeVerifier
      });
      if (session.clientSecret) tokenBody.set("client_secret", session.clientSecret);

      const tokenRes = await fetch(TOKEN_URL, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: tokenBody
      });
      const tokenText = await tokenRes.text();
      if (!tokenRes.ok) {
        session.lastError = `Token exchange failed (${tokenRes.status})`;
        return sendHtml(res, 502, "Token Exchange Failed", `
          <span class="badge err">Token Error (${tokenRes.status})</span>
          <h1>Could not complete OAuth token exchange</h1>
          <pre>${tokenText.slice(0, 600)}</pre>
        `);
      }

      const tokens = JSON.parse(tokenText);
      session.accessToken = tokens.access_token;
      session.refreshToken = tokens.refresh_token || null;
      session.expiresAt = Date.now() + (Number(tokens.expires_in || 3600) * 1000);
      session.mcpInitialized = false;
      session.mcpSessionId = null;

      try {
        await ensureMcpInitialized();
        recordCall("mcp.initialize + tools/list", true, 0, `${session.tools.length} live Swiggy Food tools loaded`);
      } catch (initErr) {
        session.lastError = initErr.message;
        return sendHtml(res, 200, "Token Received — MCP Init Issue", `
          <span class="badge err">Init Warning</span>
          <h1>Signed in, but MCP init failed</h1>
          <pre>${initErr.message}</pre>
          <p>Check the terminal running <code>bridge/server.js</code> for details.</p>
        `);
      }

      return sendHtml(res, 200, "Swiggy BreakBox Connected", `
        <span class="badge">LIVE MCP CONNECTED</span>
        <h1>Connected to Swiggy Food MCP</h1>
        <p>Loaded <strong>${session.tools.length}</strong> live tools from <code>${MCP_URL}</code>.</p>
        <p>Tokens are held strictly in memory inside your local bridge. Return to <strong>swiggy.com</strong> and refresh the BreakBox Side Panel.</p>
        <button onclick="window.close()">Close Tab</button>
      `);
    }

    if (pathname === "/auth/logout" && req.method === "POST") {
      clearAuth();
      return sendJson(req, res, 200, { ok: true, connected: false });
    }

    if (pathname === "/api/tools" && req.method === "GET") {
      if (!session.accessToken) {
        return sendJson(req, res, 401, { error: "Not connected. Open /auth/start first." });
      }
      await ensureMcpInitialized();
      return sendJson(req, res, 200, { tools: session.tools, mcpUrl: MCP_URL });
    }

    if (pathname === "/api/call" && req.method === "POST") {
      if (!session.accessToken) {
        return sendJson(req, res, 401, { error: "Not connected. Open /auth/start first." });
      }
      const { name, arguments: args } = await readJsonBody(req);
      if (!name || typeof name !== "string") {
        return sendJson(req, res, 400, { error: "Tool name is required." });
      }
      await ensureMcpInitialized();
      const started = Date.now();
      try {
        const result = await mcpRpc("tools/call", { name, arguments: args || {} });
        const latencyMs = Date.now() - started;
        recordCall(name, true, latencyMs, "Live Swiggy MCP call succeeded");
        return sendJson(req, res, 200, { ok: true, source: "live-mcp", tool: name, latencyMs, result });
      } catch (err) {
        const latencyMs = Date.now() - started;
        recordCall(name, false, latencyMs, err.message.slice(0, 140));
        return sendJson(req, res, 502, { ok: false, tool: name, error: err.message });
      }
    }

    return sendJson(req, res, 404, { error: "Not found" });
  } catch (err) {
    session.lastError = err.message;
    console.error("[BreakBox Bridge Error]", err.message);
    if (!res.headersSent) {
      if ((req.url || "").startsWith("/auth/") || (req.url || "").startsWith("/callback")) {
        return sendHtml(res, 500, "Bridge Error", `
          <span class="badge err">Bridge Error</span>
          <h1>Something went wrong</h1>
          <pre>${err.message}</pre>
          <p>Tip: if Swiggy rejected the redirect URI port, try running with <code>PORT=80 REDIRECT_URI=http://localhost/callback</code> or check the error above.</p>
        `);
      }
      return sendJson(req, res, 500, { error: err.message });
    }
  }
});

server.listen(PORT, HOST, () => {
  console.log(`\nSwiggy BreakBox MCP Bridge running at http://${HOST}:${PORT}`);
  console.log(`  MCP target:   ${MCP_URL}`);
  console.log(`  Redirect URI: ${REDIRECT_URI}`);
  console.log(`  Auth start:   http://${HOST}:${PORT}/auth/start`);
  console.log(`  Status:       http://${HOST}:${PORT}/api/status`);
  console.log(`  (Tokens stay in memory only and clear on exit.)\n`);
});

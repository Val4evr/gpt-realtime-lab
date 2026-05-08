import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = fileURLToPath(new URL(".", import.meta.url));
const publicDir = join(__dirname, "public");
const srcDir = join(__dirname, "src");
const port = Number(process.env.PORT || 5177);

const allowedOpenAIOrigins = new Set([
  "https://api.openai.com",
  "https://us.api.openai.com",
  "https://eu.api.openai.com",
  "https://au.api.openai.com",
  "https://ca.api.openai.com",
  "https://jp.api.openai.com",
  "https://in.api.openai.com",
  "https://sg.api.openai.com",
  "https://kr.api.openai.com",
  "https://gb.api.openai.com",
  "https://ae.api.openai.com"
]);

const mimeTypes = new Map([
  [".html", "text/html; charset=utf-8"],
  [".css", "text/css; charset=utf-8"],
  [".js", "text/javascript; charset=utf-8"],
  [".mjs", "text/javascript; charset=utf-8"],
  [".json", "application/json; charset=utf-8"],
  [".svg", "image/svg+xml"]
]);

function sendJson(res, status, body) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(body, null, 2));
}

function getOpenAIBaseUrl(requestedBaseUrl) {
  const configured = requestedBaseUrl || process.env.OPENAI_BASE_URL || "https://api.openai.com";
  let url;
  try {
    url = new URL(configured);
  } catch {
    throw new Error("Invalid OpenAI base URL.");
  }

  const origin = url.origin;
  if (!allowedOpenAIOrigins.has(origin)) {
    throw new Error("OpenAI base URL must be api.openai.com or a supported regional endpoint.");
  }
  return origin;
}

async function readJson(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  if (chunks.length === 0) return {};
  const text = Buffer.concat(chunks).toString("utf8");
  return JSON.parse(text);
}

async function proxyClientSecret(req, res, endpoint) {
  if (!process.env.OPENAI_API_KEY) {
    sendJson(res, 500, {
      error: "OPENAI_API_KEY is not set in the server environment."
    });
    return;
  }

  let payload;
  try {
    payload = await readJson(req);
  } catch {
    sendJson(res, 400, { error: "Request body must be valid JSON." });
    return;
  }

  let baseUrl;
  try {
    baseUrl = getOpenAIBaseUrl(payload.baseUrl);
  } catch (error) {
    sendJson(res, 400, { error: error.message });
    return;
  }

  const body = { ...payload };
  delete body.baseUrl;
  delete body.safetyIdentifier;

  const headers = {
    Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
    "Content-Type": "application/json"
  };
  if (payload.safetyIdentifier) {
    headers["OpenAI-Safety-Identifier"] = payload.safetyIdentifier;
  }

  try {
    const openaiResponse = await fetch(`${baseUrl}${endpoint}`, {
      method: "POST",
      headers,
      body: JSON.stringify(body)
    });
    const text = await openaiResponse.text();
    const contentType = openaiResponse.headers.get("content-type") || "application/json; charset=utf-8";
    res.writeHead(openaiResponse.status, { "Content-Type": contentType });
    res.end(text);
  } catch (error) {
    sendJson(res, 502, {
      error: "Failed to reach OpenAI.",
      detail: error.message
    });
  }
}

async function proxyXaiClientSecret(req, res) {
  if (!process.env.XAI_API_KEY) {
    sendJson(res, 500, {
      error: "XAI_API_KEY is not set in the server environment."
    });
    return;
  }

  try {
    await readJson(req);
  } catch {
    sendJson(res, 400, { error: "Request body must be valid JSON." });
    return;
  }

  try {
    const xaiResponse = await fetch("https://api.x.ai/v1/realtime/client_secrets", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.XAI_API_KEY}`,
        "Content-Type": "application/json"
      },
      body: "{}"
    });
    const text = await xaiResponse.text();
    const contentType = xaiResponse.headers.get("content-type") || "application/json; charset=utf-8";
    res.writeHead(xaiResponse.status, { "Content-Type": contentType });
    res.end(text);
  } catch (error) {
    sendJson(res, 502, {
      error: "Failed to reach xAI.",
      detail: error.message
    });
  }
}

async function createElevenLabsAgent(req, res) {
  if (!process.env.ELEVENLABS_API_KEY) {
    sendJson(res, 500, { error: "ELEVENLABS_API_KEY is not set in the server environment." });
    return;
  }

  let payload;
  try {
    payload = await readJson(req);
  } catch {
    sendJson(res, 400, { error: "Request body must be valid JSON." });
    return;
  }

  try {
    const elevenResponse = await fetch("https://api.elevenlabs.io/v1/convai/agents/create", {
      method: "POST",
      headers: {
        "xi-api-key": process.env.ELEVENLABS_API_KEY,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(payload)
    });
    const text = await elevenResponse.text();
    res.writeHead(elevenResponse.status, {
      "Content-Type": elevenResponse.headers.get("content-type") || "application/json; charset=utf-8"
    });
    res.end(text);
  } catch (error) {
    sendJson(res, 502, { error: "Failed to reach ElevenLabs.", detail: error.message });
  }
}

async function getElevenLabsSignedUrl(req, res) {
  if (!process.env.ELEVENLABS_API_KEY) {
    sendJson(res, 500, { error: "ELEVENLABS_API_KEY is not set in the server environment." });
    return;
  }

  let payload;
  try {
    payload = await readJson(req);
  } catch {
    sendJson(res, 400, { error: "Request body must be valid JSON." });
    return;
  }

  if (!payload.agentId) {
    sendJson(res, 400, { error: "agentId is required." });
    return;
  }

  try {
    const url = new URL("https://api.elevenlabs.io/v1/convai/conversation/get-signed-url");
    url.searchParams.set("agent_id", payload.agentId);
    const elevenResponse = await fetch(url, {
      headers: { "xi-api-key": process.env.ELEVENLABS_API_KEY }
    });
    const text = await elevenResponse.text();
    res.writeHead(elevenResponse.status, {
      "Content-Type": elevenResponse.headers.get("content-type") || "application/json; charset=utf-8"
    });
    res.end(text);
  } catch (error) {
    sendJson(res, 502, { error: "Failed to reach ElevenLabs.", detail: error.message });
  }
}

async function serveStatic(req, res) {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const pathname = decodeURIComponent(url.pathname);
  const root = pathname.startsWith("/src/") ? __dirname : publicDir;
  const relativePath = pathname === "/" ? "index.html" : pathname.slice(1);
  const safePath = normalize(relativePath).replace(/^(\.\.[/\\])+/, "");
  const filePath = join(root, safePath);

  if (!filePath.startsWith(root)) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }

  try {
    const content = await readFile(filePath);
    res.writeHead(200, {
      "Content-Type": mimeTypes.get(extname(filePath)) || "application/octet-stream"
    });
    res.end(content);
  } catch {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Not found");
  }
}

const server = createServer(async (req, res) => {
  if (req.method === "GET" && req.url === "/api/health") {
    sendJson(res, 200, {
      ok: true,
      hasApiKey: Boolean(process.env.OPENAI_API_KEY),
      hasXaiKey: Boolean(process.env.XAI_API_KEY),
      hasElevenLabsKey: Boolean(process.env.ELEVENLABS_API_KEY)
    });
    return;
  }

  if (req.method === "GET" && req.url === "/favicon.ico") {
    try {
      const content = await readFile(join(publicDir, "favicon.svg"));
      res.writeHead(200, { "Content-Type": "image/svg+xml" });
      res.end(content);
    } catch {
      res.writeHead(204);
      res.end();
    }
    return;
  }

  if (req.method === "POST" && req.url === "/api/realtime/client-secret") {
    await proxyClientSecret(req, res, "/v1/realtime/client_secrets");
    return;
  }

  if (req.method === "POST" && req.url === "/api/translate/client-secret") {
    await proxyClientSecret(req, res, "/v1/realtime/translations/client_secrets");
    return;
  }

  if (req.method === "POST" && req.url === "/api/xai/client-secret") {
    await proxyXaiClientSecret(req, res);
    return;
  }

  if (req.method === "POST" && req.url === "/api/elevenlabs/create-agent") {
    await createElevenLabsAgent(req, res);
    return;
  }

  if (req.method === "POST" && req.url === "/api/elevenlabs/signed-url") {
    await getElevenLabsSignedUrl(req, res);
    return;
  }

  if (req.method === "GET") {
    await serveStatic(req, res);
    return;
  }

  sendJson(res, 405, { error: "Method not allowed" });
});

server.listen(port, () => {
  console.log(`GPT Realtime Lab running at http://localhost:${port}`);
});

/**
 * Optional egress proxy for server-side Google / GitHub OAuth requests.
 *
 * When OAUTH_PROXY_URL is set, only requests to the Google and GitHub OAuth hosts
 * are sent through that proxy (SOCKS5/SOCKS5H or HTTP/HTTPS CONNECT). Every other
 * request keeps using the original global fetch directly.
 *
 * Node.js runtime only (uses node:net / node:tls). Never logs the proxy URL.
 */

import http from "node:http";
import https from "node:https";
import net from "node:net";
import type { Duplex } from "node:stream";
import tls from "node:tls";
import zlib from "node:zlib";

export const OAUTH_PROXY_HOSTS: ReadonlySet<string> = new Set([
  "accounts.google.com",
  "oauth2.googleapis.com",
  "www.googleapis.com",
  "openidconnect.googleapis.com",
  "github.com",
  "api.github.com",
]);

const INSTALLED = Symbol.for("solosaas.oauthProxy.installed");
const CONNECT_TIMEOUT_MS = 20_000;

type ProxyConfig = {
  kind: "socks5" | "http";
  host: string;
  port: number;
  username?: string;
  password?: string;
  tlsToProxy: boolean;
};

export function isOAuthProxyHost(hostname: string): boolean {
  return OAUTH_PROXY_HOSTS.has(hostname.toLowerCase().replace(/\.$/, ""));
}

export function parseProxyUrl(raw: string): ProxyConfig {
  const url = new URL(raw.trim());
  const scheme = url.protocol.replace(/:$/, "").toLowerCase();
  const username = url.username ? decodeURIComponent(url.username) : undefined;
  const password = url.password ? decodeURIComponent(url.password) : undefined;
  if (scheme === "socks5" || scheme === "socks5h" || scheme === "socks") {
    return {
      kind: "socks5",
      host: url.hostname,
      port: url.port ? Number(url.port) : 1080,
      username,
      password,
      tlsToProxy: false,
    };
  }
  if (scheme === "http" || scheme === "https") {
    return {
      kind: "http",
      host: url.hostname,
      port: url.port ? Number(url.port) : scheme === "https" ? 443 : 80,
      username,
      password,
      tlsToProxy: scheme === "https",
    };
  }
  throw new Error("unsupported proxy scheme");
}

function connectTcp(host: string, port: number, useTls: boolean): Promise<Duplex> {
  return new Promise((resolve, reject) => {
    const socket: net.Socket | tls.TLSSocket = useTls
      ? tls.connect({ host, port, servername: net.isIP(host) ? undefined : host })
      : net.connect({ host, port });
    const timer = setTimeout(() => {
      socket.destroy();
      reject(new Error("proxy connect timeout"));
    }, CONNECT_TIMEOUT_MS);
    const onError = (err: Error) => {
      clearTimeout(timer);
      reject(err);
    };
    socket.once("error", onError);
    socket.once(useTls ? "secureConnect" : "connect", () => {
      clearTimeout(timer);
      socket.off("error", onError);
      socket.setTimeout(0);
      resolve(socket);
    });
  });
}

/** Buffered reader over a socket for handshake bytes. */
class SocketReader {
  private buffer = Buffer.alloc(0);
  private waiting: { n: number; resolve: (b: Buffer) => void; reject: (e: Error) => void } | null =
    null;
  private failure: Error | null = null;
  private socket: Duplex;
  constructor(socket: Duplex) {
    this.socket = socket;
    socket.on("data", this.onData);
    socket.on("error", this.onError);
    socket.on("close", this.onClose);
  }
  private onData = (chunk: Buffer) => {
    this.buffer = Buffer.concat([this.buffer, chunk]);
    this.flush();
  };
  private onError = (err: Error) => {
    this.failure = err;
    this.flush();
  };
  private onClose = () => {
    if (!this.failure) this.failure = new Error("proxy connection closed during handshake");
    this.flush();
  };
  private flush() {
    const w = this.waiting;
    if (!w) return;
    if (this.buffer.length >= w.n) {
      this.waiting = null;
      const out = this.buffer.subarray(0, w.n);
      this.buffer = this.buffer.subarray(w.n);
      w.resolve(out);
    } else if (this.failure) {
      this.waiting = null;
      w.reject(this.failure);
    }
  }
  read(n: number): Promise<Buffer> {
    return new Promise((resolve, reject) => {
      this.waiting = { n, resolve, reject };
      this.flush();
    });
  }
  /** Stop intercepting and push any unread bytes back for the next consumer. */
  release(): Buffer {
    this.socket.off("data", this.onData);
    this.socket.off("error", this.onError);
    this.socket.off("close", this.onClose);
    const rest = this.buffer;
    this.buffer = Buffer.alloc(0);
    if (rest.length) this.socket.unshift(rest);
    return rest;
  }
}

async function socks5Connect(
  proxy: ProxyConfig,
  targetHost: string,
  targetPort: number
): Promise<Duplex> {
  const socket = await connectTcp(proxy.host, proxy.port, false);
  const reader = new SocketReader(socket);
  try {
    const useAuth = Boolean(proxy.username);
    socket.write(useAuth ? Buffer.from([0x05, 0x02, 0x00, 0x02]) : Buffer.from([0x05, 0x01, 0x00]));
    const greet = await reader.read(2);
    if (greet[0] !== 0x05) throw new Error("invalid SOCKS5 greeting");
    if (greet[1] === 0x02) {
      const user = Buffer.from(proxy.username ?? "", "utf8");
      const pass = Buffer.from(proxy.password ?? "", "utf8");
      if (user.length > 255 || pass.length > 255) throw new Error("SOCKS5 credentials too long");
      socket.write(
        Buffer.concat([Buffer.from([0x01, user.length]), user, Buffer.from([pass.length]), pass])
      );
      const auth = await reader.read(2);
      if (auth[1] !== 0x00) throw new Error("SOCKS5 authentication failed");
    } else if (greet[1] !== 0x00) {
      throw new Error("SOCKS5 proxy requires an unsupported authentication method");
    }
    const host = Buffer.from(targetHost, "utf8");
    if (host.length > 255) throw new Error("target host too long");
    const portBuf = Buffer.alloc(2);
    portBuf.writeUInt16BE(targetPort);
    // Always send the domain name (remote DNS), which works for socks5 and socks5h.
    socket.write(
      Buffer.concat([Buffer.from([0x05, 0x01, 0x00, 0x03, host.length]), host, portBuf])
    );
    const head = await reader.read(4);
    if (head[0] !== 0x05 || head[1] !== 0x00)
      throw new Error(`SOCKS5 connect failed (code ${head[1]})`);
    let addrLen: number;
    if (head[3] === 0x01) addrLen = 4;
    else if (head[3] === 0x04) addrLen = 16;
    else if (head[3] === 0x03) addrLen = (await reader.read(1))[0];
    else throw new Error("invalid SOCKS5 address type");
    await reader.read(addrLen + 2);
    reader.release();
    return socket;
  } catch (err) {
    reader.release();
    socket.destroy();
    throw err;
  }
}

async function httpConnect(
  proxy: ProxyConfig,
  targetHost: string,
  targetPort: number
): Promise<Duplex> {
  const socket = await connectTcp(proxy.host, proxy.port, proxy.tlsToProxy);
  const reader = new SocketReader(socket);
  try {
    const target = `${targetHost}:${targetPort}`;
    let req = `CONNECT ${target} HTTP/1.1\r\nHost: ${target}\r\n`;
    if (proxy.username) {
      const token = Buffer.from(`${proxy.username}:${proxy.password ?? ""}`).toString("base64");
      req += `Proxy-Authorization: Basic ${token}\r\n`;
    }
    socket.write(`${req}\r\n`);
    // Read until end of headers.
    let raw = Buffer.alloc(0);
    while (raw.indexOf("\r\n\r\n") === -1) {
      raw = Buffer.concat([raw, await reader.read(1)]);
      if (raw.length > 16_384) throw new Error("proxy response headers too large");
    }
    const status = Number(raw.toString("latin1").split(" ")[1]);
    reader.release();
    if (status !== 200) throw new Error(`HTTP proxy CONNECT failed (status ${status})`);
    return socket;
  } catch (err) {
    reader.release();
    socket.destroy();
    throw err;
  }
}

async function tunnel(proxy: ProxyConfig, host: string, port: number): Promise<Duplex> {
  return proxy.kind === "socks5"
    ? socks5Connect(proxy, host, port)
    : httpConnect(proxy, host, port);
}

function tlsOver(socket: Duplex, servername: string): Promise<tls.TLSSocket> {
  return new Promise((resolve, reject) => {
    const secure = tls.connect({
      socket: socket as net.Socket,
      servername,
      ALPNProtocols: ["http/1.1"],
    });
    secure.once("secureConnect", () => resolve(secure));
    secure.once("error", reject);
  });
}

function createProxiedAgent(proxy: ProxyConfig, secureTarget: boolean): https.Agent {
  const agent: https.Agent = secureTarget
    ? new https.Agent({ keepAlive: false })
    : (new http.Agent({ keepAlive: false }) as unknown as https.Agent);
  // biome-ignore lint/suspicious/noExplicitAny: Node agent internals
  (agent as any).createConnection = (
    // biome-ignore lint/suspicious/noExplicitAny: Node agent internals
    options: any,
    callback?: (err: Error | null, socket?: Duplex) => void
  ) => {
    const host: string = options.servername || options.host;
    const port = Number(options.port) || (secureTarget ? 443 : 80);
    if (secureTarget) {
      tunnel(proxy, host, port)
        .then((sock) => tlsOver(sock, host))
        .then(
          (secure) => callback?.(null, secure),
          (err) => callback?.(err)
        );
    } else if (proxy.kind === "socks5") {
      tunnel(proxy, host, port).then(
        (sock) => callback?.(null, sock),
        (err) => callback?.(err)
      );
    } else {
      callback?.(new Error("plain HTTP through an HTTP proxy is not supported"));
    }
    return undefined;
  };
  return agent;
}

const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);
const NULL_BODY_STATUSES = new Set([101, 204, 205, 304]);

async function requestThroughProxy(
  proxy: ProxyConfig,
  url: URL,
  method: string,
  headers: Headers,
  body: Buffer | null,
  signal: AbortSignal | null | undefined
): Promise<{ status: number; statusText: string; headers: Headers; body: Buffer }> {
  return new Promise((resolve, reject) => {
    const isHttps = url.protocol === "https:";
    const agent = createProxiedAgent(proxy, isHttps);
    const outHeaders: Record<string, string> = {};
    headers.forEach((value, key) => {
      outHeaders[key] = value;
    });
    if (!("accept-encoding" in outHeaders)) outHeaders["accept-encoding"] = "identity";
    if (body && !("content-length" in outHeaders))
      outHeaders["content-length"] = String(body.length);
    const req = (isHttps ? https : http).request(
      {
        protocol: url.protocol,
        hostname: url.hostname,
        port: url.port || (isHttps ? 443 : 80),
        path: `${url.pathname}${url.search}`,
        method,
        headers: outHeaders,
        agent,
        servername: url.hostname,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (c) => chunks.push(c));
        res.on("end", () => {
          const h = new Headers();
          for (let i = 0; i < res.rawHeaders.length; i += 2) {
            try {
              h.append(res.rawHeaders[i], res.rawHeaders[i + 1]);
            } catch {
              // ignore invalid header names
            }
          }
          resolve({
            status: res.statusCode ?? 0,
            statusText: res.statusMessage ?? "",
            headers: h,
            body: Buffer.concat(chunks),
          });
        });
        res.on("error", reject);
      }
    );
    req.setTimeout(CONNECT_TIMEOUT_MS + 10_000, () =>
      req.destroy(new Error("proxied request timeout"))
    );
    req.on("error", (err) => reject(err));
    if (signal) {
      if (signal.aborted) {
        req.destroy(new Error("This operation was aborted"));
      } else {
        signal.addEventListener(
          "abort",
          () => req.destroy(new Error("This operation was aborted")),
          { once: true }
        );
      }
    }
    if (body) req.write(body);
    req.end();
  });
}

function decodeBody(headers: Headers, body: Buffer): Buffer {
  const enc = (headers.get("content-encoding") || "").toLowerCase().trim();
  if (!enc || enc === "identity" || body.length === 0) return body;
  let out = body;
  for (const part of enc
    .split(",")
    .map((s) => s.trim())
    .reverse()) {
    if (part === "gzip" || part === "x-gzip") out = zlib.gunzipSync(out);
    else if (part === "deflate") out = zlib.inflateSync(out);
    else if (part === "br") out = zlib.brotliDecompressSync(out);
  }
  headers.delete("content-encoding");
  headers.delete("content-length");
  return out;
}

function getUrl(input: RequestInfo | URL): URL {
  if (typeof input === "string") return new URL(input);
  if (input instanceof URL) return input;
  return new URL(input.url);
}

export function createOAuthProxyFetch(
  originalFetch: typeof fetch,
  proxy: ProxyConfig
): typeof fetch {
  const proxied = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    let url: URL;
    try {
      url = getUrl(input);
    } catch {
      return originalFetch(input, init);
    }
    if (
      (url.protocol !== "https:" && url.protocol !== "http:") ||
      !isOAuthProxyHost(url.hostname)
    ) {
      return originalFetch(input, init);
    }

    const base = new Request(input, init);
    const redirectMode = base.redirect;
    const signal = init?.signal ?? (input instanceof Request ? input.signal : undefined);
    let method = base.method.toUpperCase();
    const headers = new Headers(base.headers);
    let body: Buffer | null = null;
    if (method !== "GET" && method !== "HEAD") {
      const buf = Buffer.from(await base.arrayBuffer());
      body = buf.length ? buf : null;
    }

    for (let hop = 0; hop < 20; hop++) {
      const res = await requestThroughProxy(proxy, url, method, headers, body, signal);
      if (REDIRECT_STATUSES.has(res.status) && res.headers.get("location")) {
        if (redirectMode === "manual") {
          // Pass the 3xx through unchanged (better-auth inspects it and refuses redirects).
          return new Response(res.body.length ? new Uint8Array(res.body) : null, {
            status: res.status,
            statusText: res.statusText,
            headers: res.headers,
          });
        }
        if (redirectMode === "error") throw new TypeError("fetch failed");
        const next = new URL(res.headers.get("location") as string, url);
        if (
          res.status === 303 ||
          ((res.status === 301 || res.status === 302) && method === "POST")
        ) {
          method = "GET";
          body = null;
          headers.delete("content-type");
          headers.delete("content-length");
        }
        if (next.origin !== url.origin) headers.delete("authorization");
        url = next;
        if (!isOAuthProxyHost(url.hostname)) {
          // Redirected off the OAuth hosts: continue directly.
          return originalFetch(url, {
            method,
            headers,
            body: body ? new Uint8Array(body) : undefined,
            redirect: "follow",
            signal,
          });
        }
        continue;
      }
      const decoded = decodeBody(res.headers, res.body);
      const noBody = method === "HEAD" || NULL_BODY_STATUSES.has(res.status);
      const response = new Response(noBody ? null : new Uint8Array(decoded), {
        status: res.status,
        statusText: res.statusText,
        headers: res.headers,
      });
      Object.defineProperty(response, "url", { value: url.toString() });
      return response;
    }
    throw new TypeError("fetch failed: too many redirects");
  };
  return proxied as typeof fetch;
}

/**
 * Wrap globalThis.fetch so Google/GitHub OAuth hosts go through OAUTH_PROXY_URL.
 * Idempotent; no-op when OAUTH_PROXY_URL is unset or not running on the Node.js runtime.
 */
export function installOAuthProxyFetch(): void {
  if (typeof window !== "undefined") return;
  if (process.env.NEXT_RUNTIME && process.env.NEXT_RUNTIME !== "nodejs") return;
  const raw = process.env.OAUTH_PROXY_URL?.trim();
  if (!raw) return;
  const g = globalThis as typeof globalThis & { [INSTALLED]?: typeof fetch };
  if (g[INSTALLED] && globalThis.fetch === g[INSTALLED]) return;
  let proxy: ProxyConfig;
  try {
    proxy = parseProxyUrl(raw);
  } catch {
    console.warn(
      "[oauth-proxy] OAUTH_PROXY_URL is invalid; Google/GitHub OAuth requests stay direct"
    );
    return;
  }
  const wrapped = createOAuthProxyFetch(globalThis.fetch.bind(globalThis), proxy);
  globalThis.fetch = wrapped;
  g[INSTALLED] = wrapped;
  console.log("[oauth-proxy] enabled for Google/GitHub OAuth hosts");
}

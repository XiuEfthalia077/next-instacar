import crypto from "node:crypto";

/**
 * Security & Input Sanitization Utilities
 *
 * Implements defenses against:
 *   1. XSS (Cross-Site Scripting) in user/admin inputs and rich text.
 *   2. PostgREST filter injection in search queries.
 *   3. Malicious file uploads / script execution (PHP, JS, shell scripts, etc.).
 *   4. Meta Messenger webhook spoofing, SSRF, and PSID filter injection.
 */

const DANGEROUS_TAGS = [
  "script",
  "iframe",
  "embed",
  "object",
  "form",
  "input",
  "button",
  "select",
  "textarea",
  "base",
  "meta",
  "link",
  "style",
  "frame",
  "frameset",
  "applet",
  "svg",
  "math",
];

/**
 * Sanitizes rich-text HTML (e.g. Rental Agreement) against Stored and Reflected XSS.
 */
export function sanitizeRichText(html: string): string {
  if (!html) return "";

  let clean = html;

  for (let pass = 0; pass < 2; pass++) {
    for (const tag of DANGEROUS_TAGS) {
      const tagRegex = new RegExp(`<${tag}\\b[^>]*>[\\s\\S]*?<\\/${tag}>`, "gi");
      clean = clean.replace(tagRegex, "");
      const selfClosing = new RegExp(`<${tag}\\b[^>]*\\/?>`, "gi");
      clean = clean.replace(selfClosing, "");
    }
  }

  clean = clean.replace(/[\s/]+on[a-zA-Z0-9_-]+\s*=\s*(['"][^'"]*['"]|[^\s>]+)/gi, "");
  clean = clean.replace(/[\s/]+srcdoc\s*=\s*(['"][^'"]*['"]|[^\s>]+)/gi, "");
  clean = clean.replace(
    /(href|src|action)\s*=\s*(['"]?)\s*(javascript:|vbscript:|data:text\/html|data:application\/)[^'" >]*\2/gi,
    '$1="#"',
  );

  return clean.trim();
}

/**
 * Strips special PostgREST query characters from search terms
 * to prevent filter injection into `.or(...)` or `.eq(...)` clauses.
 */
export function cleanSearchQuery(term: string | null | undefined): string {
  if (!term) return "";
  // Strip PostgREST syntax punctuation: commas, parentheses, dots, colons, quotes, slashes
  return term
    .replace(/[(),\."':\\\/%]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Validates that uploaded file names and extensions cannot execute server-side code.
 */
const FORBIDDEN_EXTENSIONS = new Set([
  "php", "php3", "php4", "php5", "phtml", "phar",
  "js", "jsx", "ts", "tsx", "mjs", "cjs",
  "py", "pyc", "pyw",
  "rb", "pl", "cgi", "sh", "bash", "ps1", "bat", "cmd",
  "exe", "dll", "so", "bin", "com", "vbs", "jar",
  "html", "htm", "shtml", "xhtml", "svg", "xml",
]);

export function isSafeFileUpload(fileName: string, mimeType: string): boolean {
  if (!fileName || !mimeType) return false;

  const lowerName = fileName.toLowerCase();
  const parts = lowerName.split(".");
  const ext = parts.pop() ?? "";

  // Check against forbidden executable extensions
  if (FORBIDDEN_EXTENSIONS.has(ext)) return false;

  // Check for double extension bypasses (e.g. payload.php.jpg)
  for (const part of parts) {
    if (FORBIDDEN_EXTENSIONS.has(part)) return false;
  }

  // Allowed whitelist
  const ALLOWED_MIME = new Set([
    "image/jpeg",
    "image/png",
    "image/webp",
    "application/pdf",
  ]);

  const ALLOWED_EXT = new Set(["jpg", "jpeg", "png", "webp", "pdf"]);

  return ALLOWED_MIME.has(mimeType) && ALLOWED_EXT.has(ext);
}

/**
 * Verifies Meta's X-Hub-Signature-256 HMAC header against the raw request body
 * using constant-time comparison.
 */
export function verifyMetaWebhookSignature(
  rawBody: string,
  signatureHeader: string | null,
  appSecret: string,
): boolean {
  if (!appSecret || !signatureHeader || !signatureHeader.startsWith("sha256=")) {
    return false;
  }
  const providedHex = signatureHeader.slice("sha256=".length).trim();
  if (!/^[a-f0-9]{64}$/i.test(providedHex)) {
    return false;
  }
  const expectedHex = crypto
    .createHmac("sha256", appSecret)
    .update(rawBody, "utf8")
    .digest("hex");

  const providedBuf = Buffer.from(providedHex, "hex");
  const expectedBuf = Buffer.from(expectedHex, "hex");
  if (providedBuf.length !== expectedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(providedBuf, expectedBuf);
}

/**
 * Validates that an outbound attachment download URL points strictly to an
 * HTTPS Meta/Facebook CDN host (preventing SSRF and Bearer token exfiltration).
 */
export function isAllowedMetaCdnUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:") return false;
    if (parsed.username || parsed.password) return false;
    if (parsed.port && parsed.port !== "443") return false;
    const host = parsed.hostname.toLowerCase();
    return (
      host === "fbcdn.net" ||
      host.endsWith(".fbcdn.net") ||
      host === "fbsbx.com" ||
      host.endsWith(".fbsbx.com") ||
      host === "graph.facebook.com"
    );
  } catch {
    return false;
  }
}

/**
 * Validates that a Messenger PSID contains only digits (preventing PostgREST
 * filter injection and storage path traversal).
 */
export function isValidMessengerPsid(psid: string): boolean {
  return /^[0-9]{1,64}$/.test(psid);
}

/**
 * Resolves a trusted redirect origin for OAuth callbacks without trusting
 * arbitrary client-supplied x-forwarded-host headers.
 */
export function resolveTrustedOrigin(
  requestUrlOrigin: string,
  forwardedHost: string | null,
  forwardedProto: string | null,
  env: { siteUrl?: string; vercelUrl?: string; nodeEnv?: string } = {},
): string {
  const allowedHosts = new Set<string>();
  let fallbackOrigin = requestUrlOrigin;

  try {
    allowedHosts.add(new URL(requestUrlOrigin).host.toLowerCase());
  } catch {
    // ignore malformed requestUrlOrigin
  }

  if (env.siteUrl) {
    try {
      const parsed = new URL(env.siteUrl);
      if (parsed.protocol === "https:" || parsed.protocol === "http:") {
        allowedHosts.add(parsed.host.toLowerCase());
        fallbackOrigin = parsed.origin;
      }
    } catch {
      // ignore invalid siteUrl
    }
  }

  if (env.vercelUrl) {
    const cleanVercelHost = env.vercelUrl.replace(/^https?:\/\//i, "").replace(/\/.*$/, "").trim().toLowerCase();
    if (cleanVercelHost && !cleanVercelHost.includes(" ")) {
      allowedHosts.add(cleanVercelHost);
    }
  }

  const candidateHost = forwardedHost?.split(",")[0]?.trim().toLowerCase() ?? "";
  const isLocalDev =
    env.nodeEnv !== "production" &&
    /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(candidateHost);

  if (candidateHost && (allowedHosts.has(candidateHost) || isLocalDev)) {
    const rawProto = forwardedProto?.split(",")[0]?.trim().toLowerCase();
    const proto =
      rawProto === "http" || rawProto === "https"
        ? rawProto
        : env.nodeEnv === "production"
          ? "https"
          : "http";
    return `${proto}://${candidateHost}`;
  }

  return fallbackOrigin;
}

/**
 * Validates and normalizes an email address for SMTP envelope/headers,
 * rejecting CRLF injection, display-name comments, or angle-bracket smuggling.
 */
export function sanitizeMailAddress(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 254) return null;
  if (/[\r\n\0()<>",;:\\]/.test(trimmed)) return null;
  if (!/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(trimmed)) {
    return null;
  }
  return trimmed;
}

/**
 * Strips CR, LF, and NUL bytes from single-line SMTP headers such as Subject.
 */
export function sanitizeMailHeader(raw: string): string {
  return raw.replace(/[\r\n\0]+/g, " ").trim();
}

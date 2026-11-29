/**
 * Browser-safe Rich Text HTML Sanitizer.
 * Strips executable elements, inline event handlers (including slash-separated
 * variants like <img/onerror=...>), srcdoc attributes, and dangerous URI schemes.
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

export function sanitizeRichText(html: string): string {
  if (!html) return "";

  let clean = html;

  // 1. Strip dangerous tags and their contents (repeat pass to handle nested tags)
  for (let pass = 0; pass < 2; pass++) {
    for (const tag of DANGEROUS_TAGS) {
      const tagRegex = new RegExp(`<${tag}\\b[^>]*>[\\s\\S]*?<\\/${tag}>`, "gi");
      clean = clean.replace(tagRegex, "");
      const selfClosing = new RegExp(`<${tag}\\b[^>]*\\/?>`, "gi");
      clean = clean.replace(selfClosing, "");
    }
  }

  // 2. Strip inline event handlers (on*) and srcdoc attributes
  clean = clean.replace(/[\s/]+on[a-zA-Z0-9_-]+\s*=\s*(['"][^'"]*['"]|[^\s>]+)/gi, "");
  clean = clean.replace(/[\s/]+srcdoc\s*=\s*(['"][^'"]*['"]|[^\s>]+)/gi, "");

  // 3. Strip pseudo-protocols and dangerous URI schemes from href/src/action
  clean = clean.replace(
    /(href|src|action)\s*=\s*(['"]?)\s*(javascript:|vbscript:|data:text\/html|data:application\/)[^'" >]*\2/gi,
    '$1="#"',
  );

  return clean.trim();
}

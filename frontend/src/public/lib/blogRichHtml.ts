import type { CSSProperties } from "react";
import { site } from "../../shared/site";

export type BlogCtaVariant = "inline" | "cta" | "amber" | "outline";
export type BlogCalloutTone = "indigo" | "amber" | "coral" | "aqua" | "sky";
export type BlogHrStyle = "line" | "dashed" | "accent";
export type BlogFontFamilyId = "default" | "display" | "serif" | "mono";

export interface BlogFontFamilyOption {
  id: BlogFontFamilyId;
  label: string;
  css: string;
}

export const BLOG_FONT_FAMILIES: readonly BlogFontFamilyOption[] = [
  { id: "default", label: "Rubik (Default)", css: "" },
  {
    id: "display",
    label: "Display (Unbounded)",
    css: '"Unbounded", "Rubik", system-ui, sans-serif',
  },
  {
    id: "serif",
    label: "Editorial Serif",
    css: 'Georgia, "Times New Roman", serif',
  },
  {
    id: "mono",
    label: "Monospace",
    css: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
  },
];

export const BLOG_FONT_SIZES = [11, 12, 13, 14, 15, 16, 18, 20, 22, 24, 28, 32, 36, 42] as const;

export const BLOG_FONT_WEIGHTS: readonly { value: string; label: string }[] = [
  { value: "400", label: "Regular (400)" },
  { value: "500", label: "Medium (500)" },
  { value: "600", label: "SemiBold (600)" },
  { value: "700", label: "Bold (700)" },
  { value: "800", label: "ExtraBold (800)" },
  { value: "900", label: "Black (900)" },
];

export const BLOG_TEXT_COLOR_PRESETS: readonly { label: string; color: string }[] = [
  { label: "Indigo", color: "#5b4dff" },
  { label: "Blue", color: "#2f6bff" },
  { label: "Sky", color: "#2eb6ff" },
  { label: "Aqua", color: "#12b5a6" },
  { label: "Moss", color: "#6f8f3a" },
  { label: "Amber", color: "#f6af16" },
  { label: "Coral", color: "#ff5d3a" },
  { label: "Rose", color: "#ff4f93" },
  { label: "Slate", color: "#93a4b8" },
  { label: "White", color: "#ffffff" },
  { label: "Deep Ink", color: "#1a2433" },
];

export const BLOG_COLOR_SHADE_GRID: readonly (readonly string[])[] = [
  ["#e0dcff", "#c5d8ff", "#b7e7ff", "#b2f2eb", "#d8ebb5", "#fde5a6", "#ffcfc2", "#ffc7df", "#e7eef6", "#93a4b8"],
  ["#9d94ff", "#7aa2ff", "#6fd0ff", "#52dacd", "#a5c86b", "#fad065", "#ff967d", "#ff8ab8", "#cbd5e1", "#64748b"],
  ["#5b4dff", "#2f6bff", "#2eb6ff", "#12b5a6", "#6f8f3a", "#f6af16", "#ff5d3a", "#ff4f93", "#94a3b8", "#3e5570"],
  ["#4336e0", "#1d4ed8", "#0c78ad", "#0d8a7e", "#516828", "#d99608", "#e23b1c", "#d62d73", "#475569", "#1a2433"],
  ["#2a2150", "#142c70", "#08486b", "#09544d", "#334218", "#8f6104", "#912311", "#8c1747", "#1e293b", "#0c1218"],
];

export const BLOG_HIGHLIGHT_PRESETS: readonly { label: string; color: string }[] = [
  { label: "Amber", color: "rgba(246, 175, 22, 0.28)" },
  { label: "Indigo", color: "rgba(91, 77, 255, 0.24)" },
  { label: "Sky", color: "rgba(46, 182, 255, 0.24)" },
  { label: "Coral", color: "rgba(255, 93, 58, 0.24)" },
  { label: "Aqua", color: "rgba(18, 181, 166, 0.24)" },
  { label: "Rose", color: "rgba(255, 79, 147, 0.24)" },
  { label: "Moss", color: "rgba(111, 143, 58, 0.26)" },
  { label: "Neutral", color: "rgba(147, 164, 184, 0.24)" },
];

export const ACTION_TARGET_RE = /^action:(chat|login|register|menu|copy(?::([A-Za-z0-9_-]{1,32}))?)$/i;
export const REF_TARGET_RE = /^ref:(empiredrop|partner|500|stake|kick|telegram)$/i;
const BARE_DOMAIN_RE = /^(?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)+(?:\/[^\s]*)?$/i;

export type BlogAction =
  | { kind: "chat" }
  | { kind: "login" }
  | { kind: "register" }
  | { kind: "menu" }
  | { kind: "copy"; code: string };

export interface RichLinkMatch {
  index: number;
  start: number;
  end: number;
  label: string;
  target: string;
  cta: boolean;
  ctaVariant: BlogCtaVariant;
}

export function isInternalBlogUrl(url: string): boolean {
  return url.startsWith("/") && !url.startsWith("//");
}

export function normalizeBlogTargetInput(raw: string): string {
  const s = raw.trim();
  if (!s) return "";
  if (
    s.startsWith("/") ||
    /^https?:\/\//i.test(s) ||
    /^action:/i.test(s) ||
    /^ref:/i.test(s)
  ) {
    return s;
  }
  if (BARE_DOMAIN_RE.test(s)) {
    return `https://${s}`;
  }
  return s;
}

export function parseBlogAction(raw: string): BlogAction | null {
  const m = ACTION_TARGET_RE.exec(raw.trim());
  if (!m) return null;
  const cmd = m[1].toLowerCase();
  if (cmd === "chat") return { kind: "chat" };
  if (cmd === "login") return { kind: "login" };
  if (cmd === "register") return { kind: "register" };
  if (cmd === "menu") return { kind: "menu" };
  if (cmd.startsWith("copy")) {
    return { kind: "copy", code: (m[2] || site.promoCode || "KDEENOFF").trim() };
  }
  return null;
}

export function isSafeBlogTarget(raw: string): boolean {
  const s = raw.trim();
  if (!s) return false;
  if (isInternalBlogUrl(s)) return true;
  if (/^https?:\/\//i.test(s)) return true;
  if (REF_TARGET_RE.test(s)) return true;
  return parseBlogAction(s) !== null;
}

export function isSafeBlogImageSrc(raw: string): boolean {
  const s = raw.trim();
  if (!s) return false;
  if (s.startsWith("/") && !s.startsWith("//")) return true;
  return /^https:\/\//i.test(s);
}

const RICH_HTML_TAG_RE =
  /<\/?(?:p|div|h[1-4]|blockquote|ul|ol|li|hr|span|strong|b|em|i|u|s|del|strike|mark|code|a|br|img|font)\b/i;

export function isRichHtmlBlog(source: string): boolean {
  const s = String(source || "").trim();
  if (!s) return false;
  if (s.startsWith("<!--rich-->")) return true;
  return RICH_HTML_TAG_RE.test(s);
}

export function escapeHtmlText(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function parseLinkLabel(rawLabel: string): { label: string; ctaVariant: BlogCtaVariant } {
  if (rawLabel.startsWith("!")) {
    const clean = rawLabel.slice(1).trim();
    return { label: clean || rawLabel, ctaVariant: clean ? "cta" : "inline" };
  }
  if (/^btn:/i.test(rawLabel)) {
    const clean = rawLabel.slice(4).trim();
    return { label: clean || rawLabel, ctaVariant: clean ? "cta" : "inline" };
  }
  return { label: rawLabel, ctaVariant: "inline" };
}

export function ctaVariantClass(variant: BlogCtaVariant): string {
  if (variant === "cta") return "blog-inline-link blog-inline-link--cta";
  if (variant === "amber") return "blog-inline-link blog-inline-link--cta blog-inline-link--cta-amber";
  if (variant === "outline") return "blog-inline-link blog-inline-link--cta-outline";
  return "blog-inline-link";
}

const LEGACY_INLINE_RE =
  /\[([^\]\n]{1,120})\]\(([^)\s]{1,300})\)|\*\*([^*\n]{1,160})\*\*|==([^=\n]{1,160})==|`([^`\n]{1,80})`|\*([^*\n]{1,160})\*/g;

function legacyInlineToHtml(line: string): string {
  LEGACY_INLINE_RE.lastIndex = 0;
  let out = "";
  let last = 0;
  let match: RegExpExecArray | null;
  while ((match = LEGACY_INLINE_RE.exec(line))) {
    if (match.index > last) {
      out += escapeHtmlText(line.slice(last, match.index));
    }
    if (match[1] !== undefined && match[2] !== undefined) {
      const { label, ctaVariant } = parseLinkLabel(match[1]);
      const target = normalizeBlogTargetInput(match[2]);
      if (isSafeBlogTarget(target)) {
        const escTarget = escapeHtmlText(target);
        const ctaAttr = ctaVariant !== "inline" ? ` data-blog-cta="${ctaVariant}"` : "";
        out += `<a href="${escTarget}" data-blog-target="${escTarget}"${ctaAttr} class="${ctaVariantClass(ctaVariant)}">${escapeHtmlText(label)}</a>`;
      } else {
        out += escapeHtmlText(label);
      }
    } else if (match[3] !== undefined) {
      out += `<strong>${escapeHtmlText(match[3])}</strong>`;
    } else if (match[4] !== undefined) {
      out += `<mark>${escapeHtmlText(match[4])}</mark>`;
    } else if (match[5] !== undefined) {
      out += `<code>${escapeHtmlText(match[5])}</code>`;
    } else if (match[6] !== undefined) {
      out += `<em>${escapeHtmlText(match[6])}</em>`;
    }
    last = match.index + match[0].length;
  }
  if (last < line.length) {
    out += escapeHtmlText(line.slice(last));
  }
  return out;
}

const HEADING_RE = /^(#{1,3})\s+(.+)$/;
const HR_RE = /^(?:---|\*\*\*)$/;
const QUOTE_RE = /^>\s?(.*)$/;
const BULLET_RE = /^(?:[-*•])\s+(.+)$/;
const ORDERED_RE = /^(\d+)\.\s+(.+)$/;

export function legacyMarkdownToRichHtml(source: string): string {
  const lines = String(source || "").replace(/\r\n/g, "\n").split("\n");
  const out: string[] = [];
  let i = 0;

  while (i < lines.length) {
    const trimmed = lines[i].trim();
    if (!trimmed) {
      i += 1;
      continue;
    }

    if (HR_RE.test(trimmed)) {
      out.push("<hr>");
      i += 1;
      continue;
    }

    const hm = HEADING_RE.exec(trimmed);
    if (hm) {
      const level = Math.min(3, hm[1].length);
      const tag = level === 1 ? "h1" : level === 2 ? "h2" : "h3";
      out.push(`<${tag}>${legacyInlineToHtml(hm[2].trim())}</${tag}>`);
      i += 1;
      continue;
    }

    if (QUOTE_RE.test(trimmed)) {
      const qLines: string[] = [];
      while (i < lines.length) {
        const qm = QUOTE_RE.exec(lines[i].trim());
        if (!qm) break;
        qLines.push(legacyInlineToHtml(qm[1]));
        i += 1;
      }
      out.push(`<blockquote>${qLines.join("<br>")}</blockquote>`);
      continue;
    }

    if (BULLET_RE.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length) {
        const bm = BULLET_RE.exec(lines[i].trim());
        if (!bm) break;
        items.push(`<li>${legacyInlineToHtml(bm[1].trim())}</li>`);
        i += 1;
      }
      out.push(`<ul>${items.join("")}</ul>`);
      continue;
    }

    if (ORDERED_RE.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length) {
        const om = ORDERED_RE.exec(lines[i].trim());
        if (!om) break;
        items.push(`<li>${legacyInlineToHtml(om[2].trim())}</li>`);
        i += 1;
      }
      out.push(`<ol>${items.join("")}</ol>`);
      continue;
    }

    const paraLines: string[] = [];
    while (i < lines.length) {
      const cur = lines[i];
      const curTrim = cur.trim();
      if (
        !curTrim ||
        HR_RE.test(curTrim) ||
        HEADING_RE.test(curTrim) ||
        QUOTE_RE.test(curTrim) ||
        BULLET_RE.test(curTrim) ||
        ORDERED_RE.test(curTrim)
      ) {
        break;
      }
      paraLines.push(legacyInlineToHtml(cur));
      i += 1;
    }
    if (paraLines.length > 0) {
      out.push(`<p>${paraLines.join("<br>")}</p>`);
    }
  }

  return out.join("");
}

const HEX_COLOR_RE = /^#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const RGB_COLOR_RE = /^rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}(?:\s*,\s*(?:0|1|0?\.\d+))?\s*\)$/i;
const MODERN_RGB_COLOR_RE = /^rgba?\(\s*\d{1,3}\s+\d{1,3}\s+\d{1,3}(?:\s*\/\s*(?:0|1|0?\.\d+|\d+%))?\s*\)$/i;

export function sanitizeCssColor(raw: string): string | null {
  const s = raw.trim();
  if (!s) return null;
  if (/^(?:transparent|inherit|initial|unset|currentcolor|windowtext|auto)$/i.test(s)) {
    return null;
  }
  if (HEX_COLOR_RE.test(s)) return s.toLowerCase();
  if (RGB_COLOR_RE.test(s) || MODERN_RGB_COLOR_RE.test(s)) return s;
  return null;
}

export function sanitizeFontSizePx(raw: string): string | null {
  const s = raw.trim().toLowerCase();
  const pxMatch = /^(\d+(?:\.\d+)?)px$/.exec(s);
  if (pxMatch) {
    const n = Math.round(Number(pxMatch[1]));
    if (Number.isFinite(n) && n >= 10 && n <= 64) return `${n}px`;
    return `${Math.max(10, Math.min(64, n || 15))}px`;
  }
  const ptMatch = /^(\d+(?:\.\d+)?)pt$/.exec(s);
  if (ptMatch) {
    const px = Math.round(Number(ptMatch[1]) * 1.3333);
    if (Number.isFinite(px)) return `${Math.max(10, Math.min(64, px))}px`;
  }
  return null;
}

export function sanitizeFontWeight(raw: string): string | null {
  const s = raw.trim().toLowerCase();
  if (s === "bold") return "700";
  if (s === "normal") return "400";
  if (/^\d{3}$/.test(s)) {
    const n = Math.round(Number(s) / 100) * 100;
    if (n >= 300 && n <= 900) return String(n);
  }
  return null;
}

export function matchBlogFontFamilyId(raw: string): BlogFontFamilyId {
  const s = raw.toLowerCase();
  if (s.includes("unbounded")) return "display";
  if (s.includes("georgia") || s.includes("times") || s.includes("serif")) {
    if (!s.includes("sans-serif")) return "serif";
  }
  if (
    s.includes("monospace") ||
    s.includes("consolas") ||
    s.includes("menlo") ||
    s.includes("monaco") ||
    s.includes("courier")
  ) {
    return "mono";
  }
  return "default";
}

function sanitizeFontFamilyCss(raw: string): string | null {
  const id = matchBlogFontFamilyId(raw);
  const found = BLOG_FONT_FAMILIES.find((f) => f.id === id);
  return found && found.css ? found.css : null;
}

function sanitizeLineHeight(raw: string): string | null {
  const n = Number(raw.trim());
  if (!Number.isFinite(n) || n < 1.1 || n > 2.4) return null;
  return String(Math.round(n * 100) / 100);
}

interface ExtractedStyleInfo {
  stylePairs: string[];
  addUnderline: boolean;
  addStrike: boolean;
}

function extractSanitizedStyle(
  el: HTMLElement,
  isBlock: boolean,
  fromClipboard: boolean,
): ExtractedStyleInfo {
  const inline = el.style;
  const pairs: string[] = [];
  let addUnderline = false;
  let addStrike = false;

  const rawColor = inline.color;
  if (rawColor) {
    const clean = sanitizeCssColor(rawColor);
    if (clean) {
      // Ignore pure black/dark defaults copied from dark/light paste sources when matching Word default paste
      const skipWordDefault =
        fromClipboard && (clean === "#000000" || clean === "rgb(0, 0, 0)");
      if (!skipWordDefault) pairs.push(`color:${clean}`);
    }
  }

  const rawBg = inline.backgroundColor || (fromClipboard ? inline.background : "");
  if (rawBg) {
    const clean = sanitizeCssColor(rawBg);
    if (clean) {
      const skipWhiteBg =
        fromClipboard &&
        (clean === "#ffffff" || clean === "#fff" || clean === "rgb(255, 255, 255)");
      if (!skipWhiteBg) pairs.push(`background-color:${clean}`);
    }
  }

  const rawSize = inline.fontSize;
  if (rawSize) {
    const clean = sanitizeFontSizePx(rawSize);
    if (clean) pairs.push(`font-size:${clean}`);
  }

  const rawWeight = inline.fontWeight;
  if (rawWeight) {
    const clean = sanitizeFontWeight(rawWeight);
    if (clean) pairs.push(`font-weight:${clean}`);
  }

  const rawFamily = inline.fontFamily;
  if (rawFamily) {
    const clean = sanitizeFontFamilyCss(rawFamily);
    if (clean) pairs.push(`font-family:${clean}`);
  }

  const rawStyle = inline.fontStyle;
  if (rawStyle && rawStyle.trim().toLowerCase() === "italic") {
    pairs.push("font-style:italic");
  }

  const dec = `${inline.textDecorationLine || ""} ${inline.textDecoration || ""}`.toLowerCase();
  if (dec.includes("underline")) addUnderline = true;
  if (dec.includes("line-through")) addStrike = true;

  if (isBlock) {
    const align = (inline.textAlign || el.getAttribute("align") || "").trim().toLowerCase();
    if (align === "center" || align === "right" || align === "justify") {
      pairs.push(`text-align:${align}`);
    }
    const lh = inline.lineHeight;
    if (lh) {
      const clean = sanitizeLineHeight(lh);
      if (clean) pairs.push(`line-height:${clean}`);
    }
  }

  return { stylePairs: pairs, addUnderline, addStrike };
}

const BLOCK_TAGS = new Set(["p", "div", "h1", "h2", "h3", "h4", "blockquote", "ul", "ol", "li", "hr"]);
const VALID_TONES = new Set<BlogCalloutTone>(["indigo", "amber", "coral", "aqua", "sky"]);
const VALID_HR = new Set<BlogHrStyle>(["line", "dashed", "accent"]);
const VALID_CTA_VARIANTS = new Set<BlogCtaVariant>(["inline", "cta", "amber", "outline"]);
const VALID_IMG_WIDTHS = new Set(["25", "50", "75", "100"]);
const VALID_IMG_ALIGN = new Set(["left", "center", "right"]);

const LEGACY_FONT_SIZE_MAP: Record<string, string> = {
  "1": "11px",
  "2": "13px",
  "3": "15px",
  "4": "18px",
  "5": "22px",
  "6": "28px",
  "7": "36px",
};

function sanitizeNode(node: Node, fromClipboard: boolean): string {
  if (node.nodeType === Node.TEXT_NODE) {
    const text = (node.textContent || "").replace(/\u200B/g, "");
    return escapeHtmlText(text);
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return "";

  const el = node as HTMLElement;
  const rawTag = el.tagName.toLowerCase();

  if (
    rawTag === "script" ||
    rawTag === "style" ||
    rawTag === "iframe" ||
    rawTag === "object" ||
    rawTag === "embed" ||
    rawTag === "meta" ||
    rawTag === "link" ||
    rawTag === "svg"
  ) {
    return "";
  }

  if (rawTag === "br") return "<br>";

  if (rawTag === "hr") {
    const kind = el.getAttribute("data-hr") || "";
    return VALID_HR.has(kind as BlogHrStyle) ? `<hr data-hr="${kind}">` : "<hr>";
  }

  if (rawTag === "img") {
    const src = (el.getAttribute("src") || "").trim();
    if (!isSafeBlogImageSrc(src)) return "";
    const alt = (el.getAttribute("alt") || "").trim().slice(0, 140);
    const width = el.getAttribute("data-width") || "100";
    const align = el.getAttribute("data-align") || "center";
    const safeWidth = VALID_IMG_WIDTHS.has(width) ? width : "100";
    const safeAlign = VALID_IMG_ALIGN.has(align) ? align : "center";
    return `<img src="${escapeHtmlText(src)}" alt="${escapeHtmlText(alt)}" data-width="${safeWidth}" data-align="${safeAlign}" class="blog-rich-img">`;
  }

  const childrenHtml = Array.from(el.childNodes)
    .map((child) => sanitizeNode(child, fromClipboard))
    .join("");

  // Upgrade <font color size> from Word / legacy execCommand
  if (rawTag === "font") {
    const pairs: string[] = [];
    const c = sanitizeCssColor(el.getAttribute("color") || "");
    if (c) pairs.push(`color:${c}`);
    const sz = LEGACY_FONT_SIZE_MAP[el.getAttribute("size") || ""];
    if (sz) pairs.push(`font-size:${sz}`);
    if (!childrenHtml) return "";
    return pairs.length > 0 ? `<span style="${pairs.join(";")}">${childrenHtml}</span>` : childrenHtml;
  }

  let tag = rawTag;
  if (tag === "b") tag = "strong";
  else if (tag === "i") tag = "em";
  else if (tag === "del" || tag === "strike") tag = "s";
  else if (tag === "h5" || tag === "h6") tag = "h4";

  // Handle <div>: convert to <p> if it only holds inline content, otherwise unwrap
  if (tag === "div") {
    const hasBlockChild = Array.from(el.children).some((ch) =>
      BLOCK_TAGS.has(ch.tagName.toLowerCase()),
    );
    if (hasBlockChild) return childrenHtml;
    tag = "p";
  }

  // Handle <a>
  if (tag === "a") {
    const rawTarget = el.getAttribute("data-blog-target") || el.getAttribute("href") || "";
    const target = normalizeBlogTargetInput(rawTarget);
    if (!isSafeBlogTarget(target)) {
      return childrenHtml;
    }
    const rawVariant = (el.getAttribute("data-blog-cta") || "").trim().toLowerCase();
    let variant: BlogCtaVariant = VALID_CTA_VARIANTS.has(rawVariant as BlogCtaVariant)
      ? (rawVariant as BlogCtaVariant)
      : "inline";
    if (variant === "inline") {
      if (el.classList.contains("blog-inline-link--cta-amber")) variant = "amber";
      else if (el.classList.contains("blog-inline-link--cta-outline")) variant = "outline";
      else if (el.classList.contains("blog-inline-link--cta")) variant = "cta";
    }
    const { stylePairs } = extractSanitizedStyle(el, false, fromClipboard);
    const escTarget = escapeHtmlText(target);
    const styleAttr = stylePairs.length > 0 ? ` style="${escapeHtmlText(stylePairs.join(";"))}"` : "";
    const ctaAttr = variant !== "inline" ? ` data-blog-cta="${variant}"` : "";
    return `<a href="${escTarget}" data-blog-target="${escTarget}"${ctaAttr} class="${ctaVariantClass(variant)}"${styleAttr}>${childrenHtml}</a>`;
  }

  // Block tags
  if (tag === "p" || tag === "h1" || tag === "h2" || tag === "h3" || tag === "h4" || tag === "blockquote" || tag === "ul" || tag === "ol" || tag === "li") {
    const { stylePairs } = extractSanitizedStyle(el, true, fromClipboard);
    const attrs: string[] = [];
    if (tag === "p") {
      if (el.getAttribute("data-lead") === "1") attrs.push('data-lead="1"');
      else if (el.getAttribute("data-small") === "1") attrs.push('data-small="1"');
    } else if (tag === "blockquote") {
      const tone = (el.getAttribute("data-tone") || "").toLowerCase() as BlogCalloutTone;
      if (VALID_TONES.has(tone)) attrs.push(`data-tone="${tone}"`);
    }
    if (stylePairs.length > 0) {
      attrs.push(`style="${escapeHtmlText(stylePairs.join(";"))}"`);
    }
    const attrStr = attrs.length > 0 ? ` ${attrs.join(" ")}` : "";
    return `<${tag}${attrStr}>${childrenHtml}</${tag}>`;
  }

  // Inline tags
  if (tag === "span" || tag === "strong" || tag === "em" || tag === "u" || tag === "s" || tag === "mark" || tag === "code") {
    const { stylePairs, addUnderline, addStrike } = extractSanitizedStyle(el, false, fromClipboard);
    let inner = childrenHtml;
    if (!inner) return "";
    if (tag === "span") {
      if (stylePairs.length > 0) {
        inner = `<span style="${escapeHtmlText(stylePairs.join(";"))}">${inner}</span>`;
      }
      if (addUnderline) inner = `<u>${inner}</u>`;
      if (addStrike) inner = `<s>${inner}</s>`;
      return inner;
    }
    const styleAttr = stylePairs.length > 0 ? ` style="${escapeHtmlText(stylePairs.join(";"))}"` : "";
    let out = `<${tag}${styleAttr}>${inner}</${tag}>`;
    if (addUnderline && tag !== "u") out = `<u>${out}</u>`;
    if (addStrike && tag !== "s") out = `<s>${out}</s>`;
    return out;
  }

  // Any other container tag -> unwrap
  return childrenHtml;
}

export function sanitizeBlogHtml(
  rawHtml: string,
  opts: { fromClipboard?: boolean } = {},
): string {
  const cleaned = String(rawHtml || "").replace(/\u200B/g, "");
  if (!cleaned.trim()) return "";
  if (typeof DOMParser === "undefined") return cleaned.trim();

  const parser = new DOMParser();
  const doc = parser.parseFromString(cleaned, "text/html");
  const fromClipboard = Boolean(opts.fromClipboard);

  const pieces: string[] = [];
  let inlineBuffer = "";

  const flushInlineBuffer = () => {
    const trimmed = inlineBuffer.replace(/^(?:<br>)+|(?:<br>)+$/g, "");
    if (trimmed.trim()) {
      pieces.push(`<p>${trimmed}</p>`);
    }
    inlineBuffer = "";
  };

  for (const child of Array.from(doc.body.childNodes)) {
    if (child.nodeType === Node.ELEMENT_NODE) {
      const el = child as HTMLElement;
      const t = el.tagName.toLowerCase();
      if (BLOCK_TAGS.has(t)) {
        flushInlineBuffer();
        const blockHtml = sanitizeNode(child, fromClipboard);
        if (blockHtml) pieces.push(blockHtml);
        continue;
      }
    }
    const inlineHtml = sanitizeNode(child, fromClipboard);
    if (inlineHtml) inlineBuffer += inlineHtml;
  }
  flushInlineBuffer();

  const joined = pieces.join("");
  if (!joined) return "";

  const checkDoc = parser.parseFromString(joined, "text/html");
  const textContent = (checkDoc.body.textContent || "").replace(/\u00A0/g, " ").trim();
  const hasMedia = Boolean(checkDoc.body.querySelector("hr, img"));
  if (!textContent && !hasMedia) {
    return "";
  }
  return joined;
}

export function blogContentToEditableHtml(stored: string): string {
  const s = String(stored || "").trim();
  if (!s) return "<p><br></p>";
  if (isRichHtmlBlog(s)) {
    return sanitizeBlogHtml(s) || "<p><br></p>";
  }
  return legacyMarkdownToRichHtml(s) || "<p><br></p>";
}

export function extractPlainTextFromBlog(stored: string): string {
  const s = String(stored || "").trim();
  if (!s) return "";
  const html = isRichHtmlBlog(s) ? sanitizeBlogHtml(s) : legacyMarkdownToRichHtml(s);
  if (!html) return "";
  if (typeof DOMParser === "undefined") {
    return html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  }
  const doc = new DOMParser().parseFromString(html, "text/html");
  const raw = doc.body.textContent || "";
  return raw.replace(/\u200B/g, "").replace(/\s+/g, " ").trim();
}

export function extractLinksFromRichHtml(html: string): RichLinkMatch[] {
  if (!html || typeof DOMParser === "undefined") return [];
  const doc = new DOMParser().parseFromString(sanitizeBlogHtml(html), "text/html");
  const anchors = Array.from(doc.body.querySelectorAll("a"));
  const result: RichLinkMatch[] = [];
  let idx = 0;
  for (const a of anchors) {
    const target = normalizeBlogTargetInput(
      a.getAttribute("data-blog-target") || a.getAttribute("href") || "",
    );
    if (!isSafeBlogTarget(target)) continue;
    const rawVariant = (a.getAttribute("data-blog-cta") || "").trim().toLowerCase();
    const ctaVariant: BlogCtaVariant = VALID_CTA_VARIANTS.has(rawVariant as BlogCtaVariant)
      ? (rawVariant as BlogCtaVariant)
      : "inline";
    result.push({
      index: idx,
      start: idx,
      end: idx,
      label: (a.textContent || "").replace(/\u200B/g, "").trim(),
      target,
      cta: ctaVariant !== "inline",
      ctaVariant,
    });
    idx += 1;
  }
  return result;
}

export function replaceLinkInRichHtml(
  html: string,
  linkIndex: number,
  nextLabel: string,
  nextTarget: string,
  nextVariant?: BlogCtaVariant,
): string {
  if (typeof DOMParser === "undefined") return html;
  const doc = new DOMParser().parseFromString(sanitizeBlogHtml(html), "text/html");
  const safeAnchors = Array.from(doc.body.querySelectorAll("a")).filter((a) =>
    isSafeBlogTarget(
      normalizeBlogTargetInput(a.getAttribute("data-blog-target") || a.getAttribute("href") || ""),
    ),
  );
  const targetEl = safeAnchors[linkIndex];
  if (!targetEl) return html;

  const cleanTarget = normalizeBlogTargetInput(nextTarget) ||
    normalizeBlogTargetInput(targetEl.getAttribute("data-blog-target") || targetEl.getAttribute("href") || "");
  if (isSafeBlogTarget(cleanTarget)) {
    targetEl.setAttribute("href", cleanTarget);
    targetEl.setAttribute("data-blog-target", cleanTarget);
  }

  const currentVariantRaw = (targetEl.getAttribute("data-blog-cta") || "inline").toLowerCase();
  const currentVariant: BlogCtaVariant = VALID_CTA_VARIANTS.has(currentVariantRaw as BlogCtaVariant)
    ? (currentVariantRaw as BlogCtaVariant)
    : "inline";
  const finalVariant = nextVariant ?? currentVariant;

  if (finalVariant === "inline") targetEl.removeAttribute("data-blog-cta");
  else targetEl.setAttribute("data-blog-cta", finalVariant);
  targetEl.setAttribute("class", ctaVariantClass(finalVariant));

  const currentText = (targetEl.textContent || "").replace(/\u200B/g, "").trim();
  const cleanedLabel = nextLabel.replace(/[\r\n]/g, " ").trim();
  if (cleanedLabel && cleanedLabel !== currentText) {
    targetEl.textContent = cleanedLabel;
  }

  return sanitizeBlogHtml(doc.body.innerHTML);
}

export function removeLinkInRichHtml(html: string, linkIndex: number): string {
  if (typeof DOMParser === "undefined") return html;
  const doc = new DOMParser().parseFromString(sanitizeBlogHtml(html), "text/html");
  const safeAnchors = Array.from(doc.body.querySelectorAll("a")).filter((a) =>
    isSafeBlogTarget(
      normalizeBlogTargetInput(a.getAttribute("data-blog-target") || a.getAttribute("href") || ""),
    ),
  );
  const targetEl = safeAnchors[linkIndex];
  if (!targetEl || !targetEl.parentNode) return html;

  while (targetEl.firstChild) {
    targetEl.parentNode.insertBefore(targetEl.firstChild, targetEl);
  }
  targetEl.parentNode.removeChild(targetEl);
  return sanitizeBlogHtml(doc.body.innerHTML);
}

export function styleAttrToReactCss(styleText: string): CSSProperties {
  const css: CSSProperties = {};
  if (!styleText) return css;
  for (const decl of styleText.split(";")) {
    const colon = decl.indexOf(":");
    if (colon === -1) continue;
    const prop = decl.slice(0, colon).trim().toLowerCase();
    const val = decl.slice(colon + 1).trim();
    if (!val) continue;
    if (prop === "color") css.color = val;
    else if (prop === "background-color") css.backgroundColor = val;
    else if (prop === "font-size") css.fontSize = val;
    else if (prop === "font-weight") css.fontWeight = Number(val) || val;
    else if (prop === "font-family") css.fontFamily = val;
    else if (prop === "font-style") css.fontStyle = val as CSSProperties["fontStyle"];
    else if (prop === "text-align") css.textAlign = val as CSSProperties["textAlign"];
    else if (prop === "line-height") css.lineHeight = val;
  }
  return css;
}

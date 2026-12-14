import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { site } from "../../shared/site";
import { copyText } from "../hooks/useCopy";
import { useUi } from "../state/ui";
import type { BlogReferralLinks } from "./types";

const ACTION_TARGET_RE = /^action:(chat|login|register|menu|copy(?::([A-Za-z0-9_-]{1,32}))?)$/i;
export const REF_TARGET_RE = /^ref:(empiredrop|partner|500|stake|kick|telegram)$/i;
const BARE_DOMAIN_RE = /^(?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)+(?:\/[^\s]*)?$/i;

// Order matters: links first, then **bold**, ==highlight==, `code`, and single-*italic*.
const INLINE_TOKEN_RE =
  /\[([^\]\n]{1,120})\]\(([^)\s]{1,300})\)|\*\*([^*\n]{1,160})\*\*|==([^=\n]{1,160})==|`([^`\n]{1,80})`|\*([^*\n]{1,160})\*/g;
const INLINE_LINK_RE = /\[([^\]\n]{1,120})\]\(([^)\s]{1,300})\)/g;

const DEFAULT_EMPIREDROP_URL =
  site.partners.find((p) => p.id === "empiredrop")?.url || "https://empiredrop.com/c/KDEENOFF";
const DEFAULT_PARTNER_NAME = site.partners[0]?.name || "500 Casino";

export const DEFAULT_BLOG_REFERRALS: BlogReferralLinks = {
  promoCode: site.promoCode,
  partnerName: DEFAULT_PARTNER_NAME,
  partnerUrl: site.referralUrl,
  empiredropUrl: DEFAULT_EMPIREDROP_URL,
  kickUrl: site.kickUrl,
  telegramUrl: site.telegramUrl,
};

export type BlogAction =
  | { kind: "chat" }
  | { kind: "login" }
  | { kind: "register" }
  | { kind: "menu" }
  | { kind: "copy"; code: string };

export interface InlineLinkSegment {
  index: number;
  start: number;
  end: number;
  label: string;
  target: string;
  cta: boolean;
}

function parseLinkLabel(rawLabel: string): { label: string; cta: boolean } {
  if (rawLabel.startsWith("!")) {
    const clean = rawLabel.slice(1).trim();
    return { label: clean || rawLabel, cta: Boolean(clean) };
  }
  if (/^btn:/i.test(rawLabel)) {
    const clean = rawLabel.slice(4).trim();
    return { label: clean || rawLabel, cta: Boolean(clean) };
  }
  return { label: rawLabel, cta: false };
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

export function resolveBlogReferralTarget(
  raw: string,
  referrals?: Partial<BlogReferralLinks>,
): string | null {
  const m = REF_TARGET_RE.exec(raw.trim());
  if (!m) return null;
  const key = m[1].toLowerCase();
  const merged = { ...DEFAULT_BLOG_REFERRALS, ...referrals };
  if (key === "empiredrop") return merged.empiredropUrl || DEFAULT_BLOG_REFERRALS.empiredropUrl;
  if (key === "partner" || key === "500" || key === "stake") {
    return merged.partnerUrl || DEFAULT_BLOG_REFERRALS.partnerUrl;
  }
  if (key === "kick") return merged.kickUrl || DEFAULT_BLOG_REFERRALS.kickUrl;
  if (key === "telegram") return merged.telegramUrl || DEFAULT_BLOG_REFERRALS.telegramUrl;
  return null;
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

export function describeBlogTarget(raw: string, referrals?: Partial<BlogReferralLinks>): string {
  const s = raw.trim();
  const refMatch = REF_TARGET_RE.exec(s);
  if (refMatch) {
    const key = refMatch[1].toLowerCase();
    const resolved = resolveBlogReferralTarget(s, referrals);
    if (key === "empiredrop") return `Referral: EmpireDrop (${resolved})`;
    if (key === "kick") return `Social: Kick (${resolved})`;
    if (key === "telegram") return `Social: Telegram (${resolved})`;
    return `Referral: ${referrals?.partnerName || DEFAULT_PARTNER_NAME} (${resolved})`;
  }
  const action = parseBlogAction(s);
  if (action) {
    if (action.kind === "chat") return "Button: Open Gamble Chat";
    if (action.kind === "login") return "Button: Sign In";
    if (action.kind === "register") return "Button: Register";
    if (action.kind === "menu") return "Button: Open Menu";
    if (action.kind === "copy") return `Button: Copy ${action.code}`;
  }
  if (isInternalBlogUrl(s)) return `Page: ${s}`;
  if (/^https?:\/\//i.test(s)) return `External: ${s}`;
  return s;
}

export function extractInlineLinks(text: string): InlineLinkSegment[] {
  const source = String(text || "");
  const list: InlineLinkSegment[] = [];
  INLINE_LINK_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  let idx = 0;
  while ((m = INLINE_LINK_RE.exec(source))) {
    const { label, cta } = parseLinkLabel(m[1]);
    const target = m[2];
    if (!isSafeBlogTarget(target)) continue;
    list.push({
      index: idx++,
      start: m.index,
      end: m.index + m[0].length,
      label,
      target,
      cta,
    });
  }
  return list;
}

export function replaceInlineLinkAt(
  text: string,
  seg: InlineLinkSegment,
  nextLabel: string,
  nextTarget: string,
  nextCta?: boolean,
): string {
  const cleaned = nextLabel.replace(/[\[\]\r\n]/g, "").trim();
  const display = cleaned.replace(/^!/, "").replace(/^btn:/i, "").trim() || seg.label;
  const useCta = nextCta !== undefined ? nextCta : seg.cta;
  const finalLabel = useCta ? `!${display}` : display;
  const cleanTarget = nextTarget.trim() || seg.target;
  return `${text.slice(0, seg.start)}[${finalLabel}](${cleanTarget})${text.slice(seg.end)}`;
}

export function removeInlineLinkAt(text: string, seg: InlineLinkSegment): string {
  return `${text.slice(0, seg.start)}${seg.label}${text.slice(seg.end)}`;
}

function ExternalMicroIcon() {
  return (
    <svg
      className="blog-inline-link__icon"
      width={11}
      height={11}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M7 17 17 7" />
      <path d="M8 7h9v9" />
    </svg>
  );
}

function CopyMicroIcon({ copied }: { copied: boolean }) {
  if (copied) {
    return (
      <svg
        className="blog-inline-link__icon"
        width={11}
        height={11}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2.7}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        focusable="false"
      >
        <polyline points="20 6 9 17 4 12" />
      </svg>
    );
  }
  return (
    <svg
      className="blog-inline-link__icon"
      width={11}
      height={11}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.3}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <rect x={9} y={9} width={13} height={13} rx={2} ry={2} />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </svg>
  );
}

function ActionInlineButton({
  label,
  action,
  cta,
}: {
  label: string;
  action: BlogAction;
  cta: boolean;
}) {
  const { setChat, setChatMode, setDrawer, openAuthModal } = useUi();
  const [copied, setCopied] = useState(false);
  const timer = useRef(0);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const handleClick = () => {
    if (action.kind === "chat") {
      setChatMode("gamble");
      setChat(true);
      return;
    }
    if (action.kind === "login") {
      openAuthModal("login");
      return;
    }
    if (action.kind === "register") {
      openAuthModal("register");
      return;
    }
    if (action.kind === "menu") {
      setDrawer(true);
      return;
    }
    if (action.kind === "copy") {
      void copyText(action.code);
      setCopied(true);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setCopied(false), 1600);
    }
  };

  const cls = [
    "blog-inline-link",
    "blog-inline-link--btn",
    cta ? "blog-inline-link--cta" : "",
    action.kind === "copy" ? "blog-inline-link--copy" : "",
    copied ? "is-copied" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <button
      type="button"
      className={cls}
      onClick={handleClick}
      title={action.kind === "copy" ? `Copy ${action.code}` : describeBlogTarget(`action:${action.kind}`)}
    >
      <span>{copied && action.kind === "copy" ? `${label} (copied)` : label}</span>
      {action.kind === "copy" && <CopyMicroIcon copied={copied} />}
    </button>
  );
}

function renderInlineTarget(
  key: string,
  rawLabel: string,
  rawTarget: string,
  preview: boolean,
  referrals?: Partial<BlogReferralLinks>,
): ReactNode {
  const { label, cta } = parseLinkLabel(rawLabel);
  const resolvedRef = resolveBlogReferralTarget(rawTarget, referrals);
  const target = resolvedRef || rawTarget.trim();
  const isExternal = !isInternalBlogUrl(target) && !parseBlogAction(target);
  const baseClass = [
    "blog-inline-link",
    cta ? "blog-inline-link--cta" : "",
    isExternal ? "blog-inline-link--ext" : "",
  ]
    .filter(Boolean)
    .join(" ");

  if (preview) {
    const action = parseBlogAction(target);
    return (
      <span
        key={key}
        className={`${baseClass}${action?.kind === "copy" ? " blog-inline-link--copy" : ""}`}
        title={describeBlogTarget(rawTarget, referrals)}
      >
        <span>{label}</span>
        {isExternal && <ExternalMicroIcon />}
        {action?.kind === "copy" && <CopyMicroIcon copied={false} />}
      </span>
    );
  }

  const action = parseBlogAction(target);
  if (action) {
    return <ActionInlineButton key={key} label={label} action={action} cta={cta} />;
  }
  if (isInternalBlogUrl(target)) {
    return (
      <Link key={key} className={baseClass} to={target}>
        <span>{label}</span>
      </Link>
    );
  }
  return (
    <a
      key={key}
      className={baseClass}
      href={target}
      target="_blank"
      rel="noopener noreferrer"
    >
      <span>{label}</span>
      <ExternalMicroIcon />
    </a>
  );
}

function renderInlineTokens(
  line: string,
  preview: boolean,
  referrals: Partial<BlogReferralLinks> | undefined,
  keyPrefix: string,
  onLinkFound?: () => void,
): ReactNode[] {
  INLINE_TOKEN_RE.lastIndex = 0;
  const parts: ReactNode[] = [];
  let last = 0;
  let match: RegExpExecArray | null;
  let seq = 0;

  while ((match = INLINE_TOKEN_RE.exec(line))) {
    if (match.index > last) {
      parts.push(line.slice(last, match.index));
    }
    if (match[1] !== undefined && match[2] !== undefined) {
      const rawLabel = match[1];
      const target = match[2];
      if (isSafeBlogTarget(target)) {
        onLinkFound?.();
        parts.push(renderInlineTarget(`${keyPrefix}-lnk-${seq++}`, rawLabel, target, preview, referrals));
      } else {
        parts.push(parseLinkLabel(rawLabel).label);
      }
    } else if (match[3] !== undefined) {
      parts.push(
        <strong key={`${keyPrefix}-b-${seq++}`} className="blog-inline-strong">
          {match[3]}
        </strong>,
      );
    } else if (match[4] !== undefined) {
      parts.push(
        <mark key={`${keyPrefix}-m-${seq++}`} className="blog-inline-mark">
          {match[4]}
        </mark>,
      );
    } else if (match[5] !== undefined) {
      parts.push(
        <code key={`${keyPrefix}-c-${seq++}`} className="blog-inline-code">
          {match[5]}
        </code>,
      );
    } else if (match[6] !== undefined) {
      parts.push(
        <em key={`${keyPrefix}-i-${seq++}`} className="blog-inline-em">
          {match[6]}
        </em>,
      );
    }
    last = match.index + match[0].length;
  }

  if (last < line.length) {
    parts.push(line.slice(last));
  }
  return parts;
}

type RichBlock =
  | { kind: "hr" }
  | { kind: "heading"; text: string }
  | { kind: "quote"; lines: string[] }
  | { kind: "ul"; items: string[] }
  | { kind: "ol"; items: { num: string; text: string }[] }
  | { kind: "paragraph"; lines: string[] };

const HEADING_RE = /^#{1,3}\s+(.+)$/;
const HR_RE = /^(?:---|\*\*\*)$/;
const QUOTE_RE = /^>\s?(.*)$/;
const BULLET_RE = /^(?:[-*•])\s+(.+)$/;
const ORDERED_RE = /^(\d+)\.\s+(.+)$/;

function parseRichBlocks(source: string): RichBlock[] {
  const lines = source.replace(/\r\n/g, "\n").split("\n");
  const blocks: RichBlock[] = [];
  let i = 0;

  while (i < lines.length) {
    const raw = lines[i];
    const trimmed = raw.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    if (HR_RE.test(trimmed)) {
      blocks.push({ kind: "hr" });
      i += 1;
      continue;
    }

    const headingMatch = HEADING_RE.exec(trimmed);
    if (headingMatch) {
      blocks.push({ kind: "heading", text: headingMatch[1].trim() });
      i += 1;
      continue;
    }

    if (QUOTE_RE.test(trimmed)) {
      const quoteLines: string[] = [];
      while (i < lines.length) {
        const qm = QUOTE_RE.exec(lines[i].trim());
        if (!qm) break;
        quoteLines.push(qm[1]);
        i += 1;
      }
      blocks.push({ kind: "quote", lines: quoteLines });
      continue;
    }

    if (BULLET_RE.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length) {
        const bm = BULLET_RE.exec(lines[i].trim());
        if (!bm) break;
        items.push(bm[1].trim());
        i += 1;
      }
      blocks.push({ kind: "ul", items });
      continue;
    }

    if (ORDERED_RE.test(trimmed)) {
      const items: { num: string; text: string }[] = [];
      while (i < lines.length) {
        const om = ORDERED_RE.exec(lines[i].trim());
        if (!om) break;
        items.push({ num: om[1], text: om[2].trim() });
        i += 1;
      }
      blocks.push({ kind: "ol", items });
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
      paraLines.push(cur);
      i += 1;
    }
    if (paraLines.length > 0) {
      blocks.push({ kind: "paragraph", lines: paraLines });
    }
  }

  return blocks;
}

export function BlogRichText({
  text,
  fallbackCtaLabel = "",
  fallbackCtaUrl = "",
  referrals,
  preview = false,
}: {
  text: string;
  fallbackCtaLabel?: string;
  fallbackCtaUrl?: string;
  referrals?: Partial<BlogReferralLinks>;
  preview?: boolean;
}) {
  const source = String(text || "");
  const fallbackUrl = fallbackCtaUrl.trim();
  const fallbackLabel = fallbackCtaLabel.trim();

  let hasInlineLinks = false;
  const markLink = () => {
    hasInlineLinks = true;
  };

  const blocks = parseRichBlocks(source);

  // Legacy compatibility: if a card has cta_url but no inline [word](target) tokens yet,
  // highlight matching label words inside plain single-paragraph text or append the CTA inline.
  const firstBlock = blocks.length === 1 ? blocks[0] : null;
  if (
    fallbackUrl &&
    isSafeBlogTarget(fallbackUrl) &&
    fallbackLabel &&
    firstBlock &&
    firstBlock.kind === "paragraph" &&
    firstBlock.lines.length === 1
  ) {
    const line = firstBlock.lines[0];
    const hasMarkup =
      INLINE_LINK_RE.test(line) || /\*\*[^*\n]+\*\*|==[^=\n]+==|`[^`\n]+`|\*[^*\n]+\*/.test(line);
    INLINE_LINK_RE.lastIndex = 0;
    if (!hasMarkup) {
      const lower = line.toLowerCase();
      const needle = fallbackLabel.toLowerCase();
      const hit = lower.indexOf(needle);
      if (hit !== -1) {
        const before = line.slice(0, hit);
        const exact = line.slice(hit, hit + fallbackLabel.length);
        const after = line.slice(hit + fallbackLabel.length);
        return (
          <p className="blog-note__text">
            {before}
            {renderInlineTarget("fb-match", exact, fallbackUrl, preview, referrals)}
            {after}
          </p>
        );
      }
    }
  }

  const renderedBlocks = blocks.map((block, bIdx) => {
    const key = `blk-${bIdx}`;
    if (block.kind === "hr") {
      return <hr key={key} className="blog-rich-hr" />;
    }
    if (block.kind === "heading") {
      return (
        <h3 key={key} className="blog-rich-heading">
          {renderInlineTokens(block.text, preview, referrals, key, markLink)}
        </h3>
      );
    }
    if (block.kind === "quote") {
      return (
        <blockquote key={key} className="blog-rich-quote">
          {block.lines.map((line, lIdx) => (
            <Fragment key={`${key}-ql-${lIdx}`}>
              {lIdx > 0 && <br />}
              {renderInlineTokens(line, preview, referrals, `${key}-q-${lIdx}`, markLink)}
            </Fragment>
          ))}
        </blockquote>
      );
    }
    if (block.kind === "ul") {
      return (
        <ul key={key} className="blog-rich-list">
          {block.items.map((item, idx) => (
            <li key={`${key}-li-${idx}`}>
              <span>{renderInlineTokens(item, preview, referrals, `${key}-li-${idx}`, markLink)}</span>
            </li>
          ))}
        </ul>
      );
    }
    if (block.kind === "ol") {
      return (
        <ol key={key} className="blog-rich-olist">
          {block.items.map((item, idx) => (
            <li key={`${key}-ol-${idx}`}>
              <span className="blog-rich-olist__num">{item.num}</span>
              <span>
                {renderInlineTokens(item.text, preview, referrals, `${key}-ol-${idx}`, markLink)}
              </span>
            </li>
          ))}
        </ol>
      );
    }
    return (
      <p key={key} className="blog-note__text">
        {block.lines.map((line, lIdx) => (
          <Fragment key={`${key}-pl-${lIdx}`}>
            {lIdx > 0 && <br />}
            {renderInlineTokens(line, preview, referrals, `${key}-p-${lIdx}`, markLink)}
          </Fragment>
        ))}
      </p>
    );
  });

  if (!hasInlineLinks && fallbackUrl && isSafeBlogTarget(fallbackUrl)) {
    if (!source.trim()) {
      const label = fallbackLabel || "Learn more";
      return (
        <p className="blog-note__text">
          {renderInlineTarget("fb-only", label, fallbackUrl, preview, referrals)}
        </p>
      );
    }
    if (fallbackLabel) {
      return (
        <>
          {renderedBlocks}
          <p className="blog-note__text">
            {renderInlineTarget("fb-tail", fallbackLabel, fallbackUrl, preview, referrals)}
          </p>
        </>
      );
    }
  }

  return <>{renderedBlocks}</>;
}

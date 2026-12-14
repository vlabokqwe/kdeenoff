import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { copyText } from "../hooks/useCopy";
import { useUi } from "../state/ui";

const ACTION_TARGET_RE = /^action:(chat|login|register|menu|copy(?::([A-Za-z0-9_-]{1,32}))?)$/i;
const INLINE_TOKEN_RE = /\[([^\]\n]{1,120})\]\(([^)\s]{1,300})\)|\*\*([^*\n]{1,160})\*\*/g;
const INLINE_LINK_RE = /\[([^\]\n]{1,120})\]\(([^)\s]{1,300})\)/g;

export type NewsAction =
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
}

export function isInternalNewsUrl(url: string): boolean {
  return url.startsWith("/") && !url.startsWith("//");
}

export function parseNewsAction(raw: string): NewsAction | null {
  const m = ACTION_TARGET_RE.exec(raw.trim());
  if (!m) return null;
  const cmd = m[1].toLowerCase();
  if (cmd === "chat") return { kind: "chat" };
  if (cmd === "login") return { kind: "login" };
  if (cmd === "register") return { kind: "register" };
  if (cmd === "menu") return { kind: "menu" };
  if (cmd.startsWith("copy")) {
    return { kind: "copy", code: (m[2] || "KDEENOFF").trim() };
  }
  return null;
}

export function isSafeNewsTarget(raw: string): boolean {
  const s = raw.trim();
  if (!s) return false;
  if (isInternalNewsUrl(s)) return true;
  if (/^https?:\/\//i.test(s)) return true;
  return parseNewsAction(s) !== null;
}

export function describeNewsTarget(raw: string): string {
  const s = raw.trim();
  const action = parseNewsAction(s);
  if (action) {
    if (action.kind === "chat") return "Button: Open Chat";
    if (action.kind === "login") return "Button: Sign In";
    if (action.kind === "register") return "Button: Register";
    if (action.kind === "menu") return "Button: Open Menu";
    if (action.kind === "copy") return `Button: Copy ${action.code}`;
  }
  if (isInternalNewsUrl(s)) return `Page: ${s}`;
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
    const label = m[1];
    const target = m[2];
    if (!isSafeNewsTarget(target)) continue;
    list.push({
      index: idx++,
      start: m.index,
      end: m.index + m[0].length,
      label,
      target,
    });
  }
  return list;
}

export function replaceInlineLinkAt(
  text: string,
  seg: InlineLinkSegment,
  nextLabel: string,
  nextTarget: string,
): string {
  const cleanLabel = nextLabel.replace(/[\[\]\r\n]/g, "").trim() || seg.label;
  const cleanTarget = nextTarget.trim() || seg.target;
  return `${text.slice(0, seg.start)}[${cleanLabel}](${cleanTarget})${text.slice(seg.end)}`;
}

export function removeInlineLinkAt(text: string, seg: InlineLinkSegment): string {
  return `${text.slice(0, seg.start)}${seg.label}${text.slice(seg.end)}`;
}

function ActionInlineButton({
  label,
  action,
}: {
  label: string;
  action: NewsAction;
}) {
  const { setChat, setDrawer, openAuthModal } = useUi();
  const [copied, setCopied] = useState(false);
  const timer = useRef(0);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const handleClick = () => {
    if (action.kind === "chat") {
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

  return (
    <button
      type="button"
      className={`news-inline-link news-inline-link--btn${copied ? " is-copied" : ""}`}
      onClick={handleClick}
      title={action.kind === "copy" ? `Copy ${action.code}` : describeNewsTarget(`action:${action.kind}`)}
    >
      {copied && action.kind === "copy" ? `${label} (copied)` : label}
    </button>
  );
}

function renderInlineTarget(
  key: string,
  label: string,
  target: string,
  preview: boolean,
): ReactNode {
  if (preview) {
    return (
      <span key={key} className="news-inline-link" title={describeNewsTarget(target)}>
        {label}
      </span>
    );
  }
  const action = parseNewsAction(target);
  if (action) {
    return <ActionInlineButton key={key} label={label} action={action} />;
  }
  if (isInternalNewsUrl(target)) {
    return (
      <Link key={key} className="news-inline-link" to={target}>
        {label}
      </Link>
    );
  }
  return (
    <a
      key={key}
      className="news-inline-link"
      href={target}
      target="_blank"
      rel="noopener noreferrer"
    >
      {label}
    </a>
  );
}

export function NewsRichText({
  text,
  fallbackCtaLabel = "",
  fallbackCtaUrl = "",
  preview = false,
}: {
  text: string;
  fallbackCtaLabel?: string;
  fallbackCtaUrl?: string;
  preview?: boolean;
}) {
  const source = String(text || "");
  const fallbackUrl = fallbackCtaUrl.trim();
  const fallbackLabel = fallbackCtaLabel.trim();

  // Tokenize inline [word](target) and **bold** spans safely as React nodes.
  INLINE_TOKEN_RE.lastIndex = 0;
  const parts: ReactNode[] = [];
  let last = 0;
  let hasInlineLinks = false;
  let match: RegExpExecArray | null;
  let seq = 0;

  while ((match = INLINE_TOKEN_RE.exec(source))) {
    if (match.index > last) {
      parts.push(source.slice(last, match.index));
    }
    if (match[1] !== undefined && match[2] !== undefined) {
      const label = match[1];
      const target = match[2];
      if (isSafeNewsTarget(target)) {
        hasInlineLinks = true;
        parts.push(renderInlineTarget(`lnk-${seq++}`, label, target, preview));
      } else {
        parts.push(label);
      }
    } else if (match[3] !== undefined) {
      parts.push(
        <strong key={`b-${seq++}`} className="news-inline-strong">
          {match[3]}
        </strong>,
      );
    }
    last = match.index + match[0].length;
  }
  if (last < source.length) {
    parts.push(source.slice(last));
  }

  // Legacy compatibility: if a card has cta_url but no inline [word](target) tokens yet,
  // highlight matching label words inside the text or append the highlighted phrase inline.
  if (!hasInlineLinks && fallbackUrl && isSafeNewsTarget(fallbackUrl)) {
    if (!source.trim()) {
      const label = fallbackLabel || "Learn more";
      return <>{renderInlineTarget("fb-only", label, fallbackUrl, preview)}</>;
    }
    if (fallbackLabel) {
      const lower = source.toLowerCase();
      const needle = fallbackLabel.toLowerCase();
      const hit = lower.indexOf(needle);
      if (hit !== -1 && parts.length === 1 && typeof parts[0] === "string") {
        const before = source.slice(0, hit);
        const exact = source.slice(hit, hit + fallbackLabel.length);
        const after = source.slice(hit + fallbackLabel.length);
        return (
          <>
            {before}
            {renderInlineTarget("fb-match", exact, fallbackUrl, preview)}
            {after}
          </>
        );
      }
      return (
        <>
          {parts}{" "}
          {renderInlineTarget("fb-tail", fallbackLabel, fallbackUrl, preview)}
        </>
      );
    }
  }

  return <>{parts}</>;
}

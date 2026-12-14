import type { ReactNode } from "react";

const EMOTE_RE = /\[emote:(\d+):([^\]]+)\]/g;

export function kickColor(value: string | undefined): string {
  if (!value || !/^#[0-9a-fA-F]{6}$/.test(value)) return "";
  const r = parseInt(value.slice(1, 3), 16);
  const g = parseInt(value.slice(3, 5), 16);
  const b = parseInt(value.slice(5, 7), 16);
  const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  if (lum <= 0.62) return value;
  const scale = 0.55 / lum;
  const hex = (n: number) =>
    Math.max(0, Math.min(255, Math.round(n * scale)))
      .toString(16)
      .padStart(2, "0");
  return `#${hex(r)}${hex(g)}${hex(b)}`;
}

export function renderKickContent(text: string | undefined): ReactNode[] {
  const source = String(text || "");
  EMOTE_RE.lastIndex = 0;
  const parts: ReactNode[] = [];
  let last = 0;
  let match: RegExpExecArray | null;
  let key = 0;
  while ((match = EMOTE_RE.exec(source))) {
    if (match.index > last) {
      parts.push(source.slice(last, match.index));
    }
    parts.push(
      <img
        key={`emote-${key++}`}
        className="kick-chat__emote"
        alt={match[2]}
        src={`https://files.kick.com/emotes/${match[1]}/fullsize`}
        width={28}
        height={28}
      />,
    );
    last = match.index + match[0].length;
  }
  if (last < source.length) {
    parts.push(source.slice(last));
  }
  return parts;
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function renderMentionsInSegment(
  segment: string,
  viewerNameLower: string,
  sortedKnown: readonly string[],
  onMentionClick: ((name: string) => void) | undefined,
  keyPrefix: string,
): ReactNode[] {
  if (!segment.includes("@")) return [segment];

  const knownAlternation =
    sortedKnown.length > 0 ? `${sortedKnown.map(escapeRegExp).join("|")}|` : "";
  const mentionRe = new RegExp(
    `(^|[\\s(])@(${knownAlternation}[A-Za-z0-9_.-]{2,32})(?=$|[\\s.,!?:;)'"\\]])`,
    "gi",
  );

  const out: ReactNode[] = [];
  let last = 0;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = mentionRe.exec(segment))) {
    const prefix = match[1];
    const mentionName = match[2];
    const atPos = match.index + prefix.length;
    if (atPos > last) {
      out.push(segment.slice(last, atPos));
    }
    const isMe = Boolean(viewerNameLower && mentionName.toLowerCase() === viewerNameLower);
    const cls = `rchat-mention${isMe ? " rchat-mention--me" : ""}`;
    if (onMentionClick) {
      out.push(
        <button
          key={`${keyPrefix}-m-${idx++}`}
          type="button"
          className={cls}
          onClick={() => onMentionClick(mentionName)}
        >
          @{mentionName}
        </button>,
      );
    } else {
      out.push(
        <span key={`${keyPrefix}-m-${idx++}`} className={cls}>
          @{mentionName}
        </span>,
      );
    }
    last = match.index + match[0].length;
  }

  if (last < segment.length) {
    out.push(segment.slice(last));
  }
  return out;
}

export function renderRefChatContent(
  text: string | undefined,
  opts?: {
    viewerName?: string;
    knownNames?: readonly string[];
    onMentionClick?: (name: string) => void;
  },
): ReactNode[] {
  const source = String(text || "");
  if (!source) return [];

  const viewerNameLower = String(opts?.viewerName || "").trim().toLowerCase();
  const sortedKnown = Array.from(
    new Set((opts?.knownNames || []).map((n) => n.trim()).filter((n) => n.length >= 2)),
  ).sort((a, b) => b.length - a.length);

  EMOTE_RE.lastIndex = 0;
  const parts: ReactNode[] = [];
  let last = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = EMOTE_RE.exec(source))) {
    if (match.index > last) {
      parts.push(
        ...renderMentionsInSegment(
          source.slice(last, match.index),
          viewerNameLower,
          sortedKnown,
          opts?.onMentionClick,
          `seg-${key++}`,
        ),
      );
    }
    parts.push(
      <img
        key={`emote-${key++}`}
        className="kick-chat__emote"
        alt={match[2]}
        src={`https://files.kick.com/emotes/${match[1]}/fullsize`}
        width={28}
        height={28}
      />,
    );
    last = match.index + match[0].length;
  }

  if (last < source.length) {
    parts.push(
      ...renderMentionsInSegment(
        source.slice(last),
        viewerNameLower,
        sortedKnown,
        opts?.onMentionClick,
        `seg-${key++}`,
      ),
    );
  }

  return parts;
}

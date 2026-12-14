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

export type AdminPermission =
  | "overview"
  | "leaderboards"
  | "raffles"
  | "blog"
  | "chat_moderate"
  | "chat_studio"
  | "users"
  | "settings"
  | "audit";

export interface PermissionCatalogItem {
  key: AdminPermission;
  label: string;
  description: string;
}

export const PERMISSION_CATALOG: readonly PermissionCatalogItem[] = [
  {
    key: "raffles",
    label: "Raffles & Streamer Overlay",
    description:
      "Create, edit, spin, eliminate, and reroll raffles on /raffles/ and in Raffles Studio, plus ban/unban raffle entrants.",
  },
  {
    key: "chat_moderate",
    label: "Edit & Moderate Gamble Chat",
    description:
      "Edit message text, pin/unpin, and delete messages in Gamble Chat, plus bypass chat wager and read-only lock gates.",
  },
  {
    key: "chat_studio",
    label: "Gamble Chat Studio & Settings",
    description:
      "Send messages as personas, manage personas, clear chat history, and edit Gamble Chat wager-gate & lock settings.",
  },
  {
    key: "blog",
    label: "Channel Blog Studio",
    description:
      "Publish, edit, reorder, and hide blog cards, upload media, and edit the /blog/ page header.",
  },
  {
    key: "leaderboards",
    label: "Leaderboards & Race Studio",
    description:
      "Create and edit wager races, manage contenders, import CSV standings, run partner sync, and edit spot payouts.",
  },
  {
    key: "users",
    label: "Users & Chat Access",
    description:
      "Inspect community accounts, grant manual chat access or mute users in Gamble Chat, update partner usernames, and revoke sessions.",
  },
  {
    key: "settings",
    label: "Site Settings",
    description:
      "Update global promo codes, partner signup links, home card visibility, and stream community links.",
  },
  {
    key: "overview",
    label: "Overview & Telemetry",
    description:
      "View command center KPIs, 14-day activity charts, race performance, and top contenders.",
  },
  {
    key: "audit",
    label: "Audit Log",
    description:
      "Inspect, filter, and export the administrative security and operations audit trail.",
  },
] as const;

export const ALL_ADMIN_PERMISSIONS: readonly AdminPermission[] = PERMISSION_CATALOG.map((p) => p.key);
const PERMISSION_SET = new Set<string>(ALL_ADMIN_PERMISSIONS);

export const ROLE_SLUG_RE = /^[a-z][a-z0-9_-]{1,31}$/;
export const LOCKED_ROLE_SLUGS = new Set(["player", "admin"]);

export interface RoleRecord {
  slug: string;
  name: string;
  description: string;
  badge: string;
  color: string;
  permissions: AdminPermission[];
  isSystem: boolean;
  isLocked: boolean;
  sortOrder: number;
  userCount?: number;
  createdAt?: number;
  updatedAt?: number;
}

export function toRoleSlug(raw: unknown): string {
  const s = String(raw || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^[-_]+|[-_]+$/g, "")
    .slice(0, 32)
    .replace(/[-_]+$/g, "");
  return s;
}

export function cleanRoleBadge(raw: unknown): string {
  return String(raw ?? "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9 _-]+/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 16);
}

export function cleanRoleColor(raw: unknown): string {
  const s = String(raw ?? "").trim();
  return /^#[0-9a-fA-F]{6}$/.test(s) ? s : "";
}

export function parsePermissionsList(raw: unknown): AdminPermission[] {
  let list: unknown[] = [];
  if (Array.isArray(raw)) {
    list = raw;
  } else if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (trimmed) {
      try {
        const parsed: unknown = JSON.parse(trimmed);
        if (Array.isArray(parsed)) list = parsed;
      } catch {
        list = [];
      }
    }
  }
  const selected = new Set<string>();
  for (const item of list) {
    const rawKey = String(item ?? "").trim();
    const key = rawKey === "news" ? "blog" : rawKey;
    if (PERMISSION_SET.has(key)) selected.add(key);
  }
  return ALL_ADMIN_PERMISSIONS.filter((p) => selected.has(p));
}

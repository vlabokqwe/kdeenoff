/**
 * Ref Chat.
 *   GET  /api/chat/ref                 -> latest messages + eligibility + settings + mentionables + customStickers
 *   GET  /api/chat/ref?before=:id      -> older history page before message :id ({ messages, hasMore })
 *   POST /api/chat/ref                 -> send message (text, reply, image/GIF/sticker, @mentions)
 *   GET  /api/chat/ref/gifs            -> live internet GIFs (7TV + optional KLIPY/GIPHY) + custom GIFs
 *   GET  /api/chat/ref/stickers        -> open-source sticker packs (Blobcat + Fluent 3D) + custom stickers
 *   GET  /api/chat/ref/pack/:pack/:file -> serve open-source sticker pack assets
 *   POST /api/chat/ref/media           -> upload image or animated GIF
 *   GET  /api/chat/ref/media/:mediaId  -> serve uploaded media bytes
 *   POST /api/chat/ref/:id/reactions   -> toggle Discord/internet message reaction
 *   PATCH /api/chat/ref/:id            -> staff edit / pin message
 *   DELETE /api/chat/ref/:id           -> staff delete message
 *   /api/admin/chat/*                  -> admin studio (send as persona, catalog, personas, moderation, settings)
 */
import { Injectable } from "@nestjs/common";
import type { Request } from "express";
import { AccessService } from "../access/access.service";
import { cleanRoleBadge } from "../access/roles";
import { type Actor, AuditService } from "../audit/audit.module";
import { verifyCsrf, verifySameOrigin } from "../common/csrf";
import { readBody } from "../common/http/read-body";
import { searchParams } from "../common/http/request";
import {
  type HttpResult,
  badRequest,
  forbidden,
  jsonResponse,
  methodNotAllowed,
  notFound,
} from "../common/http/response";
import { asBool, asInt, asTrimmed, extractPromoCode } from "../common/validation";
import { AppConfig } from "../config/app-config";
import { DatabaseService, type BoundStatement, type Row } from "../database/database.service";
import { buildLeaderboardAvatarUrl } from "../leaderboards/lb-avatar";
import { SessionService } from "../session/session.service";
import {
  buildReplyPreview,
  type ChatMediaKind,
  cleanChatMediaKind,
  cleanChatMediaUrl,
  cleanReactionMediaUrl,
  extractMentions,
  getDiscordQuickReaction,
  GIF_CATEGORY_QUERIES,
  matchesChatImageMagic,
  translateMediaQuery,
} from "./ref-chat-catalog";
import { queryOpenStickers, readOpenStickerPackAsset } from "./ref-chat-open-stickers";
import { RefChatAiService, type AiPreviewAction } from "./ref-chat-ai.service";
import { parsePersonaStyle, serializePersonaStyle } from "./ref-chat-ai-catalog";

export type EligibilityReason =
  | "eligible"
  | "admin"
  | "manual_allow"
  | "not_signed_in"
  | "no_partner_username"
  | "insufficient_wager"
  | "chat_locked"
  | "muted";

export type GifProviderMode = "auto" | "klipy" | "giphy" | "none";

export interface RefChatSettings {
  promoCode: string;
  minWageredCents: number;
  locked: boolean;
  autoSimEnabled: boolean;
  autoSimIntervalSec: number;
  gifProvider: GifProviderMode;
  gifApiKey: string;
}

export interface ReplyPayload {
  id: number;
  author_name: string;
  author_avatar: string;
  author_color: string;
  preview: string;
  media_kind: string;
  deleted: boolean;
}

export interface ReactionPayload {
  key: string;
  label: string;
  url: string;
  count: number;
  reacted: boolean;
  users: string[];
}

export interface MentionableUser {
  name: string;
  avatar: string;
  color: string;
  badge: string;
}

export interface CatalogItemPayload {
  id: number;
  kind: "gif" | "sticker";
  title: string;
  tags: string;
  category: string;
  url: string;
  preview_url: string;
  sort_order: number;
  created_at: number;
}

export interface GifSearchItem {
  id: string;
  title: string;
  category: string;
  tags: string;
  url: string;
  previewUrl: string;
  source: "custom" | "7tv" | "klipy" | "giphy";
}

export interface StickerSearchItem {
  id: string;
  title: string;
  tags: string;
  url: string;
  previewUrl: string;
  pack?: string;
  source: "custom" | "pack";
}

const CHAT_SETTING_KEYS = [
  "promo_code",
  "ref_chat_min_wagered_cents",
  "ref_chat_locked",
  "ref_chat_auto_sim_enabled",
  "ref_chat_auto_sim_interval_sec",
  "ref_chat_gif_provider",
  "ref_chat_gif_api_key",
] as const;

const SIM_CHAT_LINES = [
  "Anyone grinding the leaderboard today? Numbers are moving fast.",
  "Just checked the latest channel blog — hype for tonight's stream!",
  "Make sure your partner username is saved in Account Settings before the next raffle.",
  "Good luck on the spins tonight everyone!",
  "Who is leading the race right now?",
  "Code KDEENOFF gang checking in — let's hit a max win tonight!",
  "Waiting for the bonus hunt to start on Kick.",
  "That last raffle spin was so close!",
] as const;

const MEDIA_DATA_URL_RE = /^data:(image\/(?:webp|png|jpeg|gif));base64,([A-Za-z0-9+/=]+)$/;
const REACTION_KEY_RE = /^[A-Za-z0-9:_-]{2,64}$/;
const MAX_CHAT_MEDIA_BYTES = 1_850_000;
const MAX_REACTIONS_PER_MSG = 12;
const MEDIA_CACHE_TTL_MS = 120_000;
/** Latest messages returned by the main chat read. */
const CHAT_LATEST_LIMIT = 80;
/** Page size for scroll-back history (`GET /api/chat/ref?before=<id>`). */
const CHAT_HISTORY_PAGE = 60;
/** History retention: once the log grows past the high-water mark it is trimmed to the keep size. */
const CHAT_TRIM_HIGH_WATER = 6000;
const CHAT_TRIM_KEEP = 5000;

function cleanColor(raw: unknown): string {
  const s = asTrimmed(raw);
  return /^#[0-9a-fA-F]{6}$/.test(s) ? s : "";
}

function cleanBadge(raw: unknown): string {
  return cleanRoleBadge(raw);
}

function cleanAvatar(raw: unknown): string {
  const s = asTrimmed(raw).slice(0, 300);
  if (!s) return "";
  if (s.startsWith("/") && !s.startsWith("//")) return s;
  if (/^https:\/\//i.test(s)) return s;
  return "";
}

function cleanMessageContent(raw: unknown): string {
  return String(raw ?? "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 320);
}

function normalizeGifProvider(raw: unknown): GifProviderMode {
  const s = asTrimmed(raw).toLowerCase();
  if (s === "klipy" || s === "giphy" || s === "none" || s === "auto") return s;
  return "auto";
}

const MIN_MSG_TS = 946684800000; // 2000-01-01T00:00:00Z
const MAX_FUTURE_MS = 366 * 24 * 60 * 60 * 1000; // +1 year

function parseMessageTimestamp(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === "") return null;
  let n: number;
  if (typeof raw === "number") {
    n = raw;
  } else {
    const s = String(raw).trim();
    if (!s) return null;
    n = /^\d+$/.test(s) ? Number(s) : Date.parse(s);
  }
  if (!Number.isFinite(n)) return null;
  const ts = Math.trunc(n);
  if (ts < MIN_MSG_TS || ts > Date.now() + MAX_FUTURE_MS) return null;
  return ts;
}

function parsePositiveId(seg: unknown): number | null {
  if (!/^\d+$/.test(String(seg || ""))) return null;
  const n = Number(seg);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}

function resolveAuthorAvatar(avatar: string, authorName: string): string {
  if (avatar) return avatar;
  return buildLeaderboardAvatarUrl(authorName || "player", "kdeenoff");
}

function parseMentionsJson(raw: unknown): string[] {
  if (typeof raw !== "string" || !raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) => String(item || "").trim().toLowerCase())
      .filter(Boolean)
      .slice(0, 10);
  } catch {
    return [];
  }
}

function mapCatalogRow(row: Row): CatalogItemPayload {
  const kind = String(row.kind || "").toLowerCase() === "sticker" ? "sticker" : "gif";
  const url = String(row.url || "");
  return {
    id: Number(row.id),
    kind,
    title: String(row.title || ""),
    tags: String(row.tags || ""),
    category: String(row.category || "Community"),
    url,
    preview_url: String(row.preview_url || "") || url,
    sort_order: Number(row.sort_order) || 0,
    created_at: Number(row.created_at) || 0,
  };
}

function mapReplyFromRow(row: Row): ReplyPayload | null {
  const replyToId = Number(row.reply_to_id);
  if (!Number.isFinite(replyToId) || replyToId <= 0) return null;
  const liveId = Number(row.live_reply_id);
  if (!Number.isFinite(liveId) || liveId <= 0) {
    return {
      id: replyToId,
      author_name: "",
      author_avatar: "",
      author_color: "",
      preview: "",
      media_kind: "",
      deleted: true,
    };
  }
  const authorName = String(row.live_reply_author || row.reply_author_name || "Player");
  const rawAvatar = String(row.live_reply_avatar || row.reply_author_avatar || "");
  const mediaKind = String(row.live_reply_media_kind || "");
  const mediaAlt = String(row.live_reply_media_alt || "");
  const content = String(row.live_reply_content || "");
  return {
    id: liveId,
    author_name: authorName,
    author_avatar: resolveAuthorAvatar(rawAvatar, authorName),
    author_color: cleanColor(row.live_reply_color || row.reply_author_color),
    preview: buildReplyPreview(content, mediaKind, mediaAlt),
    media_kind: mediaKind,
    deleted: false,
  };
}

function mapMessageRow(row: Row, reactions: ReactionPayload[], includeAdmin: boolean) {
  const authorName = String(row.author_name || "Player");
  const rawAvatar = String(row.author_avatar || "");
  const base = {
    id: Number(row.id),
    author_name: authorName,
    author_avatar: resolveAuthorAvatar(rawAvatar, authorName),
    author_color: cleanColor(row.author_color),
    author_badge: String(row.author_badge || ""),
    content: String(row.content || ""),
    pinned: Number(row.pinned) ? 1 : 0,
    created_at: Number(row.created_at) || 0,
    reply: mapReplyFromRow(row),
    media_url: String(row.media_url || ""),
    media_kind: cleanChatMediaKind(row.media_kind),
    media_alt: String(row.media_alt || ""),
    mentions: parseMentionsJson(row.mentions_json),
    reactions,
  };
  if (!includeAdmin) return base;
  return {
    ...base,
    person_id: row.person_id ? String(row.person_id) : null,
    is_simulated: Number(row.is_simulated) ? 1 : 0,
    ai_source: String(row.ai_source || ""),
    ai_model: String(row.ai_model || ""),
  };
}

const MESSAGE_WITH_REPLY_SELECT = `
  SELECT m.*,
         r.id AS live_reply_id,
         r.author_name AS live_reply_author,
         r.author_avatar AS live_reply_avatar,
         r.author_color AS live_reply_color,
         r.content AS live_reply_content,
         r.media_kind AS live_reply_media_kind,
         r.media_alt AS live_reply_media_alt
  FROM ref_chat_messages m
  LEFT JOIN ref_chat_messages r ON r.id = m.reply_to_id
`;

const SEVENTV_GQL_QUERY = `
  query SearchEmotes($query: String!, $page: Int, $limit: Int, $filter: EmoteSearchFilter, $sort: Sort) {
    emotes(query: $query, page: $page, limit: $limit, filter: $filter, sort: $sort) {
      items {
        id
        name
        tags
        host {
          url
          files {
            name
            width
            height
          }
        }
      }
    }
  }
`;

@Injectable()
export class RefChatService {
  private readonly gifSearchCache = new Map<string, { at: number; items: GifSearchItem[] }>();
  private readonly stickerSearchCache = new Map<string, { at: number; items: StickerSearchItem[] }>();

  constructor(
    private readonly config: AppConfig,
    private readonly db: DatabaseService,
    private readonly session: SessionService,
    private readonly access: AccessService,
    private readonly audit: AuditService,
    private readonly ai: RefChatAiService,
  ) {}

  private resolvePersonChatName(person: {
    name: string;
    partnerUsername: string;
    email: string;
  }): string {
    return (
      person.name ||
      person.partnerUsername ||
      (person.email ? person.email.split("@")[0] : "") ||
      "Player"
    ).slice(0, 48);
  }

  private getEnvGifProvider(): "" | "klipy" | "giphy" {
    if (this.config.KLIPY_API_KEY.trim()) return "klipy";
    if (this.config.GIPHY_API_KEY.trim()) return "giphy";
    return "";
  }

  private resolveExternalGifProvider(
    settings: RefChatSettings,
  ): { provider: "klipy" | "giphy"; key: string } | null {
    if (settings.gifProvider === "none") return null;
    if (settings.gifProvider === "klipy") {
      const key = settings.gifApiKey || this.config.KLIPY_API_KEY.trim();
      return key ? { provider: "klipy", key } : null;
    }
    if (settings.gifProvider === "giphy") {
      const key = settings.gifApiKey || this.config.GIPHY_API_KEY.trim();
      return key ? { provider: "giphy", key } : null;
    }
    if (settings.gifApiKey) {
      if (this.config.GIPHY_API_KEY.trim() && !this.config.KLIPY_API_KEY.trim()) {
        return { provider: "giphy", key: settings.gifApiKey };
      }
      return { provider: "klipy", key: settings.gifApiKey };
    }
    if (this.config.KLIPY_API_KEY.trim()) {
      return { provider: "klipy", key: this.config.KLIPY_API_KEY.trim() };
    }
    if (this.config.GIPHY_API_KEY.trim()) {
      return { provider: "giphy", key: this.config.GIPHY_API_KEY.trim() };
    }
    return null;
  }

  async loadChatSettings(): Promise<RefChatSettings> {
    const placeholders = CHAT_SETTING_KEYS.map(() => "?").join(", ");
    const rows = await this.db.all<{ key: string; value: string }>(
      `SELECT key, value FROM site_settings WHERE key IN (${placeholders})`,
      ...CHAT_SETTING_KEYS,
    );
    const map: Record<string, string> = {};
    for (const r of rows) {
      map[r.key] = String(r.value ?? "");
    }
    const minRaw = Number(map.ref_chat_min_wagered_cents);
    const minWageredCents =
      Number.isFinite(minRaw) && minRaw >= 0 ? Math.min(100_000_000, Math.trunc(minRaw)) : 1;
    const intervalRaw = Number(map.ref_chat_auto_sim_interval_sec);
    const autoSimIntervalSec =
      Number.isFinite(intervalRaw) && intervalRaw >= 15
        ? Math.min(3600, Math.trunc(intervalRaw))
        : 90;

    return {
      promoCode: extractPromoCode(map.promo_code) || "KDEENOFF",
      minWageredCents,
      locked: map.ref_chat_locked === "1" || map.ref_chat_locked === "true",
      autoSimEnabled:
        map.ref_chat_auto_sim_enabled === "1" ||
        map.ref_chat_auto_sim_enabled === "true",
      autoSimIntervalSec,
      gifProvider: normalizeGifProvider(map.ref_chat_gif_provider),
      gifApiKey: asTrimmed(map.ref_chat_gif_api_key).slice(0, 200),
    };
  }

  async getPartnerWageredCents(partnerUsername: string): Promise<number> {
    const clean = partnerUsername.trim();
    if (!clean) return 0;
    const row = await this.db.first<{ total: number }>(
      `SELECT COALESCE(SUM(p.wagered_cents), 0) AS total
       FROM lb_players p
       JOIN leaderboards l ON l.id = p.board_id
       WHERE l.is_demo = 0
         AND LOWER(TRIM(p.username)) = LOWER(TRIM(?))`,
      clean,
    );
    const total = Number(row?.total);
    return Number.isFinite(total) && total > 0 ? Math.trunc(total) : 0;
  }

  private async hasActiveRaffleBan(kickUserId: string): Promise<boolean> {
    if (!kickUserId) return false;
    const row = await this.db.first<{ is_permanent: number; banned_until: number | null }>(
      `SELECT is_permanent, banned_until FROM raffle_bans WHERE kick_user_id = ?`,
      kickUserId,
    );
    if (!row) return false;
    if (Number(row.is_permanent) === 1) return true;
    return Number(row.banned_until || 0) > Date.now();
  }

  async resolveEligibility(
    req: Request,
    settingsArg?: RefChatSettings,
  ): Promise<{
    canWrite: boolean;
    reason: EligibilityReason;
    minWageredCents: number;
    userWageredCents: number;
    partnerUsername: string;
    promoCode: string;
    viewerName: string;
  }> {
    const settings = settingsArg ?? (await this.loadChatSettings());
    const loaded = await this.session.loadPerson(req);
    const person = loaded.person;
    const roles = await this.access.resolveAccountRoles(req);

    const signedIn = Boolean(
      person && (person.emailVerified || (person.kickUserId && person.name)),
    );
    if (!signedIn || !person) {
      return {
        canWrite: false,
        reason: "not_signed_in",
        minWageredCents: settings.minWageredCents,
        userWageredCents: 0,
        partnerUsername: "",
        promoCode: settings.promoCode,
        viewerName: "",
      };
    }

    const viewerName = this.resolvePersonChatName(person);
    const userWageredCents = await this.getPartnerWageredCents(person.partnerUsername);

    const isChatStaff =
      roles.isAdmin ||
      roles.isStreamer ||
      roles.permissions.includes("chat_moderate") ||
      roles.permissions.includes("chat_studio");

    if (isChatStaff) {
      return {
        canWrite: true,
        reason: "admin",
        minWageredCents: settings.minWageredCents,
        userWageredCents,
        partnerUsername: person.partnerUsername,
        promoCode: settings.promoCode,
        viewerName,
      };
    }

    if (settings.locked) {
      return {
        canWrite: false,
        reason: "chat_locked",
        minWageredCents: settings.minWageredCents,
        userWageredCents,
        partnerUsername: person.partnerUsername,
        promoCode: settings.promoCode,
        viewerName,
      };
    }

    if (person.chatMuted || (await this.hasActiveRaffleBan(person.kickUserId))) {
      return {
        canWrite: false,
        reason: "muted",
        minWageredCents: settings.minWageredCents,
        userWageredCents,
        partnerUsername: person.partnerUsername,
        promoCode: settings.promoCode,
        viewerName,
      };
    }

    if (person.chatAllowed) {
      return {
        canWrite: true,
        reason: "manual_allow",
        minWageredCents: settings.minWageredCents,
        userWageredCents,
        partnerUsername: person.partnerUsername,
        promoCode: settings.promoCode,
        viewerName,
      };
    }

    if (!person.partnerUsername.trim()) {
      return {
        canWrite: false,
        reason: "no_partner_username",
        minWageredCents: settings.minWageredCents,
        userWageredCents: 0,
        partnerUsername: "",
        promoCode: settings.promoCode,
        viewerName,
      };
    }

    if (settings.minWageredCents <= 0 || userWageredCents >= settings.minWageredCents) {
      return {
        canWrite: true,
        reason: "eligible",
        minWageredCents: settings.minWageredCents,
        userWageredCents,
        partnerUsername: person.partnerUsername,
        promoCode: settings.promoCode,
        viewerName,
      };
    }

    return {
      canWrite: false,
      reason: "insufficient_wager",
      minWageredCents: settings.minWageredCents,
      userWageredCents,
      partnerUsername: person.partnerUsername,
      promoCode: settings.promoCode,
      viewerName,
    };
  }

  private async loadReactionsByMessageIds(
    ids: readonly number[],
    viewerPersonId: string | null,
  ): Promise<Map<number, ReactionPayload[]>> {
    const result = new Map<number, ReactionPayload[]>();
    const uniqueIds = Array.from(new Set(ids.filter((n) => Number.isSafeInteger(n) && n > 0)));
    if (uniqueIds.length === 0) return result;

    const placeholders = uniqueIds.map(() => "?").join(", ");
    const rows = await this.db.all<{
      message_id: number;
      reaction_key: string;
      reaction_label: string;
      reaction_url: string;
      actor_key: string;
      author_name: string;
    }>(
      `SELECT message_id, reaction_key, reaction_label, reaction_url, actor_key, author_name
       FROM ref_chat_reactions
       WHERE message_id IN (${placeholders})
       ORDER BY id ASC`,
      ...uniqueIds,
    );
    if (rows.length === 0) return result;

    const viewerActorKey = viewerPersonId ? `p:${viewerPersonId}` : "";
    const grouped = new Map<number, Map<string, ReactionPayload>>();

    for (const r of rows) {
      const msgId = Number(r.message_id);
      const key = String(r.reaction_key || "");
      const quick = getDiscordQuickReaction(key);
      const url = cleanReactionMediaUrl(r.reaction_url) || quick?.url || "";
      if (!url) continue;
      const label = String(r.reaction_label || "").trim() || quick?.label || "Reaction";

      let msgMap = grouped.get(msgId);
      if (!msgMap) {
        msgMap = new Map();
        grouped.set(msgId, msgMap);
      }
      let entry = msgMap.get(key);
      if (!entry) {
        entry = { key, label, url, count: 0, reacted: false, users: [] };
        msgMap.set(key, entry);
      }
      entry.count += 1;
      if (viewerActorKey && String(r.actor_key || "") === viewerActorKey) {
        entry.reacted = true;
      }
      const actorName = String(r.author_name || "").trim();
      if (actorName && entry.users.length < 5 && !entry.users.includes(actorName)) {
        entry.users.push(actorName);
      }
    }

    for (const [msgId, msgMap] of grouped.entries()) {
      result.set(msgId, Array.from(msgMap.values()));
    }
    return result;
  }

  private async hydrateMessages(
    rows: readonly Row[],
    viewerPersonId: string | null,
    includeAdmin: boolean,
  ) {
    const ids = rows.map((r) => Number(r.id)).filter((n) => n > 0);
    const reactionsMap = await this.loadReactionsByMessageIds(ids, viewerPersonId);
    return rows.map((row) =>
      mapMessageRow(row, reactionsMap.get(Number(row.id)) || [], includeAdmin),
    );
  }

  private async loadOneHydratedMessage(
    id: number,
    viewerPersonId: string | null,
    includeAdmin: boolean,
  ) {
    const row = await this.db.first<Row>(
      `${MESSAGE_WITH_REPLY_SELECT} WHERE m.id = ?`,
      id,
    );
    if (!row) return null;
    const list = await this.hydrateMessages([row], viewerPersonId, includeAdmin);
    return list[0] ?? null;
  }

  private async buildMentionables(recentRows: readonly Row[]): Promise<MentionableUser[]> {
    const seen = new Set<string>();
    const list: MentionableUser[] = [];
    const push = (raw: { name: string; avatar?: string; color?: string; badge?: string }) => {
      const name = String(raw.name || "").trim();
      if (name.length < 2) return;
      const key = name.toLowerCase();
      if (seen.has(key) || list.length >= 60) return;
      seen.add(key);
      list.push({
        name: name.slice(0, 48),
        avatar: resolveAuthorAvatar(String(raw.avatar || ""), name),
        color: cleanColor(raw.color),
        badge: cleanBadge(raw.badge),
      });
    };

    for (let i = recentRows.length - 1; i >= 0; i--) {
      const r = recentRows[i];
      push({
        name: String(r.author_name || ""),
        avatar: String(r.author_avatar || ""),
        color: String(r.author_color || ""),
        badge: String(r.author_badge || ""),
      });
    }

    const [personas, people, lbRows] = await Promise.all([
      this.db.all<Row>(`SELECT name, avatar_url, color, badge FROM ref_chat_personas ORDER BY id ASC`),
      this.db.all<{
        kick_name: string | null;
        partner_username: string | null;
        email: string | null;
        email_verified_at: number | null;
      }>(
        `SELECT ka.name AS kick_name, sp.partner_username, sp.email, sp.email_verified_at
         FROM site_people sp
         LEFT JOIN kick_accounts ka ON ka.kick_user_id = sp.kick_user_id
         WHERE sp.email_verified_at IS NOT NULL OR (sp.kick_user_id IS NOT NULL AND TRIM(ka.name) != '')
         ORDER BY sp.updated_at DESC
         LIMIT 40`,
      ),
      this.db.all<{ username: string }>(
        `SELECT p.username AS username
         FROM lb_players p
         JOIN leaderboards l ON l.id = p.board_id
         WHERE l.is_demo = 0 AND TRIM(p.username) != ''
         GROUP BY LOWER(TRIM(p.username))
         ORDER BY MAX(p.wagered_cents) DESC
         LIMIT 25`,
      ),
    ]);

    for (const p of personas) {
      push({
        name: String(p.name || ""),
        avatar: String(p.avatar_url || ""),
        color: String(p.color || ""),
        badge: String(p.badge || ""),
      });
    }

    for (const u of people) {
      const name =
        String(u.kick_name || "").trim() ||
        String(u.partner_username || "").trim() ||
        (u.email_verified_at && u.email ? String(u.email).split("@")[0] : "");
      if (name) push({ name });
    }

    for (const l of lbRows) {
      push({ name: String(l.username || "") });
    }

    return list;
  }

  private async collectKnownMentionNames(): Promise<string[]> {
    const [msgAuthors, personas, lbRows, kickRows] = await Promise.all([
      this.db.all<{ author_name: string }>(
        `SELECT DISTINCT author_name FROM ref_chat_messages ORDER BY id DESC LIMIT 120`,
      ),
      this.db.all<{ name: string }>(`SELECT name FROM ref_chat_personas`),
      this.db.all<{ username: string }>(
        `SELECT DISTINCT p.username FROM lb_players p
         JOIN leaderboards l ON l.id = p.board_id
         WHERE l.is_demo = 0 AND TRIM(p.username) != '' LIMIT 80`,
      ),
      this.db.all<{ name: string }>(
        `SELECT DISTINCT name FROM kick_accounts WHERE TRIM(name) != '' LIMIT 80`,
      ),
    ]);
    const names: string[] = [];
    for (const r of msgAuthors) names.push(String(r.author_name || ""));
    for (const r of personas) names.push(String(r.name || ""));
    for (const r of lbRows) names.push(String(r.username || ""));
    for (const r of kickRows) names.push(String(r.name || ""));
    return names.filter(Boolean);
  }

  private async resolveReplyFields(
    replyToRaw: unknown,
    mentionReplyFlag: unknown,
    senderName: string,
  ): Promise<{
    replyToId: number | null;
    replyAuthorName: string;
    replyAuthorAvatar: string;
    replyAuthorColor: string;
    replyPreview: string;
    extraMention: string | undefined;
  }> {
    const empty = {
      replyToId: null,
      replyAuthorName: "",
      replyAuthorAvatar: "",
      replyAuthorColor: "",
      replyPreview: "",
      extraMention: undefined,
    };
    const replyToId = parsePositiveId(replyToRaw);
    if (!replyToId) return empty;
    const parent = await this.db.first<Row>(
      `SELECT id, author_name, author_avatar, author_color, content, media_kind, media_alt
       FROM ref_chat_messages WHERE id = ?`,
      replyToId,
    );
    if (!parent) return empty;

    const replyAuthorName = String(parent.author_name || "Player");
    const replyAuthorAvatar = resolveAuthorAvatar(
      String(parent.author_avatar || ""),
      replyAuthorName,
    );
    const replyAuthorColor = cleanColor(parent.author_color);
    const replyPreview = buildReplyPreview(
      String(parent.content || ""),
      String(parent.media_kind || ""),
      String(parent.media_alt || ""),
    );
    const shouldMention =
      mentionReplyFlag === undefined ? true : asBool(mentionReplyFlag) !== false;
    const extraMention =
      shouldMention &&
      replyAuthorName &&
      replyAuthorName.toLowerCase() !== senderName.toLowerCase()
        ? replyAuthorName
        : undefined;

    return {
      replyToId: Number(parent.id),
      replyAuthorName,
      replyAuthorAvatar,
      replyAuthorColor,
      replyPreview,
      extraMention,
    };
  }

  private async maybeRunAutoSim(settings: RefChatSettings): Promise<void> {
    try {
      await this.ai.flushDueQueue();
    } catch {
      /* never fail chat reads on queue delivery */
    }
    const aiSettings = await this.ai.loadAiSettings();
    if (aiSettings.mode !== "off") return;

    if (!settings.autoSimEnabled) return;
    const now = Date.now();
    const latest = await this.db.first<{ created_at: number; author_name: string }>(
      `SELECT created_at, author_name FROM ref_chat_messages
       WHERE created_at <= ?
       ORDER BY created_at DESC, id DESC LIMIT 1`,
      now,
    );
    if (latest && now - Number(latest.created_at) < settings.autoSimIntervalSec * 1000) {
      return;
    }

    const personas = await this.db.all<Row>(`SELECT * FROM ref_chat_personas`);
    if (personas.length === 0) return;
    const lastAuthor = String(latest?.author_name || "").toLowerCase();
    const candidates = personas.filter(
      (p) => String(p.name || "").toLowerCase() !== lastAuthor,
    );
    const pool = candidates.length > 0 ? candidates : personas;
    const picked = pool[Math.floor(Math.random() * pool.length)];
    const content = SIM_CHAT_LINES[Math.floor(Math.random() * SIM_CHAT_LINES.length)];

    await this.db.run(
      `INSERT INTO ref_chat_messages (
         person_id, is_simulated, author_name, author_avatar,
         author_color, author_badge, content, pinned, created_at
       ) VALUES (NULL, 1, ?, ?, ?, ?, ?, 0, ?)`,
      String(picked.name || "Player"),
      String(picked.avatar_url || ""),
      cleanColor(picked.color),
      String(picked.badge || ""),
      content,
      now,
    );

    await this.trimOldMessages();
  }

  private async cleanupOrphanedChatData(): Promise<void> {
    try {
      await this.db.run(
        `DELETE FROM ref_chat_reactions
         WHERE message_id NOT IN (SELECT id FROM ref_chat_messages)`,
      );
      const graceCutoff = Date.now() - 10 * 60 * 1000;
      await this.db.run(
        `DELETE FROM ref_chat_media
         WHERE created_at < ?
           AND ('/api/chat/ref/media/' || id) NOT IN (
             SELECT media_url FROM ref_chat_messages WHERE media_url != ''
           )
           AND ('/api/chat/ref/media/' || id) NOT IN (
             SELECT url FROM ref_chat_catalog WHERE url != ''
           )`,
        graceCutoff,
      );
    } catch {
      /* non-fatal cleanup */
    }
  }

  private async trimOldMessages(): Promise<void> {
    const countRow = await this.db.first<{ c: number }>(
      `SELECT COUNT(*) AS c FROM ref_chat_messages`,
    );
    if (Number(countRow?.c || 0) <= CHAT_TRIM_HIGH_WATER) return;
    await this.db.run(
      `DELETE FROM ref_chat_messages
       WHERE pinned = 0
         AND id NOT IN (
           SELECT id FROM ref_chat_messages ORDER BY created_at DESC, id DESC LIMIT ?
         )`,
      CHAT_TRIM_KEEP,
    );
    await this.cleanupOrphanedChatData();
  }

  /** Older messages strictly before the anchor message, oldest first. */
  private async handleGetChatHistory(req: Request, beforeId: number): Promise<HttpResult> {
    const anchor = await this.db.first<{ id: number; created_at: number }>(
      `SELECT id, created_at FROM ref_chat_messages WHERE id = ?`,
      beforeId,
    );
    if (!anchor) return jsonResponse({ messages: [], hasMore: false });
    const anchorTs = Number(anchor.created_at) || 0;
    const rowsDesc = await this.db.all<Row>(
      `${MESSAGE_WITH_REPLY_SELECT}
       WHERE m.created_at < ? OR (m.created_at = ? AND m.id < ?)
       ORDER BY m.created_at DESC, m.id DESC
       LIMIT ?`,
      anchorTs,
      anchorTs,
      Number(anchor.id),
      CHAT_HISTORY_PAGE + 1,
    );
    const hasMore = rowsDesc.length > CHAT_HISTORY_PAGE;
    const rows = rowsDesc.slice(0, CHAT_HISTORY_PAGE).reverse();
    const loaded = await this.session.loadPerson(req);
    const messages = await this.hydrateMessages(rows, loaded.person?.id ?? null, false);
    return jsonResponse({ messages, hasMore });
  }

  async handleGetChat(req: Request): Promise<HttpResult> {
    const beforeId = parsePositiveId(searchParams(req).get("before"));
    if (beforeId) return this.handleGetChatHistory(req, beforeId);

    const settings = await this.loadChatSettings();
    try {
      await this.maybeRunAutoSim(settings);
    } catch {
      /* never fail chat reads on background sim */
    }

    const loaded = await this.session.loadPerson(req);
    const viewerPersonId = loaded.person?.id ?? null;

    const [latestRowsDesc, pinnedRow, eligibility, customStickerRows] = await Promise.all([
      this.db.all<Row>(
        `${MESSAGE_WITH_REPLY_SELECT}
         ORDER BY m.created_at DESC, m.id DESC
         LIMIT ?`,
        CHAT_LATEST_LIMIT + 1,
      ),
      this.db.first<Row>(
        `${MESSAGE_WITH_REPLY_SELECT}
         WHERE m.pinned = 1
         ORDER BY m.id DESC
         LIMIT 1`,
      ),
      this.resolveEligibility(req, settings),
      this.db.all<Row>(
        `SELECT * FROM ref_chat_catalog
         WHERE kind = 'sticker'
         ORDER BY sort_order ASC, id DESC
         LIMIT 60`,
      ),
    ]);

    const hasMore = latestRowsDesc.length > CHAT_LATEST_LIMIT;
    const rows = latestRowsDesc.slice(0, CHAT_LATEST_LIMIT).reverse();
    const hydrateInput = pinnedRow && !rows.some((r) => Number(r.id) === Number(pinnedRow.id))
      ? [...rows, pinnedRow]
      : rows;
    const hydratedAll = await this.hydrateMessages(hydrateInput, viewerPersonId, false);
    const messages = hydratedAll.slice(0, rows.length);
    const pinnedMessage = pinnedRow
      ? hydratedAll.find((m) => m.id === Number(pinnedRow.id)) || null
      : null;

    const mentionables = await this.buildMentionables(rows);

    return jsonResponse({
      messages,
      hasMore,
      pinnedMessage,
      eligibility,
      settings: {
        locked: settings.locked,
        minWageredCents: settings.minWageredCents,
      },
      mentionables,
      customStickers: customStickerRows.map(mapCatalogRow),
    });
  }

  private async fetch7tvMedia(opts: {
    q: string;
    page: number;
    mode: "gif" | "sticker";
    category?: "TOP" | "TRENDING_WEEK" | "GLOBAL";
    ignoreTags?: boolean;
  }): Promise<
    Array<{
      id: string;
      title: string;
      tags: string;
      url: string;
      previewUrl: string;
      width: number;
      height: number;
    }>
  > {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 4500);
    try {
      const res = await fetch("https://7tv.io/v3/gql", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          accept: "application/json",
        },
        body: JSON.stringify({
          query: SEVENTV_GQL_QUERY,
          variables: {
            query: opts.q,
            page: opts.page,
            limit: 48,
            filter: {
              category: opts.category || "TOP",
              animated: true,
              zero_width: false,
              ...(opts.ignoreTags ? { ignore_tags: true } : {}),
            },
            sort: { value: "popularity", order: "DESCENDING" },
          },
        }),
        signal: ctrl.signal,
      });
      if (!res.ok) return [];
      const payload = (await res.json()) as {
        data?: {
          emotes?: {
            items?: Array<{
              id?: string;
              name?: string;
              tags?: string[];
              host?: {
                url?: string;
                files?: Array<{ name?: string; width?: number; height?: number }>;
              };
            }>;
          };
        };
      };

      const rawItems = payload?.data?.emotes?.items;
      if (!Array.isArray(rawItems)) return [];

      const mapped = rawItems
        .map((item) => {
          const id = String(item.id || "").trim();
          const rawHost = String(item.host?.url || "").trim();
          if (!id || !rawHost) return null;
          const base = `https:${rawHost.replace(/^https?:/i, "")}`;
          const files = Array.isArray(item.host?.files) ? item.host!.files! : [];
          const f4w = files.find((f) => f.name === "4x.webp");
          const f4g = files.find((f) => f.name === "4x.gif");
          const f2w = files.find((f) => f.name === "2x.webp");
          const mainFile = f4w || f4g;
          const url = cleanChatMediaUrl(`${base}/${mainFile?.name || "4x.webp"}`);
          if (!url) return null;
          const previewUrl = cleanChatMediaUrl(f2w ? `${base}/2x.webp` : url) || url;
          const width = Number(mainFile?.width || 128);
          const height = Number(mainFile?.height || 128);
          return {
            id,
            title: String(item.name || "Emote").slice(0, 60),
            tags: Array.isArray(item.tags) ? item.tags.join(" ") : "",
            url,
            previewUrl,
            width,
            height,
          };
        })
        .filter((x): x is NonNullable<typeof x> => Boolean(x));

      if (opts.mode === "gif") {
        mapped.sort((a, b) => {
          const aWide = a.width >= a.height * 1.15 ? 1 : 0;
          const bWide = b.width >= b.height * 1.15 ? 1 : 0;
          return bWide - aWide;
        });
      } else {
        mapped.sort((a, b) => {
          const aSquare = a.width <= a.height * 1.35 ? 1 : 0;
          const bSquare = b.width <= b.height * 1.35 ? 1 : 0;
          return bSquare - aSquare;
        });
      }
      return mapped;
    } catch {
      return [];
    } finally {
      clearTimeout(timer);
    }
  }

  private async fetchKlipyGifs(
    key: string,
    q: string,
    page: number,
    kind: "gif" | "sticker",
  ): Promise<GifSearchItem[]> {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 4500);
    try {
      const endpoint = q ? "search" : "featured";
      const url =
        `https://api.klipy.com/v2/${endpoint}?key=${encodeURIComponent(key)}` +
        `&limit=24&media_filter=gif,tinygif` +
        (kind === "sticker" ? "&searchfilter=sticker" : "") +
        (page > 1 ? `&pos=${(page - 1) * 24}` : "") +
        (q ? `&q=${encodeURIComponent(q)}` : "");
      const res = await fetch(url, {
        headers: { accept: "application/json" },
        signal: ctrl.signal,
      });
      if (!res.ok) return [];
      const data = (await res.json()) as {
        results?: Array<{
          id?: string | number;
          content_description?: string;
          title?: string;
          tags?: string[];
          media_formats?: {
            gif?: { url?: string };
            tinygif?: { url?: string };
          };
        }>;
      };
      const results = Array.isArray(data.results) ? data.results : [];
      const items: GifSearchItem[] = [];
      for (const r of results) {
        const mainUrl = cleanChatMediaUrl(r.media_formats?.gif?.url);
        const preview = cleanChatMediaUrl(r.media_formats?.tinygif?.url) || mainUrl;
        if (!mainUrl) continue;
        items.push({
          id: `klipy-${String(r.id || items.length)}`,
          title: String(r.content_description || r.title || (kind === "sticker" ? "Sticker" : "GIF")).slice(0, 60),
          category: "Trending",
          tags: Array.isArray(r.tags) ? r.tags.join(" ") : "",
          url: mainUrl,
          previewUrl: preview,
          source: "klipy",
        });
      }
      return items;
    } finally {
      clearTimeout(timer);
    }
  }

  private async fetchGiphyGifs(
    key: string,
    q: string,
    page: number,
    kind: "gifs" | "stickers",
  ): Promise<GifSearchItem[]> {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 4500);
    try {
      const endpoint = q ? "search" : "trending";
      const offset = Math.max(0, (page - 1) * 24);
      const url =
        `https://api.giphy.com/v1/${kind}/${endpoint}?api_key=${encodeURIComponent(key)}` +
        `&limit=24&offset=${offset}&rating=pg-13` +
        (q ? `&q=${encodeURIComponent(q)}` : "");
      const res = await fetch(url, {
        headers: { accept: "application/json" },
        signal: ctrl.signal,
      });
      if (!res.ok) return [];
      const data = (await res.json()) as {
        data?: Array<{
          id?: string;
          title?: string;
          images?: {
            downsized?: { url?: string };
            original?: { url?: string };
            fixed_width?: { url?: string };
            fixed_width_small?: { url?: string };
          };
        }>;
      };
      const rows = Array.isArray(data.data) ? data.data : [];
      const items: GifSearchItem[] = [];
      for (const r of rows) {
        const mainUrl = cleanChatMediaUrl(
          r.images?.downsized?.url || r.images?.original?.url,
        );
        const preview =
          cleanChatMediaUrl(
            r.images?.fixed_width?.url || r.images?.fixed_width_small?.url,
          ) || mainUrl;
        if (!mainUrl) continue;
        items.push({
          id: `giphy-${String(r.id || items.length)}`,
          title: String(r.title || (kind === "stickers" ? "Sticker" : "GIF")).slice(0, 60),
          category: "Trending",
          tags: "",
          url: mainUrl,
          previewUrl: preview,
          source: "giphy",
        });
      }
      return items;
    } finally {
      clearTimeout(timer);
    }
  }

  private setBoundedCache<T>(
    cache: Map<string, { at: number; items: T[] }>,
    key: string,
    items: T[],
  ): void {
    if (cache.size >= 80) {
      const firstKey = cache.keys().next().value;
      if (firstKey) cache.delete(firstKey);
    }
    cache.set(key, { at: Date.now(), items });
  }

  async handleGetGifs(req: Request): Promise<HttpResult> {
    const params = searchParams(req);
    const q = asTrimmed(params.get("q") || "").slice(0, 80);
    const category = asTrimmed(params.get("category") || "").slice(0, 32);
    const pageRaw = Number(params.get("page") || 1);
    const page = Number.isFinite(pageRaw) ? Math.max(1, Math.min(20, Math.trunc(pageRaw))) : 1;

    const qLower = q.toLowerCase();
    const catLower = category.toLowerCase();
    const filterByCat = Boolean(catLower && catLower !== "trending" && catLower !== "all");
    const effectiveQuery = q || (category && GIF_CATEGORY_QUERIES[category]) || "";
    const translatedQ = translateMediaQuery(effectiveQuery);

    const [customRows, settings] = await Promise.all([
      page === 1
        ? this.db.all<Row>(
            `SELECT * FROM ref_chat_catalog
             WHERE kind = 'gif'
             ORDER BY sort_order ASC, id DESC
             LIMIT 40`,
          )
        : Promise.resolve([] as Row[]),
      this.loadChatSettings(),
    ]);

    const customItems: GifSearchItem[] = customRows
      .map((r) => {
        const mapped = mapCatalogRow(r);
        return {
          id: `custom-${mapped.id}`,
          title: mapped.title,
          category: mapped.category || "Community",
          tags: mapped.tags,
          url: mapped.url,
          previewUrl: mapped.preview_url,
          source: "custom" as const,
        };
      })
      .filter((item) => {
        if (filterByCat && item.category.toLowerCase() !== catLower) return false;
        if (qLower) {
          const hay = `${item.title} ${item.tags} ${item.category}`.toLowerCase();
          if (!hay.includes(qLower)) return false;
        }
        return true;
      });

    const external = this.resolveExternalGifProvider(settings);
    const providerKey = external ? external.provider : "7tv";
    const cacheKey = `${providerKey}:${translatedQ.toLowerCase() || "__trending__"}:p${page}`;

    let remoteItems: GifSearchItem[] = [];
    let source: "custom" | "7tv" | "klipy" | "giphy" = "7tv";
    const cached = this.gifSearchCache.get(cacheKey);
    if (cached && Date.now() - cached.at < MEDIA_CACHE_TTL_MS) {
      remoteItems = cached.items;
      source = external ? external.provider : "7tv";
    } else {
      if (external) {
        try {
          remoteItems =
            external.provider === "klipy"
              ? await this.fetchKlipyGifs(external.key, translatedQ, page, "gif")
              : await this.fetchGiphyGifs(external.key, translatedQ, page, "gifs");
          if (remoteItems.length > 0) source = external.provider;
        } catch {
          remoteItems = [];
        }
      }

      if (remoteItems.length === 0) {
        if (!translatedQ && page === 1) {
          const [weekItems, topItems] = await Promise.all([
            this.fetch7tvMedia({ q: "", page: 1, mode: "gif", category: "TRENDING_WEEK" }),
            this.fetch7tvMedia({ q: "", page: 1, mode: "gif", category: "TOP" }),
          ]);
          const seen = new Set<string>();
          const merged: GifSearchItem[] = [];
          const pushItem = (raw: (typeof weekItems)[number], wideOnly: boolean) => {
            if (wideOnly && raw.width < raw.height * 1.12) return;
            if (seen.has(raw.id) || merged.length >= 28) return;
            seen.add(raw.id);
            merged.push({
              id: `7tv-${raw.id}`,
              title: raw.title,
              category: "Trending",
              tags: raw.tags,
              url: raw.url,
              previewUrl: raw.previewUrl,
              source: "7tv",
            });
          };
          for (const it of weekItems) pushItem(it, true);
          for (const it of topItems) pushItem(it, true);
          for (const it of weekItems) pushItem(it, false);
          for (const it of topItems) pushItem(it, false);
          remoteItems = merged;
        } else {
          const fetched = await this.fetch7tvMedia({
            q: translatedQ,
            page,
            mode: "gif",
            category: "TOP",
            ignoreTags: translatedQ.toLowerCase() === "cat",
          });
          remoteItems = fetched.slice(0, 28).map((it) => ({
            id: `7tv-${it.id}`,
            title: it.title,
            category: category || "Trending",
            tags: it.tags,
            url: it.url,
            previewUrl: it.previewUrl,
            source: "7tv",
          }));
        }
        source = "7tv";
      }

      if (remoteItems.length > 0) {
        this.setBoundedCache(this.gifSearchCache, cacheKey, remoteItems);
      }
    }

    const items = page === 1 ? [...customItems, ...remoteItems] : remoteItems;
    return jsonResponse({
      items,
      source: items.length === customItems.length && customItems.length > 0 ? "custom" : source,
      hasMore: remoteItems.length >= 16,
      externalEnabled: Boolean(external),
    });
  }

  handleGetStickerPackAsset(pack: string, file: string, method: string): HttpResult {
    const asset = readOpenStickerPackAsset(pack, file);
    if (!asset) return notFound("Sticker not found");
    return {
      status: 200,
      headers: [
        ["content-type", asset.mime],
        ["cache-control", "public, max-age=31536000, immutable"],
        ["x-content-type-options", "nosniff"],
      ],
      body: method === "HEAD" ? null : asset.bytes,
    };
  }

  async handleGetStickers(req: Request): Promise<HttpResult> {
    const params = searchParams(req);
    const q = asTrimmed(params.get("q") || "").slice(0, 80);
    const category = asTrimmed(params.get("category") || "").slice(0, 32) || "All";
    const pageRaw = Number(params.get("page") || 1);
    const page = Number.isFinite(pageRaw) ? Math.max(1, Math.min(40, Math.trunc(pageRaw))) : 1;

    const qLower = q.toLowerCase();
    const translatedQ = translateMediaQuery(q);
    const translatedLower = translatedQ.toLowerCase();
    const catLower = category.toLowerCase();

    const customRows =
      page === 1
        ? await this.db.all<Row>(
            `SELECT * FROM ref_chat_catalog
             WHERE kind = 'sticker'
             ORDER BY sort_order ASC, id DESC
             LIMIT 40`,
          )
        : [];

    const customItems: StickerSearchItem[] = customRows
      .map((r) => {
        const mapped = mapCatalogRow(r);
        return {
          id: `custom-${mapped.id}`,
          title: mapped.title,
          tags: mapped.tags,
          url: mapped.url,
          previewUrl: mapped.preview_url,
          pack: mapped.category || "Custom",
          source: "custom" as const,
        };
      })
      .filter((item) => {
        if (
          catLower &&
          catLower !== "all" &&
          catLower !== "trending" &&
          catLower !== "memes" &&
          item.pack?.toLowerCase() !== catLower
        ) {
          return false;
        }
        if (!qLower) return true;
        const hay = `${item.title} ${item.tags}`.toLowerCase();
        return hay.includes(qLower) || (translatedLower !== qLower && hay.includes(translatedLower));
      });

    const packResult = queryOpenStickers({
      category,
      q,
      translatedQ,
      page,
      pageSize: 40,
    });

    const items: StickerSearchItem[] =
      page === 1 ? [...customItems, ...packResult.items] : packResult.items;

    return jsonResponse({
      items,
      source: items.length === customItems.length && customItems.length > 0 ? "custom" : "pack",
      hasMore: packResult.hasMore,
    });
  }

  private async storeUploadedMedia(
    dataUrlRaw: unknown,
    personId: string | null,
  ): Promise<
    | { ok: true; id: number; url: string; mime: string; bytes: number }
    | { ok: false; res: HttpResult }
  > {
    const dataUrl = typeof dataUrlRaw === "string" ? dataUrlRaw.trim() : "";
    const match = MEDIA_DATA_URL_RE.exec(dataUrl);
    if (!match) {
      return { ok: false, res: badRequest("invalid_media") };
    }
    const mime = match[1].toLowerCase();
    const buf = Buffer.from(match[2], "base64");
    if (buf.length <= 16) {
      return { ok: false, res: badRequest("invalid_media") };
    }
    if (buf.length > MAX_CHAT_MEDIA_BYTES) {
      return { ok: false, res: badRequest("media_too_large") };
    }
    if (!matchesChatImageMagic(mime, buf)) {
      return { ok: false, res: badRequest("invalid_media") };
    }
    const now = Date.now();
    const res = await this.db.run(
      `INSERT INTO ref_chat_media (person_id, mime, byte_size, data, created_at)
       VALUES (?, ?, ?, ?, ?)`,
      personId,
      mime,
      buf.length,
      buf,
      now,
    );
    const id = Number(res.lastRowId);
    return {
      ok: true,
      id,
      url: `/api/chat/ref/media/${id}`,
      mime,
      bytes: buf.length,
    };
  }

  async handleUploadMedia(req: Request): Promise<HttpResult> {
    const csrf = verifyCsrf(req);
    if (!csrf.ok) return forbidden(csrf.error);
    if (!verifySameOrigin(req)) return forbidden("origin");

    const settings = await this.loadChatSettings();
    const eligibility = await this.resolveEligibility(req, settings);
    if (!eligibility.canWrite) {
      return jsonResponse({ error: eligibility.reason }, 403);
    }

    const loaded = await this.session.loadPerson(req);
    const person = loaded.person;
    if (!person) return jsonResponse({ error: "not_signed_in" }, 403);

    const roles = await this.access.resolveAccountRoles(req);
    const isChatStaff =
      roles.isAdmin ||
      roles.isStreamer ||
      roles.permissions.includes("chat_moderate") ||
      roles.permissions.includes("chat_studio");

    if (!isChatStaff) {
      const recentCountRow = await this.db.first<{ c: number }>(
        `SELECT COUNT(*) AS c FROM ref_chat_media WHERE person_id = ? AND created_at > ?`,
        person.id,
        Date.now() - 60_000,
      );
      if (Number(recentCountRow?.c || 0) >= 5) {
        return jsonResponse({ error: "slow_down" }, 429);
      }
    }

    const body = await readBody(req, 3 * 1024 * 1024);
    if (!body) return badRequest("media_too_large");

    const stored = await this.storeUploadedMedia(body?.dataUrl, person.id);
    if (!stored.ok) return stored.res;

    return jsonResponse({
      ok: true,
      id: stored.id,
      url: stored.url,
      mime: stored.mime,
    });
  }

  async handleGetMedia(idSeg: string, method: string): Promise<HttpResult> {
    const id = parsePositiveId(idSeg);
    if (!id) return notFound("Media not found");
    const row = await this.db.first<{ mime: string; data: unknown }>(
      `SELECT mime, data FROM ref_chat_media WHERE id = ?`,
      id,
    );
    const rawData: unknown = row?.data;
    const bytes =
      rawData instanceof Uint8Array
        ? rawData
        : rawData instanceof ArrayBuffer
          ? new Uint8Array(rawData)
          : Array.isArray(rawData)
            ? new Uint8Array(rawData)
            : null;
    if (!row || !bytes || bytes.byteLength === 0) return notFound("Media not found");
    return {
      status: 200,
      headers: [
        ["content-type", String(row.mime || "image/webp")],
        ["cache-control", "public, max-age=31536000, immutable"],
        ["x-content-type-options", "nosniff"],
        ["content-security-policy", "default-src 'none'; style-src 'unsafe-inline'"],
      ],
      body: method === "HEAD" ? null : bytes,
    };
  }

  async handlePostMessage(req: Request): Promise<HttpResult> {
    const csrf = verifyCsrf(req);
    if (!csrf.ok) return forbidden(csrf.error);
    if (!verifySameOrigin(req)) return forbidden("origin");

    const body = await readBody(req);
    const content = cleanMessageContent(body?.content);
    const hasMediaInput =
      asTrimmed(body?.media_url) !== "" || asTrimmed(body?.media_kind) !== "";
    const mediaKind: ChatMediaKind = hasMediaInput
      ? cleanChatMediaKind(body?.media_kind)
      : "";
    const mediaUrl = mediaKind ? cleanChatMediaUrl(body?.media_url) : "";
    const mediaAlt = asTrimmed(body?.media_alt).slice(0, 80);

    if (hasMediaInput && (!mediaKind || !mediaUrl)) {
      return badRequest("invalid_media");
    }
    if (!content && !mediaUrl) return badRequest("empty");

    const settings = await this.loadChatSettings();
    const eligibility = await this.resolveEligibility(req, settings);
    if (!eligibility.canWrite) {
      return jsonResponse({ error: eligibility.reason }, 403);
    }

    const loaded = await this.session.loadPerson(req);
    const person = loaded.person;
    if (!person) return jsonResponse({ error: "not_signed_in" }, 403);

    const roles = await this.access.resolveAccountRoles(req);
    const now = Date.now();
    const isChatStaff =
      roles.isAdmin ||
      roles.isStreamer ||
      roles.permissions.includes("chat_moderate") ||
      roles.permissions.includes("chat_studio");

    if (!isChatStaff) {
      const recent = await this.db.first<{ created_at: number }>(
        `SELECT created_at FROM ref_chat_messages
         WHERE person_id = ? AND created_at > ?
         ORDER BY id DESC LIMIT 1`,
        person.id,
        now - 2000,
      );
      if (recent) {
        return jsonResponse({ error: "slow_down" }, 429);
      }
    }

    const authorName = this.resolvePersonChatName(person);
    const authorAvatar =
      person.kickUserId && person.name
        ? buildLeaderboardAvatarUrl(person.name)
        : buildLeaderboardAvatarUrl(authorName);
    const authorBadge = roles.roleBadge || "";
    const authorColor = roles.roleColor || "";

    const [replyFields, knownNames] = await Promise.all([
      this.resolveReplyFields(body?.reply_to_id, body?.mention_reply, authorName),
      this.collectKnownMentionNames(),
    ]);
    const mentions = extractMentions(content, knownNames, replyFields.extraMention);

    const res = await this.db.run(
      `INSERT INTO ref_chat_messages (
         person_id, is_simulated, author_name, author_avatar,
         author_color, author_badge, content, pinned, created_at,
         reply_to_id, reply_author_name, reply_author_avatar, reply_author_color, reply_preview,
         media_url, media_kind, media_alt, mentions_json
       ) VALUES (?, 0, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      person.id,
      authorName,
      authorAvatar,
      authorColor,
      authorBadge,
      content,
      now,
      replyFields.replyToId,
      replyFields.replyAuthorName,
      replyFields.replyAuthorAvatar,
      replyFields.replyAuthorColor,
      replyFields.replyPreview,
      mediaUrl,
      mediaKind,
      mediaAlt,
      JSON.stringify(mentions),
    );
    await this.trimOldMessages();

    const message = await this.loadOneHydratedMessage(
      Number(res.lastRowId),
      person.id,
      false,
    );

    if (message) {
      void this.ai
        .onRealUserMessage({
          id: message.id,
          author_name: message.author_name,
          content: message.content,
          media_alt: message.media_alt,
          mentions: message.mentions,
          reply: message.reply,
        })
        .catch(() => {
          /* reactive AI failures must never break real user posting */
        });
    }

    return jsonResponse({
      ok: true,
      message,
    });
  }

  private async resolveReactionMeta(
    messageId: number,
    reactionKey: string,
    rawLabel: unknown,
    rawUrl: unknown,
  ): Promise<{ label: string; url: string } | null> {
    const quick = getDiscordQuickReaction(reactionKey);
    if (quick) {
      return { label: quick.label, url: quick.url };
    }
    const existingForMsg = await this.db.first<{
      reaction_label: string;
      reaction_url: string;
    }>(
      `SELECT reaction_label, reaction_url
       FROM ref_chat_reactions
       WHERE message_id = ? AND reaction_key = ? AND reaction_url != ''
       LIMIT 1`,
      messageId,
      reactionKey,
    );
    if (existingForMsg) {
      const safeExisting = cleanReactionMediaUrl(existingForMsg.reaction_url);
      if (safeExisting) {
        return {
          label: String(existingForMsg.reaction_label || "Reaction").slice(0, 40),
          url: safeExisting,
        };
      }
    }
    const cleanUrl = cleanReactionMediaUrl(rawUrl);
    if (!cleanUrl) return null;
    const label = asTrimmed(rawLabel).slice(0, 40) || "Reaction";
    return { label, url: cleanUrl };
  }

  async handleToggleReaction(req: Request, idSeg: string): Promise<HttpResult> {
    const csrf = verifyCsrf(req);
    if (!csrf.ok) return forbidden(csrf.error);
    if (!verifySameOrigin(req)) return forbidden("origin");

    const id = parsePositiveId(idSeg);
    if (!id) return notFound("Message not found");

    const settings = await this.loadChatSettings();
    const eligibility = await this.resolveEligibility(req, settings);
    if (!eligibility.canWrite) {
      return jsonResponse({ error: eligibility.reason }, 403);
    }

    const loaded = await this.session.loadPerson(req);
    const person = loaded.person;
    if (!person) return jsonResponse({ error: "not_signed_in" }, 403);

    const body = await readBody(req);
    const reactionKey = asTrimmed(body?.reaction);
    if (!REACTION_KEY_RE.test(reactionKey)) {
      return badRequest("invalid_reaction");
    }

    const msg = await this.db.first<{ id: number }>(
      `SELECT id FROM ref_chat_messages WHERE id = ?`,
      id,
    );
    if (!msg) return notFound("Message not found");

    const actorKey = `p:${person.id}`;
    const existing = await this.db.first<{ id: number }>(
      `SELECT id FROM ref_chat_reactions
       WHERE message_id = ? AND reaction_key = ? AND actor_key = ?`,
      id,
      reactionKey,
      actorKey,
    );

    if (existing) {
      await this.db.run(`DELETE FROM ref_chat_reactions WHERE id = ?`, existing.id);
    } else {
      const meta = await this.resolveReactionMeta(id, reactionKey, body?.label, body?.url);
      if (!meta) return badRequest("invalid_reaction");

      const distinctRows = await this.db.all<{ reaction_key: string }>(
        `SELECT DISTINCT reaction_key FROM ref_chat_reactions WHERE message_id = ?`,
        id,
      );
      const alreadyHasKey = distinctRows.some((r) => r.reaction_key === reactionKey);
      if (!alreadyHasKey && distinctRows.length >= MAX_REACTIONS_PER_MSG) {
        return badRequest("max_reactions");
      }
      const authorName = this.resolvePersonChatName(person);
      await this.db.run(
        `INSERT OR IGNORE INTO ref_chat_reactions (
           message_id, reaction_key, reaction_label, reaction_url, actor_key, person_id, author_name, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        id,
        reactionKey,
        meta.label,
        meta.url,
        actorKey,
        person.id,
        authorName,
        Date.now(),
      );
    }

    const reactionsMap = await this.loadReactionsByMessageIds([id], person.id);
    return jsonResponse({
      ok: true,
      messageId: id,
      reactions: reactionsMap.get(id) || [],
    });
  }

  private async applyMessagePatch(
    req: Request,
    id: number,
    actor: Actor,
    returnAdminRow: boolean,
  ): Promise<HttpResult> {
    const current = await this.db.first<Row>(
      `SELECT * FROM ref_chat_messages WHERE id = ?`,
      id,
    );
    if (!current) return notFound("Message not found");
    const body = await readBody(req);
    if (!body) return badRequest("Invalid payload");

    const nextPinned =
      body.pinned !== undefined ? asBool(body.pinned) : Number(current.pinned) === 1;
    if (nextPinned === null) return badRequest("Invalid pinned flag");

    const hasMedia = Boolean(String(current.media_url || "").trim());
    const contentProvided = body.content !== undefined;
    const nextContent = contentProvided
      ? cleanMessageContent(body.content)
      : String(current.content || "");
    if (!nextContent && !hasMedia) {
      return badRequest("Message content is required");
    }

    let nextMentionsJson = String(current.mentions_json || "[]");
    if (contentProvided) {
      const knownNames = await this.collectKnownMentionNames();
      const replyName = String(current.reply_author_name || "").trim();
      const extraMention =
        replyName && replyName.toLowerCase() !== String(current.author_name || "").toLowerCase()
          ? replyName
          : undefined;
      nextMentionsJson = JSON.stringify(
        extractMentions(nextContent, knownNames, extraMention),
      );
    }

    let nextCreatedAt = Number(current.created_at) || Date.now();
    const hasCreatedAt = body.created_at !== undefined;
    if (hasCreatedAt) {
      const parsedTs = parseMessageTimestamp(body.created_at);
      if (parsedTs === null) return badRequest("Invalid message timestamp");
      nextCreatedAt = parsedTs;
    }

    if (nextPinned) {
      await this.db.batch([
        this.db.stmt(`UPDATE ref_chat_messages SET pinned = 0 WHERE pinned = 1`),
        this.db.stmt(
          `UPDATE ref_chat_messages
           SET pinned = 1, content = ?, mentions_json = ?, created_at = ?
           WHERE id = ?`,
          nextContent,
          nextMentionsJson,
          nextCreatedAt,
          id,
        ),
      ]);
    } else {
      await this.db.run(
        `UPDATE ref_chat_messages
         SET pinned = 0, content = ?, mentions_json = ?, created_at = ?
         WHERE id = ?`,
        nextContent,
        nextMentionsJson,
        nextCreatedAt,
        id,
      );
    }

    const loaded = await this.session.loadPerson(req);
    const updated = await this.loadOneHydratedMessage(
      id,
      loaded.person?.id ?? null,
      returnAdminRow,
    );
    await this.audit.audit(actor, "chat.msg_update", String(id), {
      pinned: nextPinned,
      ...(hasCreatedAt ? { created_at: nextCreatedAt } : {}),
    });
    return jsonResponse({
      ok: true,
      message: updated,
    });
  }

  async handlePublicModerateUpdate(
    req: Request,
    idSeg: string,
    actor: Actor,
  ): Promise<HttpResult> {
    const id = parsePositiveId(idSeg);
    if (!id) return notFound("Message not found");
    return this.applyMessagePatch(req, id, actor, false);
  }

  async handlePublicAdminDelete(idSeg: string, actor: Actor): Promise<HttpResult> {
    const id = parsePositiveId(idSeg);
    if (!id) return notFound("Message not found");
    const row = await this.db.first<Row>(
      `SELECT id, author_name, content FROM ref_chat_messages WHERE id = ?`,
      id,
    );
    if (!row) return notFound("Message not found");
    await this.db.run(`DELETE FROM ref_chat_messages WHERE id = ?`, id);
    await this.cleanupOrphanedChatData();
    await this.audit.audit(actor, "chat.delete_msg", String(id), {
      author: String(row.author_name || ""),
    });
    return jsonResponse({ ok: true });
  }

  async handleAdminChat(
    req: Request,
    segs: string[],
    m: string,
    actor: Actor,
    perms: { canModerate: boolean; canStudio: boolean } = { canModerate: true, canStudio: true },
  ): Promise<HttpResult> {
    if (segs.length === 0 && m === "GET") {
      if (!perms.canModerate && !perms.canStudio) {
        return forbidden("Forbidden");
      }
      const loaded = await this.session.loadPerson(req);
      const viewerPersonId = loaded.person?.id ?? null;
      const [msgRowsDesc, personaRows, lbRows, catalogRows, settings, aiSnapshot] = await Promise.all([
        this.db.all<Row>(
          `${MESSAGE_WITH_REPLY_SELECT}
           ORDER BY m.created_at DESC, m.id DESC
           LIMIT 120`,
        ),
        perms.canStudio
          ? this.db.all<Row>(`SELECT * FROM ref_chat_personas ORDER BY id ASC`)
          : Promise.resolve([] as Row[]),
        perms.canStudio
          ? this.db.all<{ username: string; wagered_cents: number }>(
              `SELECT p.username AS username, MAX(p.wagered_cents) AS wagered_cents
               FROM lb_players p
               JOIN leaderboards l ON l.id = p.board_id
               WHERE l.is_demo = 0 AND TRIM(p.username) != ''
               GROUP BY LOWER(TRIM(p.username))
               ORDER BY wagered_cents DESC
               LIMIT 40`,
            )
          : Promise.resolve([] as { username: string; wagered_cents: number }[]),
        perms.canStudio
          ? this.db.all<Row>(
              `SELECT * FROM ref_chat_catalog ORDER BY kind ASC, sort_order ASC, id DESC`,
            )
          : Promise.resolve([] as Row[]),
        this.loadChatSettings(),
        perms.canStudio ? this.ai.getAdminSnapshot() : Promise.resolve(null),
      ]);

      const messages = await this.hydrateMessages(
        msgRowsDesc.reverse(),
        viewerPersonId,
        true,
      );

      return jsonResponse({
        messages,
        personas: personaRows.map(mapPersona),
        leaderboardPlayers: lbRows.map((r) => ({
          username: String(r.username || ""),
          wagered_cents: Number(r.wagered_cents) || 0,
        })),
        catalog: catalogRows.map(mapCatalogRow),
        settings: {
          promoCode: settings.promoCode,
          minWageredCents: settings.minWageredCents,
          locked: settings.locked,
          autoSimEnabled: settings.autoSimEnabled,
          autoSimIntervalSec: settings.autoSimIntervalSec,
          gifProvider: settings.gifProvider,
          hasGifApiKey: Boolean(settings.gifApiKey),
          envGifProvider: this.getEnvGifProvider(),
        },
        ...(aiSnapshot ? { ai: aiSnapshot } : {}),
      });
    }

    if (segs.length === 1 && segs[0] === "media" && m === "POST") {
      if (!perms.canStudio) return forbidden("Requires Chat Studio permission");
      const body = await readBody(req, 3 * 1024 * 1024);
      if (!body) return badRequest("media_too_large");
      const stored = await this.storeUploadedMedia(body?.dataUrl, null);
      if (!stored.ok) return stored.res;
      await this.audit.audit(actor, "chat.media_upload", String(stored.id), {
        mime: stored.mime,
        bytes: stored.bytes,
      });
      return jsonResponse({
        ok: true,
        id: stored.id,
        url: stored.url,
        mime: stored.mime,
      });
    }

    if (segs.length === 1 && segs[0] === "catalog" && m === "POST") {
      if (!perms.canStudio) return forbidden("Requires Chat Studio permission");
      const body = await readBody(req);
      if (!body) return badRequest("Invalid payload");
      const kindRaw = asTrimmed(body.kind).toLowerCase();
      if (kindRaw !== "gif" && kindRaw !== "sticker") {
        return badRequest("Catalog kind must be gif or sticker");
      }
      const title = asTrimmed(body.title).slice(0, 60);
      if (!title) return badRequest("Title is required");
      const tags = asTrimmed(body.tags).slice(0, 120);
      const category = asTrimmed(body.category).slice(0, 32) || "Community";
      const url = cleanChatMediaUrl(body.url);
      if (!url) return badRequest("Provide a valid uploaded media path or https:// image/GIF URL");
      const previewUrl = cleanChatMediaUrl(body.preview_url) || url;
      const sortOrder = asInt(body.sort_order) ?? 0;
      const now = Date.now();

      const res = await this.db.run(
        `INSERT INTO ref_chat_catalog (kind, title, tags, category, url, preview_url, sort_order, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        kindRaw,
        title,
        tags,
        category,
        url,
        previewUrl,
        Math.max(-999, Math.min(999, sortOrder)),
        now,
      );
      const row = await this.db.first<Row>(
        `SELECT * FROM ref_chat_catalog WHERE id = ?`,
        Number(res.lastRowId),
      );
      this.gifSearchCache.clear();
      this.stickerSearchCache.clear();
      await this.audit.audit(actor, "chat.catalog_create", title, { kind: kindRaw, url });
      return jsonResponse({ ok: true, item: row ? mapCatalogRow(row) : null });
    }

    if (segs.length === 2 && segs[0] === "catalog" && m === "DELETE") {
      if (!perms.canStudio) return forbidden("Requires Chat Studio permission");
      const id = parsePositiveId(segs[1]);
      if (!id) return notFound("Catalog item not found");
      const existing = await this.db.first<Row>(
        `SELECT id, kind, title FROM ref_chat_catalog WHERE id = ?`,
        id,
      );
      if (!existing) return notFound("Catalog item not found");
      await this.db.batch([
        this.db.stmt(`DELETE FROM ref_chat_catalog WHERE id = ?`, id),
        this.db.stmt(`DELETE FROM ref_chat_reactions WHERE reaction_key = ?`, `custom:${id}`),
      ]);
      this.gifSearchCache.clear();
      this.stickerSearchCache.clear();
      await this.cleanupOrphanedChatData();
      await this.audit.audit(actor, "chat.catalog_delete", String(id), {
        title: String(existing.title || ""),
        kind: String(existing.kind || ""),
      });
      return jsonResponse({ ok: true });
    }

    if (segs.length === 1 && segs[0] === "send" && m === "POST") {
      if (!perms.canStudio) return forbidden("Requires Chat Studio permission");
      const body = await readBody(req);
      if (!body) return badRequest("Invalid payload");
      const authorName = asTrimmed(body.author_name).slice(0, 48);
      if (!authorName) return badRequest("Author name is required");
      const content = cleanMessageContent(body.content);

      const hasMediaInput =
        asTrimmed(body.media_url) !== "" || asTrimmed(body.media_kind) !== "";
      const mediaKind: ChatMediaKind = hasMediaInput
        ? cleanChatMediaKind(body.media_kind)
        : "";
      const mediaUrl = mediaKind ? cleanChatMediaUrl(body.media_url) : "";
      const mediaAlt = asTrimmed(body.media_alt).slice(0, 80);

      if (hasMediaInput && (!mediaKind || !mediaUrl)) {
        return badRequest("Invalid attachment URL or media kind");
      }
      if (!content && !mediaUrl) return badRequest("Message content or media is required");

      const authorAvatar = cleanAvatar(body.author_avatar);
      const authorColor = cleanColor(body.author_color);
      const authorBadge = cleanBadge(body.author_badge);
      const pinned = asBool(body.pinned) === true ? 1 : 0;
      let createdAt = Date.now();
      if (body.created_at !== undefined && body.created_at !== null && body.created_at !== "") {
        const parsedTs = parseMessageTimestamp(body.created_at);
        if (parsedTs === null) return badRequest("Invalid message timestamp");
        createdAt = parsedTs;
      }

      const [replyFields, knownNames] = await Promise.all([
        this.resolveReplyFields(body.reply_to_id, body.mention_reply, authorName),
        this.collectKnownMentionNames(),
      ]);
      const mentions = extractMentions(content, knownNames, replyFields.extraMention);
      const mentionsJson = JSON.stringify(mentions);

      const aiSource =
        asTrimmed(body.ai_source) === "venice_copilot" ? "venice_copilot" : "manual_studio";
      const aiModel = asTrimmed(body.ai_model).slice(0, 80);

      let insertedId = 0;
      if (pinned) {
        const batchRes = await this.db.batch([
          this.db.stmt(`UPDATE ref_chat_messages SET pinned = 0 WHERE pinned = 1`),
          this.db.stmt(
            `INSERT INTO ref_chat_messages (
               person_id, is_simulated, author_name, author_avatar,
               author_color, author_badge, content, pinned, created_at,
               reply_to_id, reply_author_name, reply_author_avatar, reply_author_color, reply_preview,
               media_url, media_kind, media_alt, mentions_json, ai_source, ai_model
             ) VALUES (NULL, 1, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            authorName,
            authorAvatar,
            authorColor,
            authorBadge,
            content,
            createdAt,
            replyFields.replyToId,
            replyFields.replyAuthorName,
            replyFields.replyAuthorAvatar,
            replyFields.replyAuthorColor,
            replyFields.replyPreview,
            mediaUrl,
            mediaKind,
            mediaAlt,
            mentionsJson,
            aiSource,
            aiModel,
          ),
        ]);
        insertedId = Number(batchRes[1]?.lastRowId) || 0;
      } else {
        const res = await this.db.run(
          `INSERT INTO ref_chat_messages (
             person_id, is_simulated, author_name, author_avatar,
             author_color, author_badge, content, pinned, created_at,
             reply_to_id, reply_author_name, reply_author_avatar, reply_author_color, reply_preview,
             media_url, media_kind, media_alt, mentions_json, ai_source, ai_model
           ) VALUES (NULL, 1, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          authorName,
          authorAvatar,
          authorColor,
          authorBadge,
          content,
          createdAt,
          replyFields.replyToId,
          replyFields.replyAuthorName,
          replyFields.replyAuthorAvatar,
          replyFields.replyAuthorColor,
          replyFields.replyPreview,
          mediaUrl,
          mediaKind,
          mediaAlt,
          mentionsJson,
          aiSource,
          aiModel,
        );
        insertedId = Number(res.lastRowId) || 0;
      }

      const loaded = await this.session.loadPerson(req);
      const message = insertedId
        ? await this.loadOneHydratedMessage(insertedId, loaded.person?.id ?? null, true)
        : null;
      await this.trimOldMessages();
      await this.audit.audit(actor, "chat.sim_send", "ref_chat", {
        author: authorName,
        pinned: Boolean(pinned),
        media_kind: mediaKind || null,
        reply_to_id: replyFields.replyToId,
        created_at: createdAt,
      });
      return jsonResponse({ ok: true, message });
    }

    if (segs.length === 3 && segs[0] === "messages" && segs[2] === "reactions") {
      if (m !== "POST") return methodNotAllowed(req.method);
      const id = parsePositiveId(segs[1]);
      if (!id) return notFound("Message not found");
      const msg = await this.db.first<{ id: number }>(
        `SELECT id FROM ref_chat_messages WHERE id = ?`,
        id,
      );
      if (!msg) return notFound("Message not found");

      const body = await readBody(req);
      if (asBool(body?.clear) === true) {
        if (!perms.canModerate) return forbidden("Forbidden");
        await this.db.run(`DELETE FROM ref_chat_reactions WHERE message_id = ?`, id);
        await this.audit.audit(actor, "chat.reactions_clear", String(id), {});
        return jsonResponse({ ok: true, messageId: id, reactions: [] });
      }

      if (!perms.canStudio) return forbidden("Requires Chat Studio permission");
      const reactionKey = asTrimmed(body?.reaction);
      if (!REACTION_KEY_RE.test(reactionKey)) {
        return badRequest("Invalid reaction");
      }
      const authorName = asTrimmed(body?.author_name).slice(0, 48) || "kdeenoff";
      const actorKey = `sim:${authorName.toLowerCase()}`;
      const existing = await this.db.first<{ id: number }>(
        `SELECT id FROM ref_chat_reactions
         WHERE message_id = ? AND reaction_key = ? AND actor_key = ?`,
        id,
        reactionKey,
        actorKey,
      );
      if (existing) {
        await this.db.run(`DELETE FROM ref_chat_reactions WHERE id = ?`, existing.id);
      } else {
        const meta = await this.resolveReactionMeta(id, reactionKey, body?.label, body?.url);
        if (!meta) return badRequest("Invalid reaction");
        await this.db.run(
          `INSERT OR IGNORE INTO ref_chat_reactions (
             message_id, reaction_key, reaction_label, reaction_url, actor_key, person_id, author_name, created_at
           ) VALUES (?, ?, ?, ?, ?, NULL, ?, ?)`,
          id,
          reactionKey,
          meta.label,
          meta.url,
          actorKey,
          authorName,
          Date.now(),
        );
      }
      const loaded = await this.session.loadPerson(req);
      const reactionsMap = await this.loadReactionsByMessageIds(
        [id],
        loaded.person?.id ?? null,
      );
      return jsonResponse({
        ok: true,
        messageId: id,
        reactions: reactionsMap.get(id) || [],
      });
    }

    if (segs.length === 2 && segs[0] === "messages") {
      if (!perms.canModerate) return forbidden("Forbidden");
      const id = parsePositiveId(segs[1]);
      if (!id) return notFound("Message not found");

      if (m === "PATCH") {
        return this.applyMessagePatch(req, id, actor, true);
      }

      if (m === "DELETE") {
        const current = await this.db.first<Row>(
          `SELECT id, author_name FROM ref_chat_messages WHERE id = ?`,
          id,
        );
        if (!current) return notFound("Message not found");
        await this.db.run(`DELETE FROM ref_chat_messages WHERE id = ?`, id);
        await this.cleanupOrphanedChatData();
        await this.audit.audit(actor, "chat.delete_msg", String(id), {
          author: String(current.author_name || ""),
        });
        return jsonResponse({ ok: true });
      }

      return methodNotAllowed(req.method);
    }

    if (segs.length === 1 && segs[0] === "clear" && m === "POST") {
      if (!perms.canStudio) return forbidden("Requires Chat Studio permission");
      const body = await readBody(req);
      const mode = asTrimmed(body?.mode).toLowerCase() === "simulated" ? "simulated" : "all";
      const res =
        mode === "simulated"
          ? await this.db.run(`DELETE FROM ref_chat_messages WHERE is_simulated = 1`)
          : await this.db.run(`DELETE FROM ref_chat_messages`);
      await this.cleanupOrphanedChatData();
      await this.audit.audit(actor, "chat.clear", mode, { deleted: res.changes });
      return jsonResponse({ ok: true, deleted: res.changes });
    }

    if (segs.length === 1 && segs[0] === "personas" && m === "POST") {
      if (!perms.canStudio) return forbidden("Requires Chat Studio permission");
      const body = await readBody(req);
      if (!body) return badRequest("Invalid payload");
      const name = asTrimmed(body.name).slice(0, 48);
      if (!name) return badRequest("Persona name is required");
      const avatarUrl = cleanAvatar(body.avatar_url);
      const color = cleanColor(body.color);
      const badge = cleanBadge(body.badge);
      const isStreamer = name.toLowerCase() === "kdeenoff" || badge.toUpperCase() === "STREAMER";
      const aiEnabled = body.ai_enabled !== undefined ? (asBool(body.ai_enabled) ? 1 : 0) : isStreamer ? 0 : 1;
      const archetype = asTrimmed(body.archetype).slice(0, 32) || (isStreamer ? "streamer" : "regular");
      const bioPrompt = asTrimmed(body.bio_prompt).slice(0, 400);
      const styleJson = serializePersonaStyle(body.style);
      const spiceRaw = asInt(body.spice_level) ?? 2;
      const spiceLevel = Math.max(1, Math.min(3, spiceRaw));
      const weightRaw = Number(body.activity_weight);
      const activityWeight = Number.isFinite(weightRaw) ? Math.max(0, Math.min(10, weightRaw)) : isStreamer ? 0 : 1.0;
      const now = Date.now();

      const res = await this.db.run(
        `INSERT INTO ref_chat_personas (
           name, avatar_url, color, badge, created_at,
           ai_enabled, archetype, bio_prompt, style_json, spice_level, activity_weight, last_ai_post_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
        name,
        avatarUrl,
        color,
        badge,
        now,
        aiEnabled,
        archetype,
        bioPrompt,
        styleJson,
        spiceLevel,
        activityWeight,
      );
      const row = await this.db.first<Row>(
        `SELECT * FROM ref_chat_personas WHERE id = ?`,
        Number(res.lastRowId),
      );
      await this.audit.audit(actor, "chat.persona_create", name, { archetype, aiEnabled: Boolean(aiEnabled) });
      return jsonResponse({ ok: true, persona: row ? mapPersona(row) : null });
    }

    if (segs.length === 2 && segs[0] === "personas" && segs[1] === "bulk" && m === "POST") {
      if (!perms.canStudio) return forbidden("Requires Chat Studio permission");
      const body = await readBody(req);
      if (!body) return badRequest("Invalid payload");
      const action = asTrimmed(body.action).toLowerCase();
      if (action === "enable_regulars") {
        const res = await this.db.run(
          `UPDATE ref_chat_personas
           SET ai_enabled = 1
           WHERE LOWER(name) != 'kdeenoff' AND UPPER(badge) != 'STREAMER'`,
        );
        await this.audit.audit(actor, "chat.persona_bulk", action, { updated: res.changes });
        return jsonResponse({ ok: true, updated: res.changes });
      }
      if (action === "disable_all") {
        const res = await this.db.run(`UPDATE ref_chat_personas SET ai_enabled = 0`);
        await this.audit.audit(actor, "chat.persona_bulk", action, { updated: res.changes });
        return jsonResponse({ ok: true, updated: res.changes });
      }
      return badRequest("Invalid bulk action");
    }

    if (segs.length === 2 && segs[0] === "personas" && m === "PATCH") {
      if (!perms.canStudio) return forbidden("Requires Chat Studio permission");
      const id = parsePositiveId(segs[1]);
      if (!id) return notFound("Persona not found");
      const current = await this.db.first<Row>(`SELECT * FROM ref_chat_personas WHERE id = ?`, id);
      if (!current) return notFound("Persona not found");
      const body = await readBody(req);
      if (!body) return badRequest("Invalid payload");

      const name = body.name !== undefined ? asTrimmed(body.name).slice(0, 48) : String(current.name || "");
      if (!name) return badRequest("Persona name is required");
      const avatarUrl = body.avatar_url !== undefined ? cleanAvatar(body.avatar_url) : String(current.avatar_url || "");
      const color = body.color !== undefined ? cleanColor(body.color) : cleanColor(current.color);
      const badge = body.badge !== undefined ? cleanBadge(body.badge) : cleanBadge(current.badge);
      const aiEnabled =
        body.ai_enabled !== undefined
          ? (asBool(body.ai_enabled) ? 1 : 0)
          : Number(current.ai_enabled) === 1 ? 1 : 0;
      const archetype =
        body.archetype !== undefined ? asTrimmed(body.archetype).slice(0, 32) || "regular" : String(current.archetype || "regular");
      const bioPrompt =
        body.bio_prompt !== undefined ? asTrimmed(body.bio_prompt).slice(0, 400) : String(current.bio_prompt || "");
      const styleJson =
        body.style !== undefined
          ? serializePersonaStyle(body.style)
          : String(current.style_json || "{}");
      const spiceRaw = body.spice_level !== undefined ? (asInt(body.spice_level) ?? 2) : Number(current.spice_level || 2);
      const spiceLevel = Math.max(1, Math.min(3, Math.trunc(spiceRaw)));
      const weightRaw =
        body.activity_weight !== undefined ? Number(body.activity_weight) : Number(current.activity_weight ?? 1);
      const activityWeight = Number.isFinite(weightRaw) ? Math.max(0, Math.min(10, weightRaw)) : 1.0;

      await this.db.run(
        `UPDATE ref_chat_personas
         SET name = ?, avatar_url = ?, color = ?, badge = ?,
             ai_enabled = ?, archetype = ?, bio_prompt = ?, style_json = ?,
             spice_level = ?, activity_weight = ?
         WHERE id = ?`,
        name,
        avatarUrl,
        color,
        badge,
        aiEnabled,
        archetype,
        bioPrompt,
        styleJson,
        spiceLevel,
        activityWeight,
        id,
      );
      const updated = await this.db.first<Row>(`SELECT * FROM ref_chat_personas WHERE id = ?`, id);
      await this.audit.audit(actor, "chat.persona_update", name, { id, aiEnabled: Boolean(aiEnabled), archetype });
      return jsonResponse({ ok: true, persona: updated ? mapPersona(updated) : null });
    }

    if (segs.length === 2 && segs[0] === "personas" && m === "DELETE") {
      if (!perms.canStudio) return forbidden("Requires Chat Studio permission");
      const id = parsePositiveId(segs[1]);
      if (!id) return notFound("Persona not found");
      const current = await this.db.first<Row>(
        `SELECT id, name FROM ref_chat_personas WHERE id = ?`,
        id,
      );
      if (!current) return notFound("Persona not found");
      await this.db.run(`DELETE FROM ref_chat_personas WHERE id = ?`, id);
      await this.audit.audit(actor, "chat.persona_delete", String(id), {
        name: String(current.name || ""),
      });
      return jsonResponse({ ok: true });
    }

    // ---- AI Director & Venice.ai Routes ----
    if (segs[0] === "ai") {
      if (!perms.canStudio) return forbidden("Requires Chat Studio permission");

      if (segs.length === 1 && m === "GET") {
        await this.ai.flushDueQueue().catch(() => {});
        return jsonResponse({ ok: true, ai: await this.ai.getAdminSnapshot() });
      }

      if (segs.length === 2 && segs[1] === "settings" && (m === "PUT" || m === "POST")) {
        const body = await readBody(req);
        if (!body) return badRequest("Invalid payload");
        await this.ai.saveAiSettings(body, actor);
        return jsonResponse({ ok: true, ai: await this.ai.getAdminSnapshot() });
      }

      if (segs.length === 2 && segs[1] === "models" && m === "POST") {
        const body = await readBody(req);
        const overrideKey = body?.apiKey ? asTrimmed(body.apiKey) : undefined;
        const result = await this.ai.fetchModels(overrideKey);
        if (!result.ok) return badRequest(result.error);
        return jsonResponse({
          ok: true,
          models: result.models,
          defaultUncensored: result.defaultUncensored,
        });
      }

      if (segs.length === 2 && segs[1] === "keys" && m === "GET") {
        const result = await this.ai.inspectVeniceAccount();
        if (!result.ok) return badRequest(result.error);
        return jsonResponse(result);
      }

      if (segs.length === 3 && segs[1] === "keys" && segs[2] === "inspect" && m === "POST") {
        const body = await readBody(req);
        const overrideAdmin = body?.adminKey ? asTrimmed(body.adminKey) : undefined;
        const result = await this.ai.inspectVeniceAccount(overrideAdmin);
        if (!result.ok) return badRequest(result.error);
        return jsonResponse(result);
      }

      if (segs.length === 3 && segs[1] === "keys" && segs[2] === "provision" && m === "POST") {
        const body = await readBody(req);
        const adminKey = body?.adminKey ? asTrimmed(body.adminKey) : undefined;
        const saveAdminKey = asBool(body?.saveAdminKey) === true;
        const result = await this.ai.manualProvisionKey({ adminKey, saveAdminKey }, actor);
        if (!result.ok) return badRequest(result.error);
        return jsonResponse({
          ok: true,
          key: {
            id: result.id,
            last6: result.last6,
            expiresAt: result.expiresAt,
          },
          ai: await this.ai.getAdminSnapshot(),
        });
      }

      if (segs.length === 3 && segs[1] === "keys" && m === "DELETE") {
        const keyId = asTrimmed(segs[2]);
        const result = await this.ai.revokeRemoteVeniceKey(keyId, actor);
        if (!result.ok) return badRequest(result.error);
        return jsonResponse({ ok: true, ai: await this.ai.getAdminSnapshot() });
      }

      if (segs.length === 2 && segs[1] === "trigger" && m === "POST") {
        const body = await readBody(req);
        if (!body) return badRequest("Invalid payload");
        const kind = asTrimmed(body.kind).toLowerCase() || "scene";

        if (kind === "reaction_wave") {
          const msgId = parsePositiveId(body.messageId);
          if (!msgId) return badRequest("Valid messageId is required");
          const result = await this.ai.triggerReactionWave(msgId, asInt(body.count) ?? 3);
          if (!result.ok) return badRequest(result.error);
          return jsonResponse({
            ok: true,
            reactions: result.reactions,
            queued: result.queued,
            ai: await this.ai.getAdminSnapshot(),
          });
        }

        if (kind === "publish_preview") {
          const rawActions = Array.isArray(body.actions) ? (body.actions as AiPreviewAction[]) : [];
          if (rawActions.length === 0) return badRequest("No preview actions provided");
          const queued = await this.ai.publishPreviewWave(
            rawActions,
            asTrimmed(body.model).slice(0, 100),
            actor,
          );
          return jsonResponse({
            ok: true,
            queued,
            ai: await this.ai.getAdminSnapshot(),
          });
        }

        const focus =
          kind === "hype_raffle"
            ? "raffle"
            : kind === "hype_leaderboard"
              ? "leaderboard"
              : "ambient";
        const previewOnly = asBool(body.previewOnly) === true;
        const forcePublish = asBool(body.forcePublish) === true;
        const directorPrompt = asTrimmed(body.prompt).slice(0, 260);
        const result = await this.ai.generateSceneWave({
          focus,
          directorPrompt,
          previewOnly,
          forcePublish,
          bypassBudget: true,
        });
        if (!result.ok) return badRequest(result.error);
        return jsonResponse({
          ok: true,
          waveId: result.waveId,
          status: result.status,
          model: result.model,
          actions: result.actions,
          queued: result.queued,
          ai: await this.ai.getAdminSnapshot(),
        });
      }

      if (segs.length === 2 && segs[1] === "copilot" && m === "POST") {
        const body = await readBody(req);
        if (!body) return badRequest("Invalid payload");
        const mode = asTrimmed(body.mode).toLowerCase();
        if (mode === "suggest_replies") {
          const msgId = parsePositiveId(body.messageId);
          if (!msgId) return badRequest("Valid messageId is required");
          const res = await this.ai.generateCopilotReplies(msgId);
          if (!res.ok) return badRequest(res.error);
          return jsonResponse({ ok: true, suggestions: res.suggestions, model: res.model });
        }
        if (mode === "rewrite") {
          const res = await this.ai.rewriteDraftAsPersona({
            authorName: asTrimmed(body.author_name).slice(0, 48),
            draft: asTrimmed(body.draft).slice(0, 280),
            badge: asTrimmed(body.author_badge).slice(0, 16),
          });
          if (!res.ok) return badRequest(res.error);
          return jsonResponse({ ok: true, variants: res.variants, model: res.model });
        }
        return badRequest("Invalid copilot mode");
      }

      if (segs.length === 2 && segs[1] === "sync-personas" && m === "POST") {
        const stats = await this.ai.syncSeededPersonas(actor);
        const personaRows = await this.db.all<Row>(`SELECT * FROM ref_chat_personas ORDER BY id ASC`);
        return jsonResponse({
          ok: true,
          ...stats,
          personas: personaRows.map(mapPersona),
          ai: await this.ai.getAdminSnapshot(),
        });
      }

      if (segs.length === 2 && segs[1] === "generate-persona" && m === "POST") {
        const body = await readBody(req);
        const hint = asTrimmed(body?.hint).slice(0, 200);
        const res = await this.ai.generateNewPersona(hint, actor);
        if (!res.ok) return badRequest(res.error);
        return jsonResponse({
          ok: true,
          persona: mapPersona(res.persona),
          model: res.model,
          ai: await this.ai.getAdminSnapshot(),
        });
      }

      if (segs.length === 3 && segs[1] === "queue" && segs[2] === "clear" && m === "POST") {
        const body = await readBody(req);
        const pause = asBool(body?.pause) === true;
        const result = await this.ai.clearQueue(pause, actor);
        return jsonResponse({ ok: true, ...result, ai: await this.ai.getAdminSnapshot() });
      }

      if (segs.length === 3 && segs[1] === "queue" && segs[2] === "approve" && m === "POST") {
        const body = await readBody(req);
        const waveId = asTrimmed(body?.waveId).slice(0, 64);
        if (!waveId) return badRequest("waveId is required");
        const result = await this.ai.approveWave(waveId, actor);
        if (!result.ok) return notFound("Draft wave not found");
        await this.ai.flushDueQueue().catch(() => {});
        return jsonResponse({ ok: true, count: result.count, ai: await this.ai.getAdminSnapshot() });
      }

      if (segs.length === 3 && segs[1] === "queue") {
        const qId = parsePositiveId(segs[2]);
        if (!qId) return notFound("Queue item not found");
        if (m === "PATCH") {
          const body = await readBody(req);
          if (!body) return badRequest("Invalid payload");
          const item = await this.ai.updateQueueItem(qId, asTrimmed(body.content), actor);
          if (!item) return notFound("Queue item not found");
          return jsonResponse({ ok: true, item, ai: await this.ai.getAdminSnapshot() });
        }
        if (m === "DELETE") {
          const wholeWave = searchParams(req).get("wave") === "1";
          const result = await this.ai.deleteQueueItemOrWave(qId, wholeWave, actor);
          return jsonResponse({ ok: true, ...result, ai: await this.ai.getAdminSnapshot() });
        }
        return methodNotAllowed(req.method);
      }

      return notFound();
    }

    if (segs.length === 1 && segs[0] === "settings" && (m === "PUT" || m === "POST")) {
      if (!perms.canStudio) return forbidden("Requires Chat Studio permission");
      const body = await readBody(req);
      if (!body) return badRequest("Invalid payload");

      const current = await this.loadChatSettings();
      let minWageredCents = current.minWageredCents;
      if (body.minWageredCents !== undefined) {
        const n = asInt(body.minWageredCents);
        if (n === null || n < 0 || n > 100_000_000) {
          return badRequest("Minimum wagered must be between 0 and 100,000,000 cents");
        }
        minWageredCents = n;
      }

      const lockedFlag =
        body.locked !== undefined ? asBool(body.locked) : current.locked;
      if (lockedFlag === null) return badRequest("Invalid locked flag");

      const autoSimFlag =
        body.autoSimEnabled !== undefined
          ? asBool(body.autoSimEnabled)
          : current.autoSimEnabled;
      if (autoSimFlag === null) return badRequest("Invalid autoSimEnabled flag");

      let autoSimIntervalSec = current.autoSimIntervalSec;
      if (body.autoSimIntervalSec !== undefined) {
        const sec = asInt(body.autoSimIntervalSec);
        if (sec === null || sec < 15 || sec > 3600) {
          return badRequest("Auto chatter interval must be between 15 and 3600 seconds");
        }
        autoSimIntervalSec = sec;
      }

      const gifProvider =
        body.gifProvider !== undefined
          ? normalizeGifProvider(body.gifProvider)
          : current.gifProvider;

      let gifApiKey = current.gifApiKey;
      if (body.gifApiKey !== undefined) {
        gifApiKey = asTrimmed(body.gifApiKey).slice(0, 200);
      }

      const now = Date.now();
      const pairs: [string, string][] = [
        ["ref_chat_min_wagered_cents", String(minWageredCents)],
        ["ref_chat_locked", lockedFlag ? "1" : "0"],
        ["ref_chat_auto_sim_enabled", autoSimFlag ? "1" : "0"],
        ["ref_chat_auto_sim_interval_sec", String(autoSimIntervalSec)],
        ["ref_chat_gif_provider", gifProvider],
      ];
      if (body.gifApiKey !== undefined) {
        pairs.push(["ref_chat_gif_api_key", gifApiKey]);
      }

      const stmts: BoundStatement[] = pairs.map(([key, value]) =>
        this.db.stmt(
          `INSERT INTO site_settings (key, value, updated_at) VALUES (?, ?, ?)
           ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
          key,
          value,
          now,
        ),
      );
      await this.db.batch(stmts);
      this.gifSearchCache.clear();
      this.stickerSearchCache.clear();
      await this.audit.audit(actor, "chat.settings", "ref_chat", {
        minWageredCents,
        locked: lockedFlag,
        autoSimEnabled: autoSimFlag,
        gifProvider,
        gifKeyUpdated: body.gifApiKey !== undefined,
      });

      const updated = await this.loadChatSettings();
      return jsonResponse({
        ok: true,
        settings: {
          promoCode: updated.promoCode,
          minWageredCents: updated.minWageredCents,
          locked: updated.locked,
          autoSimEnabled: updated.autoSimEnabled,
          autoSimIntervalSec: updated.autoSimIntervalSec,
          gifProvider: updated.gifProvider,
          hasGifApiKey: Boolean(updated.gifApiKey),
          envGifProvider: this.getEnvGifProvider(),
        },
      });
    }

    return notFound();
  }
}

function mapPersona(row: Row) {
  const name = String(row.name || "");
  const rawAvatar = String(row.avatar_url || "");
  const isStreamer = name.toLowerCase() === "kdeenoff" || String(row.badge || "").toUpperCase() === "STREAMER";
  const spiceRaw = Number(row.spice_level);
  const weightRaw = Number(row.activity_weight);
  return {
    id: Number(row.id),
    name,
    avatar_url: resolveAuthorAvatar(rawAvatar, name),
    raw_avatar_url: rawAvatar,
    color: cleanColor(row.color),
    badge: String(row.badge || ""),
    ai_enabled: row.ai_enabled === undefined ? !isStreamer : Number(row.ai_enabled) === 1,
    archetype: String(row.archetype || (isStreamer ? "streamer" : "regular")),
    bio_prompt: String(row.bio_prompt || ""),
    style: parsePersonaStyle(row.style_json),
    spice_level: Number.isFinite(spiceRaw) ? Math.max(1, Math.min(3, Math.trunc(spiceRaw))) : 2,
    activity_weight: Number.isFinite(weightRaw) ? Math.max(0, Math.min(10, weightRaw)) : isStreamer ? 0 : 1.0,
    last_ai_post_at: Number(row.last_ai_post_at) || 0,
    created_at: Number(row.created_at) || 0,
  };
}

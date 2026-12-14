/**
 * Shared Followers & Discord Bridge Chat.
 *   GET  /api/chat/followers       -> latest messages + eligibility + bridge settings
 *   POST /api/chat/followers       -> send message as eligible follower
 *   DELETE /api/chat/followers/:id -> admin delete message
 *   /api/admin/chat/*              -> admin bridge studio (send as site/discord, personas, moderation, settings)
 */
import { Injectable } from "@nestjs/common";
import type { Request } from "express";
import { AccessService } from "../access/access.service";
import { cleanRoleBadge } from "../access/roles";
import { type Actor, AuditService } from "../audit/audit.module";
import { verifyCsrf, verifySameOrigin } from "../common/csrf";
import { readBody } from "../common/http/read-body";
import {
  type HttpResult,
  badRequest,
  forbidden,
  jsonResponse,
  methodNotAllowed,
  notFound,
} from "../common/http/response";
import { asBool, asInt, asTrimmed, extractPromoCode } from "../common/validation";
import { DatabaseService, type BoundStatement, type Row } from "../database/database.service";
import { buildLeaderboardAvatarUrl } from "../leaderboards/lb-avatar";
import { SessionService } from "../session/session.service";

export type ChatSource = "site" | "discord";

export type EligibilityReason =
  | "eligible"
  | "admin"
  | "manual_allow"
  | "not_signed_in"
  | "no_partner_username"
  | "insufficient_wager"
  | "chat_locked"
  | "muted";

export interface FollowersChatSettings {
  promoCode: string;
  minWageredCents: number;
  discordLabel: string;
  discordUrl: string;
  locked: boolean;
  autoSimEnabled: boolean;
  autoSimIntervalSec: number;
}

const CHAT_SETTING_KEYS = [
  "promo_code",
  "followers_chat_min_wagered_cents",
  "followers_chat_discord_label",
  "followers_chat_discord_url",
  "followers_chat_locked",
  "followers_chat_auto_sim_enabled",
  "followers_chat_auto_sim_interval_sec",
] as const;

const SIM_CHAT_LINES = [
  "Anyone grinding the leaderboard today? Numbers are moving fast.",
  "Just checked the latest channel news — hype for tonight's stream!",
  "Make sure your partner username is saved in Account Settings before the next raffle.",
  "Good luck on the spins tonight everyone!",
  "Who is leading the race right now?",
  "Code KDEENOFF gang checking in from Discord!",
  "Waiting for the bonus hunt to start on Kick.",
  "That last raffle spin was so close!",
] as const;

function cleanSource(raw: unknown): ChatSource {
  return asTrimmed(raw).toLowerCase() === "discord" ? "discord" : "site";
}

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

function cleanDiscordUrl(raw: unknown): string | null {
  const s = asTrimmed(raw).slice(0, 300);
  if (!s) return "";
  if (/^https:\/\/(discord\.gg|discord\.com|discordapp\.com)\//i.test(s)) return s;
  return null;
}

function cleanMessageContent(raw: unknown): string {
  return String(raw ?? "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 320);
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

function resolveAuthorAvatar(avatar: string, authorName: string, source: ChatSource): string {
  if (avatar) return avatar;
  return buildLeaderboardAvatarUrl(
    authorName || "follower",
    source === "discord" ? "kdeenoff-camo" : "kdeenoff",
  );
}

function mapPublicMessage(row: Row) {
  const source = cleanSource(row.source);
  const authorName = String(row.author_name || "Follower");
  const rawAvatar = String(row.author_avatar || "");
  return {
    id: Number(row.id),
    source,
    author_name: authorName,
    author_avatar: resolveAuthorAvatar(rawAvatar, authorName, source),
    author_color: cleanColor(row.author_color),
    author_badge: String(row.author_badge || ""),
    discord_tag: String(row.discord_tag || ""),
    content: String(row.content || ""),
    pinned: Number(row.pinned) ? 1 : 0,
    created_at: Number(row.created_at) || 0,
  };
}

function mapAdminMessage(row: Row) {
  return {
    ...mapPublicMessage(row),
    person_id: row.person_id ? String(row.person_id) : null,
    is_simulated: Number(row.is_simulated) ? 1 : 0,
  };
}

function mapPersona(row: Row) {
  const source = cleanSource(row.source);
  const name = String(row.name || "");
  const rawAvatar = String(row.avatar_url || "");
  return {
    id: Number(row.id),
    source,
    name,
    avatar_url: resolveAuthorAvatar(rawAvatar, name, source),
    raw_avatar_url: rawAvatar,
    color: cleanColor(row.color),
    badge: String(row.badge || ""),
    discord_tag: String(row.discord_tag || ""),
    created_at: Number(row.created_at) || 0,
  };
}

@Injectable()
export class FollowersChatService {
  constructor(
    private readonly db: DatabaseService,
    private readonly session: SessionService,
    private readonly access: AccessService,
    private readonly audit: AuditService,
  ) {}

  async loadChatSettings(): Promise<FollowersChatSettings> {
    const placeholders = CHAT_SETTING_KEYS.map(() => "?").join(", ");
    const rows = await this.db.all<{ key: string; value: string }>(
      `SELECT key, value FROM site_settings WHERE key IN (${placeholders})`,
      ...CHAT_SETTING_KEYS,
    );
    const map: Record<string, string> = {};
    for (const r of rows) {
      map[r.key] = String(r.value ?? "");
    }
    const minRaw = Number(map.followers_chat_min_wagered_cents);
    const minWageredCents =
      Number.isFinite(minRaw) && minRaw >= 0 ? Math.min(100_000_000, Math.trunc(minRaw)) : 1;
    const intervalRaw = Number(map.followers_chat_auto_sim_interval_sec);
    const autoSimIntervalSec =
      Number.isFinite(intervalRaw) && intervalRaw >= 15
        ? Math.min(3600, Math.trunc(intervalRaw))
        : 90;

    return {
      promoCode: extractPromoCode(map.promo_code) || "KDEENOFF",
      minWageredCents,
      discordLabel: (map.followers_chat_discord_label || "#followers-chat").trim().slice(0, 40) || "#followers-chat",
      discordUrl: cleanDiscordUrl(map.followers_chat_discord_url) || "",
      locked: map.followers_chat_locked === "1" || map.followers_chat_locked === "true",
      autoSimEnabled:
        map.followers_chat_auto_sim_enabled === "1" ||
        map.followers_chat_auto_sim_enabled === "true",
      autoSimIntervalSec,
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
    settingsArg?: FollowersChatSettings,
  ): Promise<{
    canWrite: boolean;
    reason: EligibilityReason;
    minWageredCents: number;
    userWageredCents: number;
    partnerUsername: string;
    promoCode: string;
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
      };
    }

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
      };
    }

    return {
      canWrite: false,
      reason: "insufficient_wager",
      minWageredCents: settings.minWageredCents,
      userWageredCents,
      partnerUsername: person.partnerUsername,
      promoCode: settings.promoCode,
    };
  }

  private async maybeRunAutoSim(settings: FollowersChatSettings): Promise<void> {
    if (!settings.autoSimEnabled) return;
    const now = Date.now();
    const latest = await this.db.first<{ created_at: number; author_name: string }>(
      `SELECT created_at, author_name FROM followers_chat_messages
       WHERE created_at <= ?
       ORDER BY created_at DESC, id DESC LIMIT 1`,
      now,
    );
    if (latest && now - Number(latest.created_at) < settings.autoSimIntervalSec * 1000) {
      return;
    }

    const personas = await this.db.all<Row>(`SELECT * FROM followers_chat_personas`);
    if (personas.length === 0) return;
    const lastAuthor = String(latest?.author_name || "").toLowerCase();
    const candidates = personas.filter(
      (p) => String(p.name || "").toLowerCase() !== lastAuthor,
    );
    const pool = candidates.length > 0 ? candidates : personas;
    const picked = pool[Math.floor(Math.random() * pool.length)];
    const content = SIM_CHAT_LINES[Math.floor(Math.random() * SIM_CHAT_LINES.length)];
    const source = cleanSource(picked.source);

    await this.db.run(
      `INSERT INTO followers_chat_messages (
         source, person_id, is_simulated, author_name, author_avatar,
         author_color, author_badge, discord_tag, content, pinned, created_at
       ) VALUES (?, NULL, 1, ?, ?, ?, ?, ?, ?, 0, ?)`,
      source,
      String(picked.name || "Follower"),
      String(picked.avatar_url || ""),
      cleanColor(picked.color),
      String(picked.badge || ""),
      source === "discord" ? String(picked.discord_tag || picked.name || "") : "",
      content,
      now,
    );

    await this.trimOldMessages();
  }

  private async trimOldMessages(): Promise<void> {
    const countRow = await this.db.first<{ c: number }>(
      `SELECT COUNT(*) AS c FROM followers_chat_messages`,
    );
    if (Number(countRow?.c || 0) <= 400) return;
    await this.db.run(
      `DELETE FROM followers_chat_messages
       WHERE pinned = 0
         AND id NOT IN (
           SELECT id FROM followers_chat_messages ORDER BY created_at DESC, id DESC LIMIT 300
         )`,
    );
  }

  async handleGetChat(req: Request): Promise<HttpResult> {
    const settings = await this.loadChatSettings();
    try {
      await this.maybeRunAutoSim(settings);
    } catch {
      /* never fail chat reads on background sim */
    }

    const rows = await this.db.all<Row>(
      `SELECT id, source, author_name, author_avatar, author_color,
              author_badge, discord_tag, content, pinned, created_at
       FROM followers_chat_messages
       ORDER BY created_at DESC, id DESC
       LIMIT 80`,
    );
    const messages = rows.reverse().map(mapPublicMessage);
    const pinnedRow = await this.db.first<Row>(
      `SELECT id, source, author_name, author_avatar, author_color,
              author_badge, discord_tag, content, pinned, created_at
       FROM followers_chat_messages
       WHERE pinned = 1
       ORDER BY id DESC
       LIMIT 1`,
    );
    const eligibility = await this.resolveEligibility(req, settings);

    return jsonResponse({
      messages,
      pinnedMessage: pinnedRow ? mapPublicMessage(pinnedRow) : null,
      eligibility,
      settings: {
        discordLabel: settings.discordLabel,
        discordUrl: settings.discordUrl,
        locked: settings.locked,
        minWageredCents: settings.minWageredCents,
      },
    });
  }

  async handlePostMessage(req: Request): Promise<HttpResult> {
    const csrf = verifyCsrf(req);
    if (!csrf.ok) return forbidden(csrf.error);
    if (!verifySameOrigin(req)) return forbidden("origin");

    const body = await readBody(req);
    const content = cleanMessageContent(body?.content);
    if (!content) return badRequest("empty");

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
        `SELECT created_at FROM followers_chat_messages
         WHERE person_id = ? AND created_at > ?
         ORDER BY id DESC LIMIT 1`,
        person.id,
        now - 2000,
      );
      if (recent) {
        return jsonResponse({ error: "slow_down" }, 429);
      }
    }

    const authorName =
      person.name ||
      person.partnerUsername ||
      (person.email ? person.email.split("@")[0] : "") ||
      "Follower";
    const authorAvatar =
      person.kickUserId && person.name
        ? buildLeaderboardAvatarUrl(person.name)
        : buildLeaderboardAvatarUrl(authorName);
    const authorBadge = roles.roleBadge || "";
    const authorColor = roles.roleColor || "";

    const res = await this.db.run(
      `INSERT INTO followers_chat_messages (
         source, person_id, is_simulated, author_name, author_avatar,
         author_color, author_badge, discord_tag, content, pinned, created_at
       ) VALUES ('site', ?, 0, ?, ?, ?, ?, '', ?, 0, ?)`,
      person.id,
      authorName.slice(0, 48),
      authorAvatar,
      authorColor,
      authorBadge,
      content,
      now,
    );
    await this.trimOldMessages();

    const row = await this.db.first<Row>(
      `SELECT id, source, author_name, author_avatar, author_color,
              author_badge, discord_tag, content, pinned, created_at
       FROM followers_chat_messages WHERE id = ?`,
      Number(res.lastRowId),
    );

    return jsonResponse({
      ok: true,
      message: row ? mapPublicMessage(row) : null,
    });
  }

  private async applyMessagePatch(
    req: Request,
    id: number,
    actor: Actor,
    returnAdminRow: boolean,
  ): Promise<HttpResult> {
    const current = await this.db.first<Row>(
      `SELECT * FROM followers_chat_messages WHERE id = ?`,
      id,
    );
    if (!current) return notFound("Message not found");
    const body = await readBody(req);
    if (!body) return badRequest("Invalid payload");

    const nextPinned =
      body.pinned !== undefined ? asBool(body.pinned) : Number(current.pinned) === 1;
    if (nextPinned === null) return badRequest("Invalid pinned flag");

    const nextContent =
      body.content !== undefined
        ? cleanMessageContent(body.content)
        : String(current.content || "");
    if (!nextContent) return badRequest("Message content is required");

    let nextCreatedAt = Number(current.created_at) || Date.now();
    const hasCreatedAt = body.created_at !== undefined;
    if (hasCreatedAt) {
      const parsedTs = parseMessageTimestamp(body.created_at);
      if (parsedTs === null) return badRequest("Invalid message timestamp");
      nextCreatedAt = parsedTs;
    }

    if (nextPinned) {
      await this.db.batch([
        this.db.stmt(`UPDATE followers_chat_messages SET pinned = 0 WHERE pinned = 1`),
        this.db.stmt(
          `UPDATE followers_chat_messages SET pinned = 1, content = ?, created_at = ? WHERE id = ?`,
          nextContent,
          nextCreatedAt,
          id,
        ),
      ]);
    } else {
      await this.db.run(
        `UPDATE followers_chat_messages SET pinned = 0, content = ?, created_at = ? WHERE id = ?`,
        nextContent,
        nextCreatedAt,
        id,
      );
    }

    const updated = await this.db.first<Row>(
      `SELECT * FROM followers_chat_messages WHERE id = ?`,
      id,
    );
    await this.audit.audit(actor, "chat.msg_update", String(id), {
      pinned: nextPinned,
      ...(hasCreatedAt ? { created_at: nextCreatedAt } : {}),
    });
    return jsonResponse({
      ok: true,
      message: updated
        ? returnAdminRow
          ? mapAdminMessage(updated)
          : mapPublicMessage(updated)
        : null,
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
      `SELECT id, author_name, content FROM followers_chat_messages WHERE id = ?`,
      id,
    );
    if (!row) return notFound("Message not found");
    await this.db.run(`DELETE FROM followers_chat_messages WHERE id = ?`, id);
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
      const [msgRows, personaRows, lbRows, settings] = await Promise.all([
        this.db.all<Row>(
          `SELECT * FROM followers_chat_messages ORDER BY created_at DESC, id DESC LIMIT 120`,
        ),
        perms.canStudio
          ? this.db.all<Row>(
              `SELECT * FROM followers_chat_personas ORDER BY source ASC, id ASC`,
            )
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
        this.loadChatSettings(),
      ]);

      return jsonResponse({
        messages: msgRows.reverse().map(mapAdminMessage),
        personas: personaRows.map(mapPersona),
        leaderboardPlayers: lbRows.map((r) => ({
          username: String(r.username || ""),
          wagered_cents: Number(r.wagered_cents) || 0,
        })),
        settings,
      });
    }

    if (segs.length === 1 && segs[0] === "send" && m === "POST") {
      if (!perms.canStudio) return forbidden("Requires Chat Studio permission");
      const body = await readBody(req);
      if (!body) return badRequest("Invalid payload");
      const source = cleanSource(body.source);
      const authorName = asTrimmed(body.author_name).slice(0, 48);
      if (!authorName) return badRequest("Author name is required");
      const content = cleanMessageContent(body.content);
      if (!content) return badRequest("Message content is required");

      const authorAvatar = cleanAvatar(body.author_avatar);
      const authorColor = cleanColor(body.author_color);
      const authorBadge = cleanBadge(body.author_badge);
      const discordTag =
        source === "discord"
          ? asTrimmed(body.discord_tag || authorName).slice(0, 48)
          : "";
      const pinned = asBool(body.pinned) === true ? 1 : 0;
      let createdAt = Date.now();
      if (body.created_at !== undefined && body.created_at !== null && body.created_at !== "") {
        const parsedTs = parseMessageTimestamp(body.created_at);
        if (parsedTs === null) return badRequest("Invalid message timestamp");
        createdAt = parsedTs;
      }

      let insertedId = 0;
      if (pinned) {
        const batchRes = await this.db.batch([
          this.db.stmt(`UPDATE followers_chat_messages SET pinned = 0 WHERE pinned = 1`),
          this.db.stmt(
            `INSERT INTO followers_chat_messages (
               source, person_id, is_simulated, author_name, author_avatar,
               author_color, author_badge, discord_tag, content, pinned, created_at
             ) VALUES (?, NULL, 1, ?, ?, ?, ?, ?, ?, 1, ?)`,
            source,
            authorName,
            authorAvatar,
            authorColor,
            authorBadge,
            discordTag,
            content,
            createdAt,
          ),
        ]);
        insertedId = Number(batchRes[1]?.lastRowId) || 0;
      } else {
        const res = await this.db.run(
          `INSERT INTO followers_chat_messages (
             source, person_id, is_simulated, author_name, author_avatar,
             author_color, author_badge, discord_tag, content, pinned, created_at
           ) VALUES (?, NULL, 1, ?, ?, ?, ?, ?, ?, 0, ?)`,
          source,
          authorName,
          authorAvatar,
          authorColor,
          authorBadge,
          discordTag,
          content,
          createdAt,
        );
        insertedId = Number(res.lastRowId) || 0;
      }

      const row = insertedId
        ? await this.db.first<Row>(`SELECT * FROM followers_chat_messages WHERE id = ?`, insertedId)
        : null;
      await this.trimOldMessages();
      await this.audit.audit(actor, "chat.sim_send", source, {
        author: authorName,
        pinned: Boolean(pinned),
        created_at: createdAt,
      });
      return jsonResponse({ ok: true, message: row ? mapAdminMessage(row) : null });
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
          `SELECT id, author_name FROM followers_chat_messages WHERE id = ?`,
          id,
        );
        if (!current) return notFound("Message not found");
        await this.db.run(`DELETE FROM followers_chat_messages WHERE id = ?`, id);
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
          ? await this.db.run(`DELETE FROM followers_chat_messages WHERE is_simulated = 1`)
          : await this.db.run(`DELETE FROM followers_chat_messages`);
      await this.audit.audit(actor, "chat.clear", mode, { deleted: res.changes });
      return jsonResponse({ ok: true, deleted: res.changes });
    }

    if (segs.length === 1 && segs[0] === "personas" && m === "POST") {
      if (!perms.canStudio) return forbidden("Requires Chat Studio permission");
      const body = await readBody(req);
      if (!body) return badRequest("Invalid payload");
      const source = cleanSource(body.source);
      const name = asTrimmed(body.name).slice(0, 48);
      if (!name) return badRequest("Persona name is required");
      const avatarUrl = cleanAvatar(body.avatar_url);
      const color = cleanColor(body.color);
      const badge = cleanBadge(body.badge);
      const discordTag =
        source === "discord" ? asTrimmed(body.discord_tag || name).slice(0, 48) : "";
      const now = Date.now();

      const res = await this.db.run(
        `INSERT INTO followers_chat_personas (source, name, avatar_url, color, badge, discord_tag, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        source,
        name,
        avatarUrl,
        color,
        badge,
        discordTag,
        now,
      );
      const row = await this.db.first<Row>(
        `SELECT * FROM followers_chat_personas WHERE id = ?`,
        Number(res.lastRowId),
      );
      await this.audit.audit(actor, "chat.persona_create", name, { source });
      return jsonResponse({ ok: true, persona: row ? mapPersona(row) : null });
    }

    if (segs.length === 2 && segs[0] === "personas" && m === "DELETE") {
      if (!perms.canStudio) return forbidden("Requires Chat Studio permission");
      const id = parsePositiveId(segs[1]);
      if (!id) return notFound("Persona not found");
      const current = await this.db.first<Row>(
        `SELECT id, name FROM followers_chat_personas WHERE id = ?`,
        id,
      );
      if (!current) return notFound("Persona not found");
      await this.db.run(`DELETE FROM followers_chat_personas WHERE id = ?`, id);
      await this.audit.audit(actor, "chat.persona_delete", String(id), {
        name: String(current.name || ""),
      });
      return jsonResponse({ ok: true });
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

      const discordLabel =
        body.discordLabel !== undefined
          ? asTrimmed(body.discordLabel).slice(0, 40) || "#followers-chat"
          : current.discordLabel;

      let discordUrl = current.discordUrl;
      if (body.discordUrl !== undefined) {
        const cleaned = cleanDiscordUrl(body.discordUrl);
        if (cleaned === null) {
          return badRequest("Discord URL must be empty or start with https://discord.gg/ or https://discord.com/");
        }
        discordUrl = cleaned;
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

      const now = Date.now();
      const pairs: [string, string][] = [
        ["followers_chat_min_wagered_cents", String(minWageredCents)],
        ["followers_chat_discord_label", discordLabel],
        ["followers_chat_discord_url", discordUrl],
        ["followers_chat_locked", lockedFlag ? "1" : "0"],
        ["followers_chat_auto_sim_enabled", autoSimFlag ? "1" : "0"],
        ["followers_chat_auto_sim_interval_sec", String(autoSimIntervalSec)],
      ];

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
      await this.audit.audit(actor, "chat.settings", "followers_chat", {
        minWageredCents,
        locked: lockedFlag,
        autoSimEnabled: autoSimFlag,
      });

      return jsonResponse({
        ok: true,
        settings: await this.loadChatSettings(),
      });
    }

    return notFound();
  }
}

/**
 * Ref Chat AI Director & Outbox Queue Service (powered by Venice.ai).
 * Generates multi-message English chat scenes, reactive replies to real users,
 * co-pilot suggestions, persona rewrites, and organic reaction waves.
 *
 * Pure ES2022 (no Node built-ins) so it compiles in both NestJS and Cloudflare Worker targets.
 */
import { Injectable } from "@nestjs/common";
import { type Actor, AuditService } from "../audit/audit.module";
import { extractPromoCode } from "../common/validation";
import { AppConfig } from "../config/app-config";
import { DatabaseService, type BoundStatement, type Row } from "../database/database.service";
import { buildLeaderboardAvatarUrl } from "../leaderboards/lb-avatar";
import {
  AI_EMOTE_CATALOG,
  ARCHETYPE_TEMPLATES,
  SEEDED_PERSONA_PROFILES,
  findAiEmote,
  parsePersonaStyle,
  sanitizeAiChatLine,
  serializePersonaStyle,
  type PersonaStyleRules,
} from "./ref-chat-ai-catalog";
import {
  DISCORD_QUICK_REACTIONS,
  buildReplyPreview,
  extractMentions,
  getDiscordQuickReaction,
} from "./ref-chat-catalog";
import {
  callVeniceChat,
  createVeniceInferenceKey,
  extractJsonFromLlm,
  getVeniceRateLimitsAndBalances,
  listVeniceApiKeys,
  listVeniceModels,
  revokeVeniceApiKey,
  type VeniceAccountBalanceInfo,
  type VeniceChatMessage,
  type VeniceChatResult,
  type VeniceModelInfo,
  type VeniceRemoteKeyInfo,
} from "./venice-client";

export type AiMode = "off" | "ambient" | "interactive";
export type AiApprovalMode = "auto" | "approval";
export type AiMood = "chill" | "pre_stream" | "live_slots" | "max_win" | "copium";
export type KickOverrideMode = "auto" | "live" | "offline";

export interface RefChatAiSettings {
  mode: AiMode;
  approvalMode: AiApprovalMode;
  veniceApiKey: string;
  veniceAdminKey: string;
  autoProvision: boolean;
  rotateDays: number;
  revokeOldOnRotate: boolean;
  keyLimitUsd: number;
  keyLimitDiem: number;
  managedKeyId: string;
  managedKeyLast6: string;
  managedKeyCreatedAt: number;
  managedKeyExpiresAt: number;
  lastProvisionAt: number;
  model: string;
  mood: AiMood;
  spiceLevel: 1 | 2 | 3;
  kickAutoScale: boolean;
  kickOverride: KickOverrideMode;
  minIntervalSec: number;
  maxIntervalSec: number;
  replyChancePct: number;
  emoteChancePct: number;
  maxCallsPerHour: number;
  maxMsgsPerDay: number;
  topicNote: string;
  topicExpiresAt: number;
  nextSceneAt: number;
  lastUserReplyAt: number;
}

export interface AiPersonaRow {
  id: number;
  name: string;
  avatar_url: string;
  color: string;
  badge: string;
  ai_enabled: boolean;
  archetype: string;
  bio_prompt: string;
  style: PersonaStyleRules;
  spice_level: number;
  activity_weight: number;
  last_ai_post_at: number;
}

export interface AiQueueItemPayload {
  id: number;
  wave_id: string;
  status: "draft" | "scheduled" | "sent" | "cancelled";
  action_kind: "message" | "reaction";
  source: string;
  persona_id: number | null;
  author_name: string;
  author_avatar: string;
  author_color: string;
  author_badge: string;
  content: string;
  media_url: string;
  media_kind: string;
  media_alt: string;
  reply_to_msg_id: number | null;
  reply_to_queue_idx: number | null;
  target_msg_id: number | null;
  reaction_key: string;
  ai_model: string;
  deliver_at: number;
  sent_msg_id: number | null;
  created_at: number;
}

export interface AiLogPayload {
  id: number;
  kind: string;
  model: string;
  status: string;
  prompt_tokens: number;
  completion_tokens: number;
  messages_generated: number;
  summary: string;
  error_text: string;
  created_at: number;
}

export interface AiPreviewAction {
  idx: number;
  action_kind: "message" | "reaction";
  persona_id: number | null;
  author_name: string;
  author_avatar: string;
  author_color: string;
  author_badge: string;
  content: string;
  media_url: string;
  media_kind: string;
  media_alt: string;
  reply_to_msg_id: number | null;
  reply_to_queue_idx: number | null;
  target_msg_id: number | null;
  reaction_key: string;
  delay_sec: number;
}

export interface AiCopilotSuggestion {
  persona_id: number | null;
  author_name: string;
  author_avatar: string;
  author_color: string;
  author_badge: string;
  content: string;
  emote_key?: string;
  media_url?: string;
  media_kind?: string;
  media_alt?: string;
  ai_model: string;
}

interface KickStatusSnapshot {
  state: "live" | "offline" | "unknown";
  source: "override" | "kick_api" | "fallback";
  channel: string;
  title: string;
  category: string;
  viewers: number;
  checkedAt: number;
}

interface LiveContextSnapshot {
  kick: KickStatusSnapshot;
  promoCode: string;
  topicNote: string;
  leaderboards: Array<{
    title: string;
    prizePoolDollars: number;
    top: Array<{ username: string; wagerDollars: number }>;
  }>;
  activeRaffles: Array<{ id: number; title: string; prize: string; entries: number }>;
  recentWinner: string;
  latestBlog: string;
  recentMessages: Array<{
    id: number;
    author_name: string;
    is_simulated: number;
    content: string;
    media_alt: string;
    reply_author_name: string;
  }>;
  checkedAt: number;
}

const AI_SETTING_KEYS = [
  "ref_chat_ai_mode",
  "ref_chat_ai_approval_mode",
  "ref_chat_ai_venice_key",
  "ref_chat_ai_venice_admin_key",
  "ref_chat_ai_auto_provision",
  "ref_chat_ai_rotate_days",
  "ref_chat_ai_revoke_old_on_rotate",
  "ref_chat_ai_key_limit_usd",
  "ref_chat_ai_key_limit_diem",
  "ref_chat_ai_managed_key_id",
  "ref_chat_ai_managed_key_last6",
  "ref_chat_ai_managed_key_created_at",
  "ref_chat_ai_managed_key_expires_at",
  "ref_chat_ai_last_provision_at",
  "ref_chat_ai_model",
  "ref_chat_ai_mood",
  "ref_chat_ai_spice_level",
  "ref_chat_ai_kick_auto_scale",
  "ref_chat_ai_kick_override",
  "ref_chat_ai_min_interval_sec",
  "ref_chat_ai_max_interval_sec",
  "ref_chat_ai_reply_chance_pct",
  "ref_chat_ai_emote_chance_pct",
  "ref_chat_ai_max_calls_per_hour",
  "ref_chat_ai_max_msgs_per_day",
  "ref_chat_ai_topic_note",
  "ref_chat_ai_topic_expires_at",
  "ref_chat_ai_next_scene_at",
  "ref_chat_ai_last_user_reply_at",
  "promo_code",
  "kick_channel",
] as const;

const AUTO_REPROVISION_COOLDOWN_MS = 10 * 60_000;
const ROTATE_BEFORE_EXPIRY_MS = 24 * 60 * 60_000;

const MOOD_MULTIPLIERS: Readonly<Record<AiMood, number>> = {
  chill: 1.0,
  pre_stream: 0.65,
  live_slots: 0.45,
  max_win: 0.35,
  copium: 0.5,
};

const MOOD_DESCRIPTIONS: Readonly<Record<AiMood, string>> = {
  chill: "Off-stream / chill hangout vibes. Lazy banter about past sessions, favorite slots, leaderboard gaps, food, sleep, or casual jokes.",
  pre_stream: "Pre-stream hype! Viewers arriving, wondering what slot kdeen opens with, checking balance/raffle status, light roasting.",
  live_slots: "Active live slot session! Short snappy reactions to spins, bonus buys, turbo mode, calling slots rigged or due.",
  max_win: "Huge win / hype eruption! Chat is buzzing, W's, cashout screams, disbelief, celebrating the hit.",
  copium: "Brutal cold run / dead bonuses! Dark humor, tilt, swearing about rigged Hacksaw/Pragmatic slots, copium jokes about next one paying.",
};

const SPICE_INSTRUCTIONS: Readonly<Record<1 | 2 | 3, string>> = {
  1: "Tone Level 1 (Mild Banter): Playful teasing and gambling slang without heavy profanity.",
  2: "Tone Level 2 (Authentic Kick Chat): Raw casual online chat with natural mild-to-moderate swearing when fitting (ffs, wtf, shit, bullshit, fuck, cooked, ass, rigged). Keep it funny and relatable, never preachy.",
  3: "Tone Level 3 (Unfiltered Degenerate): Completely unvarnished, sharp-tongued gambling stream chat. Natural profanity, brutal sarcasm, savage roasts about dead bonuses and blowing balances, full uncensored energy. Still NO external URLs, NO fake giveaway/money promises, and NO extreme hate slurs.",
};

const REACTION_KEYS = DISCORD_QUICK_REACTIONS.map((r) => r.key);
const QUICK_REACTION_LABEL_MAP = new Map(DISCORD_QUICK_REACTIONS.map((r) => [r.key, r.label]));

const USER_REPLY_COOLDOWN_MS = 12_000;
const CONTEXT_CACHE_TTL_MS = 45_000;
const KICK_CACHE_TTL_MS = 60_000;

function makeWaveId(): string {
  return `w_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function randBetween(min: number, max: number): number {
  const lo = Math.min(min, max);
  const hi = Math.max(min, max);
  return lo + Math.random() * (hi - lo);
}

function clampInt(val: unknown, min: number, max: number, fallback: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.trunc(n)));
}

function cleanMode(raw: unknown): AiMode {
  const s = String(raw || "").trim().toLowerCase();
  if (s === "ambient" || s === "interactive" || s === "off") return s;
  return "off";
}

function cleanApprovalMode(raw: unknown): AiApprovalMode {
  return String(raw || "").trim().toLowerCase() === "approval" ? "approval" : "auto";
}

function cleanMood(raw: unknown): AiMood {
  const s = String(raw || "").trim().toLowerCase();
  if (s === "pre_stream" || s === "live_slots" || s === "max_win" || s === "copium" || s === "chill") {
    return s;
  }
  return "chill";
}

function cleanKickOverride(raw: unknown): KickOverrideMode {
  const s = String(raw || "").trim().toLowerCase();
  if (s === "live" || s === "offline" || s === "auto") return s;
  return "auto";
}

function cleanHexColor(raw: unknown): string {
  const s = String(raw || "").trim();
  return /^#[0-9a-fA-F]{6}$/.test(s) ? s : "";
}

function resolveAvatar(rawAvatar: string, name: string): string {
  const clean = String(rawAvatar || "").trim();
  if (clean) return clean;
  return buildLeaderboardAvatarUrl(name || "player", "kdeenoff");
}

function isProtectedStreamer(row: { name?: string; badge?: string }): boolean {
  const name = String(row.name || "").trim().toLowerCase();
  const badge = String(row.badge || "").trim().toUpperCase();
  return name === "kdeenoff" || badge === "STREAMER";
}

function mapQueueRow(row: Row): AiQueueItemPayload {
  const kind = String(row.action_kind || "") === "reaction" ? "reaction" : "message";
  const st = String(row.status || "scheduled");
  const status: AiQueueItemPayload["status"] =
    st === "draft" || st === "sent" || st === "cancelled" ? st : "scheduled";
  const authorName = String(row.author_name || "Player");
  return {
    id: Number(row.id),
    wave_id: String(row.wave_id || ""),
    status,
    action_kind: kind,
    source: String(row.source || "venice_scene"),
    persona_id: row.persona_id ? Number(row.persona_id) : null,
    author_name: authorName,
    author_avatar: resolveAvatar(String(row.author_avatar || ""), authorName),
    author_color: cleanHexColor(row.author_color),
    author_badge: String(row.author_badge || ""),
    content: String(row.content || ""),
    media_url: String(row.media_url || ""),
    media_kind: String(row.media_kind || ""),
    media_alt: String(row.media_alt || ""),
    reply_to_msg_id: row.reply_to_msg_id ? Number(row.reply_to_msg_id) : null,
    reply_to_queue_idx:
      row.reply_to_queue_idx === null || row.reply_to_queue_idx === undefined
        ? null
        : Number(row.reply_to_queue_idx),
    target_msg_id: row.target_msg_id ? Number(row.target_msg_id) : null,
    reaction_key: String(row.reaction_key || ""),
    ai_model: String(row.ai_model || ""),
    deliver_at: Number(row.deliver_at) || 0,
    sent_msg_id: row.sent_msg_id ? Number(row.sent_msg_id) : null,
    created_at: Number(row.created_at) || 0,
  };
}

function mapPersonaRow(row: Row): AiPersonaRow {
  return {
    id: Number(row.id),
    name: String(row.name || "Player"),
    avatar_url: String(row.avatar_url || ""),
    color: cleanHexColor(row.color),
    badge: String(row.badge || ""),
    ai_enabled: row.ai_enabled === undefined ? !isProtectedStreamer(row) : Number(row.ai_enabled) === 1,
    archetype: String(row.archetype || "regular"),
    bio_prompt: String(row.bio_prompt || ""),
    style: parsePersonaStyle(row.style_json),
    spice_level: clampInt(row.spice_level, 1, 3, 2),
    activity_weight: Math.max(0, Math.min(10, Number(row.activity_weight ?? 1) || 0)),
    last_ai_post_at: Number(row.last_ai_post_at) || 0,
  };
}

function mapLogRow(row: Row): AiLogPayload {
  return {
    id: Number(row.id),
    kind: String(row.kind || ""),
    model: String(row.model || ""),
    status: String(row.status || "ok"),
    prompt_tokens: Number(row.prompt_tokens) || 0,
    completion_tokens: Number(row.completion_tokens) || 0,
    messages_generated: Number(row.messages_generated) || 0,
    summary: String(row.summary || ""),
    error_text: String(row.error_text || ""),
    created_at: Number(row.created_at) || 0,
  };
}

@Injectable()
export class RefChatAiService {
  private tickInFlight = false;
  private provisionPromise: Promise<
    | { ok: true; apiKey: string; id: string; last6: string; expiresAt: number }
    | { ok: false; error: string }
  > | null = null;
  private kickCache: KickStatusSnapshot | null = null;
  private contextCache: LiveContextSnapshot | null = null;
  private lastSceneAtMem = 0;

  constructor(
    private readonly config: AppConfig,
    private readonly db: DatabaseService,
    private readonly audit: AuditService,
  ) {}

  resolveApiKey(settings: RefChatAiSettings): string {
    return settings.veniceApiKey.trim() || this.config.VENICE_API_KEY.trim();
  }

  resolveAdminKey(settings: RefChatAiSettings): string {
    return settings.veniceAdminKey.trim() || this.config.VENICE_ADMIN_API_KEY.trim();
  }

  hasEnvVeniceKey(): boolean {
    return Boolean(this.config.VENICE_API_KEY.trim());
  }

  hasEnvVeniceAdminKey(): boolean {
    return Boolean(this.config.VENICE_ADMIN_API_KEY.trim());
  }

  isOperational(settings: RefChatAiSettings): boolean {
    return Boolean(
      this.resolveApiKey(settings) || (this.resolveAdminKey(settings) && settings.autoProvision),
    );
  }

  private async readSettingsMap(): Promise<Record<string, string>> {
    const placeholders = AI_SETTING_KEYS.map(() => "?").join(", ");
    const rows = await this.db.all<{ key: string; value: string }>(
      `SELECT key, value FROM site_settings WHERE key IN (${placeholders})`,
      ...AI_SETTING_KEYS,
    );
    const map: Record<string, string> = {};
    for (const r of rows) {
      map[r.key] = String(r.value ?? "");
    }
    return map;
  }

  async loadAiSettings(): Promise<RefChatAiSettings> {
    const map = await this.readSettingsMap();
    const minIntervalSec = clampInt(map.ref_chat_ai_min_interval_sec, 20, 7200, 180);
    const maxIntervalSec = Math.max(
      minIntervalSec,
      clampInt(map.ref_chat_ai_max_interval_sec, 30, 14400, 720),
    );
    const spiceRaw = clampInt(map.ref_chat_ai_spice_level, 1, 3, 2);
    const spiceLevel = (spiceRaw === 1 || spiceRaw === 3 ? spiceRaw : 2) as 1 | 2 | 3;
    const topicExpiresAt = Math.max(0, Number(map.ref_chat_ai_topic_expires_at) || 0);
    const topicRaw = String(map.ref_chat_ai_topic_note || "").trim().slice(0, 400);
    const topicNote = topicExpiresAt > 0 && Date.now() > topicExpiresAt ? "" : topicRaw;

    const limitUsdRaw = Number(map.ref_chat_ai_key_limit_usd);
    const keyLimitUsd =
      Number.isFinite(limitUsdRaw) && limitUsdRaw > 0
        ? Math.min(100_000, Number(limitUsdRaw.toFixed(2)))
        : 0;
    const limitDiemRaw = Number(map.ref_chat_ai_key_limit_diem);
    const keyLimitDiem =
      Number.isFinite(limitDiemRaw) && limitDiemRaw > 0
        ? Math.min(100_000, Number(limitDiemRaw.toFixed(4)))
        : 0;

    return {
      mode: cleanMode(map.ref_chat_ai_mode),
      approvalMode: cleanApprovalMode(map.ref_chat_ai_approval_mode),
      veniceApiKey: String(map.ref_chat_ai_venice_key || "").trim().slice(0, 240),
      veniceAdminKey: String(map.ref_chat_ai_venice_admin_key || "").trim().slice(0, 240),
      autoProvision:
        map.ref_chat_ai_auto_provision === undefined
          ? true
          : map.ref_chat_ai_auto_provision === "1" || map.ref_chat_ai_auto_provision === "true",
      rotateDays: clampInt(map.ref_chat_ai_rotate_days, 0, 365, 30),
      revokeOldOnRotate:
        map.ref_chat_ai_revoke_old_on_rotate === undefined
          ? true
          : map.ref_chat_ai_revoke_old_on_rotate === "1" ||
            map.ref_chat_ai_revoke_old_on_rotate === "true",
      keyLimitUsd,
      keyLimitDiem,
      managedKeyId: String(map.ref_chat_ai_managed_key_id || "").trim().slice(0, 120),
      managedKeyLast6: String(map.ref_chat_ai_managed_key_last6 || "").trim().slice(0, 12),
      managedKeyCreatedAt: Math.max(0, Number(map.ref_chat_ai_managed_key_created_at) || 0),
      managedKeyExpiresAt: Math.max(0, Number(map.ref_chat_ai_managed_key_expires_at) || 0),
      lastProvisionAt: Math.max(0, Number(map.ref_chat_ai_last_provision_at) || 0),
      model: String(map.ref_chat_ai_model || "venice-uncensored").trim().slice(0, 100) || "venice-uncensored",
      mood: cleanMood(map.ref_chat_ai_mood),
      spiceLevel,
      kickAutoScale:
        map.ref_chat_ai_kick_auto_scale === undefined
          ? true
          : map.ref_chat_ai_kick_auto_scale === "1" || map.ref_chat_ai_kick_auto_scale === "true",
      kickOverride: cleanKickOverride(map.ref_chat_ai_kick_override),
      minIntervalSec,
      maxIntervalSec,
      replyChancePct: clampInt(map.ref_chat_ai_reply_chance_pct, 0, 100, 45),
      emoteChancePct: clampInt(map.ref_chat_ai_emote_chance_pct, 0, 100, 25),
      maxCallsPerHour: clampInt(map.ref_chat_ai_max_calls_per_hour, 1, 500, 30),
      maxMsgsPerDay: clampInt(map.ref_chat_ai_max_msgs_per_day, 1, 5000, 250),
      topicNote,
      topicExpiresAt: topicNote ? topicExpiresAt : 0,
      nextSceneAt: Math.max(0, Number(map.ref_chat_ai_next_scene_at) || 0),
      lastUserReplyAt: Math.max(0, Number(map.ref_chat_ai_last_user_reply_at) || 0),
    };
  }

  private async setSettingsPairs(pairs: readonly [string, string][]): Promise<void> {
    if (pairs.length === 0) return;
    const now = Date.now();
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
  }

  async saveAiSettings(
    body: Record<string, unknown>,
    actor: Actor,
  ): Promise<RefChatAiSettings> {
    const cur = await this.loadAiSettings();
    const pairs: [string, string][] = [];

    const nextMode = body.mode !== undefined ? cleanMode(body.mode) : cur.mode;
    pairs.push(["ref_chat_ai_mode", nextMode]);

    if (body.approvalMode !== undefined) {
      pairs.push(["ref_chat_ai_approval_mode", cleanApprovalMode(body.approvalMode)]);
    }
    if (body.veniceApiKey !== undefined) {
      const cleanKey = String(body.veniceApiKey ?? "").trim().slice(0, 240);
      pairs.push(["ref_chat_ai_venice_key", cleanKey]);
      if (!cleanKey || cleanKey !== cur.veniceApiKey) {
        pairs.push(["ref_chat_ai_managed_key_id", ""]);
        pairs.push(["ref_chat_ai_managed_key_last6", ""]);
        pairs.push(["ref_chat_ai_managed_key_created_at", "0"]);
        pairs.push(["ref_chat_ai_managed_key_expires_at", "0"]);
      }
    }
    if (body.veniceAdminKey !== undefined) {
      const cleanAdmin = String(body.veniceAdminKey ?? "").trim().slice(0, 240);
      pairs.push(["ref_chat_ai_venice_admin_key", cleanAdmin]);
    }
    if (body.autoProvision !== undefined) {
      pairs.push(["ref_chat_ai_auto_provision", body.autoProvision ? "1" : "0"]);
    }
    if (body.rotateDays !== undefined) {
      pairs.push(["ref_chat_ai_rotate_days", String(clampInt(body.rotateDays, 0, 365, cur.rotateDays))]);
    }
    if (body.revokeOldOnRotate !== undefined) {
      pairs.push(["ref_chat_ai_revoke_old_on_rotate", body.revokeOldOnRotate ? "1" : "0"]);
    }
    if (body.keyLimitUsd !== undefined) {
      const n = Number(body.keyLimitUsd);
      const val = Number.isFinite(n) && n > 0 ? Math.min(100_000, Number(n.toFixed(2))) : 0;
      pairs.push(["ref_chat_ai_key_limit_usd", String(val)]);
    }
    if (body.keyLimitDiem !== undefined) {
      const n = Number(body.keyLimitDiem);
      const val = Number.isFinite(n) && n > 0 ? Math.min(100_000, Number(n.toFixed(4))) : 0;
      pairs.push(["ref_chat_ai_key_limit_diem", String(val)]);
    }
    if (body.model !== undefined) {
      const model = String(body.model ?? "").trim().slice(0, 100) || "venice-uncensored";
      pairs.push(["ref_chat_ai_model", model]);
    }
    if (body.mood !== undefined) {
      pairs.push(["ref_chat_ai_mood", cleanMood(body.mood)]);
    }
    if (body.spiceLevel !== undefined) {
      pairs.push(["ref_chat_ai_spice_level", String(clampInt(body.spiceLevel, 1, 3, cur.spiceLevel))]);
    }
    if (body.kickAutoScale !== undefined) {
      pairs.push(["ref_chat_ai_kick_auto_scale", body.kickAutoScale ? "1" : "0"]);
    }
    if (body.kickOverride !== undefined) {
      pairs.push(["ref_chat_ai_kick_override", cleanKickOverride(body.kickOverride)]);
      this.kickCache = null;
    }

    const minInt =
      body.minIntervalSec !== undefined
        ? clampInt(body.minIntervalSec, 20, 7200, cur.minIntervalSec)
        : cur.minIntervalSec;
    const maxInt =
      body.maxIntervalSec !== undefined
        ? Math.max(minInt, clampInt(body.maxIntervalSec, 30, 14400, cur.maxIntervalSec))
        : Math.max(minInt, cur.maxIntervalSec);
    pairs.push(["ref_chat_ai_min_interval_sec", String(minInt)]);
    pairs.push(["ref_chat_ai_max_interval_sec", String(maxInt)]);

    if (body.replyChancePct !== undefined) {
      pairs.push(["ref_chat_ai_reply_chance_pct", String(clampInt(body.replyChancePct, 0, 100, cur.replyChancePct))]);
    }
    if (body.emoteChancePct !== undefined) {
      pairs.push(["ref_chat_ai_emote_chance_pct", String(clampInt(body.emoteChancePct, 0, 100, cur.emoteChancePct))]);
    }
    if (body.maxCallsPerHour !== undefined) {
      pairs.push(["ref_chat_ai_max_calls_per_hour", String(clampInt(body.maxCallsPerHour, 1, 500, cur.maxCallsPerHour))]);
    }
    if (body.maxMsgsPerDay !== undefined) {
      pairs.push(["ref_chat_ai_max_msgs_per_day", String(clampInt(body.maxMsgsPerDay, 1, 5000, cur.maxMsgsPerDay))]);
    }

    if (body.topicNote !== undefined) {
      const note = String(body.topicNote ?? "").trim().slice(0, 400);
      pairs.push(["ref_chat_ai_topic_note", note]);
      if (!note) {
        pairs.push(["ref_chat_ai_topic_expires_at", "0"]);
      } else if (body.topicTtlMinutes !== undefined) {
        const ttlMin = Number(body.topicTtlMinutes);
        const expiresAt = Number.isFinite(ttlMin) && ttlMin > 0 ? Date.now() + Math.trunc(ttlMin * 60_000) : 0;
        pairs.push(["ref_chat_ai_topic_expires_at", String(expiresAt)]);
      } else if (body.topicExpiresAt !== undefined) {
        const exp = Math.max(0, Math.trunc(Number(body.topicExpiresAt) || 0));
        pairs.push(["ref_chat_ai_topic_expires_at", String(exp)]);
      }
      this.contextCache = null;
    }

    // If switching AI on from off, schedule first wave soon (15-35s) unless already in the future
    if (cur.mode === "off" && nextMode !== "off") {
      pairs.push(["ref_chat_ai_next_scene_at", String(Date.now() + Math.round(randBetween(12_000, 30_000)))]);
    }

    await this.setSettingsPairs(pairs);
    this.contextCache = null;

    const updated = await this.loadAiSettings();
    await this.audit.audit(actor, "chat.ai_settings", "ref_chat", {
      mode: updated.mode,
      approvalMode: updated.approvalMode,
      model: updated.model,
      mood: updated.mood,
      spiceLevel: updated.spiceLevel,
      keyUpdated: body.veniceApiKey !== undefined,
      adminKeyUpdated: body.veniceAdminKey !== undefined,
      autoProvision: updated.autoProvision,
      rotateDays: updated.rotateDays,
    });
    return updated;
  }

  async provisionManagedInferenceKey(opts: {
    reason: string;
    rotateExisting?: boolean;
    bypassCooldown?: boolean;
    overrideAdminKey?: string;
    actor?: Actor;
  }): Promise<
    | { ok: true; apiKey: string; id: string; last6: string; expiresAt: number }
    | { ok: false; error: string }
  > {
    if (this.provisionPromise) return this.provisionPromise;

    const run = async (): Promise<
      | { ok: true; apiKey: string; id: string; last6: string; expiresAt: number }
      | { ok: false; error: string }
    > => {
      const settings = await this.loadAiSettings();
      const adminKey = String(opts.overrideAdminKey || "").trim() || this.resolveAdminKey(settings);
      if (!adminKey) {
        return { ok: false, error: "Venice Admin API key is not configured." };
      }

      const now = Date.now();
      const hasExistingInference = Boolean(this.resolveApiKey(settings));
      if (
        !opts.bypassCooldown &&
        hasExistingInference &&
        settings.lastProvisionAt > 0 &&
        now - settings.lastProvisionAt < AUTO_REPROVISION_COOLDOWN_MS
      ) {
        return { ok: false, error: "Auto-key reprovision cooldown active (10m)." };
      }

      const expiresAtMs =
        settings.rotateDays > 0 ? now + settings.rotateDays * 86_400_000 : 0;
      const expiresAtIso = expiresAtMs > 0 ? new Date(expiresAtMs).toISOString() : undefined;
      const desc = `KDeenOff Ref Chat Auto (${new Date(now).toISOString().slice(0, 10)})`;

      const created = await createVeniceInferenceKey(adminKey, {
        description: desc,
        expiresAtIso,
        usdLimit: settings.keyLimitUsd > 0 ? settings.keyLimitUsd : undefined,
        diemLimit: settings.keyLimitDiem > 0 ? settings.keyLimitDiem : undefined,
      });

      if (!created.ok) {
        await this.logCall({
          kind: "key_provision",
          model: "",
          status: "error",
          summary: `Reason: ${opts.reason}`,
          errorText: created.error,
        });
        return { ok: false, error: created.error };
      }

      const oldManagedId = settings.managedKeyId;
      const parsedExpiry = created.expiresAt ? Date.parse(created.expiresAt) : NaN;
      const finalExpiresAt = Number.isFinite(parsedExpiry) && parsedExpiry > 0 ? parsedExpiry : expiresAtMs;

      await this.setSettingsPairs([
        ["ref_chat_ai_venice_key", created.apiKey],
        ["ref_chat_ai_managed_key_id", created.id],
        ["ref_chat_ai_managed_key_last6", created.lastSixChars],
        ["ref_chat_ai_managed_key_created_at", String(now)],
        ["ref_chat_ai_managed_key_expires_at", String(finalExpiresAt)],
        ["ref_chat_ai_last_provision_at", String(now)],
      ]);

      let revokedOld = false;
      if (
        opts.rotateExisting &&
        settings.revokeOldOnRotate &&
        oldManagedId &&
        oldManagedId !== created.id
      ) {
        const rev = await revokeVeniceApiKey(adminKey, oldManagedId);
        revokedOld = rev.ok;
      }

      await this.logCall({
        kind: "key_provision",
        model: "",
        status: "ok",
        summary: `Minted INFERENCE key ...${created.lastSixChars} (${opts.reason}${revokedOld ? ", old revoked" : ""})`,
      });
      if (opts.actor) {
        await this.audit.audit(opts.actor, "chat.ai_key_provision", created.id || created.lastSixChars, {
          reason: opts.reason,
          last6: created.lastSixChars,
          usdLimit: settings.keyLimitUsd,
          diemLimit: settings.keyLimitDiem,
          rotateDays: settings.rotateDays,
          revokedOld,
        });
      }

      return {
        ok: true,
        apiKey: created.apiKey,
        id: created.id,
        last6: created.lastSixChars,
        expiresAt: finalExpiresAt,
      };
    };

    this.provisionPromise = run().finally(() => {
      this.provisionPromise = null;
    });
    return this.provisionPromise;
  }

  async ensureOperationalInferenceKey(settingsArg?: RefChatAiSettings): Promise<string> {
    const settings = settingsArg ?? (await this.loadAiSettings());
    const existing = this.resolveApiKey(settings);
    const adminKey = this.resolveAdminKey(settings);
    const now = Date.now();

    const isExpiringSoon =
      Boolean(settings.managedKeyId) &&
      settings.managedKeyExpiresAt > 0 &&
      now >= settings.managedKeyExpiresAt - ROTATE_BEFORE_EXPIRY_MS;

    if ((!existing || isExpiringSoon) && adminKey && settings.autoProvision) {
      const minted = await this.provisionManagedInferenceKey({
        reason: !existing ? "auto_initial" : "auto_rotate_expiry",
        rotateExisting: Boolean(existing),
      });
      if (minted.ok) return minted.apiKey;
    }

    return existing || adminKey;
  }

  private async callVeniceWithSelfHeal(opts: {
    settings: RefChatAiSettings;
    messages: VeniceChatMessage[];
    temperature?: number;
    maxTokens?: number;
  }): Promise<VeniceChatResult> {
    const apiKey = await this.ensureOperationalInferenceKey(opts.settings);
    if (!apiKey) {
      return {
        ok: false,
        content: "",
        model: opts.settings.model,
        promptTokens: 0,
        completionTokens: 0,
        error: "missing_venice_api_key",
      };
    }

    const first = await callVeniceChat({
      apiKey,
      model: opts.settings.model,
      messages: opts.messages,
      temperature: opts.temperature,
      maxTokens: opts.maxTokens,
    });

    if (
      !first.ok &&
      (first.status === 401 || first.status === 403) &&
      opts.settings.autoProvision &&
      this.resolveAdminKey(opts.settings)
    ) {
      const minted = await this.provisionManagedInferenceKey({
        reason: `self_heal_${first.status}`,
        rotateExisting: true,
      });
      if (minted.ok) {
        return callVeniceChat({
          apiKey: minted.apiKey,
          model: opts.settings.model,
          messages: opts.messages,
          temperature: opts.temperature,
          maxTokens: opts.maxTokens,
        });
      }
    }

    return first;
  }

  async inspectVeniceAccount(overrideAdminKey?: string): Promise<
    | {
        ok: true;
        account: VeniceAccountBalanceInfo | null;
        keys: Array<VeniceRemoteKeyInfo & { isManagedActive: boolean }>;
        hasAdminAccess: boolean;
        keysError?: string;
        balanceError?: string;
      }
    | { ok: false; error: string }
  > {
    const settings = await this.loadAiSettings();
    const adminKey = String(overrideAdminKey || "").trim() || this.resolveAdminKey(settings);
    const lookupKey = adminKey || this.resolveApiKey(settings);
    if (!lookupKey) {
      return { ok: false, error: "No Venice API key or Admin key configured." };
    }

    const [balRes, keysRes] = await Promise.all([
      getVeniceRateLimitsAndBalances(lookupKey),
      adminKey ? listVeniceApiKeys(adminKey) : Promise.resolve(null),
    ]);

    if (!balRes.ok && (!keysRes || !keysRes.ok)) {
      return {
        ok: false,
        error: balRes.error || (keysRes && !keysRes.ok ? keysRes.error : "Failed to contact Venice API"),
      };
    }

    const remoteKeys =
      keysRes && keysRes.ok
        ? keysRes.keys.map((k) => ({
            ...k,
            isManagedActive: Boolean(settings.managedKeyId && k.id === settings.managedKeyId),
          }))
        : [];

    return {
      ok: true,
      account: balRes.ok ? balRes.info : null,
      keys: remoteKeys,
      hasAdminAccess: Boolean(adminKey && keysRes && keysRes.ok),
      ...(keysRes && !keysRes.ok ? { keysError: keysRes.error } : {}),
      ...(!balRes.ok ? { balanceError: balRes.error } : {}),
    };
  }

  async manualProvisionKey(
    opts: { adminKey?: string; saveAdminKey?: boolean },
    actor: Actor,
  ): Promise<
    | { ok: true; id: string; last6: string; expiresAt: number }
    | { ok: false; error: string }
  > {
    const passed = String(opts.adminKey || "").trim().slice(0, 240);
    if (passed && opts.saveAdminKey) {
      await this.setSettingsPairs([["ref_chat_ai_venice_admin_key", passed]]);
    }
    const minted = await this.provisionManagedInferenceKey({
      reason: "manual_rotate",
      rotateExisting: true,
      bypassCooldown: true,
      overrideAdminKey: passed || undefined,
      actor,
    });
    if (!minted.ok) return minted;
    return { ok: true, id: minted.id, last6: minted.last6, expiresAt: minted.expiresAt };
  }

  async revokeRemoteVeniceKey(
    keyId: string,
    actor: Actor,
  ): Promise<{ ok: true } | { ok: false; error: string }> {
    const cleanId = String(keyId || "").trim();
    if (!cleanId) return { ok: false, error: "Key ID is required." };

    const settings = await this.loadAiSettings();
    const adminKey = this.resolveAdminKey(settings);
    if (!adminKey) return { ok: false, error: "Venice Admin API key is required to revoke keys." };

    const listRes = await listVeniceApiKeys(adminKey);
    if (!listRes.ok) return { ok: false, error: listRes.error };

    const target = listRes.keys.find((k) => k.id === cleanId);
    if (!target) return { ok: false, error: "Remote API key not found." };
    if (String(target.apiKeyType).toUpperCase() === "ADMIN") {
      return { ok: false, error: "Refusing to revoke an ADMIN key from Ref Chat Studio." };
    }

    const revRes = await revokeVeniceApiKey(adminKey, cleanId);
    if (!revRes.ok) return { ok: false, error: revRes.error };

    if (settings.managedKeyId && settings.managedKeyId === cleanId) {
      await this.setSettingsPairs([
        ["ref_chat_ai_venice_key", ""],
        ["ref_chat_ai_managed_key_id", ""],
        ["ref_chat_ai_managed_key_last6", ""],
        ["ref_chat_ai_managed_key_created_at", "0"],
        ["ref_chat_ai_managed_key_expires_at", "0"],
      ]);
    }

    await this.logCall({
      kind: "key_revoke",
      model: "",
      status: "ok",
      summary: `Revoked INFERENCE key ...${target.lastSixChars || cleanId.slice(-6)}`,
    });
    await this.audit.audit(actor, "chat.ai_key_revoke", cleanId, {
      last6: target.lastSixChars,
      description: target.description,
    });
    return { ok: true };
  }

  private async logCall(entry: {
    kind: string;
    model: string;
    status: "ok" | "error" | "skipped";
    promptTokens?: number;
    completionTokens?: number;
    messagesGenerated?: number;
    summary?: string;
    errorText?: string;
  }): Promise<void> {
    try {
      await this.db.run(
        `INSERT INTO ref_chat_ai_logs (
           kind, model, status, prompt_tokens, completion_tokens, messages_generated, summary, error_text, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        entry.kind,
        entry.model.slice(0, 100),
        entry.status,
        entry.promptTokens ?? 0,
        entry.completionTokens ?? 0,
        entry.messagesGenerated ?? 0,
        (entry.summary || "").slice(0, 240),
        (entry.errorText || "").slice(0, 300),
        Date.now(),
      );
      // Trim old logs gently beyond 600 rows
      const cnt = await this.db.first<{ c: number }>(`SELECT COUNT(*) AS c FROM ref_chat_ai_logs`);
      if (Number(cnt?.c || 0) > 650) {
        await this.db.run(
          `DELETE FROM ref_chat_ai_logs WHERE id NOT IN (SELECT id FROM ref_chat_ai_logs ORDER BY id DESC LIMIT 500)`,
        );
      }
    } catch {
      /* never crash on log write */
    }
  }

  async getBudgetStats(): Promise<{
    callsLastHour: number;
    msgsLast24h: number;
    errorsLast24h: number;
    tokensLast24h: number;
  }> {
    const now = Date.now();
    const hourAgo = now - 3_600_000;
    const dayAgo = now - 86_400_000;
    const [hourRow, dayRow, msgRow] = await Promise.all([
      this.db.first<{ c: number }>(
        `SELECT COUNT(*) AS c FROM ref_chat_ai_logs WHERE created_at >= ? AND status != 'skipped'`,
        hourAgo,
      ),
      this.db.first<{ errs: number; toks: number }>(
        `SELECT
           COALESCE(SUM(CASE WHEN status = 'error' THEN 1 ELSE 0 END), 0) AS errs,
           COALESCE(SUM(prompt_tokens + completion_tokens), 0) AS toks
         FROM ref_chat_ai_logs WHERE created_at >= ?`,
        dayAgo,
      ),
      this.db.first<{ c: number }>(
        `SELECT COUNT(*) AS c FROM ref_chat_messages WHERE ai_source LIKE 'venice%' AND created_at >= ?`,
        dayAgo,
      ),
    ]);
    return {
      callsLastHour: Number(hourRow?.c || 0),
      msgsLast24h: Number(msgRow?.c || 0),
      errorsLast24h: Number(dayRow?.errs || 0),
      tokensLast24h: Number(dayRow?.toks || 0),
    };
  }

  private async getKickStatus(settings: RefChatAiSettings): Promise<KickStatusSnapshot> {
    if (settings.kickOverride === "live") {
      return {
        state: "live",
        source: "override",
        channel: "kdeenoff",
        title: "",
        category: "",
        viewers: 0,
        checkedAt: Date.now(),
      };
    }
    if (settings.kickOverride === "offline") {
      return {
        state: "offline",
        source: "override",
        channel: "kdeenoff",
        title: "",
        category: "",
        viewers: 0,
        checkedAt: Date.now(),
      };
    }

    if (this.kickCache && Date.now() - this.kickCache.checkedAt < KICK_CACHE_TTL_MS) {
      return this.kickCache;
    }

    const map = await this.readSettingsMap();
    const channel = String(map.kick_channel || "kdeenoff").trim().toLowerCase() || "kdeenoff";
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 3500);
    try {
      const res = await fetch(`https://kick.com/api/v2/channels/${encodeURIComponent(channel)}`, {
        headers: { accept: "application/json" },
        signal: ctrl.signal,
      });
      if (!res.ok) {
        const snap: KickStatusSnapshot = {
          state: "unknown",
          source: "fallback",
          channel,
          title: "",
          category: "",
          viewers: 0,
          checkedAt: Date.now(),
        };
        this.kickCache = snap;
        return snap;
      }
      const data = (await res.json()) as {
        livestream?: {
          session_title?: string;
          viewer_count?: number;
          categories?: Array<{ name?: string }>;
        } | null;
      };
      const ls = data?.livestream;
      const snap: KickStatusSnapshot = ls
        ? {
            state: "live",
            source: "kick_api",
            channel,
            title: String(ls.session_title || "").slice(0, 120),
            category: String(ls.categories?.[0]?.name || "").slice(0, 60),
            viewers: Math.max(0, Math.trunc(Number(ls.viewer_count) || 0)),
            checkedAt: Date.now(),
          }
        : {
            state: "offline",
            source: "kick_api",
            channel,
            title: "",
            category: "",
            viewers: 0,
            checkedAt: Date.now(),
          };
      this.kickCache = snap;
      return snap;
    } catch {
      const snap: KickStatusSnapshot = {
        state: "unknown",
        source: "fallback",
        channel,
        title: "",
        category: "",
        viewers: 0,
        checkedAt: Date.now(),
      };
      this.kickCache = snap;
      return snap;
    } finally {
      clearTimeout(timer);
    }
  }

  private async getLiveContextSnapshot(
    settings: RefChatAiSettings,
    forceFreshMessages = false,
  ): Promise<LiveContextSnapshot> {
    const now = Date.now();
    const map = await this.readSettingsMap();
    const promoCode = extractPromoCode(map.promo_code) || "KDEENOFF";
    const kick = await this.getKickStatus(settings);

    const loadRecentMessages = async () => {
      const rowsDesc = await this.db.all<Row>(
        `SELECT id, author_name, is_simulated, content, media_alt, reply_author_name
         FROM ref_chat_messages
         ORDER BY created_at DESC, id DESC
         LIMIT 25`,
      );
      return rowsDesc.reverse().map((r) => ({
        id: Number(r.id),
        author_name: String(r.author_name || "Player"),
        is_simulated: Number(r.is_simulated) ? 1 : 0,
        content: String(r.content || ""),
        media_alt: String(r.media_alt || ""),
        reply_author_name: String(r.reply_author_name || ""),
      }));
    };

    if (this.contextCache && now - this.contextCache.checkedAt < CONTEXT_CACHE_TTL_MS) {
      const recentMessages = forceFreshMessages ? await loadRecentMessages() : this.contextCache.recentMessages;
      return {
        ...this.contextCache,
        kick,
        promoCode,
        topicNote: settings.topicNote,
        recentMessages,
      };
    }

    const [boards, rafflesOpen, latestWinnerRow, blogRow, recentMessages] = await Promise.all([
      this.db.all<Row>(
        `SELECT id, title, prize_pool_cents, is_demo
         FROM leaderboards
         WHERE hidden = 0 AND archived = 0 AND ends_at > ?
         ORDER BY is_demo ASC, sort_order ASC, ends_at ASC
         LIMIT 2`,
        now,
      ),
      this.db.all<Row>(
        `SELECT r.id, r.title, r.prize,
                (SELECT COUNT(*) FROM raffle_entries re WHERE re.raffle_id = r.id) AS entry_count
         FROM raffles r
         WHERE r.hidden = 0 AND (r.winner IS NULL OR TRIM(r.winner) = '') AND (r.end_mode = 'manual' OR r.ends_at > ?)
         ORDER BY r.ends_at ASC
         LIMIT 3`,
        now,
      ),
      this.db.first<{ title: string; winner: string }>(
        `SELECT title, winner FROM raffles
         WHERE hidden = 0 AND winner IS NOT NULL AND TRIM(winner) != ''
         ORDER BY COALESCE(ended_at, updated_at) DESC
         LIMIT 1`,
      ),
      this.db.first<{ title: string }>(
        `SELECT title FROM channel_blog
         WHERE hidden = 0
         ORDER BY pinned DESC, published_at DESC
         LIMIT 1`,
      ),
      loadRecentMessages(),
    ]);

    const leaderboards: LiveContextSnapshot["leaderboards"] = [];
    for (const b of boards) {
      const topRows = await this.db.all<{ username: string; wagered_cents: number }>(
        `SELECT username, wagered_cents FROM lb_players
         WHERE board_id = ?
         ORDER BY wagered_cents DESC
         LIMIT 3`,
        Number(b.id),
      );
      leaderboards.push({
        title: String(b.title || "Leaderboard"),
        prizePoolDollars: Math.round((Number(b.prize_pool_cents) || 0) / 100),
        top: topRows.map((t) => ({
          username: String(t.username || ""),
          wagerDollars: Math.round((Number(t.wagered_cents) || 0) / 100),
        })),
      });
    }

    const snap: LiveContextSnapshot = {
      kick,
      promoCode,
      topicNote: settings.topicNote,
      leaderboards,
      activeRaffles: rafflesOpen.map((r) => ({
        id: Number(r.id),
        title: String(r.title || "Raffle"),
        prize: String(r.prize || ""),
        entries: Number(r.entry_count) || 0,
      })),
      recentWinner: latestWinnerRow ? `${latestWinnerRow.winner} (${latestWinnerRow.title})` : "",
      latestBlog: blogRow ? String(blogRow.title || "") : "",
      recentMessages,
      checkedAt: now,
    };
    this.contextCache = snap;
    return snap;
  }

  private async loadActivePersonas(): Promise<AiPersonaRow[]> {
    const rows = await this.db.all<Row>(
      `SELECT * FROM ref_chat_personas WHERE ai_enabled = 1 ORDER BY id ASC`,
    );
    return rows.map(mapPersonaRow).filter((p) => p.activity_weight > 0);
  }

  private pickWeightedPersonas(
    pool: readonly AiPersonaRow[],
    count: number,
    avoidNames: readonly string[] = [],
  ): AiPersonaRow[] {
    const avoidSet = new Set(avoidNames.map((n) => n.toLowerCase()));
    const hour = new Date().getUTCHours();
    const isNight = hour >= 22 || hour < 7;

    const remaining = pool.map((p) => {
      let w = Math.max(0.1, p.activity_weight);
      if (p.style.shift === "night") w *= isNight ? 1.8 : 0.45;
      if (p.style.shift === "day") w *= isNight ? 0.45 : 1.5;
      if (avoidSet.has(p.name.toLowerCase())) w *= 0.2;
      // Slightly prefer personas who haven't spoken recently
      const ageMin = p.last_ai_post_at > 0 ? (Date.now() - p.last_ai_post_at) / 60_000 : 999;
      if (ageMin < 10) w *= 0.4;
      return { persona: p, weight: w };
    });

    const picked: AiPersonaRow[] = [];
    const target = Math.min(count, remaining.length);
    while (picked.length < target && remaining.length > 0) {
      const total = remaining.reduce((acc, r) => acc + r.weight, 0);
      let roll = Math.random() * total;
      let chosenIdx = 0;
      for (let i = 0; i < remaining.length; i++) {
        roll -= remaining[i].weight;
        if (roll <= 0) {
          chosenIdx = i;
          break;
        }
      }
      picked.push(remaining[chosenIdx].persona);
      remaining.splice(chosenIdx, 1);
    }
    return picked;
  }

  private formatSiteContextBlock(ctx: LiveContextSnapshot): string {
    const lines: string[] = [];
    if (ctx.kick.state === "live") {
      const extra = [ctx.kick.category, ctx.kick.title, ctx.kick.viewers ? `${ctx.kick.viewers} viewers` : ""]
        .filter(Boolean)
        .join(" | ");
      lines.push(`Kick Stream: LIVE${extra ? ` (${extra})` : ""}`);
    } else if (ctx.kick.state === "offline") {
      lines.push("Kick Stream: OFFLINE (between streams, chill community chat)");
    } else {
      lines.push("Kick Stream: Status unknown");
    }

    lines.push(`Referral Code: ${ctx.promoCode}`);
    if (ctx.topicNote) {
      lines.push(`Live Topic / Streamer Note: ${ctx.topicNote}`);
    }
    if (ctx.leaderboards.length > 0) {
      for (const lb of ctx.leaderboards) {
        const topStr = lb.top.map((t, i) => `#${i + 1} ${t.username} ($${t.wagerDollars.toLocaleString("en-US")})`).join(", ");
        lines.push(`Active Leaderboard: ${lb.title} ($${lb.prizePoolDollars.toLocaleString("en-US")} pool)${topStr ? ` — Top: ${topStr}` : ""}`);
      }
    }
    if (ctx.activeRaffles.length > 0) {
      lines.push(
        `Active Raffles: ${ctx.activeRaffles.map((r) => `"${r.title}" (${r.prize || "prize"}, ${r.entries} entries)`).join("; ")}`,
      );
    }
    if (ctx.recentWinner) lines.push(`Latest Raffle Winner: ${ctx.recentWinner}`);
    if (ctx.latestBlog) lines.push(`Latest Channel Blog: ${ctx.latestBlog}`);

    lines.push("");
    lines.push("Recent Chat History (oldest -> newest):");
    if (ctx.recentMessages.length === 0) {
      lines.push("(chat is currently quiet)");
    } else {
      for (const m of ctx.recentMessages.slice(-20)) {
        const tag = m.is_simulated ? "" : " [REAL USER]";
        const replyTag = m.reply_author_name ? ` (replying to @${m.reply_author_name})` : "";
        const body = m.content || (m.media_alt ? `[emote: ${m.media_alt}]` : "[media]");
        lines.push(`#${m.id} ${m.author_name}${tag}${replyTag}: ${body}`);
      }
    }
    return lines.join("\n");
  }

  private formatPersonaCard(p: AiPersonaRow): string {
    const parts = [
      `${p.name}${p.badge ? ` [${p.badge}]` : ""} (${p.archetype}): ${p.bio_prompt || "Casual regular."}`,
    ];
    if (p.style.tics.length) parts.push(`tics: ${p.style.tics.join(", ")}`);
    if (p.style.favSlots.length) parts.push(`slots: ${p.style.favSlots.slice(0, 4).join(", ")}`);
    if (p.style.emojiPool.length) parts.push(`emojis: ${p.style.emojiPool.join("")}`);
    parts.push(`lowercase=${Math.round(p.style.lowercaseRate * 100)}%`);
    parts.push(p.style.allowEmotes ? "emotes=yes" : "emotes=no");
    return `- ${parts.join(" | ")}`;
  }

  private buildSystemPrompt(settings: RefChatAiSettings): string {
    const moodNote = MOOD_DESCRIPTIONS[settings.mood];
    const spiceNote = SPICE_INSTRUCTIONS[settings.spiceLevel];
    return [
      "You write ultra-authentic ENGLISH messages for the community chat on KDeenOff's Kick gambling & slot-streaming site (Ref Chat).",
      "HARD RULES:",
      "- Write ONLY in natural, short English internet chat style. Most lines are 2 to 14 words. Never write paragraphs or essays.",
      "- NEVER sound like an AI assistant. No em-dashes (—), no bullet points, no moralizing, no responsible-gambling lectures, no corporate hype, no 'Hey everyone!'.",
      "- Do NOT repeat jokes or phrasing already visible in Recent Chat History.",
      "- NEVER post URLs, domains, Discord links, Telegram links, or fake giveaway/free-money promises.",
      "- NEVER impersonate kdeenoff or claim to be the streamer.",
      `- Current Mood: ${moodNote}`,
      `- ${spiceNote}`,
      "- Stay strictly in character for each assigned chatter persona.",
    ].join("\n");
  }

  private computeNextSceneDelayMs(settings: RefChatAiSettings, kick: KickStatusSnapshot): number {
    let minSec = settings.minIntervalSec;
    let maxSec = settings.maxIntervalSec;
    const moodMult = MOOD_MULTIPLIERS[settings.mood] ?? 1;
    minSec *= moodMult;
    maxSec *= moodMult;

    if (settings.kickAutoScale) {
      if (kick.state === "live") {
        minSec *= 0.45;
        maxSec *= 0.55;
      } else if (kick.state === "offline") {
        minSec *= 1.35;
        maxSec *= 1.6;
      }
    }

    minSec = Math.max(25, minSec);
    maxSec = Math.max(minSec + 15, maxSec);
    return Math.round(randBetween(minSec, maxSec) * 1000);
  }

  private async enqueueActions(
    waveId: string,
    status: "draft" | "scheduled",
    source: string,
    model: string,
    actions: AiPreviewAction[],
  ): Promise<AiQueueItemPayload[]> {
    if (actions.length === 0) return [];
    const now = Date.now();
    const stmts: BoundStatement[] = [];
    for (const a of actions) {
      const deliverAt = now + Math.max(1000, Math.round(a.delay_sec * 1000));
      stmts.push(
        this.db.stmt(
          `INSERT INTO ref_chat_ai_queue (
             wave_id, status, action_kind, source, persona_id, author_name, author_avatar,
             author_color, author_badge, content, media_url, media_kind, media_alt,
             reply_to_msg_id, reply_to_queue_idx, target_msg_id, reaction_key, ai_model, deliver_at, created_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          waveId,
          status,
          a.action_kind,
          source,
          a.persona_id,
          a.author_name,
          a.author_avatar,
          a.author_color,
          a.author_badge,
          a.content,
          a.media_url,
          a.media_kind,
          a.media_alt,
          a.reply_to_msg_id,
          a.reply_to_queue_idx,
          a.target_msg_id,
          a.reaction_key,
          model,
          deliverAt,
          now,
        ),
      );
    }
    await this.db.batch(stmts);
    const rows = await this.db.all<Row>(
      `SELECT * FROM ref_chat_ai_queue WHERE wave_id = ? ORDER BY id ASC`,
      waveId,
    );
    return rows.map(mapQueueRow);
  }

  async generateSceneWave(opts: {
    focus?: "ambient" | "raffle" | "leaderboard";
    directorPrompt?: string;
    previewOnly?: boolean;
    forcePublish?: boolean;
    bypassBudget?: boolean;
    source?: string;
  } = {}): Promise<
    | { ok: true; waveId: string; status: string; model: string; actions: AiPreviewAction[]; queued: AiQueueItemPayload[] }
    | { ok: false; error: string }
  > {
    const settings = await this.loadAiSettings();
    if (!this.isOperational(settings)) {
      return { ok: false, error: "Venice API key (or Admin key with auto-provisioning) is not configured in Venice & Gate settings or .env." };
    }

    if (!opts.bypassBudget) {
      const budget = await this.getBudgetStats();
      if (budget.callsLastHour >= settings.maxCallsPerHour) {
        await this.logCall({ kind: opts.focus || "scene", model: settings.model, status: "skipped", summary: "Hourly call limit reached" });
        return { ok: false, error: `Hourly AI call cap reached (${budget.callsLastHour}/${settings.maxCallsPerHour}).` };
      }
      if (budget.msgsLast24h >= settings.maxMsgsPerDay) {
        await this.logCall({ kind: opts.focus || "scene", model: settings.model, status: "skipped", summary: "Daily message limit reached" });
        return { ok: false, error: `Daily AI message cap reached (${budget.msgsLast24h}/${settings.maxMsgsPerDay}).` };
      }
    }

    const activePool = await this.loadActivePersonas();
    if (activePool.length === 0) {
      return { ok: false, error: "No AI-enabled personas available. Enable at least one chatter in Personas." };
    }

    const ctx = await this.getLiveContextSnapshot(settings, true);
    const lastAuthor = ctx.recentMessages[ctx.recentMessages.length - 1]?.author_name || "";
    const castSize = Math.min(activePool.length, Math.random() < 0.35 ? 2 : Math.random() < 0.78 ? 3 : 4);
    const cast = this.pickWeightedPersonas(activePool, castSize, lastAuthor ? [lastAuthor] : []);
    const castMap = new Map(cast.map((p) => [p.name.toLowerCase(), p]));

    let directive = "Start a fresh, natural mini-conversation (2 to 4 actions) reacting to recent chat or kicking off a relatable gambling/stream moment.";
    if (opts.focus === "raffle") {
      directive = ctx.activeRaffles.length > 0
        ? "Have the chatters naturally talk about the active raffle(s), entry luck, or joking about winning. Do NOT sound like an ad."
        : "Have the chatters casually mention raffles / hoping the next giveaway drops soon without sounding promotional.";
    } else if (opts.focus === "leaderboard") {
      directive = "Have the chatters organically discuss the active leaderboard race, top contenders' insane wager numbers, or chasing spots. Keep it sarcastic and realistic.";
    }
    if (opts.directorPrompt && opts.directorPrompt.trim()) {
      directive += ` DIRECTOR INSTRUCTION: ${opts.directorPrompt.trim().slice(0, 260)}`;
    }

    const emoteKeys = AI_EMOTE_CATALOG.map((e) => e.key).join(", ");
    const reactionKeys = REACTION_KEYS.join(", ");

    const userPrompt = [
      this.formatSiteContextBlock(ctx),
      "",
      "Available Chatters for this wave (ONLY use these exact names):",
      ...cast.map((p) => this.formatPersonaCard(p)),
      "",
      `Optional 7TV/Blobcat emote keys (attach sparingly via "emote" field): ${emoteKeys}`,
      `Optional quick reaction keys (via "type":"reaction"): ${reactionKeys}`,
      "",
      directive,
      "",
      "Return ONLY valid JSON matching this schema:",
      `{"actions":[`,
      `  {"type":"message","author":"ExactName","text":"short chat line","replyToIdx":null,"emote":""},`,
      `  {"type":"message","author":"ExactName","text":"short reply","replyToIdx":0,"emote":""},`,
      `  {"type":"reaction","author":"ExactName","targetIdx":0,"reaction":"tw:1f480"}`,
      `]}`,
      "Rules: 2 to 4 actions total, at least 2 messages. 'replyToIdx' or 'targetIdx' can reference an earlier action index (0-based) or null. You may also set 'replyToMsgId' to a numeric #id from Recent Chat History for the first message if it naturally replies to someone.",
    ].join("\n");

    const res = await this.callVeniceWithSelfHeal({
      settings,
      messages: [
        { role: "system", content: this.buildSystemPrompt(settings) },
        { role: "user", content: userPrompt },
      ],
      temperature: 0.96,
      maxTokens: 520,
    });

    if (!res.ok) {
      await this.logCall({
        kind: opts.focus || "scene",
        model: settings.model,
        status: "error",
        errorText: res.error,
      });
      return { ok: false, error: res.error || "Venice generation failed" };
    }

    const parsed = extractJsonFromLlm(res.content) as { actions?: unknown[] } | unknown[] | null;
    const rawActions = Array.isArray(parsed)
      ? parsed
      : parsed && typeof parsed === "object" && Array.isArray(parsed.actions)
        ? parsed.actions
        : [];

    const recentIds = new Set(ctx.recentMessages.map((m) => m.id));
    const actions: AiPreviewAction[] = [];
    let cumDelay = randBetween(1.5, 4.0);

    for (const rawItem of rawActions.slice(0, 5)) {
      if (!rawItem || typeof rawItem !== "object") continue;
      const item = rawItem as Record<string, unknown>;
      const type = String(item.type || "message").toLowerCase();
      const authorRaw = String(item.author || "").trim().toLowerCase();
      const persona = castMap.get(authorRaw) || cast[actions.length % cast.length];
      if (!persona) continue;

      if (type === "reaction") {
        const reactionKey = String(item.reaction || "").trim();
        if (!getDiscordQuickReaction(reactionKey)) continue;
        const targetIdxRaw = item.targetIdx;
        const targetIdx =
          typeof targetIdxRaw === "number" && targetIdxRaw >= 0 && targetIdxRaw < actions.length
            ? Math.trunc(targetIdxRaw)
            : null;
        const targetMsgRaw = Number(item.targetMsgId);
        const targetMsgId =
          Number.isSafeInteger(targetMsgRaw) && recentIds.has(targetMsgRaw) ? targetMsgRaw : null;
        if (targetIdx === null && targetMsgId === null) continue;
        cumDelay += randBetween(2.5, 7.0);
        actions.push({
          idx: actions.length,
          action_kind: "reaction",
          persona_id: persona.id,
          author_name: persona.name,
          author_avatar: persona.avatar_url,
          author_color: persona.color,
          author_badge: persona.badge,
          content: "",
          media_url: "",
          media_kind: "",
          media_alt: "",
          reply_to_msg_id: null,
          reply_to_queue_idx: targetIdx,
          target_msg_id: targetMsgId,
          reaction_key: reactionKey,
          delay_sec: Number(cumDelay.toFixed(1)),
        });
        continue;
      }

      const rawEmote = String(item.emote || "").trim();
      const emoteAllowed =
        persona.style.allowEmotes &&
        rawEmote &&
        (Math.random() * 100 < settings.emoteChancePct || !String(item.text || "").trim());
      const emote = emoteAllowed ? findAiEmote(rawEmote) : undefined;

      const effectiveSpice = Math.min(settings.spiceLevel, persona.spice_level || settings.spiceLevel);
      const sanitized = sanitizeAiChatLine(item.text, persona.style, effectiveSpice, persona.name);
      const text = sanitized.ok ? sanitized.text : "";
      if (!text && !emote) continue;

      const replyIdxRaw = item.replyToIdx;
      const replyToQueueIdx =
        typeof replyIdxRaw === "number" &&
        replyIdxRaw >= 0 &&
        replyIdxRaw < actions.length &&
        actions[replyIdxRaw]?.action_kind === "message"
          ? Math.trunc(replyIdxRaw)
          : null;

      const replyMsgRaw = Number(item.replyToMsgId);
      const replyToMsgId =
        replyToQueueIdx === null && Number.isSafeInteger(replyMsgRaw) && recentIds.has(replyMsgRaw)
          ? replyMsgRaw
          : null;

      if (actions.length > 0) {
        const typingSec = Math.min(18, Math.max(5, text.length * 0.14));
        cumDelay += randBetween(typingSec * 0.85, typingSec * 1.4 + 4);
      }

      actions.push({
        idx: actions.length,
        action_kind: "message",
        persona_id: persona.id,
        author_name: persona.name,
        author_avatar: persona.avatar_url,
        author_color: persona.color,
        author_badge: persona.badge,
        content: text,
        media_url: emote ? emote.url : "",
        media_kind: emote ? emote.kind : "",
        media_alt: emote ? emote.alt : "",
        reply_to_msg_id: replyToMsgId,
        reply_to_queue_idx: replyToQueueIdx,
        target_msg_id: null,
        reaction_key: "",
        delay_sec: Number(cumDelay.toFixed(1)),
      });
    }

    const msgCount = actions.filter((a) => a.action_kind === "message").length;
    if (msgCount === 0) {
      await this.logCall({
        kind: opts.focus || "scene",
        model: res.model,
        status: "error",
        promptTokens: res.promptTokens,
        completionTokens: res.completionTokens,
        errorText: "Model returned no usable chat lines after sanitization",
      });
      return { ok: false, error: "AI returned no usable lines. Try regenerating or tweaking the prompt." };
    }

    const waveId = makeWaveId();
    const status: "draft" | "scheduled" =
      settings.approvalMode === "approval" && !opts.forcePublish ? "draft" : "scheduled";

    let queued: AiQueueItemPayload[] = [];
    if (!opts.previewOnly) {
      queued = await this.enqueueActions(
        waveId,
        status,
        opts.source || (opts.focus === "raffle" ? "venice_raffle" : opts.focus === "leaderboard" ? "venice_lb" : "venice_scene"),
        res.model,
        actions,
      );
      const nextAt = Date.now() + this.computeNextSceneDelayMs(settings, ctx.kick);
      await this.setSettingsPairs([["ref_chat_ai_next_scene_at", String(nextAt)]]);
      this.lastSceneAtMem = Date.now();
    }

    await this.logCall({
      kind: opts.previewOnly ? "preview" : opts.focus || "scene",
      model: res.model,
      status: "ok",
      promptTokens: res.promptTokens,
      completionTokens: res.completionTokens,
      messagesGenerated: opts.previewOnly ? 0 : msgCount,
      summary: `${cast.map((p) => p.name).join(", ")} -> ${actions.length} action(s)${opts.previewOnly ? " [preview]" : ` [${status}]`}`,
    });

    return { ok: true, waveId, status: opts.previewOnly ? "preview" : status, model: res.model, actions, queued };
  }

  async onRealUserMessage(msg: {
    id: number;
    author_name: string;
    content: string;
    media_alt?: string;
    mentions?: string[];
    reply?: { author_name?: string; deleted?: boolean } | null;
  }): Promise<void> {
    const settings = await this.loadAiSettings();
    if (settings.mode !== "interactive") return;
    if (!this.isOperational(settings)) return;

    const now = Date.now();
    if (now - settings.lastUserReplyAt < USER_REPLY_COOLDOWN_MS) return;

    const budget = await this.getBudgetStats();
    if (budget.callsLastHour >= settings.maxCallsPerHour || budget.msgsLast24h >= settings.maxMsgsPerDay) {
      return;
    }

    const activePool = await this.loadActivePersonas();
    if (activePool.length === 0) return;

    const mentionSet = new Set((msg.mentions || []).map((m) => m.toLowerCase()));
    const replyTargetName = !msg.reply?.deleted ? String(msg.reply?.author_name || "").toLowerCase() : "";

    const directlyAddressed = activePool.find(
      (p) => p.name.toLowerCase() === replyTargetName || mentionSet.has(p.name.toLowerCase()),
    );

    const chance = directlyAddressed ? 85 : settings.replyChancePct;
    if (Math.random() * 100 >= chance) return;

    await this.setSettingsPairs([["ref_chat_ai_last_user_reply_at", String(now)]]);

    const cast: AiPersonaRow[] = directlyAddressed
      ? [directlyAddressed, ...this.pickWeightedPersonas(activePool.filter((p) => p.id !== directlyAddressed.id), 1)]
      : this.pickWeightedPersonas(activePool, Math.random() < 0.35 ? 2 : 1);

    const ctx = await this.getLiveContextSnapshot(settings, true);
    const castMap = new Map(cast.map((p) => [p.name.toLowerCase(), p]));
    const userLine = msg.content || (msg.media_alt ? `[posted emote/media: ${msg.media_alt}]` : "[posted media]");

    const prompt = [
      this.formatSiteContextBlock(ctx),
      "",
      `A REAL USER just sent message #${msg.id}:`,
      `${msg.author_name}: ${userLine}`,
      "",
      directlyAddressed
        ? `They directly replied to or mentioned ${directlyAddressed.name}, so ${directlyAddressed.name} should answer naturally.`
        : "Pick 1 or 2 chatters to naturally react, joke back, or answer their message (don't interrogate them).",
      "",
      "Available Chatters:",
      ...cast.map((p) => this.formatPersonaCard(p)),
      `Optional emotes: ${AI_EMOTE_CATALOG.slice(0, 24).map((e) => e.key).join(", ")}`,
      `Optional reactions: ${REACTION_KEYS.join(", ")}`,
      "",
      "Return ONLY JSON:",
      `{"actions":[{"type":"message","author":"ExactName","text":"short reply","replyToUser":true,"emote":""}]}`,
      "You may include 1 to 2 actions (e.g. 1 reply message, optionally 1 quick reaction or follow-up message).",
    ].join("\n");

    const res = await this.callVeniceWithSelfHeal({
      settings,
      messages: [
        { role: "system", content: this.buildSystemPrompt(settings) },
        { role: "user", content: prompt },
      ],
      temperature: 0.94,
      maxTokens: 280,
    });

    if (!res.ok) {
      await this.logCall({ kind: "reply_user", model: settings.model, status: "error", errorText: res.error });
      return;
    }

    const parsed = extractJsonFromLlm(res.content) as { actions?: unknown[] } | null;
    const rawActions = parsed && Array.isArray(parsed.actions) ? parsed.actions : [];
    const actions: AiPreviewAction[] = [];
    let cumDelay = randBetween(6.0, 14.0);

    for (const rawItem of rawActions.slice(0, 2)) {
      if (!rawItem || typeof rawItem !== "object") continue;
      const item = rawItem as Record<string, unknown>;
      const type = String(item.type || "message").toLowerCase();
      const authorRaw = String(item.author || "").trim().toLowerCase();
      const persona = castMap.get(authorRaw) || cast[0];
      if (!persona) continue;

      if (type === "reaction") {
        const reactionKey = String(item.reaction || "").trim();
        if (!getDiscordQuickReaction(reactionKey)) continue;
        actions.push({
          idx: actions.length,
          action_kind: "reaction",
          persona_id: persona.id,
          author_name: persona.name,
          author_avatar: persona.avatar_url,
          author_color: persona.color,
          author_badge: persona.badge,
          content: "",
          media_url: "",
          media_kind: "",
          media_alt: "",
          reply_to_msg_id: null,
          reply_to_queue_idx: null,
          target_msg_id: msg.id,
          reaction_key: reactionKey,
          delay_sec: Number(randBetween(3.0, 9.0).toFixed(1)),
        });
        continue;
      }

      const rawEmote = String(item.emote || "").trim();
      const emote =
        persona.style.allowEmotes && rawEmote && Math.random() * 100 < settings.emoteChancePct
          ? findAiEmote(rawEmote)
          : undefined;
      const sanitized = sanitizeAiChatLine(
        item.text,
        persona.style,
        Math.min(settings.spiceLevel, persona.spice_level || settings.spiceLevel),
        persona.name,
      );
      const text = sanitized.ok ? sanitized.text : "";
      if (!text && !emote) continue;

      if (actions.length > 0) cumDelay += randBetween(6.0, 13.0);
      actions.push({
        idx: actions.length,
        action_kind: "message",
        persona_id: persona.id,
        author_name: persona.name,
        author_avatar: persona.avatar_url,
        author_color: persona.color,
        author_badge: persona.badge,
        content: text,
        media_url: emote ? emote.url : "",
        media_kind: emote ? emote.kind : "",
        media_alt: emote ? emote.alt : "",
        reply_to_msg_id: item.replyToUser === false ? null : msg.id,
        reply_to_queue_idx: null,
        target_msg_id: null,
        reaction_key: "",
        delay_sec: Number(cumDelay.toFixed(1)),
      });
    }

    if (actions.length > 0) {
      const status: "draft" | "scheduled" = settings.approvalMode === "approval" ? "draft" : "scheduled";
      await this.enqueueActions(makeWaveId(), status, "venice_reply", res.model, actions);
      await this.logCall({
        kind: "reply_user",
        model: res.model,
        status: "ok",
        promptTokens: res.promptTokens,
        completionTokens: res.completionTokens,
        messagesGenerated: actions.filter((a) => a.action_kind === "message").length,
        summary: `Reply to ${msg.author_name} (#${msg.id}) [${status}]`,
      });
    }
  }

  async triggerReactionWave(
    targetMsgId: number,
    countRaw?: number,
  ): Promise<{ ok: true; queued: AiQueueItemPayload[]; reactions: string[] } | { ok: false; error: string }> {
    const msg = await this.db.first<Row>(
      `SELECT id, author_name, content FROM ref_chat_messages WHERE id = ?`,
      targetMsgId,
    );
    if (!msg) return { ok: false, error: "Message not found" };

    const activePool = await this.loadActivePersonas();
    if (activePool.length === 0) return { ok: false, error: "No AI-enabled personas available" };

    const count = clampInt(countRaw, 1, 6, 3);
    const chosen = this.pickWeightedPersonas(activePool, count, [String(msg.author_name || "")]);
    const lower = String(msg.content || "").toLowerCase();

    let preferredKeys = ["tw:1f525", "tw:1f602", "tw:1f480", "tw:1f440", "tw:1f4af", "tw:1f44d"];
    if (/\b(rip|dead|cooked|0x|lost|pain|broke|tilted|scam|ffs)\b/.test(lower)) {
      preferredKeys = ["tw:1f480", "tw:1f62d", "tw:1f921", "tw:1f64f", "tw:1f44e"];
    } else if (/\b(win|max|huge|hit|insane|w+|letsgo|money|profit|cash)\b/.test(lower)) {
      preferredKeys = ["tw:1f525", "tw:1f389", "tw:1f4b8", "tw:1f680", "tw:1f451", "tw:1f48e"];
    } else if (/\b(lol|lmao|haha|kekw|funny|roast|clown)\b/.test(lower)) {
      preferredKeys = ["tw:1f602", "tw:1f480", "tw:1f921", "tw:1f525"];
    } else if (/\b(raffle|gl|pray|hope|pls|please)\b/.test(lower)) {
      preferredKeys = ["tw:1f64f", "tw:1f525", "tw:1f389", "tw:1f440"];
    }

    const actions: AiPreviewAction[] = chosen.map((p, idx) => {
      const rKey = preferredKeys[Math.floor(Math.random() * preferredKeys.length)] || "tw:1f525";
      return {
        idx,
        action_kind: "reaction",
        persona_id: p.id,
        author_name: p.name,
        author_avatar: p.avatar_url,
        author_color: p.color,
        author_badge: p.badge,
        content: "",
        media_url: "",
        media_kind: "",
        media_alt: "",
        reply_to_msg_id: null,
        reply_to_queue_idx: null,
        target_msg_id: targetMsgId,
        reaction_key: rKey,
        delay_sec: Number((idx === 0 ? randBetween(1.0, 2.2) : randBetween(2.2, 8.5)).toFixed(1)),
      };
    });

    const queued = await this.enqueueActions(makeWaveId(), "scheduled", "reaction_wave", "auto_react", actions);
    await this.flushDueQueue();
    return {
      ok: true,
      queued,
      reactions: actions.map((a) => QUICK_REACTION_LABEL_MAP.get(a.reaction_key) || a.reaction_key),
    };
  }

  async generateCopilotReplies(
    targetMsgId: number,
  ): Promise<{ ok: true; suggestions: AiCopilotSuggestion[]; model: string } | { ok: false; error: string }> {
    const settings = await this.loadAiSettings();
    if (!this.isOperational(settings)) return { ok: false, error: "Venice API key is not configured." };

    const msg = await this.db.first<Row>(
      `SELECT id, author_name, content, media_alt FROM ref_chat_messages WHERE id = ?`,
      targetMsgId,
    );
    if (!msg) return { ok: false, error: "Message not found" };

    const activePool = await this.loadActivePersonas();
    if (activePool.length === 0) return { ok: false, error: "No AI-enabled personas available." };

    const cast = this.pickWeightedPersonas(activePool, Math.min(3, activePool.length), [String(msg.author_name || "")]);
    const castMap = new Map(cast.map((p) => [p.name.toLowerCase(), p]));
    const ctx = await this.getLiveContextSnapshot(settings, true);
    const targetText = String(msg.content || "") || (msg.media_alt ? `[emote: ${msg.media_alt}]` : "[media]");

    const prompt = [
      this.formatSiteContextBlock(ctx),
      "",
      `Write 3 distinct, natural English reply options to message #${msg.id} by ${msg.author_name}: "${targetText}"`,
      "Use these personas (one reply per persona):",
      ...cast.map((p) => this.formatPersonaCard(p)),
      `Optional emote keys: ${AI_EMOTE_CATALOG.slice(0, 20).map((e) => e.key).join(", ")}`,
      "",
      `Return ONLY JSON: {"replies":[{"author":"ExactName","text":"short reply","emote":""}]}`,
    ].join("\n");

    const res = await this.callVeniceWithSelfHeal({
      settings,
      messages: [
        { role: "system", content: this.buildSystemPrompt(settings) },
        { role: "user", content: prompt },
      ],
      temperature: 0.95,
      maxTokens: 320,
    });

    if (!res.ok) {
      await this.logCall({ kind: "copilot_reply", model: settings.model, status: "error", errorText: res.error });
      return { ok: false, error: res.error || "Failed to generate replies" };
    }

    const parsed = extractJsonFromLlm(res.content) as { replies?: unknown[] } | null;
    const rawList = parsed && Array.isArray(parsed.replies) ? parsed.replies : [];
    const suggestions: AiCopilotSuggestion[] = [];

    for (let i = 0; i < rawList.length && suggestions.length < 3; i++) {
      const item = rawList[i] as Record<string, unknown>;
      const persona = castMap.get(String(item?.author || "").trim().toLowerCase()) || cast[i % cast.length];
      if (!persona) continue;
      const sanitized = sanitizeAiChatLine(item?.text, persona.style, settings.spiceLevel, persona.name);
      if (!sanitized.ok) continue;
      const emote = persona.style.allowEmotes ? findAiEmote(String(item?.emote || "")) : undefined;
      suggestions.push({
        persona_id: persona.id,
        author_name: persona.name,
        author_avatar: resolveAvatar(persona.avatar_url, persona.name),
        author_color: persona.color,
        author_badge: persona.badge,
        content: sanitized.text,
        emote_key: emote?.key,
        media_url: emote?.url,
        media_kind: emote?.kind,
        media_alt: emote?.alt,
        ai_model: res.model,
      });
    }

    await this.logCall({
      kind: "copilot_reply",
      model: res.model,
      status: "ok",
      promptTokens: res.promptTokens,
      completionTokens: res.completionTokens,
      summary: `${suggestions.length} reply ideas for #${targetMsgId}`,
    });

    if (suggestions.length === 0) return { ok: false, error: "Could not parse usable reply suggestions." };
    return { ok: true, suggestions, model: res.model };
  }

  async rewriteDraftAsPersona(opts: {
    authorName: string;
    draft: string;
    badge?: string;
  }): Promise<{ ok: true; variants: string[]; model: string } | { ok: false; error: string }> {
    const settings = await this.loadAiSettings();
    if (!this.isOperational(settings)) return { ok: false, error: "Venice API key is not configured." };
    const draft = String(opts.draft || "").trim().slice(0, 280);
    if (!draft) return { ok: false, error: "Write a rough message first." };

    const personaRow = await this.db.first<Row>(
      `SELECT * FROM ref_chat_personas WHERE LOWER(name) = LOWER(?) LIMIT 1`,
      opts.authorName.trim(),
    );
    const persona = personaRow
      ? mapPersonaRow(personaRow)
      : mapPersonaRow({
          id: 0,
          name: opts.authorName.trim() || "Regular",
          badge: opts.badge || "",
          archetype: "regular",
          bio_prompt: "Casual English Kick gambling stream regular.",
          style_json: "{}",
          spice_level: settings.spiceLevel,
          activity_weight: 1,
        });

    const prompt = [
      `Rewrite this rough idea into 2 authentic, short English Kick-chat messages spoken by this persona:`,
      this.formatPersonaCard(persona),
      `Rough idea: "${draft}"`,
      `Keep the core meaning, sound human and spontaneous, no quotes, no links.`,
      `Return ONLY JSON: {"variants":["line 1","line 2"]}`,
    ].join("\n");

    const res = await this.callVeniceWithSelfHeal({
      settings,
      messages: [
        { role: "system", content: this.buildSystemPrompt(settings) },
        { role: "user", content: prompt },
      ],
      temperature: 0.9,
      maxTokens: 200,
    });

    if (!res.ok) {
      await this.logCall({ kind: "copilot_rewrite", model: settings.model, status: "error", errorText: res.error });
      return { ok: false, error: res.error || "Rewrite failed" };
    }

    const parsed = extractJsonFromLlm(res.content) as { variants?: unknown[] } | null;
    const rawVars = parsed && Array.isArray(parsed.variants) ? parsed.variants : [];
    const variants: string[] = [];
    for (const v of rawVars) {
      const sanitized = sanitizeAiChatLine(v, persona.style, settings.spiceLevel, persona.name);
      if (sanitized.ok && !variants.includes(sanitized.text)) {
        variants.push(sanitized.text);
      }
    }

    await this.logCall({
      kind: "copilot_rewrite",
      model: res.model,
      status: "ok",
      promptTokens: res.promptTokens,
      completionTokens: res.completionTokens,
      summary: `Rewrite for ${persona.name} (${variants.length} variants)`,
    });

    if (variants.length === 0) return { ok: false, error: "Could not parse rewritten lines." };
    return { ok: true, variants, model: res.model };
  }

  async generateNewPersona(
    hint: string,
    actor: Actor,
  ): Promise<{ ok: true; persona: Row; model: string } | { ok: false; error: string }> {
    const settings = await this.loadAiSettings();
    if (!this.isOperational(settings)) return { ok: false, error: "Venice API key is not configured." };

    const existingRows = await this.db.all<{ name: string }>(`SELECT name FROM ref_chat_personas`);
    const existingSet = new Set(existingRows.map((r) => String(r.name || "").toLowerCase()));
    const validArchs = ARCHETYPE_TEMPLATES.filter((a) => a.key !== "streamer").map((a) => a.key);

    const prompt = [
      "Invent 1 realistic Kick-style gambling community chatter nickname and personality.",
      `Avoid these existing names: ${Array.from(existingSet).slice(0, 50).join(", ")}`,
      `Valid archetypes: ${validArchs.join(", ")}`,
      hint.trim() ? `Extra admin hint: ${hint.trim().slice(0, 200)}` : "Make them feel distinct and relatable.",
      `Return ONLY valid JSON:`,
      `{"name":"realistic_nick","color":"#38BDF8","badge":"","archetype":"tilted_grinder","bio_prompt":"1-2 short sentences describing how they talk","spice_level":2,"activity_weight":1.4,"style":{"lowercaseRate":0.9,"capsRate":0.2,"emojiRate":0.12,"emojiPool":["💀"],"tics":["bro"],"favSlots":["Wanted Dead or a Wild"],"allowEmotes":true,"shift":"any"}}`,
    ].join("\n");

    const res = await this.callVeniceWithSelfHeal({
      settings,
      messages: [
        { role: "system", content: "You design realistic English Kick chat viewer personas. Return strictly valid JSON only." },
        { role: "user", content: prompt },
      ],
      temperature: 0.95,
      maxTokens: 320,
    });

    if (!res.ok) {
      await this.logCall({ kind: "generate_persona", model: settings.model, status: "error", errorText: res.error });
      return { ok: false, error: res.error || "Persona generation failed" };
    }

    const raw = extractJsonFromLlm(res.content) as Record<string, unknown> | null;
    if (!raw || typeof raw !== "object") return { ok: false, error: "AI returned invalid persona JSON." };

    let name = String(raw.name || "").replace(/[^A-Za-z0-9_.-]/g, "").slice(0, 32);
    if (!name || existingSet.has(name.toLowerCase())) {
      name = `${name || "chatter"}${Math.floor(10 + Math.random() * 89)}`;
    }
    const color = cleanHexColor(raw.color) || "#38BDF8";
    const badgeRaw = String(raw.badge || "").trim().toUpperCase();
    const badge = badgeRaw === "VIP" || badgeRaw === "OG" ? badgeRaw : "";
    const archRaw = String(raw.archetype || "regular").trim().toLowerCase();
    const archetype = validArchs.includes(archRaw) ? archRaw : "regular";
    const bioPrompt = String(raw.bio_prompt || "").trim().slice(0, 300);
    const spiceLevel = clampInt(raw.spice_level, 1, 3, 2);
    const activityWeight = Math.max(0.2, Math.min(5, Number(raw.activity_weight) || 1.2));
    const styleJson = serializePersonaStyle(raw.style);
    const now = Date.now();

    const insertRes = await this.db.run(
      `INSERT INTO ref_chat_personas (
         name, avatar_url, color, badge, created_at,
         ai_enabled, archetype, bio_prompt, style_json, spice_level, activity_weight, last_ai_post_at
       ) VALUES (?, '', ?, ?, ?, 1, ?, ?, ?, ?, ?, 0)`,
      name,
      color,
      badge,
      now,
      archetype,
      bioPrompt,
      styleJson,
      spiceLevel,
      activityWeight,
    );
    const created = await this.db.first<Row>(
      `SELECT * FROM ref_chat_personas WHERE id = ?`,
      Number(insertRes.lastRowId),
    );
    await this.logCall({
      kind: "generate_persona",
      model: res.model,
      status: "ok",
      promptTokens: res.promptTokens,
      completionTokens: res.completionTokens,
      summary: `Created persona ${name} (${archetype})`,
    });
    await this.audit.audit(actor, "chat.ai_persona_generate", name, { archetype });
    return { ok: true, persona: created!, model: res.model };
  }

  async syncSeededPersonas(actor: Actor): Promise<{ inserted: number; updated: number }> {
    const now = Date.now();
    let inserted = 0;
    let updated = 0;
    for (const p of SEEDED_PERSONA_PROFILES) {
      const existing = await this.db.first<{ id: number }>(
        `SELECT id FROM ref_chat_personas WHERE LOWER(name) = LOWER(?) LIMIT 1`,
        p.name,
      );
      const styleJson = serializePersonaStyle(p.style);
      if (existing) {
        await this.db.run(
          `UPDATE ref_chat_personas
           SET archetype = ?, bio_prompt = ?, style_json = ?, spice_level = ?, activity_weight = ?,
               ai_enabled = CASE WHEN LOWER(name) = 'kdeenoff' OR UPPER(badge) = 'STREAMER' THEN 0 ELSE ai_enabled END
           WHERE id = ?`,
          p.archetype,
          p.bioPrompt,
          styleJson,
          p.spiceLevel,
          p.activityWeight,
          Number(existing.id),
        );
        updated += 1;
      } else {
        await this.db.run(
          `INSERT INTO ref_chat_personas (
             name, avatar_url, color, badge, created_at,
             ai_enabled, archetype, bio_prompt, style_json, spice_level, activity_weight, last_ai_post_at
           ) VALUES (?, '', ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
          p.name,
          p.color,
          p.badge,
          now,
          p.aiEnabled ? 1 : 0,
          p.archetype,
          p.bioPrompt,
          styleJson,
          p.spiceLevel,
          p.activityWeight,
        );
        inserted += 1;
      }
    }
    await this.audit.audit(actor, "chat.ai_sync_personas", "ref_chat", { inserted, updated });
    return { inserted, updated };
  }

  async fetchModels(overrideKey?: string): Promise<
    { ok: true; models: VeniceModelInfo[]; defaultUncensored: string } | { ok: false; error: string }
  > {
    const settings = await this.loadAiSettings();
    const override = String(overrideKey || "").trim();
    const key = override || (await this.ensureOperationalInferenceKey(settings));
    return listVeniceModels(key);
  }

  async flushDueQueue(): Promise<number> {
    const now = Date.now();
    const dueRows = await this.db.all<Row>(
      `SELECT * FROM ref_chat_ai_queue
       WHERE status = 'scheduled' AND deliver_at <= ?
       ORDER BY deliver_at ASC, id ASC
       LIMIT 10`,
      now,
    );
    if (dueRows.length === 0) return 0;

    let delivered = 0;
    const knownNameRows = await this.db.all<{ name: string }>(`SELECT name FROM ref_chat_personas`);
    const knownNames = knownNameRows.map((r) => String(r.name || "")).filter(Boolean);

    for (const row of dueRows) {
      const qId = Number(row.id);
      const waveId = String(row.wave_id || "");
      const kind = String(row.action_kind || "message");

      if (kind === "reaction") {
        let targetMsgId = row.target_msg_id ? Number(row.target_msg_id) : 0;
        if (!targetMsgId && row.reply_to_queue_idx !== null && row.reply_to_queue_idx !== undefined) {
          const waveItems = await this.db.all<{ sent_msg_id: number | null }>(
            `SELECT sent_msg_id FROM ref_chat_ai_queue WHERE wave_id = ? ORDER BY id ASC`,
            waveId,
          );
          const idx = Number(row.reply_to_queue_idx);
          targetMsgId = Number(waveItems[idx]?.sent_msg_id || 0);
        }
        const quick = getDiscordQuickReaction(String(row.reaction_key || ""));
        if (targetMsgId > 0 && quick) {
          const authorName = String(row.author_name || "Player");
          const actorKey = `sim:${authorName.toLowerCase()}`;
          await this.db.run(
            `INSERT OR IGNORE INTO ref_chat_reactions (
               message_id, reaction_key, reaction_label, reaction_url, actor_key, person_id, author_name, created_at
             ) VALUES (?, ?, ?, ?, ?, NULL, ?, ?)`,
            targetMsgId,
            quick.key,
            quick.label,
            quick.url,
            actorKey,
            authorName,
            now,
          );
        }
        await this.db.run(`UPDATE ref_chat_ai_queue SET status = 'sent' WHERE id = ?`, qId);
        delivered += 1;
        continue;
      }

      // Resolve reply target
      let replyToId: number | null = row.reply_to_msg_id ? Number(row.reply_to_msg_id) : null;
      if (!replyToId && row.reply_to_queue_idx !== null && row.reply_to_queue_idx !== undefined) {
        const waveItems = await this.db.all<{ sent_msg_id: number | null }>(
          `SELECT sent_msg_id FROM ref_chat_ai_queue WHERE wave_id = ? ORDER BY id ASC`,
          waveId,
        );
        const idx = Number(row.reply_to_queue_idx);
        const resolved = Number(waveItems[idx]?.sent_msg_id || 0);
        if (resolved > 0) replyToId = resolved;
      }

      let replyAuthorName = "";
      let replyAuthorAvatar = "";
      let replyAuthorColor = "";
      let replyPreview = "";
      if (replyToId) {
        const parent = await this.db.first<Row>(
          `SELECT id, author_name, author_avatar, author_color, content, media_kind, media_alt
           FROM ref_chat_messages WHERE id = ?`,
          replyToId,
        );
        if (parent) {
          replyAuthorName = String(parent.author_name || "Player");
          replyAuthorAvatar = resolveAvatar(String(parent.author_avatar || ""), replyAuthorName);
          replyAuthorColor = cleanHexColor(parent.author_color);
          replyPreview = buildReplyPreview(
            String(parent.content || ""),
            String(parent.media_kind || ""),
            String(parent.media_alt || ""),
          );
        } else {
          replyToId = null;
        }
      }

      const authorName = String(row.author_name || "Player");
      const content = String(row.content || "");
      const mediaUrl = String(row.media_url || "");
      if (!content && !mediaUrl) {
        await this.db.run(`UPDATE ref_chat_ai_queue SET status = 'cancelled' WHERE id = ?`, qId);
        continue;
      }

      const extraMention =
        replyAuthorName && replyAuthorName.toLowerCase() !== authorName.toLowerCase()
          ? replyAuthorName
          : undefined;
      const mentions = extractMentions(content, knownNames, extraMention);
      const authorAvatar = String(row.author_avatar || "");
      const authorColor = cleanHexColor(row.author_color);
      const authorBadge = String(row.author_badge || "");
      const aiSource = String(row.source || "venice_scene");
      const aiModel = String(row.ai_model || "");

      const insertRes = await this.db.run(
        `INSERT INTO ref_chat_messages (
           person_id, is_simulated, author_name, author_avatar, author_color, author_badge,
           content, pinned, created_at,
           reply_to_id, reply_author_name, reply_author_avatar, reply_author_color, reply_preview,
           media_url, media_kind, media_alt, mentions_json, ai_source, ai_model
         ) VALUES (NULL, 1, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        authorName,
        authorAvatar,
        authorColor,
        authorBadge,
        content,
        now,
        replyToId,
        replyAuthorName,
        replyAuthorAvatar,
        replyAuthorColor,
        replyPreview,
        mediaUrl,
        String(row.media_kind || ""),
        String(row.media_alt || ""),
        JSON.stringify(mentions),
        aiSource,
        aiModel,
      );
      const sentMsgId = Number(insertRes.lastRowId) || null;
      await this.db.run(
        `UPDATE ref_chat_ai_queue SET status = 'sent', sent_msg_id = ? WHERE id = ?`,
        sentMsgId,
        qId,
      );
      if (row.persona_id) {
        await this.db.run(
          `UPDATE ref_chat_personas SET last_ai_post_at = ? WHERE id = ?`,
          now,
          Number(row.persona_id),
        );
      }
      delivered += 1;
    }

    // Keep queue table tidy
    const cutoff = now - 24 * 60 * 60 * 1000;
    await this.db.run(
      `DELETE FROM ref_chat_ai_queue WHERE status IN ('sent', 'cancelled') AND created_at < ?`,
      cutoff,
    );
    return delivered;
  }

  async runScheduledTick(): Promise<void> {
    if (this.tickInFlight) return;
    this.tickInFlight = true;
    try {
      await this.flushDueQueue();

      const settings = await this.loadAiSettings();
      if (settings.mode === "off") return;
      if (!this.isOperational(settings)) return;

      // Proactively mint or rotate managed inference key before expiry
      await this.ensureOperationalInferenceKey(settings).catch(() => {});

      const now = Date.now();
      if (settings.nextSceneAt > now) return;
      if (this.lastSceneAtMem > 0 && now - this.lastSceneAtMem < 20_000) return;

      const pendingRow = await this.db.first<{ c: number }>(
        `SELECT COUNT(*) AS c FROM ref_chat_ai_queue WHERE status = 'scheduled'`,
      );
      if (Number(pendingRow?.c || 0) > 0) return;

      if (settings.approvalMode === "approval") {
        const draftWavesRow = await this.db.first<{ c: number }>(
          `SELECT COUNT(DISTINCT wave_id) AS c FROM ref_chat_ai_queue WHERE status = 'draft'`,
        );
        if (Number(draftWavesRow?.c || 0) >= 3) return;
      }

      await this.generateSceneWave({ focus: "ambient" });
    } catch {
      /* never crash scheduler loop */
    } finally {
      this.tickInFlight = false;
    }
  }

  async approveWave(waveId: string, actor: Actor): Promise<{ ok: boolean; count: number }> {
    const items = await this.db.all<Row>(
      `SELECT id, action_kind, content FROM ref_chat_ai_queue
       WHERE wave_id = ? AND status = 'draft'
       ORDER BY id ASC`,
      waveId,
    );
    if (items.length === 0) return { ok: false, count: 0 };
    const now = Date.now();
    let offsetMs = 1500;
    const stmts: BoundStatement[] = [];
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (i > 0) {
        const len = String(it.content || "").length;
        offsetMs += Math.round(randBetween(4500, Math.max(7000, Math.min(14000, len * 120))));
      }
      stmts.push(
        this.db.stmt(
          `UPDATE ref_chat_ai_queue SET status = 'scheduled', deliver_at = ? WHERE id = ?`,
          now + offsetMs,
          Number(it.id),
        ),
      );
    }
    await this.db.batch(stmts);
    await this.audit.audit(actor, "chat.ai_wave_approve", waveId, { count: items.length });
    return { ok: true, count: items.length };
  }

  async clearQueue(pauseAi: boolean, actor: Actor): Promise<{ deleted: number }> {
    const res = await this.db.run(
      `DELETE FROM ref_chat_ai_queue WHERE status IN ('scheduled', 'draft')`,
    );
    if (pauseAi) {
      await this.setSettingsPairs([["ref_chat_ai_mode", "off"]]);
    }
    await this.audit.audit(actor, "chat.ai_queue_clear", pauseAi ? "pause_and_clear" : "clear", {
      deleted: res.changes,
    });
    return { deleted: res.changes };
  }

  async updateQueueItem(
    id: number,
    content: string,
    actor: Actor,
  ): Promise<AiQueueItemPayload | null> {
    const clean = String(content || "").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, 320);
    const existing = await this.db.first<Row>(
      `SELECT * FROM ref_chat_ai_queue WHERE id = ? AND status IN ('draft', 'scheduled')`,
      id,
    );
    if (!existing) return null;
    await this.db.run(`UPDATE ref_chat_ai_queue SET content = ? WHERE id = ?`, clean, id);
    const updated = await this.db.first<Row>(`SELECT * FROM ref_chat_ai_queue WHERE id = ?`, id);
    await this.audit.audit(actor, "chat.ai_queue_edit", String(id), {});
    return updated ? mapQueueRow(updated) : null;
  }

  async deleteQueueItemOrWave(id: number, wholeWave: boolean, actor: Actor): Promise<{ deleted: number }> {
    const existing = await this.db.first<{ id: number; wave_id: string }>(
      `SELECT id, wave_id FROM ref_chat_ai_queue WHERE id = ?`,
      id,
    );
    if (!existing) return { deleted: 0 };
    const res = wholeWave
      ? await this.db.run(
          `DELETE FROM ref_chat_ai_queue WHERE wave_id = ? AND status IN ('draft', 'scheduled')`,
          existing.wave_id,
        )
      : await this.db.run(
          `DELETE FROM ref_chat_ai_queue WHERE id = ? AND status IN ('draft', 'scheduled')`,
          id,
        );
    await this.audit.audit(actor, "chat.ai_queue_delete", String(id), { wholeWave, deleted: res.changes });
    return { deleted: res.changes };
  }

  async publishPreviewWave(
    actions: readonly AiPreviewAction[],
    model: string,
    actor: Actor,
  ): Promise<AiQueueItemPayload[]> {
    const waveId = makeWaveId();
    let offsetSec = 1.5;
    const normalized: AiPreviewAction[] = [];
    for (let i = 0; i < actions.length; i++) {
      const a = actions[i];
      if (!a || !a.author_name) continue;
      if (i > 0) offsetSec += randBetween(4.5, 11.0);
      normalized.push({
        ...a,
        idx: i,
        delay_sec: Number(offsetSec.toFixed(1)),
      });
    }
    const queued = await this.enqueueActions(waveId, "scheduled", "venice_scene", model || "venice-uncensored", normalized);
    await this.audit.audit(actor, "chat.ai_preview_publish", waveId, { count: queued.length });
    return queued;
  }

  async getAdminSnapshot() {
    const settings = await this.loadAiSettings();
    const [budget, kick, queueRows, logRows, activePersonaCountRow] = await Promise.all([
      this.getBudgetStats(),
      this.getKickStatus(settings),
      this.db.all<Row>(
        `SELECT * FROM ref_chat_ai_queue
         WHERE status IN ('draft', 'scheduled')
         ORDER BY status ASC, deliver_at ASC, id ASC
         LIMIT 60`,
      ),
      this.db.all<Row>(
        `SELECT * FROM ref_chat_ai_logs ORDER BY id DESC LIMIT 30`,
      ),
      this.db.first<{ c: number }>(
        `SELECT COUNT(*) AS c FROM ref_chat_personas WHERE ai_enabled = 1 AND activity_weight > 0`,
      ),
    ]);

    return {
      settings: {
        mode: settings.mode,
        approvalMode: settings.approvalMode,
        hasVeniceApiKey: Boolean(settings.veniceApiKey),
        envVeniceKeyDetected: this.hasEnvVeniceKey(),
        hasVeniceAdminKey: Boolean(settings.veniceAdminKey),
        envVeniceAdminKeyDetected: this.hasEnvVeniceAdminKey(),
        adminKeyConfigured: Boolean(this.resolveAdminKey(settings)),
        apiKeyConfigured: this.isOperational(settings),
        autoProvision: settings.autoProvision,
        rotateDays: settings.rotateDays,
        revokeOldOnRotate: settings.revokeOldOnRotate,
        keyLimitUsd: settings.keyLimitUsd,
        keyLimitDiem: settings.keyLimitDiem,
        managedKeyId: settings.managedKeyId,
        managedKeyLast6: settings.managedKeyLast6,
        managedKeyCreatedAt: settings.managedKeyCreatedAt,
        managedKeyExpiresAt: settings.managedKeyExpiresAt,
        model: settings.model,
        mood: settings.mood,
        spiceLevel: settings.spiceLevel,
        kickAutoScale: settings.kickAutoScale,
        kickOverride: settings.kickOverride,
        minIntervalSec: settings.minIntervalSec,
        maxIntervalSec: settings.maxIntervalSec,
        replyChancePct: settings.replyChancePct,
        emoteChancePct: settings.emoteChancePct,
        maxCallsPerHour: settings.maxCallsPerHour,
        maxMsgsPerDay: settings.maxMsgsPerDay,
        topicNote: settings.topicNote,
        topicExpiresAt: settings.topicExpiresAt,
        nextSceneAt: settings.nextSceneAt,
      },
      runtime: {
        kick,
        budget,
        activePersonas: Number(activePersonaCountRow?.c || 0),
        now: Date.now(),
      },
      queue: queueRows.map(mapQueueRow),
      logs: logRows.map(mapLogRow),
      archetypes: ARCHETYPE_TEMPLATES,
    };
  }
}

/**
 * Channel Blog public read + admin CRUD.
 *   GET /api/blog -> visible channel blog cards + footnotes
 *   /api/admin/blog/* -> admin management
 */
import { Injectable } from "@nestjs/common";
import type { Request } from "express";
import { type Actor, AuditService } from "../audit/audit.module";
import { readBody } from "../common/http/read-body";
import {
  type HttpResult,
  badRequest,
  jsonResponse,
  methodNotAllowed,
  notFound,
} from "../common/http/response";
import { asBool, asInt, asTrimmed } from "../common/validation";
import { DatabaseService, type Row } from "../database/database.service";

export type BlogCardTheme = "indigo" | "coral" | "sky" | "moss" | "amber" | "dark";

export interface BlogPageSettings {
  title: string;
  accent: string;
  subtitle: string;
  columns: 1 | 2 | 3;
}

export interface BlogReferralLinks {
  promoCode: string;
  partnerName: string;
  partnerUrl: string;
  empiredropUrl: string;
  kickUrl: string;
  telegramUrl: string;
}

const VALID_THEMES = new Set<BlogCardTheme>([
  "indigo",
  "coral",
  "sky",
  "moss",
  "amber",
  "dark",
]);

const DEFAULT_POSTER = "/img/deco/raffle-burst.webp";
const DEFAULT_VIDEO = "/img/deco/raffle-burst.mp4";
const ACTION_TARGET_RE = /^action:(chat|login|register|menu|copy(?::[A-Za-z0-9_-]{1,32})?)$/i;
const REF_TARGET_RE = /^ref:(empiredrop|partner|500|stake|kick|telegram)$/i;
const MEDIA_DATA_URL_RE = /^data:(image\/(?:webp|png|jpeg|gif));base64,([A-Za-z0-9+/=]+)$/;
const MAX_MEDIA_BYTES = 380 * 1024;
const MAX_FOOTNOTE_CHARS = 48_000;

function sanitizeStoredFootnote(raw: string): string {
  const normalized = raw.replace(/\r\n/g, "\n").trim();
  if (!normalized) return "";
  return normalized
    .replace(
      /<(?:script|style|iframe|object|embed|applet|meta|link|base|form|input|button|textarea|select)\b[^>]*>[\s\S]*?<\/(?:script|style|iframe|object|embed|applet|form|button|textarea|select)>/gi,
      "",
    )
    .replace(
      /<\/?(?:script|style|iframe|object|embed|applet|meta|link|base|form|input|button|textarea|select)\b[^>]*>/gi,
      "",
    )
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(
      /\b(href|src)\s*=\s*(?:"\s*(?:javascript|vbscript|data:text\/html)[^"]*"|'\s*(?:javascript|vbscript|data:text\/html)[^']*')/gi,
      '$1="#"',
    )
    .slice(0, MAX_FOOTNOTE_CHARS);
}

const DEFAULT_REFERRALS: BlogReferralLinks = {
  promoCode: "KDEENOFF",
  partnerName: "500 Casino",
  partnerUrl: "https://stake.com/?c=KDEENOFF",
  empiredropUrl: "https://empiredrop.com/c/KDEENOFF",
  kickUrl: "https://kick.com/kdeenoff",
  telegramUrl: "https://t.me/kdeenoff",
};

function clip(value: unknown, max: number): string {
  const s = asTrimmed(value);
  return s.length > max ? s.slice(0, max) : s;
}

function normalizeTheme(raw: unknown): BlogCardTheme {
  const s = asTrimmed(raw).toLowerCase() as BlogCardTheme;
  return VALID_THEMES.has(s) ? s : "indigo";
}

function normalizeColumns(raw: unknown): 1 | 2 | 3 {
  const n = Number(raw);
  if (n === 1 || n === 2 || n === 3) return n;
  return 3;
}

function safeMediaPath(raw: unknown, fallback: string, allowEmpty = false): string | null {
  const s = clip(raw, 300);
  if (!s) return allowEmpty ? "" : fallback;
  if (s.startsWith("/") && !s.startsWith("//")) return s;
  if (/^https:\/\//i.test(s)) return s;
  return null;
}

function safeCtaUrl(raw: unknown): string | null {
  const s = clip(raw, 300);
  if (!s) return "";
  if (s.startsWith("/") && !s.startsWith("//")) return s;
  if (/^https?:\/\//i.test(s)) return s;
  if (ACTION_TARGET_RE.test(s)) return s;
  if (REF_TARGET_RE.test(s)) return s;
  return null;
}

function matchesImageMagic(mime: string, buf: Buffer): boolean {
  if (buf.length < 12) return false;
  if (mime === "image/webp") {
    return buf.subarray(0, 4).toString("ascii") === "RIFF" &&
      buf.subarray(8, 12).toString("ascii") === "WEBP";
  }
  if (mime === "image/png") {
    return (
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47 &&
      buf[4] === 0x0d &&
      buf[5] === 0x0a &&
      buf[6] === 0x1a &&
      buf[7] === 0x0a
    );
  }
  if (mime === "image/jpeg") {
    return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (mime === "image/gif") {
    const head = buf.subarray(0, 4).toString("ascii");
    return head === "GIF8";
  }
  return false;
}

function parseBlogId(seg: unknown): number | null {
  if (!/^\d+$/.test(String(seg || ""))) return null;
  const n = Number(seg);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}

function mapBlogRow(row: Row) {
  return {
    id: Number(row.id),
    title: String(row.title ?? ""),
    badge: String(row.badge ?? ""),
    card_theme: normalizeTheme(row.card_theme),
    media_poster: String(row.media_poster || DEFAULT_POSTER),
    media_video: String(row.media_video || ""),
    footnote: String(row.footnote ?? ""),
    cta_label: String(row.cta_label ?? ""),
    cta_url: String(row.cta_url ?? ""),
    pinned: Number(row.pinned) ? 1 : 0,
    hidden: Number(row.hidden) ? 1 : 0,
    sort_order: Number(row.sort_order) || 0,
    published_at: Number(row.published_at) || 0,
    created_at: Number(row.created_at) || 0,
    updated_at: Number(row.updated_at) || 0,
  };
}

@Injectable()
export class BlogService {
  constructor(
    private readonly db: DatabaseService,
    private readonly audit: AuditService,
  ) {}

  private async loadBlogSettings(): Promise<BlogPageSettings> {
    const rows = await this.db.all<{ key: string; value: string }>(
      `SELECT key, value FROM site_settings
       WHERE key IN ('blog_page_title', 'blog_page_accent', 'blog_page_subtitle', 'blog_grid_cols')`,
    );
    const map = new Map<string, string>();
    for (const r of rows) {
      map.set(String(r.key), String(r.value ?? ""));
    }
    return {
      title: map.has("blog_page_title") ? clip(map.get("blog_page_title"), 80) : "Blog",
      accent: map.has("blog_page_accent") ? clip(map.get("blog_page_accent"), 80) : "",
      subtitle: map.has("blog_page_subtitle") ? clip(map.get("blog_page_subtitle"), 240) : "",
      columns: normalizeColumns(map.get("blog_grid_cols")),
    };
  }

  private async loadReferralLinks(): Promise<BlogReferralLinks> {
    const rows = await this.db.all<{ key: string; value: string }>(
      `SELECT key, value FROM site_settings
       WHERE key IN ('promo_code', 'partner_name', 'partner_signup_url', 'empiredrop_signup_url', 'kick_url', 'telegram_url')`,
    );
    const map = new Map<string, string>();
    for (const r of rows) {
      map.set(String(r.key), String(r.value ?? ""));
    }
    const pickHttpUrl = (key: string, fallback: string) => {
      const val = clip(map.get(key), 300);
      return /^https?:\/\//i.test(val) ? val : fallback;
    };
    return {
      promoCode: clip(map.get("promo_code"), 40) || DEFAULT_REFERRALS.promoCode,
      partnerName: clip(map.get("partner_name"), 80) || DEFAULT_REFERRALS.partnerName,
      partnerUrl: pickHttpUrl("partner_signup_url", DEFAULT_REFERRALS.partnerUrl),
      empiredropUrl: pickHttpUrl("empiredrop_signup_url", DEFAULT_REFERRALS.empiredropUrl),
      kickUrl: pickHttpUrl("kick_url", DEFAULT_REFERRALS.kickUrl),
      telegramUrl: pickHttpUrl("telegram_url", DEFAULT_REFERRALS.telegramUrl),
    };
  }

  async handlePublicBlog(): Promise<HttpResult> {
    const [rows, settings, referrals] = await Promise.all([
      this.db.all<Row>(
        `SELECT id, title, badge, card_theme, media_poster, media_video,
                footnote, cta_label, cta_url, pinned, hidden, sort_order,
                published_at, created_at, updated_at
         FROM channel_blog
         WHERE hidden = 0
         ORDER BY pinned DESC, sort_order ASC, published_at DESC, id DESC`,
      ),
      this.loadBlogSettings(),
      this.loadReferralLinks(),
    ]);
    return jsonResponse({ blog: rows.map(mapBlogRow), settings, referrals });
  }

  async handlePublicMedia(idSeg: string, method: string): Promise<HttpResult> {
    const id = parseBlogId(idSeg);
    if (!id) return notFound("Media not found");
    const row = await this.db.first<{ mime: string; data: unknown }>(
      `SELECT mime, data FROM channel_blog_media WHERE id = ?`,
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
      ],
      body: method === "HEAD" ? null : bytes,
    };
  }

  async handleAdminBlog(
    req: Request,
    segs: string[],
    m: string,
    actor: Actor,
  ): Promise<HttpResult> {
    if (segs.length === 0 && m === "GET") {
      const [rows, settings, referrals] = await Promise.all([
        this.db.all<Row>(
          `SELECT * FROM channel_blog
           ORDER BY pinned DESC, sort_order ASC, published_at DESC, id DESC`,
        ),
        this.loadBlogSettings(),
        this.loadReferralLinks(),
      ]);
      return jsonResponse({ blog: rows.map(mapBlogRow), settings, referrals });
    }

    if (segs.length === 1 && segs[0] === "settings") {
      if (m !== "PUT" && m !== "POST") return methodNotAllowed(req.method);
      const body = await readBody(req);
      if (!body || typeof body !== "object") return badRequest("Invalid payload");
      const settings: BlogPageSettings = {
        title: clip(body.title, 80),
        accent: clip(body.accent, 80),
        subtitle: clip(body.subtitle, 240),
        columns: normalizeColumns(body.columns),
      };
      const now = Date.now();
      await this.db.batch([
        this.db.stmt(
          `INSERT INTO site_settings (key, value, updated_at) VALUES (?, ?, ?)
           ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
          "blog_page_title",
          settings.title,
          now,
        ),
        this.db.stmt(
          `INSERT INTO site_settings (key, value, updated_at) VALUES (?, ?, ?)
           ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
          "blog_page_accent",
          settings.accent,
          now,
        ),
        this.db.stmt(
          `INSERT INTO site_settings (key, value, updated_at) VALUES (?, ?, ?)
           ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
          "blog_page_subtitle",
          settings.subtitle,
          now,
        ),
        this.db.stmt(
          `INSERT INTO site_settings (key, value, updated_at) VALUES (?, ?, ?)
           ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
          "blog_grid_cols",
          String(settings.columns),
          now,
        ),
      ]);
      await this.audit.audit(actor, "blog.settings", "page", settings);
      return jsonResponse({ ok: true, settings });
    }

    if (segs.length === 1 && segs[0] === "reorder") {
      if (m !== "POST") return methodNotAllowed(req.method);
      const body = await readBody(req);
      if (!body || !Array.isArray(body.ids)) return badRequest("Invalid ids array");
      const rawIds = body.ids.slice(0, 200);
      const ids: number[] = [];
      const seen = new Set<number>();
      for (const item of rawIds) {
        const id = parseBlogId(item);
        if (!id) return badRequest("Invalid card id in reorder list");
        if (!seen.has(id)) {
          seen.add(id);
          ids.push(id);
        }
      }
      const now = Date.now();
      if (ids.length > 0) {
        await this.db.batch(
          ids.map((id, idx) =>
            this.db.stmt(
              `UPDATE channel_blog SET sort_order = ?, updated_at = ? WHERE id = ?`,
              idx,
              now,
              id,
            ),
          ),
        );
      }
      await this.audit.audit(actor, "blog.reorder", "all", { count: ids.length });
      return jsonResponse({ ok: true });
    }

    if (segs.length === 1 && segs[0] === "media") {
      if (m !== "POST") return methodNotAllowed(req.method);
      const body = await readBody(req);
      const dataUrl = typeof body?.dataUrl === "string" ? body.dataUrl.trim() : "";
      const match = MEDIA_DATA_URL_RE.exec(dataUrl);
      if (!match) {
        return badRequest("Image must be a WebP, PNG, JPEG, or GIF data URL");
      }
      const mime = match[1].toLowerCase();
      const buf = Buffer.from(match[2], "base64");
      if (buf.length <= 16 || buf.length > MAX_MEDIA_BYTES) {
        return badRequest("Image size must be between 16 bytes and 380 KB");
      }
      if (!matchesImageMagic(mime, buf)) {
        return badRequest("Image content does not match declared image format");
      }
      const now = Date.now();
      const res = await this.db.run(
        `INSERT INTO channel_blog_media (mime, data, created_at) VALUES (?, ?, ?)`,
        mime,
        buf,
        now,
      );
      const id = Number(res.lastRowId);
      const url = `/api/blog/media/${id}`;
      await this.audit.audit(actor, "blog.media_upload", String(id), { mime, bytes: buf.length });
      return jsonResponse({ ok: true, id, url });
    }

    if (segs.length === 0 && m === "POST") {
      const body = await readBody(req);
      if (!body) return badRequest("Invalid payload");
      const parsed = this.parseFields(body, null);
      if ("error" in parsed) return badRequest(parsed.error);

      const now = Date.now();
      const res = await this.db.run(
        `INSERT INTO channel_blog (
           title, badge, card_theme, media_poster, media_video,
           footnote, cta_label, cta_url, pinned, hidden, sort_order,
           published_at, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        parsed.title,
        parsed.badge,
        parsed.cardTheme,
        parsed.mediaPoster,
        parsed.mediaVideo,
        parsed.footnote,
        parsed.ctaLabel,
        parsed.ctaUrl,
        parsed.pinned,
        parsed.hidden,
        parsed.sortOrder,
        parsed.publishedAt,
        now,
        now,
      );
      const id = Number(res.lastRowId);
      const row = await this.db.first<Row>(`SELECT * FROM channel_blog WHERE id = ?`, id);
      await this.audit.audit(actor, "blog.create", String(id), { title: parsed.title });
      return jsonResponse({ ok: true, item: row ? mapBlogRow(row) : null });
    }

    if (segs.length === 1) {
      const id = parseBlogId(segs[0]);
      if (!id) return notFound("Blog item not found");

      if (m === "PUT" || m === "PATCH") {
        const current = await this.db.first<Row>(`SELECT * FROM channel_blog WHERE id = ?`, id);
        if (!current) return notFound("Blog item not found");

        const body = await readBody(req);
        if (!body) return badRequest("Invalid payload");
        const parsed = this.parseFields(body, current);
        if ("error" in parsed) return badRequest(parsed.error);

        const now = Date.now();
        await this.db.run(
          `UPDATE channel_blog
           SET title = ?, badge = ?, card_theme = ?, media_poster = ?, media_video = ?,
               footnote = ?, cta_label = ?, cta_url = ?, pinned = ?, hidden = ?,
               sort_order = ?, published_at = ?, updated_at = ?
           WHERE id = ?`,
          parsed.title,
          parsed.badge,
          parsed.cardTheme,
          parsed.mediaPoster,
          parsed.mediaVideo,
          parsed.footnote,
          parsed.ctaLabel,
          parsed.ctaUrl,
          parsed.pinned,
          parsed.hidden,
          parsed.sortOrder,
          parsed.publishedAt,
          now,
          id,
        );
        const row = await this.db.first<Row>(`SELECT * FROM channel_blog WHERE id = ?`, id);
        await this.audit.audit(actor, "blog.update", String(id), { title: parsed.title });
        return jsonResponse({ ok: true, item: row ? mapBlogRow(row) : null });
      }

      if (m === "DELETE") {
        const current = await this.db.first<Row>(`SELECT id, title FROM channel_blog WHERE id = ?`, id);
        if (!current) return notFound("Blog item not found");
        await this.db.run(`DELETE FROM channel_blog WHERE id = ?`, id);
        await this.audit.audit(actor, "blog.delete", String(id), {
          title: String(current.title || ""),
        });
        return jsonResponse({ ok: true });
      }

      return methodNotAllowed(req.method);
    }

    return notFound();
  }

  private parseFields(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    body: any,
    current: Row | null,
  ):
    | {
        title: string;
        badge: string;
        cardTheme: BlogCardTheme;
        mediaPoster: string;
        mediaVideo: string;
        footnote: string;
        ctaLabel: string;
        ctaUrl: string;
        pinned: number;
        hidden: number;
        sortOrder: number;
        publishedAt: number;
      }
    | { error: string } {
    const title = clip(body.title !== undefined ? body.title : current?.title ?? "", 140);

    const badge = clip(body.badge !== undefined ? body.badge : current?.badge ?? "", 32);
    const cardTheme = normalizeTheme(
      body.card_theme !== undefined ? body.card_theme : current?.card_theme,
    );

    const mediaPoster = safeMediaPath(
      body.media_poster !== undefined ? body.media_poster : current?.media_poster,
      DEFAULT_POSTER,
      false,
    );
    if (mediaPoster === null) {
      return { error: "Poster image must be a relative path (/...) or https:// URL" };
    }

    const mediaVideo = safeMediaPath(
      body.media_video !== undefined ? body.media_video : current?.media_video ?? "",
      DEFAULT_VIDEO,
      true,
    );
    if (mediaVideo === null) {
      return { error: "Video source must be empty, a relative path (/...), or https:// URL" };
    }

    const footnoteRaw =
      body.footnote !== undefined ? String(body.footnote ?? "") : String(current?.footnote ?? "");
    const footnote = sanitizeStoredFootnote(footnoteRaw);

    const ctaLabel = clip(
      body.cta_label !== undefined ? body.cta_label : current?.cta_label ?? "",
      48,
    );
    const ctaUrl = safeCtaUrl(body.cta_url !== undefined ? body.cta_url : current?.cta_url ?? "");
    if (ctaUrl === null) {
      return { error: "CTA URL must be a relative path (/...), http(s):// URL, action:..., or ref:..." };
    }

    const pinnedFlag =
      body.pinned !== undefined ? asBool(body.pinned) : Number(current?.pinned ?? 0) === 1;
    if (pinnedFlag === null) return { error: "Invalid pinned flag" };

    const hiddenFlag =
      body.hidden !== undefined ? asBool(body.hidden) : Number(current?.hidden ?? 0) === 1;
    if (hiddenFlag === null) return { error: "Invalid hidden flag" };

    const sortRaw =
      body.sort_order !== undefined ? asInt(body.sort_order) : Number(current?.sort_order ?? 0);
    if (sortRaw === null) return { error: "Invalid sort order" };
    const sortOrder = Math.max(-9999, Math.min(9999, sortRaw));

    const now = Date.now();
    let publishedAt = current ? Number(current.published_at) || now : now;
    if (body.published_at !== undefined) {
      const pub = Number(body.published_at);
      if (!Number.isFinite(pub) || pub <= 0) return { error: "Invalid published date" };
      publishedAt = Math.trunc(pub);
    }

    return {
      title,
      badge,
      cardTheme,
      mediaPoster,
      mediaVideo,
      footnote,
      ctaLabel,
      ctaUrl,
      pinned: pinnedFlag ? 1 : 0,
      hidden: hiddenFlag ? 1 : 0,
      sortOrder,
      publishedAt,
    };
  }
}

/**
 * Cloudflare Access gate for /admin and /api/admin.
 *
 * Cloudflare Access sits in front of those paths and adds a signed JWT
 * (header Cf-Access-Jwt-Assertion, cookie CF_Authorization). The server checks it
 * again here, so a misconfigured or bypassed Access policy still cannot reach the admin.
 *
 * Config (env):
 *   CF_ACCESS_TEAM_DOMAIN  e.g. "myteam.cloudflareaccess.com"
 *   CF_ACCESS_AUD          Application Audience (AUD) tag of the Access app
 *
 * Without config the admin is closed (fail closed). A local preview (see isLocalDevRequest)
 * is let through.
 */
import { Injectable, Logger } from "@nestjs/common";
import type { Request } from "express";
import { AppConfig } from "../config/app-config";
import type { Actor } from "../audit/audit.module";
import { cookieHeader, readCookie } from "../common/cookies";
import { b64urlToBytes } from "../common/crypto";
import { isLocalDevRequest } from "../common/http/request";
import { DatabaseService } from "../database/database.service";
import { type Person, SessionService, type UserRole } from "../session/session.service";
import {
  ALL_ADMIN_PERMISSIONS,
  type AdminPermission,
  type RoleRecord,
  cleanRoleBadge,
  cleanRoleColor,
  parsePermissionsList,
} from "./roles";

const JWKS_TTL_MS = 10 * 60 * 1000;
const CLOCK_SKEW_S = 60;

export type AdminGate = { ok: true; actor: Actor } | { ok: false; status: number; error: string };

export type StaffGate =
  | {
      ok: true;
      actor: Actor;
      role: string;
      isAdmin: boolean;
      permissions: AdminPermission[];
    }
  | { ok: false; status: number; error: string };

export interface ResolvedAccountRoles {
  role: UserRole;
  roleName: string;
  roleBadge: string;
  roleColor: string;
  isAdmin: boolean;
  isStreamer: boolean;
  canOpenAdmin: boolean;
  permissions: AdminPermission[];
}

const BUILTIN_PLAYER_ROLE: RoleRecord = {
  slug: "player",
  name: "Player",
  description: "Standard community member without administrative panel privileges.",
  badge: "",
  color: "",
  permissions: [],
  isSystem: true,
  isLocked: true,
  sortOrder: 0,
};

const BUILTIN_STREAMER_FALLBACK: RoleRecord = {
  slug: "streamer",
  name: "Streamer",
  description:
    "Create, edit, spin, eliminate, and reroll raffles via the Raffle Overlay without full Admin access.",
  badge: "STREAMER",
  color: "#53FC18",
  permissions: ["raffles"],
  isSystem: true,
  isLocked: false,
  sortOrder: 10,
};

const BUILTIN_ADMIN_ROLE: RoleRecord = {
  slug: "admin",
  name: "Admin",
  description: "Full administrative access across all studios, settings, users, and custom roles.",
  badge: "HOST",
  color: "#F59E0B",
  permissions: [...ALL_ADMIN_PERMISSIONS],
  isSystem: true,
  isLocked: true,
  sortOrder: 999,
};

function parseCsvLower(raw: string | undefined): Set<string> {
  const out = new Set<string>();
  for (const part of String(raw || "").split(",")) {
    const clean = part.trim().toLowerCase();
    if (clean) out.add(clean);
  }
  return out;
}

/** Normalize the way an asset server might (%-escapes, repeated slashes, case). */
export function isAdminPath(pathname: string, prefix: string): boolean {
  let path = pathname;
  try {
    path = decodeURIComponent(pathname);
  } catch {
    return true;
  }
  const lower = path.replace(/\\/g, "/").replace(/\/{2,}/g, "/").toLowerCase();
  return lower === prefix || lower.startsWith(`${prefix}/`) || lower.startsWith(`${prefix}.`);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Json = any;
type SubtleKey = Awaited<ReturnType<typeof crypto.subtle.importKey>>;

@Injectable()
export class AccessService {
  private readonly logger = new Logger("Access");
  private jwksCache: { domain: string; at: number; keys: Map<string, SubtleKey> } = {
    domain: "",
    at: 0,
    keys: new Map(),
  };

  private readonly adminEmails: Set<string>;
  private readonly adminKickUsers: Set<string>;
  private readonly streamerEmails: Set<string>;
  private readonly streamerKickUsers: Set<string>;

  constructor(
    private readonly config: AppConfig,
    private readonly session: SessionService,
    private readonly db: DatabaseService,
  ) {
    this.adminEmails = parseCsvLower(this.config.ADMIN_EMAILS);
    this.adminKickUsers = parseCsvLower(this.config.ADMIN_KICK_USERS);
    this.streamerEmails = parseCsvLower(this.config.STREAMER_EMAILS);
    this.streamerKickUsers = parseCsvLower(this.config.STREAMER_KICK_USERS);
  }

  private allowlistConfigured(): boolean {
    return this.adminEmails.size > 0 || this.adminKickUsers.size > 0;
  }

  private streamerAllowlistConfigured(): boolean {
    return (
      this.allowlistConfigured() ||
      this.streamerEmails.size > 0 ||
      this.streamerKickUsers.size > 0
    );
  }

  private actorEmailForPerson(person: {
    email: string | null;
    emailVerified: boolean;
    kickUserId: string | null;
    name: string | null;
  }): string {
    if (person.emailVerified && person.email) {
      return person.email.slice(0, 200);
    }
    if (person.kickUserId) {
      return `kick:${(person.name || person.kickUserId).slice(0, 180)}`;
    }
    return "session-user";
  }

  private async checkSessionAllowlist(req: Request): Promise<Actor | null> {
    const { person } = await this.session.loadPerson(req);
    if (!person) return null;
    const verifiedIdentity = Boolean(person.emailVerified || person.kickUserId);
    if (verifiedIdentity && person.role === "admin") {
      return { sub: 1, email: this.actorEmailForPerson(person) };
    }
    if (!this.allowlistConfigured()) return null;
    if (person.emailVerified && person.email && this.adminEmails.has(person.email.toLowerCase())) {
      return { sub: 1, email: person.email.slice(0, 200) };
    }
    if (person.kickUserId) {
      const kickId = person.kickUserId.toLowerCase();
      const kickName = (person.name || "").toLowerCase();
      if (this.adminKickUsers.has(kickId) || (kickName && this.adminKickUsers.has(kickName))) {
        return { sub: 1, email: person.email || `kick:${person.name || person.kickUserId}` };
      }
    }
    return null;
  }

  private matchesEnvStreamer(person: Person): boolean {
    if (this.streamerEmails.size > 0 && person.emailVerified && person.email) {
      if (this.streamerEmails.has(person.email.toLowerCase())) {
        return true;
      }
    }
    if (this.streamerKickUsers.size > 0 && person.kickUserId) {
      const kickId = person.kickUserId.toLowerCase();
      const kickName = (person.name || "").toLowerCase();
      if (
        this.streamerKickUsers.has(kickId) ||
        (kickName && this.streamerKickUsers.has(kickName))
      ) {
        return true;
      }
    }
    return false;
  }

  private mapDbRoleRow(row: {
    slug: string;
    name: string;
    description: string;
    badge: string;
    color: string;
    permissions_json: string;
    is_system: number;
    sort_order: number;
    created_at?: number;
    updated_at?: number;
  }): RoleRecord {
    const slug = String(row.slug || "").trim().toLowerCase();
    return {
      slug,
      name: String(row.name || slug),
      description: String(row.description || ""),
      badge: cleanRoleBadge(row.badge),
      color: cleanRoleColor(row.color),
      permissions: parsePermissionsList(row.permissions_json),
      isSystem: Number(row.is_system) === 1 || slug === "streamer",
      isLocked: slug === "player" || slug === "admin",
      sortOrder: Number(row.sort_order) || 0,
      createdAt: row.created_at != null ? Number(row.created_at) : undefined,
      updatedAt: row.updated_at != null ? Number(row.updated_at) : undefined,
    };
  }

  async listAllRoles(includeCounts = false): Promise<RoleRecord[]> {
    const rows = await this.db.all<{
      slug: string;
      name: string;
      description: string;
      badge: string;
      color: string;
      permissions_json: string;
      is_system: number;
      sort_order: number;
      created_at: number;
      updated_at: number;
    }>(
      `SELECT slug, name, description, badge, color, permissions_json, is_system, sort_order, created_at, updated_at
       FROM site_roles
       ORDER BY is_system DESC, sort_order ASC, created_at ASC, name ASC`,
    );

    const middle: RoleRecord[] = [];
    const seen = new Set<string>(["player", "admin"]);
    let hasStreamer = false;
    for (const r of rows) {
      const mapped = this.mapDbRoleRow(r);
      if (!mapped.slug || seen.has(mapped.slug)) continue;
      seen.add(mapped.slug);
      if (mapped.slug === "streamer") hasStreamer = true;
      middle.push(mapped);
    }
    if (!hasStreamer) {
      middle.unshift({ ...BUILTIN_STREAMER_FALLBACK });
    }

    const all: RoleRecord[] = [{ ...BUILTIN_PLAYER_ROLE }, ...middle, { ...BUILTIN_ADMIN_ROLE }];

    if (includeCounts) {
      const countRows = await this.db.all<{ role: string | null; c: number }>(
        `SELECT LOWER(TRIM(COALESCE(role, 'player'))) AS role, COUNT(*) AS c
         FROM site_people
         GROUP BY LOWER(TRIM(COALESCE(role, 'player')))`,
      );
      const counts = new Map<string, number>();
      let unknownPlayerCount = 0;
      const validSlugs = new Set(all.map((r) => r.slug));
      for (const cr of countRows) {
        const slug = String(cr.role || "player").trim().toLowerCase() || "player";
        const n = Number(cr.c) || 0;
        if (validSlugs.has(slug)) {
          counts.set(slug, (counts.get(slug) || 0) + n);
        } else {
          unknownPlayerCount += n;
        }
      }
      if (unknownPlayerCount > 0) {
        counts.set("player", (counts.get("player") || 0) + unknownPlayerCount);
      }
      for (const role of all) {
        role.userCount = counts.get(role.slug) || 0;
      }
    }

    return all;
  }

  async resolveRolesForSlug(rawSlug: string): Promise<ResolvedAccountRoles> {
    const slug = String(rawSlug || "").trim().toLowerCase();
    if (slug === "admin") {
      return {
        role: "admin",
        roleName: BUILTIN_ADMIN_ROLE.name,
        roleBadge: BUILTIN_ADMIN_ROLE.badge,
        roleColor: BUILTIN_ADMIN_ROLE.color,
        isAdmin: true,
        isStreamer: true,
        canOpenAdmin: true,
        permissions: [...ALL_ADMIN_PERMISSIONS],
      };
    }

    if (slug && slug !== "player") {
      const row = await this.db.first<{
        slug: string;
        name: string;
        description: string;
        badge: string;
        color: string;
        permissions_json: string;
        is_system: number;
        sort_order: number;
      }>(
        `SELECT slug, name, description, badge, color, permissions_json, is_system, sort_order
         FROM site_roles
         WHERE slug = ?`,
        slug,
      );
      const record = row
        ? this.mapDbRoleRow(row)
        : slug === "streamer"
          ? BUILTIN_STREAMER_FALLBACK
          : null;
      if (record) {
        return {
          role: record.slug,
          roleName: record.name,
          roleBadge: record.badge,
          roleColor: record.color,
          isAdmin: false,
          isStreamer: record.permissions.includes("raffles"),
          canOpenAdmin: record.permissions.length > 0,
          permissions: record.permissions,
        };
      }
    }

    return {
      role: "player",
      roleName: BUILTIN_PLAYER_ROLE.name,
      roleBadge: "",
      roleColor: "",
      isAdmin: false,
      isStreamer: false,
      canOpenAdmin: false,
      permissions: [],
    };
  }

  private async resolvePersonRoles(person: Person): Promise<ResolvedAccountRoles> {
    if (person.role === "admin") {
      return this.resolveRolesForSlug("admin");
    }
    if (person.role && person.role !== "player") {
      const resolved = await this.resolveRolesForSlug(person.role);
      if (resolved.role !== "player") {
        return resolved;
      }
    }
    if (this.matchesEnvStreamer(person)) {
      return this.resolveRolesForSlug("streamer");
    }
    return this.resolveRolesForSlug("player");
  }

  private teamDomain(): string {
    const raw = String(this.config.CF_ACCESS_TEAM_DOMAIN || "").trim().toLowerCase();
    const host = raw.replace(/^https?:\/\//, "").replace(/\/+$/, "");
    return /^[a-z0-9-]+\.cloudflareaccess\.com$/.test(host) ? host : "";
  }

  private audience(): string {
    const aud = String(this.config.CF_ACCESS_AUD || "").trim();
    return /^[A-Za-z0-9]{16,128}$/.test(aud) ? aud : "";
  }

  accessConfigured(): boolean {
    return Boolean(this.teamDomain() && this.audience());
  }

  private async signingKey(domain: string, kid: string): Promise<SubtleKey | null> {
    const cache = this.jwksCache;
    const fresh = cache.domain === domain && Date.now() - cache.at < JWKS_TTL_MS;
    if (!fresh || !cache.keys.has(kid)) {
      const res = await fetch(`https://${domain}/cdn-cgi/access/certs`, {
        headers: { accept: "application/json" },
      });
      if (!res.ok) throw new Error(`certs ${res.status}`);
      const body: Json = await res.json();
      const keys = new Map<string, SubtleKey>();
      for (const jwk of Array.isArray(body.keys) ? body.keys : []) {
        if (jwk.kty !== "RSA" || !jwk.kid) continue;
        const key = await crypto.subtle.importKey(
          "jwk",
          { kty: "RSA", n: jwk.n, e: jwk.e, alg: "RS256", ext: true },
          { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
          false,
          ["verify"],
        );
        keys.set(jwk.kid, key);
      }
      this.jwksCache = { domain, at: Date.now(), keys };
    }
    return this.jwksCache.keys.get(kid) || null;
  }

  private decodePart(part: string): Json {
    return JSON.parse(new TextDecoder().decode(b64urlToBytes(part)));
  }

  private async verifyJwt(token: string): Promise<Json | null> {
    const domain = this.teamDomain();
    const aud = this.audience();
    const parts = String(token || "").split(".");
    if (parts.length !== 3 || token.length > 8192) return null;

    let header: Json;
    let payload: Json;
    try {
      header = this.decodePart(parts[0]);
      payload = this.decodePart(parts[1]);
    } catch {
      return null;
    }
    if (!header || !payload) return null;
    if (header.alg !== "RS256" || typeof header.kid !== "string") return null;

    const key = await this.signingKey(domain, header.kid);
    if (!key) return null;
    let signature: Uint8Array;
    try {
      signature = b64urlToBytes(parts[2]);
    } catch {
      return null;
    }
    const ok = await crypto.subtle.verify(
      "RSASSA-PKCS1-v1_5",
      key,
      signature,
      new TextEncoder().encode(`${parts[0]}.${parts[1]}`),
    );
    if (!ok) return null;

    const now = Math.floor(Date.now() / 1000);
    if (typeof payload.exp !== "number" || payload.exp + CLOCK_SKEW_S < now) return null;
    if (typeof payload.nbf === "number" && payload.nbf - CLOCK_SKEW_S > now) return null;
    if (payload.iss !== `https://${domain}`) return null;
    const auds = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
    if (!auds.includes(aud)) return null;
    return payload;
  }

  async requireAdmin(req: Request): Promise<AdminGate> {
    const allowlisted = await this.checkSessionAllowlist(req);
    if (allowlisted) {
      return { ok: true, actor: allowlisted };
    }

    if (this.accessConfigured()) {
      const token = req.get("cf-access-jwt-assertion") || readCookie(cookieHeader(req), "CF_Authorization");
      if (token) {
        let payload: Json = null;
        try {
          payload = await this.verifyJwt(token);
        } catch (err) {
          this.logger.error(`access verify failed ${(err as Error)?.message}`);
          return { ok: false, status: 503, error: "Access check failed" };
        }
        if (!payload) return { ok: false, status: 403, error: "Forbidden" };
        const email = typeof payload.email === "string" ? payload.email.slice(0, 200) : "service-token";
        return { ok: true, actor: { sub: 1, email } };
      }
    }

    if (!this.accessConfigured() && isLocalDevRequest(req, this.config.isProduction)) {
      const { person } = await this.session.loadPerson(req);
      if (person && (person.emailVerified || person.kickUserId) && person.role !== "admin") {
        return { ok: false, status: 403, error: "Forbidden" };
      }
      const email =
        (person?.emailVerified && person?.email) ||
        (person?.name ? `kick:${person.name}` : "local-admin");
      return { ok: true, actor: { sub: 1, email } };
    }

    const { person } = await this.session.loadPerson(req);
    if (person && (person.emailVerified || person.kickUserId)) {
      return { ok: false, status: 403, error: "Forbidden" };
    }

    if (!this.accessConfigured() && !this.allowlistConfigured()) {
      return { ok: false, status: 401, error: "Unauthorized" };
    }

    return { ok: false, status: 401, error: "Unauthorized" };
  }

  async requireAnyPermission(
    req: Request,
    required: readonly AdminPermission[],
  ): Promise<StaffGate> {
    const adminGate = await this.requireAdmin(req);
    if (adminGate.ok) {
      return {
        ok: true,
        actor: adminGate.actor,
        role: "admin",
        isAdmin: true,
        permissions: [...ALL_ADMIN_PERMISSIONS],
      };
    }

    const { person } = await this.session.loadPerson(req);
    if (!person || (!person.emailVerified && !person.kickUserId)) {
      return adminGate.status === 503
        ? adminGate
        : { ok: false, status: 401, error: "Unauthorized" };
    }

    const resolved = await this.resolvePersonRoles(person);
    if (required.some((perm) => resolved.permissions.includes(perm))) {
      return {
        ok: true,
        actor: { sub: 1, email: this.actorEmailForPerson(person) },
        role: resolved.role,
        isAdmin: false,
        permissions: resolved.permissions,
      };
    }

    return { ok: false, status: 403, error: "Forbidden" };
  }

  async requirePermission(req: Request, perm: AdminPermission): Promise<StaffGate> {
    return this.requireAnyPermission(req, [perm]);
  }

  async requireStaff(req: Request): Promise<StaffGate> {
    return this.requireAnyPermission(req, ALL_ADMIN_PERMISSIONS);
  }

  async requireStreamer(req: Request): Promise<AdminGate> {
    const gate = await this.requirePermission(req, "raffles");
    return gate.ok ? { ok: true, actor: gate.actor } : gate;
  }

  async resolveAccountRoles(req: Request): Promise<ResolvedAccountRoles> {
    const { person } = await this.session.loadPerson(req);
    if (!person || (!person.emailVerified && !person.kickUserId)) {
      return this.resolveRolesForSlug("player");
    }
    const adminGate = await this.requireAdmin(req);
    if (adminGate.ok) {
      return this.resolveRolesForSlug("admin");
    }
    return this.resolvePersonRoles(person);
  }
}

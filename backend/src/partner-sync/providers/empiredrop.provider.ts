/**
 * EmpireDrop Partner Public API v2.0.2 adapter (https://api.empiredrop.com).
 */
import type {
  PartnerCredentials,
  PartnerFetchResult,
  PartnerProviderAdapter,
  PartnerProviderMeta,
  PartnerRaceSummary,
  PartnerSyncedPlayer,
  PartnerSyncedSpot,
} from "../partner-sync.types";

const EMPIREDROP_API_BASE = "https://api.empiredrop.com";
const EMPIREDROP_CDN_BASE = "https://cdn.empiredrop.com";
const REQUEST_TIMEOUT_MS = 12_000;

interface EmpireDropRaceRaw {
  name?: unknown;
  slug?: unknown;
  number?: unknown;
  start_date?: unknown;
  end_date?: unknown;
  total_prizes?: unknown;
  engine?: unknown;
  type?: unknown;
  currency?: unknown;
  ticket_value?: unknown;
  cache_duration?: unknown;
  ranks_limit?: unknown;
  is_active?: unknown;
}

interface EmpireDropRankingEntryRaw {
  rank?: unknown;
  total?: unknown;
  total_value?: unknown;
  unit?: unknown;
  user?: {
    hash_id?: unknown;
    name?: unknown;
    avatar?: unknown;
    level?: unknown;
  } | null;
}

interface EmpireDropPrizeRaw {
  rank?: unknown;
  amount?: unknown;
}

interface EmpireDropWinnerRaw {
  rank?: unknown;
  amount?: unknown;
  ticket_number?: unknown;
  total_amount?: unknown;
  user?: {
    name?: unknown;
    avatar?: unknown;
    level?: unknown;
    is_vip?: unknown;
    role?: unknown;
  } | null;
}

interface EmpireDropRaceDetailRaw {
  race?: EmpireDropRaceRaw;
  is_locked?: unknown;
  ranking?: EmpireDropRankingEntryRaw[];
  prizes?: EmpireDropPrizeRaw[];
  winners?: EmpireDropWinnerRaw[];
}

class EmpireDropHttpError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "EmpireDropHttpError";
  }
}

function parseIsoMs(raw: unknown): number | null {
  const s = typeof raw === "string" ? raw.trim() : "";
  if (!s) return null;
  const ms = Date.parse(s);
  return Number.isFinite(ms) ? ms : null;
}

function normalizeAvatarUrl(raw: unknown): string {
  const s = typeof raw === "string" ? raw.trim() : "";
  if (!s) return "";
  if (s.startsWith("/")) return `${EMPIREDROP_CDN_BASE}${s}`;
  if (/^https?:\/\//i.test(s)) return s;
  return "";
}

async function empireDropGet<T>(path: string, creds: PartnerCredentials): Promise<T> {
  const url = `${EMPIREDROP_API_BASE}${path}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  let res: Response;
  try {
    res = await fetch(url, {
      method: "GET",
      headers: {
        "X-Public-Key": creds.publicKey,
        "X-Private-Key": creds.privateKey,
        Accept: "application/json",
      },
      signal: controller.signal,
    });
  } catch (err) {
    const msg = (err as Error)?.message || String(err);
    throw new Error(`EmpireDrop request failed: ${msg}`);
  } finally {
    clearTimeout(timer);
  }

  const ct = (res.headers.get("content-type") || "").toLowerCase();
  const text = await res.text();

  if (!res.ok) {
    let detail = "";
    if (ct.includes("application/json")) {
      try {
        const parsed = JSON.parse(text) as { message?: unknown; error?: unknown };
        detail = String(parsed.message || parsed.error || "").trim();
      } catch {
        detail = "";
      }
    }
    if (res.status === 401) {
      throw new EmpireDropHttpError(
        401,
        detail || "EmpireDrop rejected credentials (401 Unauthorized — check Public & Secret keys).",
      );
    }
    if (res.status === 403) {
      const isHtml = ct.includes("text/html") || text.trimStart().startsWith("<");
      throw new EmpireDropHttpError(
        403,
        isHtml
          ? "EmpireDrop blocked the request (403 Forbidden — server IP or region may need whitelisting)."
          : detail || "EmpireDrop rejected credentials or IP (403 Forbidden).",
      );
    }
    if (res.status === 404) {
      throw new EmpireDropHttpError(
        404,
        detail || "EmpireDrop race slug was not found for these partner keys (404).",
      );
    }
    if (res.status === 429) {
      throw new EmpireDropHttpError(
        429,
        detail || "EmpireDrop rate limit exceeded (429 Too Many Requests). Try again in a minute.",
      );
    }
    throw new EmpireDropHttpError(
      res.status,
      detail || `EmpireDrop API returned HTTP ${res.status}.`,
    );
  }

  try {
    return JSON.parse(text) as T;
  } catch {
    throw new Error("EmpireDrop API returned invalid JSON.");
  }
}

function mapRaceSummary(raw: EmpireDropRaceRaw): PartnerRaceSummary {
  return {
    slug: String(raw.slug || "").trim(),
    name: String(raw.name || raw.slug || "EmpireDrop Race").trim(),
    type: String(raw.type || "WAGER").trim().toUpperCase(),
    engine: String(raw.engine || "RANKING").trim().toUpperCase(),
    currency: String(raw.currency || "USD").trim().toUpperCase(),
    startsAt: parseIsoMs(raw.start_date),
    endsAt: parseIsoMs(raw.end_date),
    totalPrizesCents: Math.max(0, Math.floor(Number(raw.total_prizes) || 0)),
    isActive: raw.is_active !== false,
  };
}

async function listRunningRaces(creds: PartnerCredentials): Promise<PartnerRaceSummary[]> {
  const payload = await empireDropGet<{ races?: EmpireDropRaceRaw[] }>(
    "/api/v1/affiliate-partner/races",
    creds,
  );
  const rawList = Array.isArray(payload?.races) ? payload.races : [];
  return rawList.map(mapRaceSummary).filter((r) => Boolean(r.slug));
}

async function fetchRaceDetail(
  creds: PartnerCredentials,
  raceSlug: string,
): Promise<Extract<PartnerFetchResult, { kind: "race_data" }>> {
  const cleanSlug = raceSlug.trim();
  const payload = await empireDropGet<EmpireDropRaceDetailRaw>(
    `/api/v1/affiliate-partner/races/${encodeURIComponent(cleanSlug)}`,
    creds,
  );
  const race = payload?.race || {};
  const ticketValue = Number(race.ticket_value) > 1 ? Number(race.ticket_value) : 100;
  const cacheDurationSec = Math.max(
    60,
    Math.min(3600, Math.floor(Number(race.cache_duration) || 300)),
  );

  const spots: PartnerSyncedSpot[] = (Array.isArray(payload?.prizes) ? payload.prizes : [])
    .map((p) => ({
      rank: Math.floor(Number(p.rank) || 0),
      prizeCents: Math.max(0, Math.floor(Number(p.amount) || 0)),
    }))
    .filter((s) => s.rank >= 1 && s.rank <= 200)
    .sort((a, b) => a.rank - b.rank);

  const ranking = Array.isArray(payload?.ranking) ? payload.ranking : [];
  const winners = Array.isArray(payload?.winners) ? payload.winners : [];
  const hasLiveRanking = ranking.length > 0;

  let players: PartnerSyncedPlayer[] = [];
  if (hasLiveRanking) {
    players = ranking.map((entry, idx) => {
      const unit = String(entry.unit || "").trim().toUpperCase();
      const rawTotal = Number(entry.total) || 0;
      const wageredCents =
        unit === "TICKETS"
          ? Math.max(0, Math.round(rawTotal * ticketValue))
          : Math.max(0, Math.floor(rawTotal));
      const username = String(entry.user?.name || "Anonymous").trim() || "Anonymous";
      const externalId = String(entry.user?.hash_id || `rank-${idx + 1}`).trim();
      return {
        rank: Math.max(1, Math.floor(Number(entry.rank) || idx + 1)),
        username,
        externalId,
        wageredCents,
        prizeCents: 0,
        avatarUrl: normalizeAvatarUrl(entry.user?.avatar),
      };
    });
  } else if (winners.length > 0) {
    players = winners.map((w, idx) => {
      const username = String(w.user?.name || "Anonymous").trim() || "Anonymous";
      return {
        rank: Math.max(1, Math.floor(Number(w.rank) || idx + 1)),
        username,
        externalId: `winner-${idx + 1}-${username.toLowerCase()}`,
        wageredCents: Math.max(0, Math.floor(Number(w.total_amount) || 0)),
        prizeCents: Math.max(0, Math.floor(Number(w.amount) || 0)),
        avatarUrl: normalizeAvatarUrl(w.user?.avatar),
      };
    });
  }

  return {
    kind: "race_data",
    raceSlug: String(race.slug || cleanSlug).trim(),
    raceName: String(race.name || cleanSlug).trim(),
    startsAt: parseIsoMs(race.start_date),
    endsAt: parseIsoMs(race.end_date),
    prizePoolCents: Math.max(0, Math.floor(Number(race.total_prizes) || 0)),
    cacheDurationSec,
    isActive: race.is_active !== false,
    hasLiveRanking,
    players,
    spots,
  };
}

const EMPIREDROP_META: PartnerProviderMeta = {
  id: "empiredrop",
  name: "EmpireDrop",
  website: "https://empiredrop.com",
  defaultPartnerKey: "empiredrop",
  defaultSignupUrl: "https://empiredrop.com/c/KDEENOFF",
  requiresPublicKey: true,
  requiresPrivateKey: true,
  publicKeyLabel: "Public Key (X-Public-Key)",
  publicKeyPlaceholder: "pk_prod_...",
  privateKeyLabel: "Secret Key (X-Private-Key)",
  privateKeyPlaceholder: "sk_prod_...",
  supportsRaceList: true,
  raceSlugLabel: "EmpireDrop Race Slug (optional)",
  raceSlugHint:
    "Leave blank to auto-track your active EmpireDrop race, or select/enter a specific race slug.",
};

export const empireDropProvider: PartnerProviderAdapter = {
  meta: EMPIREDROP_META,
  listRunningRaces,
  async fetchForBoard(creds, opts): Promise<PartnerFetchResult> {
    const configured = opts.configuredRaceSlug.trim();
    if (configured) {
      return fetchRaceDetail(creds, configured);
    }

    const races = await listRunningRaces(creds);
    if (races.length > 0) {
      const resolved = opts.resolvedRaceSlug.trim();
      const chosen =
        (resolved ? races.find((r) => r.slug === resolved) : undefined) ||
        races.find((r) => r.type === "WAGER" && r.engine === "RANKING") ||
        races.find((r) => r.type === "WAGER") ||
        races[0];
      return fetchRaceDetail(creds, chosen.slug);
    }

    const prevResolved = opts.resolvedRaceSlug.trim();
    if (prevResolved) {
      try {
        return await fetchRaceDetail(creds, prevResolved);
      } catch (err) {
        if (!(err instanceof EmpireDropHttpError && err.status === 404)) {
          throw err;
        }
      }
    }

    return {
      kind: "no_active_race",
      message:
        "Connected to EmpireDrop ✓ — keys are valid (0 active races running on EmpireDrop right now).",
    };
  },
};

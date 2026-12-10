/**
 * Partner API leaderboard sync orchestrator (manual sync + 5m Cron).
 */
import { Injectable, Logger } from "@nestjs/common";
import { type Actor, AuditService } from "../audit/audit.module";
import { DatabaseService, type BoundStatement, type Row } from "../database/database.service";
import type {
  PartnerProviderAdapter,
  PartnerProviderMeta,
  PartnerRaceSummary,
  PartnerSyncResult,
} from "./partner-sync.types";
import { empireDropProvider } from "./providers/empiredrop.provider";

const PROVIDERS: readonly PartnerProviderAdapter[] = [empireDropProvider];

@Injectable()
export class PartnerSyncService {
  private readonly logger = new Logger("PartnerSync");
  private readonly providersById = new Map<string, PartnerProviderAdapter>(
    PROVIDERS.map((p) => [p.meta.id.toLowerCase(), p]),
  );

  constructor(
    private readonly db: DatabaseService,
    private readonly audit: AuditService,
  ) {}

  listProviders(): PartnerProviderMeta[] {
    return PROVIDERS.map((p) => p.meta);
  }

  getProvider(id: unknown): PartnerProviderAdapter | null {
    const key = String(id ?? "").trim().toLowerCase();
    return key ? (this.providersById.get(key) ?? null) : null;
  }

  async testConnection(
    providerId: string,
    publicKeyRaw: string,
    privateKeyRaw: string,
  ): Promise<{
    ok: true;
    provider: string;
    races: PartnerRaceSummary[];
    message: string;
  }> {
    const provider = this.getProvider(providerId);
    if (!provider) {
      throw new Error(`Unsupported partner API provider: "${providerId}"`);
    }
    const publicKey = publicKeyRaw.trim();
    const privateKey = privateKeyRaw.trim();
    if (provider.meta.requiresPublicKey && !publicKey) {
      throw new Error(`${provider.meta.publicKeyLabel} is required.`);
    }
    if (provider.meta.requiresPrivateKey && !privateKey) {
      throw new Error(`${provider.meta.privateKeyLabel} is required.`);
    }

    const races = await provider.listRunningRaces({ publicKey, privateKey });
    const message =
      races.length > 0
        ? `Connected to ${provider.meta.name} ✓ — found ${races.length} active race${races.length === 1 ? "" : "s"}.`
        : `Connected to ${provider.meta.name} ✓ — credentials are valid (0 active races running on ${provider.meta.name} right now).`;

    return {
      ok: true,
      provider: provider.meta.id,
      races,
      message,
    };
  }

  async syncBoardById(
    boardId: number,
    opts?: { force?: boolean; actor?: Actor | null },
  ): Promise<PartnerSyncResult> {
    const board = await this.db.first<Row>(`SELECT * FROM leaderboards WHERE id = ?`, boardId);
    if (!board) {
      throw new Error("Leaderboard not found");
    }

    const slug = String(board.slug || "");
    const providerId = String(board.api_provider || "").trim().toLowerCase();
    const provider = this.getProvider(providerId);
    if (!provider) {
      throw new Error(
        providerId
          ? `Unsupported partner API provider: "${providerId}"`
          : "No partner API provider configured for this leaderboard.",
      );
    }

    const publicKey = String(board.api_public_key || "").trim();
    const privateKey = String(board.api_private_key || "").trim();
    if (provider.meta.requiresPublicKey && !publicKey) {
      throw new Error(`${provider.meta.publicKeyLabel} is not configured.`);
    }
    if (provider.meta.requiresPrivateKey && !privateKey) {
      throw new Error(`${provider.meta.privateKeyLabel} is not configured.`);
    }

    const now = Date.now();
    const cacheUntil = Number(board.api_cache_until) || 0;
    if (!opts?.force && cacheUntil > now) {
      return {
        ok: true,
        synced: false,
        skipped: true,
        playersCount: 0,
        spotsUpdated: 0,
        raceSlug: String(board.api_resolved_race_slug || board.api_race_slug || ""),
        raceName: String(board.title || ""),
        message: "Skipped (cached)",
      };
    }

    try {
      const fetchResult = await provider.fetchForBoard(
        { publicKey, privateKey },
        {
          configuredRaceSlug: String(board.api_race_slug || ""),
          resolvedRaceSlug: String(board.api_resolved_race_slug || ""),
        },
      );

      if (fetchResult.kind === "no_active_race") {
        await this.db.run(
          `UPDATE leaderboards
           SET api_last_sync_at = ?, api_last_sync_error = NULL, api_cache_until = ?
           WHERE id = ?`,
          now,
          now + 60_000,
          boardId,
        );
        if (opts?.actor) {
          await this.audit.audit(opts.actor, "lb.api_sync", slug, {
            provider: provider.meta.id,
            synced: false,
            reason: "no_active_race",
          });
        }
        return {
          ok: true,
          synced: false,
          playersCount: 0,
          spotsUpdated: 0,
          raceSlug: "",
          raceName: "",
          message: fetchResult.message,
        };
      }

      const syncDates = Number(board.api_sync_dates) !== 0;
      const syncPrizes = Number(board.api_sync_prizes) !== 0;
      const nextStartsAt =
        syncDates && fetchResult.startsAt && Number.isFinite(fetchResult.startsAt)
          ? fetchResult.startsAt
          : Number(board.starts_at);
      const nextEndsAt =
        syncDates &&
        fetchResult.endsAt &&
        Number.isFinite(fetchResult.endsAt) &&
        fetchResult.endsAt > nextStartsAt
          ? fetchResult.endsAt
          : Number(board.ends_at);
      const nextPoolCents =
        syncPrizes && fetchResult.prizePoolCents > 0
          ? fetchResult.prizePoolCents
          : Number(board.prize_pool_cents) || 0;
      const nextCacheUntil =
        now + Math.max(60, Math.min(3600, fetchResult.cacheDurationSec || 300)) * 1000;

      const stmts: BoundStatement[] = [
        this.db.stmt(
          `UPDATE leaderboards
           SET api_resolved_race_slug = ?,
               api_last_sync_at = ?,
               api_last_sync_error = NULL,
               api_cache_until = ?,
               starts_at = ?,
               ends_at = ?,
               prize_pool_cents = ?,
               updated_at = ?
           WHERE id = ?`,
          fetchResult.raceSlug,
          now,
          nextCacheUntil,
          nextStartsAt,
          nextEndsAt,
          nextPoolCents,
          now,
          boardId,
        ),
      ];

      let spotsUpdated = 0;
      if (syncPrizes && fetchResult.spots.length > 0) {
        const existingSpots = await this.db.all<{ rank: number; hidden: number }>(
          `SELECT rank, hidden FROM lb_spot_prizes WHERE board_id = ?`,
          boardId,
        );
        const hiddenByRank = new Map<number, number>();
        for (const s of existingSpots) {
          hiddenByRank.set(Number(s.rank), Number(s.hidden) ? 1 : 0);
        }
        stmts.push(this.db.stmt(`DELETE FROM lb_spot_prizes WHERE board_id = ?`, boardId));
        for (const sp of fetchResult.spots) {
          stmts.push(
            this.db.stmt(
              `INSERT INTO lb_spot_prizes (board_id, rank, prize_cents, hidden)
               VALUES (?, ?, ?, ?)`,
              boardId,
              sp.rank,
              sp.prizeCents,
              hiddenByRank.get(sp.rank) ?? 0,
            ),
          );
          spotsUpdated += 1;
        }
      }

      const preserveClosedPlayers =
        !fetchResult.isActive &&
        !fetchResult.hasLiveRanking &&
        fetchResult.players.length === 0;

      let playersCount = 0;
      if (!preserveClosedPlayers) {
        const sortedPlayers = fetchResult.players
          .slice()
          .sort((a, b) => a.rank - b.rank || b.wageredCents - a.wageredCents);
        stmts.push(this.db.stmt(`DELETE FROM lb_players WHERE board_id = ?`, boardId));
        for (let i = 0; i < sortedPlayers.length; i++) {
          const p = sortedPlayers[i];
          const ord = i + 1;
          stmts.push(
            this.db.stmt(
              `INSERT INTO lb_players (
                board_id, rank, sort_order, username, wagered_cents, prize_cents,
                avatar_url, avatar_sid, wag_growth_enabled, wag_growth_last_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`,
              boardId,
              p.rank,
              ord,
              p.username,
              p.wageredCents,
              p.prizeCents,
              p.avatarUrl || null,
              p.externalId || p.username.toLowerCase(),
              now,
            ),
          );
          playersCount += 1;
        }
      }

      await this.db.batch(stmts);

      const message = preserveClosedPlayers
        ? `Race "${fetchResult.raceName}" is closed on ${provider.meta.name}; kept existing standings.`
        : `Synced ${playersCount} player${playersCount === 1 ? "" : "s"} from ${provider.meta.name} (${fetchResult.raceSlug}).`;

      await this.audit.audit(opts?.actor ?? null, "lb.api_sync", slug, {
        provider: provider.meta.id,
        raceSlug: fetchResult.raceSlug,
        playersCount,
        spotsUpdated,
        preserveClosedPlayers,
        source: opts?.actor ? "admin" : "cron",
      });

      return {
        ok: true,
        synced: true,
        playersCount,
        spotsUpdated,
        raceSlug: fetchResult.raceSlug,
        raceName: fetchResult.raceName,
        message,
      };
    } catch (err) {
      const msg = ((err as Error)?.message || String(err)).slice(0, 400);
      await this.db.run(
        `UPDATE leaderboards SET api_last_sync_error = ? WHERE id = ?`,
        msg,
        boardId,
      );
      throw err;
    }
  }

  async runScheduledPartnerSync(): Promise<{
    boards: number;
    synced: number;
    errors: number;
  }> {
    const now = Date.now();
    const boards = await this.db.all<{ id: number; slug: string }>(
      `SELECT id, slug
       FROM leaderboards
       WHERE api_sync_enabled = 1
         AND api_provider != ''
         AND archived = 0
         AND (api_cache_until IS NULL OR api_cache_until <= ?)
         AND (ends_at + 7200000 >= ? OR api_last_sync_at IS NULL OR api_last_sync_at < ends_at)`,
      now,
      now,
    );

    let synced = 0;
    let errors = 0;
    for (const b of boards) {
      try {
        const res = await this.syncBoardById(Number(b.id), { force: false, actor: null });
        if (res.synced) synced += 1;
      } catch (err) {
        errors += 1;
        this.logger.error(`partner sync (${b.slug}): ${(err as Error)?.message || err}`);
      }
    }

    return { boards: boards.length, synced, errors };
  }
}

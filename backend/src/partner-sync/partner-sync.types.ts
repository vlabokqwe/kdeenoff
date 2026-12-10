/**
 * Shared types, provider adapter interface, and secret masking helpers for Partner API sync.
 */

export interface PartnerProviderMeta {
  id: string;
  name: string;
  website: string;
  defaultPartnerKey: string;
  defaultSignupUrl: string;
  requiresPublicKey: boolean;
  requiresPrivateKey: boolean;
  publicKeyLabel: string;
  publicKeyPlaceholder: string;
  privateKeyLabel: string;
  privateKeyPlaceholder: string;
  supportsRaceList: boolean;
  raceSlugLabel: string;
  raceSlugHint: string;
}

export interface PartnerCredentials {
  publicKey: string;
  privateKey: string;
}

export interface PartnerRaceSummary {
  slug: string;
  name: string;
  type: string;
  engine: string;
  currency: string;
  startsAt: number | null;
  endsAt: number | null;
  totalPrizesCents: number;
  isActive: boolean;
}

export interface PartnerSyncedPlayer {
  rank: number;
  username: string;
  externalId: string;
  wageredCents: number;
  prizeCents: number;
  avatarUrl: string;
}

export interface PartnerSyncedSpot {
  rank: number;
  prizeCents: number;
}

export type PartnerFetchResult =
  | {
      kind: "no_active_race";
      message: string;
    }
  | {
      kind: "race_data";
      raceSlug: string;
      raceName: string;
      startsAt: number | null;
      endsAt: number | null;
      prizePoolCents: number;
      cacheDurationSec: number;
      isActive: boolean;
      hasLiveRanking: boolean;
      players: PartnerSyncedPlayer[];
      spots: PartnerSyncedSpot[];
    };

export interface PartnerSyncResult {
  ok: boolean;
  synced: boolean;
  skipped?: boolean;
  playersCount: number;
  spotsUpdated: number;
  raceSlug: string;
  raceName: string;
  message: string;
}

export interface PartnerProviderAdapter {
  readonly meta: PartnerProviderMeta;
  listRunningRaces(creds: PartnerCredentials): Promise<PartnerRaceSummary[]>;
  fetchForBoard(
    creds: PartnerCredentials,
    opts: { configuredRaceSlug: string; resolvedRaceSlug: string },
  ): Promise<PartnerFetchResult>;
}

/**
 * Masks an API secret key so full credentials never leave the backend after saving.
 */
export function maskSecretKey(raw: unknown): string {
  const s = String(raw ?? "").trim();
  if (!s) return "";
  if (s.length <= 12) return "••••••••";
  const prefix = s.startsWith("sk_prod_") ? "sk_prod_" : s.slice(0, 6);
  const suffix = s.slice(-4);
  return `${prefix}••••••••${suffix}`;
}

/**
 * Strips raw `api_private_key` from admin board payloads and attaches masked metadata.
 */
export function sanitizeAdminBoard<T extends Record<string, unknown>>(
  board: T,
): Omit<T, "api_private_key"> & {
  api_has_private_key: number;
  api_private_key_masked: string;
} {
  const copy = { ...board } as Record<string, unknown>;
  const rawPriv = String(copy.api_private_key ?? "").trim();
  delete copy.api_private_key;
  copy.api_has_private_key = rawPriv ? 1 : 0;
  copy.api_private_key_masked = maskSecretKey(rawPriv);
  return copy as Omit<T, "api_private_key"> & {
    api_has_private_key: number;
    api_private_key_masked: string;
  };
}

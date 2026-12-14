/** JSON shapes of the public API (see backend routes). */

export type AdminPermission =
  | "overview"
  | "leaderboards"
  | "raffles"
  | "news"
  | "chat_moderate"
  | "chat_studio"
  | "users"
  | "settings"
  | "audit";

export const ALL_ADMIN_PERMISSIONS: readonly AdminPermission[] = [
  "overview",
  "leaderboards",
  "raffles",
  "news",
  "chat_moderate",
  "chat_studio",
  "users",
  "settings",
  "audit",
];

export type UserRole = "player" | "streamer" | "admin" | (string & {});

export interface RaffleBanInfo {
  permanent: boolean;
  bannedUntil: number | null;
}

export interface Account {
  linked: boolean;
  name: string;
  avatarUrl: string;
  email: string;
  emailVerified: boolean;
  partnerUsername?: string;
  raffleBan?: RaffleBanInfo | null;
  role?: UserRole;
  roleName?: string;
  roleBadge?: string;
  roleColor?: string;
  isAdmin?: boolean;
  isStreamer?: boolean;
  canOpenAdmin?: boolean;
  permissions?: AdminPermission[];
}

export function hasAdminPermission(
  account: Account | null | undefined,
  perm: AdminPermission,
): boolean {
  if (!account) return false;
  if (account.isAdmin) return true;
  if (perm === "raffles" && account.isStreamer) return true;
  return Array.isArray(account.permissions) && account.permissions.includes(perm);
}

export function canAccessAdminPanel(account: Account | null | undefined): boolean {
  if (!account) return false;
  if (account.isAdmin || account.canOpenAdmin) return true;
  return Array.isArray(account.permissions) && account.permissions.length > 0;
}

export type BoardTheme = "zeus" | "empiredrop";

export interface Board {
  slug: string;
  title?: string;
  subtitle?: string;
  partner?: string;
  partner_signup_url?: string;
  avatar_style?: string;
  board_theme?: BoardTheme | string;
  prize_pool_cents?: number;
  starts_at?: number;
  ends_at?: number;
  updated_at?: number;
  archived?: number;
  badge?: string;
  promo_code?: string;
  show_in_drawer?: number;
  show_on_home?: number;
}

export interface SiteSettings {
  promo_code: string;
  partner_name: string;
  partner_signup_url: string;
  headline_prize: string;
  kick_channel: string;
  kick_url: string;
  telegram_url: string;
  home_card_500_hidden: string;
  home_card_empiredrop_hidden: string;
  empiredrop_signup_url: string;
  empiredrop_promo_code: string;
}

export interface BoardPlayer {
  rank?: number;
  username?: string;
  display_name?: string;
  avatar_url?: string;
  wagered_cents?: number;
  prize_cents?: number;
  empty_spot?: boolean | number;
  is_you?: boolean;
}

export interface BoardSpot {
  rank?: number;
  prize_cents?: number;
  hidden?: boolean | number;
}

export interface BoardDetail {
  board?: Board;
  players?: BoardPlayer[];
  spots?: BoardSpot[];
}

export type RaffleEndMode = "timer" | "manual";
export type RaffleSpinMode = "winner" | "elimination";
export type RaffleSpinSpeed = "normal" | "fast" | "instant";
export type RaffleSpinKind = "winner" | "elimination" | null;

export interface RaffleWinner {
  id: number;
  order: number;
  name: string;
  avatar_url?: string;
  ticket_no?: number;
  won_at: number;
  kick_user_id?: string;
  kick_name?: string;
  partner_username?: string | null;
  is_banned?: boolean;
  banned_until?: number | null;
}

export interface Raffle {
  id?: number;
  title?: string;
  prize?: string;
  note?: string | null;
  winner?: string | null;
  winners?: RaffleWinner[];
  starts_at?: number;
  ends_at?: number;
  end_mode?: RaffleEndMode;
  ended_at?: number | null;
  spin_mode?: RaffleSpinMode;
  spin_speed?: RaffleSpinSpeed;
  spin_duration_ms?: number;
  exclude_prev_winner?: boolean | number;
  entries_locked?: boolean | number;
  last_eliminated?: string | null;
  last_spin_at?: number | null;
  last_spin_kind?: RaffleSpinKind;
  hidden?: boolean | number;
  is_demo?: boolean | number;
  updated_at?: number;
  entries?: number;
  entry_count?: number;
  active_entries?: number;
  active_entry_count?: number;
  eliminated_entries?: number;
  eliminated_entry_count?: number;
  is_open?: boolean;
}

export interface RaffleParticipant {
  id: number;
  name: string;
  avatar_url?: string;
  joined_at: number;
  ticket_no: number;
  is_winner: boolean;
  is_eliminated?: boolean;
  eliminated_at?: number | null;
  eliminated_order?: number | null;
  kick_user_id?: string;
  kick_name?: string;
  partner_username?: string | null;
  is_banned?: boolean;
  banned_until?: number | null;
}

export interface RaffleDetailResponse {
  raffle: Raffle;
  winners?: RaffleWinner[];
  participants: RaffleParticipant[];
  viewer: {
    linked: boolean;
    joined: boolean;
    banned?: boolean;
    banned_until?: number | null;
  };
}

export interface RaffleList {
  raffles?: Raffle[];
}

export interface RafflesMine {
  linked?: boolean;
  joined?: number[];
}

export interface RaffleJoin {
  ok?: boolean;
  joined?: boolean;
  already?: boolean;
}

export interface KickMessage {
  id?: string | number | null;
  content?: string;
  sender?: { username?: string; identity?: { color?: string } };
}

export type NewsCardTheme = "indigo" | "coral" | "sky" | "moss" | "amber" | "dark";

export interface NewsPageSettings {
  title: string;
  accent: string;
  subtitle: string;
  columns: 1 | 2 | 3;
}

export interface NewsItem {
  id: number;
  title: string;
  badge: string;
  card_theme: NewsCardTheme;
  media_poster: string;
  media_video: string;
  footnote: string;
  cta_label: string;
  cta_url: string;
  pinned: number;
  hidden: number;
  sort_order: number;
  published_at: number;
  created_at: number;
  updated_at: number;
}

export type FollowersChatSource = "site" | "discord";

export type FollowersChatEligibilityReason =
  | "eligible"
  | "admin"
  | "manual_allow"
  | "not_signed_in"
  | "no_partner_username"
  | "insufficient_wager"
  | "chat_locked"
  | "muted";

export interface FollowersChatMessage {
  id: number;
  source: FollowersChatSource;
  author_name: string;
  author_avatar: string;
  author_color: string;
  author_badge: string;
  discord_tag: string;
  content: string;
  pinned: number;
  created_at: number;
}

export interface FollowersChatEligibility {
  canWrite: boolean;
  reason: FollowersChatEligibilityReason;
  minWageredCents: number;
  userWageredCents: number;
  partnerUsername: string;
  promoCode: string;
}

export interface FollowersChatSettings {
  discordLabel: string;
  discordUrl: string;
  locked: boolean;
  minWageredCents: number;
}

export interface FollowersChatResponse {
  messages: FollowersChatMessage[];
  pinnedMessage: FollowersChatMessage | null;
  eligibility: FollowersChatEligibility;
  settings: FollowersChatSettings;
}

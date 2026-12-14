export type ChatMediaKind = "" | "image" | "gif" | "sticker";

export type GifCategory = "Wins" | "Hype" | "Reactions" | "Raffles";

export interface BuiltinGifItem {
  id: string;
  title: string;
  category: GifCategory;
  tags: string;
  url: string;
  previewUrl: string;
  source: "builtin";
}

export interface BuiltinStickerItem {
  id: string;
  title: string;
  url: string;
}

export interface BuiltinReactionItem {
  key: string;
  label: string;
  url: string;
}

export const BUILTIN_GIFS: readonly BuiltinGifItem[] = [
  {
    id: "builtin-jackpot-burst",
    title: "Jackpot Burst",
    category: "Wins",
    tags: "jackpot win bonus burst celebration max win",
    url: "/img/chat/gifs/jackpot-burst.gif",
    previewUrl: "/img/chat/gifs/jackpot-burst.gif",
    source: "builtin",
  },
  {
    id: "builtin-raffle-spin",
    title: "Raffle Spin",
    category: "Raffles",
    tags: "raffle spin drum giveaway ticket luck",
    url: "/img/chat/gifs/raffle-spin.gif",
    previewUrl: "/img/chat/gifs/raffle-spin.gif",
    source: "builtin",
  },
  {
    id: "builtin-prize-drop",
    title: "Prize Drop",
    category: "Wins",
    tags: "prize drop cash bag coins reward",
    url: "/img/chat/gifs/prize-drop.gif",
    previewUrl: "/img/chat/gifs/prize-drop.gif",
    source: "builtin",
  },
  {
    id: "builtin-live-race",
    title: "Live Race",
    category: "Hype",
    tags: "race leaderboard live grind wager",
    url: "/img/chat/gifs/live-race.gif",
    previewUrl: "/img/chat/gifs/live-race.gif",
    source: "builtin",
  },
  {
    id: "builtin-leprechaun-laugh",
    title: "Leprechaun Laugh",
    category: "Reactions",
    tags: "laugh lol haha funny troll",
    url: "/img/chat/gifs/leprechaun-laugh.gif",
    previewUrl: "/img/chat/gifs/leprechaun-laugh.gif",
    source: "builtin",
  },
  {
    id: "builtin-leprechaun-coin",
    title: "Gold Coin Flip",
    category: "Wins",
    tags: "coin gold rich luck money",
    url: "/img/chat/gifs/leprechaun-coin.gif",
    previewUrl: "/img/chat/gifs/leprechaun-coin.gif",
    source: "builtin",
  },
  {
    id: "builtin-leprechaun-rage",
    title: "Tilt Rage",
    category: "Reactions",
    tags: "rage angry rip tilt ripper",
    url: "/img/chat/gifs/leprechaun-rage.gif",
    previewUrl: "/img/chat/gifs/leprechaun-rage.gif",
    source: "builtin",
  },
  {
    id: "builtin-leprechaun-tip",
    title: "Hat Tip GG",
    category: "Reactions",
    tags: "gg hat tip respect salute",
    url: "/img/chat/gifs/leprechaun-tip.gif",
    previewUrl: "/img/chat/gifs/leprechaun-tip.gif",
    source: "builtin",
  },
  {
    id: "builtin-zeus-raccoon",
    title: "Zeus Multiplier",
    category: "Hype",
    tags: "zeus lightning multi hype olympus",
    url: "/img/chat/gifs/zeus-raccoon.gif",
    previewUrl: "/img/chat/gifs/zeus-raccoon.gif",
    source: "builtin",
  },
  {
    id: "builtin-highroller-raccoon",
    title: "Highroller Vibes",
    category: "Hype",
    tags: "highroller vip flex cool raccoon",
    url: "/img/chat/gifs/highroller-raccoon.gif",
    previewUrl: "/img/chat/gifs/highroller-raccoon.gif",
    source: "builtin",
  },
  {
    id: "builtin-vamp-raccoon",
    title: "Night Grind",
    category: "Reactions",
    tags: "vamp night late stream lurk",
    url: "/img/chat/gifs/vamp-raccoon.gif",
    previewUrl: "/img/chat/gifs/vamp-raccoon.gif",
    source: "builtin",
  },
  {
    id: "builtin-arcade-mascot",
    title: "Arcade Mascot",
    category: "Raffles",
    tags: "mascot ape monkey kdeenoff stream",
    url: "/img/chat/gifs/arcade-mascot.gif",
    previewUrl: "/img/chat/gifs/arcade-mascot.gif",
    source: "builtin",
  },
];

export const BUILTIN_STICKERS: readonly BuiltinStickerItem[] = [
  { id: "kdeenoff-boss", title: "KDeenOff Boss", url: "/img/deco/mascot-monkey.webp" },
  { id: "locked-in", title: "Locked In", url: "/img/deco/mascot-close.webp" },
  { id: "arcade-hype", title: "Jackpot Ape", url: "/img/cabinet/mascot.webp" },
  { id: "lucky-leprechaun", title: "Lucky Gold", url: "/img/hero/offline-leprechaun.webp" },
  { id: "zeus-bolt", title: "Zeus Multi", url: "/img/partners/zeus-raccoon.webp" },
  { id: "highroller", title: "Highroller", url: "/img/partners/stake-raccoon.webp" },
  { id: "night-vamp", title: "Night Grind", url: "/img/partners/vamp-raccoon.webp" },
  { id: "max-treasure", title: "Max Win Chest", url: "/img/hero/treasure.webp" },
  { id: "prize-bag", title: "Bag Secured", url: "/img/lb/prize-pile.webp" },
  { id: "coin-stack", title: "Stacking Up", url: "/img/deco/coin-stack.webp" },
  { id: "royal-crown", title: "Crown King", url: "/img/cabinet/crown.webp" },
  { id: "diamond-gem", title: "Diamond", url: "/img/cabinet/gem.webp" },
  { id: "lucky-dice", title: "Roll Dice", url: "/img/deco/dice.webp" },
  { id: "all-in-chip", title: "All In", url: "/img/deco/chip.webp" },
  { id: "raffle-drum", title: "Spin Drum", url: "/img/raffle/drum.webp" },
  { id: "champ-cup", title: "#1 Trophy", url: "/img/lb/cup-1.webp" },
];

export const BUILTIN_REACTIONS: readonly BuiltinReactionItem[] = [
  { key: "crown", label: "Crown", url: "/img/icons/crown.webp" },
  { key: "trophy", label: "GG", url: "/img/icons/trophy.webp" },
  { key: "gem", label: "Gem", url: "/img/cabinet/gem.webp" },
  { key: "coins", label: "Cash", url: "/img/cabinet/coins.webp" },
  { key: "spins", label: "Spins", url: "/img/icons/spins.webp" },
  { key: "star", label: "Hype", url: "/img/icons/star.webp" },
  { key: "gift", label: "Bonus", url: "/img/icons/gift.webp" },
  { key: "vip", label: "VIP", url: "/img/icons/vip.webp" },
  { key: "dice", label: "Lucky", url: "/img/deco/dice.webp" },
  { key: "monkey", label: "KDeenOff", url: "/img/deco/mascot-close.webp" },
  { key: "raffle", label: "Raffle", url: "/img/icons/raffle.webp" },
  { key: "kick", label: "Stream", url: "/img/icons/kick.webp" },
];

const BUILTIN_STICKER_URL_SET = new Set(BUILTIN_STICKERS.map((s) => s.url));
const BUILTIN_REACTION_MAP = new Map(BUILTIN_REACTIONS.map((r) => [r.key, r]));

const SAFE_LOCAL_MEDIA_RE = /^\/api\/chat\/ref\/media\/[1-9]\d*$/;
const SAFE_BLOG_MEDIA_RE = /^\/api\/blog\/media\/[1-9]\d*$/;
const SAFE_STATIC_IMG_RE = /^\/img\/[A-Za-z0-9_./-]+\.(?:webp|png|jpg|jpeg|gif)$/i;
const SAFE_HTTPS_EXT_RE = /\.(?:gif|webp|png|jpg|jpeg)$/i;
const TRUSTED_MEDIA_DOMAINS = [
  "giphy.com",
  "klipy.com",
  "tenor.com",
  "imgur.com",
  "discordapp.net",
  "discordapp.com",
  "kick.com",
];

function isPrivateOrLocalHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (!host || host === "localhost" || host === "::1" || host === "0.0.0.0" || host.endsWith(".local")) {
    return true;
  }
  if (/^127\./.test(host) || /^10\./.test(host) || /^192\.168\./.test(host) || /^169\.254\./.test(host)) {
    return true;
  }
  const m172 = /^172\.(\d+)\./.exec(host);
  if (m172) {
    const second = Number(m172[1]);
    if (second >= 16 && second <= 31) return true;
  }
  if (/^(fc|fd|fe80)/i.test(host)) return true;
  return false;
}

function isTrustedMediaDomain(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return TRUSTED_MEDIA_DOMAINS.some((d) => host === d || host.endsWith(`.${d}`));
}

export function cleanChatMediaKind(raw: unknown): ChatMediaKind {
  const s = String(raw ?? "").trim().toLowerCase();
  if (s === "image" || s === "gif" || s === "sticker") return s;
  return "";
}

export function cleanChatMediaUrl(raw: unknown): string {
  const s = String(raw ?? "").trim();
  if (!s || s.length > 500) return "";
  if (s.includes("\\") || s.includes("..")) return "";
  if (s.startsWith("/") && !s.startsWith("//")) {
    if (SAFE_LOCAL_MEDIA_RE.test(s) || SAFE_BLOG_MEDIA_RE.test(s) || SAFE_STATIC_IMG_RE.test(s)) {
      return s;
    }
    return "";
  }
  if (/^https:\/\//i.test(s)) {
    let parsed: URL;
    try {
      parsed = new URL(s);
    } catch {
      return "";
    }
    if (parsed.protocol !== "https:" || parsed.username || parsed.password) return "";
    if (isPrivateOrLocalHost(parsed.hostname)) return "";
    if (SAFE_HTTPS_EXT_RE.test(parsed.pathname) || isTrustedMediaDomain(parsed.hostname)) {
      return parsed.toString();
    }
  }
  return "";
}

export function isBuiltinStickerUrl(url: string): boolean {
  return BUILTIN_STICKER_URL_SET.has(url);
}

export function getBuiltinReaction(key: string): BuiltinReactionItem | undefined {
  return BUILTIN_REACTION_MAP.get(key);
}

export function matchesChatImageMagic(mime: string, buf: Uint8Array): boolean {
  if (buf.length < 12) return false;
  if (mime === "image/webp") {
    return (
      buf[0] === 0x52 &&
      buf[1] === 0x49 &&
      buf[2] === 0x46 &&
      buf[3] === 0x46 &&
      buf[8] === 0x57 &&
      buf[9] === 0x45 &&
      buf[10] === 0x42 &&
      buf[11] === 0x50
    );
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
    return buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x38;
  }
  return false;
}

export function buildReplyPreview(
  content: string,
  mediaKind: string,
  mediaAlt = "",
): string {
  const clean = String(content || "").replace(/\s+/g, " ").trim();
  if (clean) {
    return clean.length > 90 ? `${clean.slice(0, 89)}…` : clean;
  }
  if (mediaKind === "sticker") {
    return mediaAlt ? `[Sticker: ${mediaAlt.slice(0, 40)}]` : "[Sticker]";
  }
  if (mediaKind === "gif") return "[GIF]";
  if (mediaKind === "image") return "[Image]";
  return "";
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function extractMentions(
  content: string,
  knownNames: readonly string[],
  extraMention?: string,
): string[] {
  const found = new Set<string>();
  const add = (name: string) => {
    const clean = name.trim().toLowerCase();
    if (clean.length >= 2 && clean.length <= 48) found.add(clean);
  };

  if (extraMention) add(extraMention);

  const text = String(content || "");
  if (text.includes("@")) {
    const sortedKnown = Array.from(
      new Set(knownNames.map((n) => n.trim()).filter((n) => n.length >= 2)),
    ).sort((a, b) => b.length - a.length);

    for (const name of sortedKnown) {
      if (found.size >= 10) break;
      const re = new RegExp(`(^|\\s)@${escapeRegExp(name)}(?=$|[\\s.,!?:;)'"\\]])`, "i");
      if (re.test(text)) {
        add(name);
      }
    }

    const tokenRe = /(?:^|\s)@([A-Za-z0-9_.-]{2,32})(?=$|[\s.,!?:;)'"\]]|\b)/g;
    let match: RegExpExecArray | null;
    while ((match = tokenRe.exec(text))) {
      if (found.size >= 10) break;
      add(match[1]);
    }
  }

  return Array.from(found).slice(0, 10);
}

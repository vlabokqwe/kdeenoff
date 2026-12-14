export type ChatMediaKind = "" | "image" | "gif" | "sticker";

export interface DiscordQuickReaction {
  key: string;
  label: string;
  url: string;
}

export interface NotoStickerItem {
  id: string;
  title: string;
  tags: string;
  url: string;
  previewUrl: string;
  source: "noto";
}

export const DISCORD_QUICK_REACTIONS: readonly DiscordQuickReaction[] = [
  { key: "tw:1f525", label: "Fire", url: "https://cdn.jsdelivr.net/gh/jdecked/twemoji@15.1.0/assets/svg/1f525.svg" },
  { key: "tw:1f602", label: "LOL", url: "https://cdn.jsdelivr.net/gh/jdecked/twemoji@15.1.0/assets/svg/1f602.svg" },
  { key: "tw:2764", label: "Heart", url: "https://cdn.jsdelivr.net/gh/jdecked/twemoji@15.1.0/assets/svg/2764.svg" },
  { key: "tw:1f480", label: "Skull", url: "https://cdn.jsdelivr.net/gh/jdecked/twemoji@15.1.0/assets/svg/1f480.svg" },
  { key: "tw:1f62d", label: "Cry", url: "https://cdn.jsdelivr.net/gh/jdecked/twemoji@15.1.0/assets/svg/1f62d.svg" },
  { key: "tw:1f440", label: "Eyes", url: "https://cdn.jsdelivr.net/gh/jdecked/twemoji@15.1.0/assets/svg/1f440.svg" },
  { key: "tw:1f44d", label: "Like", url: "https://cdn.jsdelivr.net/gh/jdecked/twemoji@15.1.0/assets/svg/1f44d.svg" },
  { key: "tw:1f44e", label: "Dislike", url: "https://cdn.jsdelivr.net/gh/jdecked/twemoji@15.1.0/assets/svg/1f44e.svg" },
  { key: "tw:1f389", label: "Party", url: "https://cdn.jsdelivr.net/gh/jdecked/twemoji@15.1.0/assets/svg/1f389.svg" },
  { key: "tw:1f4af", label: "100", url: "https://cdn.jsdelivr.net/gh/jdecked/twemoji@15.1.0/assets/svg/1f4af.svg" },
  { key: "tw:1f921", label: "Clown", url: "https://cdn.jsdelivr.net/gh/jdecked/twemoji@15.1.0/assets/svg/1f921.svg" },
  { key: "tw:1f64f", label: "Pray", url: "https://cdn.jsdelivr.net/gh/jdecked/twemoji@15.1.0/assets/svg/1f64f.svg" },
  { key: "tw:1f451", label: "Crown", url: "https://cdn.jsdelivr.net/gh/jdecked/twemoji@15.1.0/assets/svg/1f451.svg" },
  { key: "tw:1f48e", label: "Gem", url: "https://cdn.jsdelivr.net/gh/jdecked/twemoji@15.1.0/assets/svg/1f48e.svg" },
  { key: "tw:1f680", label: "Rocket", url: "https://cdn.jsdelivr.net/gh/jdecked/twemoji@15.1.0/assets/svg/1f680.svg" },
  { key: "tw:1f4b8", label: "Money", url: "https://cdn.jsdelivr.net/gh/jdecked/twemoji@15.1.0/assets/svg/1f4b8.svg" },
];

const NOTO_BASE = "https://fonts.gstatic.com/s/e/notoemoji/latest";

const RAW_NOTO_STICKERS: readonly [string, string, string][] = [
  ["1f525", "Fire", "fire lit hype flame огонь хайп горит"],
  ["1f602", "Laughing Tears", "lol laugh funny haha смех ржу лол хаха"],
  ["1f923", "ROFL", "rofl laugh dying lol ржу смешно"],
  ["1f480", "Skull", "skull dead rip bro череп мертв рип"],
  ["1f92f", "Mind Blown", "mind blown shock omg шок офигеть взрыв"],
  ["1f973", "Party Time", "party celebrate hype праздник вечеринка ура"],
  ["1f911", "Money Jackpot", "money rich cash win деньги кэш бабки"],
  ["1f4b8", "Flying Cash", "cash money win pay бабки деньги кэш"],
  ["1f62d", "Crying Loudly", "cry sad sob rip плач грустно рыдаю"],
  ["1f440", "Watching Eyes", "eyes look sus watch глаза смотрю"],
  ["1fae1", "Salute Respect", "salute gg respect салют уважение"],
  ["1f921", "Clown", "clown troll meme клоун кринж"],
  ["1f451", "Royal Crown", "crown king boss win корона король победа"],
  ["1f48e", "Diamond Gem", "gem diamond flex алмаз гем"],
  ["1f680", "To The Moon", "rocket moon hype go ракета туземун го"],
  ["2764_fe0f_200d_1f525", "Heart on Fire", "love fire heart сердце любовь огонь"],
  ["1f4af", "100 Percent", "100 real facts сотка база"],
  ["1f44f", "Applause", "clap bravo gg хлоп аплодисменты браво"],
  ["1f3c6", "Champion Trophy", "trophy win champ gg кубок победа чемпион"],
  ["1f60e", "Cool Shades", "cool swag chill крутой очки чилл"],
  ["1f92c", "Tilt Rage", "rage angry mad tilt злой рейдж горит бомбит"],
  ["1f976", "Ice Cold", "cold freeze ice мороз холод"],
  ["1fae0", "Melting", "melt cringe awkward плавлюсь кринж"],
  ["1f47b", "Ghost", "ghost lurk boo призрак"],
  ["1f389", "Confetti", "confetti win party ура салют победа"],
  ["1f64f", "Please / Thanks", "pray please thanks спасибо пожалуйста"],
  ["1f91d", "Deal Handshake", "deal handshake gg рукопожатие сделка"],
  ["26a1", "Lightning", "zap fast hype молния энергия"],
  ["1f3af", "Bullseye", "target bullseye hit цель точно"],
  ["1f631", "Shocked Scream", "shock scream omg шок крик страшно"],
];

export const NOTO_ANIMATED_STICKERS: readonly NotoStickerItem[] = RAW_NOTO_STICKERS.map(
  ([code, title, tags]) => {
    const url = `${NOTO_BASE}/${code}/512.webp`;
    return {
      id: `noto-${code}`,
      title,
      tags,
      url,
      previewUrl: url,
      source: "noto",
    };
  },
);

export const GIF_CATEGORY_QUERIES: Readonly<Record<string, string>> = {
  LOL: "laugh",
  Hype: "letsgo",
  Win: "win",
  Money: "money",
  Cats: "cat",
  Pepe: "pepe",
  Dance: "dance",
  Shocked: "shocked",
  Rage: "rage",
  Sad: "sad",
  Clap: "clap",
  Chad: "gigachad",
};

const RU_QUERY_MAP: readonly [string, string][] = [
  ["котик", "cat"],
  ["кошк", "cat"],
  ["кот", "cat"],
  ["собак", "dog"],
  ["пес", "dog"],
  ["пепе", "pepe"],
  ["лягуш", "pepe"],
  ["смех", "laugh"],
  ["ржу", "laugh"],
  ["лол", "laugh"],
  ["хах", "laugh"],
  ["плач", "sad"],
  ["груст", "sad"],
  ["рыда", "sad"],
  ["танц", "dance"],
  ["танец", "dance"],
  ["вайб", "dance"],
  ["побед", "win"],
  ["вин", "win"],
  ["ура", "win"],
  ["деньг", "money"],
  ["бабл", "money"],
  ["бабк", "money"],
  ["кэш", "money"],
  ["богат", "money"],
  ["огон", "letsgo"],
  ["хайп", "letsgo"],
  ["го", "letsgo"],
  ["шок", "shocked"],
  ["офиг", "shocked"],
  ["че", "shocked"],
  ["что", "shocked"],
  ["злой", "rage"],
  ["рейдж", "rage"],
  ["горит", "rage"],
  ["бомбит", "rage"],
  ["хлоп", "clap"],
  ["аплодис", "clap"],
  ["браво", "clap"],
  ["гигачад", "gigachad"],
  ["чад", "gigachad"],
  ["база", "gigachad"],
  ["клоун", "clown"],
  ["череп", "skull"],
  ["мертв", "skull"],
  ["сердц", "love"],
  ["любов", "love"],
  ["сон", "sleep"],
  ["сплю", "sleep"],
  ["спать", "sleep"],
  ["аниме", "anime"],
  ["привет", "hello"],
  ["ку", "hello"],
  ["пока", "bye"],
  ["спасиб", "thanks"],
  ["обезьян", "monkey"],
  ["макак", "monkey"],
  ["енот", "pedro"],
  ["кринж", "cringe"],
  ["фейспалм", "facepalm"],
  ["дума", "think"],
  ["ждет", "wait"],
  ["жду", "wait"],
];

export function translateMediaQuery(raw: string): string {
  const clean = String(raw || "").trim();
  if (!clean) return "";
  if (!/[а-яё]/i.test(clean)) return clean;
  const lower = clean.toLowerCase();
  for (const [stem, en] of RU_QUERY_MAP) {
    if (lower.includes(stem)) return en;
  }
  return clean;
}

const DISCORD_REACTION_MAP = new Map(DISCORD_QUICK_REACTIONS.map((r) => [r.key, r]));

const SAFE_LOCAL_MEDIA_RE = /^\/api\/chat\/ref\/media\/[1-9]\d*$/;
const SAFE_BLOG_MEDIA_RE = /^\/api\/blog\/media\/[1-9]\d*$/;
const SAFE_STATIC_IMG_RE = /^\/img\/[A-Za-z0-9_./-]+\.(?:webp|png|jpg|jpeg|gif)$/i;
const SAFE_HTTPS_EXT_RE = /\.(?:gif|webp|png|jpg|jpeg)$/i;
const TWEMOJI_SVG_RE =
  /^https:\/\/cdn\.jsdelivr\.net\/gh\/jdecked\/twemoji@15\.1\.0\/assets\/svg\/[0-9a-f_-]+\.svg$/i;

const TRUSTED_MEDIA_DOMAINS = [
  "7tv.app",
  "gstatic.com",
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

export function cleanReactionMediaUrl(raw: unknown): string {
  const s = String(raw ?? "").trim();
  if (TWEMOJI_SVG_RE.test(s)) return s;
  return cleanChatMediaUrl(s);
}

export function getDiscordQuickReaction(key: string): DiscordQuickReaction | undefined {
  return DISCORD_REACTION_MAP.get(key);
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

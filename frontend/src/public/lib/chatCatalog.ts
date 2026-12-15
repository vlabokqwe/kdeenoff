import type { RefChatGifItem, RefChatStickerItem } from "./types";

export interface DiscordQuickReaction {
  key: string;
  label: string;
  url: string;
}

export const GIF_CATEGORIES = [
  "Trending",
  "Favorites",
  "LOL",
  "Hype",
  "Win",
  "Money",
  "Cats",
  "Pepe",
  "Dance",
  "Shocked",
  "Rage",
  "Sad",
  "Clap",
  "Chad",
] as const;

export type GifCategoryTab = (typeof GIF_CATEGORIES)[number];

export const STICKER_CATEGORIES = [
  "All",
  "Favorites",
  "Blobcat",
  "Reactions",
  "Mascots",
  "Gaming",
  "Food & Fun",
] as const;

export type StickerCategoryTab = (typeof STICKER_CATEGORIES)[number];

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

const FAV_GIFS_KEY = "kdeenoff-chat-fav-gifs";
const FAV_STICKERS_KEY = "kdeenoff-chat-fav-stickers-v2";

export function loadFavoriteGifs(): RefChatGifItem[] {
  try {
    const raw = localStorage.getItem(FAV_GIFS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (g): g is RefChatGifItem =>
        Boolean(
          g &&
            typeof g === "object" &&
            typeof g.url === "string" &&
            !g.url.startsWith("/img/chat/gifs/") &&
            typeof g.title === "string",
        ),
    );
  } catch {
    return [];
  }
}

export function toggleFavoriteGif(item: RefChatGifItem): RefChatGifItem[] {
  const current = loadFavoriteGifs();
  const exists = current.some((g) => g.url === item.url);
  const next = exists
    ? current.filter((g) => g.url !== item.url)
    : [item, ...current].slice(0, 40);
  try {
    localStorage.setItem(FAV_GIFS_KEY, JSON.stringify(next));
  } catch {
    /* ignore storage quota errors */
  }
  return next;
}

export function loadFavoriteStickers(): RefChatStickerItem[] {
  try {
    const raw = localStorage.getItem(FAV_STICKERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (s): s is RefChatStickerItem =>
        Boolean(
          s &&
            typeof s === "object" &&
            typeof s.url === "string" &&
            typeof s.title === "string" &&
            !s.url.includes("fonts.gstatic.com/s/e/notoemoji") &&
            !s.url.includes("7tv.app"),
        ),
    );
  } catch {
    return [];
  }
}

export function toggleFavoriteSticker(item: RefChatStickerItem): RefChatStickerItem[] {
  const current = loadFavoriteStickers();
  const exists = current.some((s) => s.url === item.url);
  const next = exists
    ? current.filter((s) => s.url !== item.url)
    : [item, ...current].slice(0, 40);
  try {
    localStorage.setItem(FAV_STICKERS_KEY, JSON.stringify(next));
  } catch {
    /* ignore storage quota errors */
  }
  return next;
}

export async function encodeChatMediaFile(
  file: File,
): Promise<{ dataUrl: string; isGif: boolean; name: string }> {
  const allowed = ["image/png", "image/jpeg", "image/webp", "image/gif"];
  if (!allowed.includes(file.type)) {
    throw new Error("unsupported_type");
  }
  if (file.type === "image/gif") {
    if (file.size > 1_800_000) {
      throw new Error("gif_too_large");
    }
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ""));
      reader.onerror = () => reject(new Error("read_failed"));
      reader.readAsDataURL(file);
    });
    return { dataUrl, isGif: true, name: file.name };
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("invalid_image"));
      el.src = objectUrl;
    });
    const maxDim = 1280;
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const width = Math.max(1, Math.round((img.naturalWidth || maxDim) * scale));
    const height = Math.max(1, Math.round((img.naturalHeight || maxDim) * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("canvas_unavailable");
    ctx.drawImage(img, 0, 0, width, height);
    let dataUrl = canvas.toDataURL("image/webp", 0.86);
    if (!dataUrl.startsWith("data:image/webp")) {
      dataUrl = canvas.toDataURL("image/jpeg", 0.86);
    }
    return { dataUrl, isGif: false, name: file.name };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

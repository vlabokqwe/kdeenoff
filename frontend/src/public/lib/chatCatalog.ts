import type { RefChatGifItem } from "./types";

export interface BuiltinSticker {
  id: string;
  title: string;
  url: string;
}

export interface BuiltinReaction {
  key: string;
  label: string;
  url: string;
}

export const GIF_CATEGORIES = [
  "Trending",
  "Favorites",
  "Wins",
  "Hype",
  "Reactions",
  "Raffles",
] as const;

export type GifCategoryTab = (typeof GIF_CATEGORIES)[number];

export const BUILTIN_STICKERS: readonly BuiltinSticker[] = [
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

export const BUILTIN_REACTIONS: readonly BuiltinReaction[] = [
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

const FAV_GIFS_KEY = "kdeenoff-chat-fav-gifs";

export function loadFavoriteGifs(): RefChatGifItem[] {
  try {
    const raw = localStorage.getItem(FAV_GIFS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (g): g is RefChatGifItem =>
        Boolean(g && typeof g === "object" && typeof g.url === "string" && typeof g.title === "string"),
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

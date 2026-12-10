/**
 * Site-wide settings (was src/_data/site.json in the Eleventy build).
 * Shared by the public app and the admin panel.
 */

export interface PartnerBonus {
  type: string;
  value: string;
  label: string;
}

export interface Partner {
  id: string;
  name: string;
  theme?: string;
  logo?: string;
  code?: string;
  url: string;
  scene?: string;
  mascot?: string;
  mascotVideo?: string;
  bonuses?: PartnerBonus[];
  conditions?: string[];
  cta?: string;
}

export interface SiteSocial {
  kick: string;
  telegram: string;
  x: string;
  youtube: string;
}

export interface Site {
  title: string;
  channelName: string;
  lang: string;
  url: string;
  promoCode: string;
  referralUrl: string;
  kickUrl: string;
  kickChannel: string;
  telegramUrl: string;
  xUrl: string;
  tagline: string;
  partners: Partner[];
  social: SiteSocial;
}

export const site: Site = {
  title: "KDeenOff",
  channelName: "KDeenOff",
  lang: "en",
  url: "https://kdeenoff.bet",
  promoCode: "KDEENOFF",
  referralUrl: "https://stake.com/?c=KDEENOFF",
  kickUrl: "https://kick.com/kdeenoff",
  kickChannel: "kdeenoff",
  telegramUrl: "https://t.me/kdeenoff",
  xUrl: "https://x.com/kdeenoff",
  tagline: "Play with code KDEENOFF — join stream raffles, climb the leaderboard and claim exclusive bonuses.",
  partners: [
    {
      id: "500",
      name: "500 Casino",
      theme: "stake",
      logo: "/img/partners/500-wordmark.webp",
      code: "KDEENOFF",
      url: "https://stake.com/?c=KDEENOFF",
      scene: "/img/partners/stake-slot-bg.webp",
      mascot: "/img/partners/stake-raccoon.webp",
      mascotVideo: "/img/partners/stake-raccoon.webm",
      bonuses: [
        { type: "rakeback", value: "10%", label: "Lifetime rakeback" },
        { type: "leaderboard", value: "$10K", label: "Monthly leaderboard" },
      ],
      conditions: [
        "New account registered through our link",
        "Promo code KDEENOFF entered at sign-up",
        "First deposit of $20+ within 7 days",
      ],
      cta: "Claim on 500 Casino",
    },
    {
      id: "empiredrop",
      name: "EmpireDrop",
      theme: "empiredrop",
      logo: "/img/partners/empiredrop-logo.svg",
      code: "KDEENOFF",
      url: "https://empiredrop.com/c/KDEENOFF",
      scene: "/img/partners/empiredrop-card-bg.webp",
      bonuses: [
        { type: "boxes", value: "IRL", label: "Real-world mystery boxes" },
        { type: "leaderboard", value: "VIP", label: "Exclusive wager races" },
      ],
      conditions: [
        "New account registered through our referral link",
        "Promo code KDEENOFF entered on EmpireDrop",
        "Unbox watches, sneakers, electronics & luxury items",
      ],
      cta: "Claim on EmpireDrop",
    },
  ],
  social: {
    kick: "https://kick.com/kdeenoff",
    telegram: "https://t.me/kdeenoff",
    x: "https://x.com/kdeenoff",
    youtube: "",
  },
};

/** Extract a referral/promo code from a referral URL like https://empiredrop.com/c/KDEENOFF or https://stake.com/?c=KDEENOFF. */
export function extractPromoCodeFromUrl(rawUrl?: string | null): string {
  const input = String(rawUrl ?? "").trim();
  if (!input || !/^https?:\/\//i.test(input)) return "";
  try {
    const parsed = new URL(input);
    for (const key of ["c", "code", "ref", "r", "promo", "aff"]) {
      const q = parsed.searchParams.get(key)?.trim();
      if (q && /^[a-z0-9_-]{2,40}$/i.test(q)) return q;
    }
    const pathMatch = parsed.pathname.match(/\/(?:c|r|ref|code|promo)\/([a-z0-9_-]{2,40})\/?$/i);
    if (pathMatch?.[1]) return pathMatch[1];
    const parts = parsed.pathname.split("/").filter(Boolean);
    const last = parts[parts.length - 1] ?? "";
    if (parts.length >= 2 && /^[a-z0-9_-]{2,40}$/i.test(last)) return last;
  } catch {
    const fallback = input.match(/(?:\/(?:c|r|ref|code)\/|[?&](?:c|code|ref|r|promo)=)([a-z0-9_-]{2,40})/i);
    if (fallback?.[1]) return fallback[1];
  }
  return "";
}

/** Normalize a promo code input, extracting the code cleanly if a full referral URL was pasted. */
export function extractPromoCode(raw?: string | null): string {
  const trimmed = String(raw ?? "").trim();
  if (!trimmed) return "";
  if (/^https?:\/\//i.test(trimmed)) {
    return extractPromoCodeFromUrl(trimmed);
  }
  return trimmed;
}

/** A partner's referral code, falling back to the site promo code. */
export function partnerCode(partner: Partner): string {
  return extractPromoCode(partner.code) || extractPromoCodeFromUrl(partner.url) || site.promoCode;
}

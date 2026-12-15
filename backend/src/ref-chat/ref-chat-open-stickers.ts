import * as fs from "node:fs";
import * as path from "node:path";

export type OpenStickerPackCategory =
  | "Blobcat"
  | "Reactions"
  | "Mascots"
  | "Gaming"
  | "Food & Fun";

export interface OpenStickerCatalogEntry {
  id: string;
  pack: OpenStickerPackCategory;
  title: string;
  tags: string;
  url: string;
  previewUrl: string;
  source: "pack";
}

/**
 * File lists + emoji slug map the packs are built from. On Node they are read from node_modules;
 * in the Cloudflare Worker (no node_modules at runtime) the build ships them as
 * `dist/chat-packs/manifest.json` and the Worker injects them via `setOpenStickerSource`.
 */
export interface OpenStickerSource {
  blobcatFiles: string[];
  fluentFiles: string[];
  emojilib: Record<string, string>;
}

interface NodeStickerDirs {
  blobcatDir: string;
  fluentDir: string;
}

let injectedSource: OpenStickerSource | null = null;
let nodeDirs: NodeStickerDirs | null = null;

/** Node's CommonJS `require` when it can resolve packages (not the bundler shim in the Worker). */
function nodeRequire(): NodeJS.Require | null {
  try {
    return typeof require === "function" && typeof require.resolve === "function" ? require : null;
  } catch {
    return null;
  }
}

function loadNodeSource(): OpenStickerSource | null {
  const req = nodeRequire();
  if (!req) return null;
  try {
    const blobcatDir = path.dirname(req.resolve("blobcat/package.json"));
    const fluentDir = path.join(
      path.dirname(req.resolve("@lobehub/fluent-emoji-3d/package.json")),
      "assets",
    );
    const emojilib = JSON.parse(
      fs.readFileSync(req.resolve("@lobehub/emojilib/index.json"), "utf8"),
    ) as Record<string, string>;
    nodeDirs = { blobcatDir, fluentDir };
    return {
      blobcatFiles: fs.readdirSync(blobcatDir),
      fluentFiles: fs.readdirSync(fluentDir),
      emojilib,
    };
  } catch {
    return null;
  }
}

const BLOBCAT_TOKENS = [
  "attention",
  "heartbroken",
  "banhammerr",
  "banhammer",
  "headphones",
  "disturbed",
  "astonished",
  "fingerguns",
  "comftears",
  "comfysweat",
  "sipsweat",
  "googlycry",
  "googlytrash",
  "heartpride",
  "highfive",
  "kissheart",
  "meltthumb",
  "notlikethis",
  "openmouth",
  "peekaboo",
  "presentred",
  "sadreach",
  "snuggle",
  "triumph",
  "yandere",
  "clipboard",
  "cmereyou",
  "glassesdown",
  "meltsoblove",
  "meltsob",
  "nervous",
  "pleading",
  "pensive",
  "smiletear",
  "sobglasses",
  "thinking",
  "waitwhat",
  "nogood",
  "facepalm",
  "fearful",
  "rainbow",
  "reverse",
  "reach",
  "saitama",
  "shocked",
  "snapped",
  "verified",
  "couple",
  "coffee",
  "broken",
  "blush",
  "caged",
  "comfy",
  "angry",
  "angery",
  "amused",
  "angel",
  "flower",
  "glare",
  "heart",
  "melt",
  "neutral",
  "night",
  "police",
  "scared",
  "think",
  "trash",
  "wave",
  "cool",
  "dead",
  "died",
  "flip",
  "idea",
  "love",
  "peek",
  "pray",
  "read",
  "slep",
  "alt",
  "aww",
  "box",
  "cry",
  "gay",
  "hug",
  "nom",
  "rev",
  "sad",
  "sob",
  "umm",
  "uee",
  "rev",
  "cat",
  "blob",
].sort((a, b) => b.length - a.length);

function formatBlobcatTitle(filename: string): { title: string; tokens: string[] } {
  const stem = filename.replace(/\.png$/i, "");
  let rest = stem.toLowerCase();
  const prefixWords: string[] = [];

  if (rest.startsWith("ablobcat")) {
    prefixWords.push("Blobcat");
    rest = rest.slice("ablobcat".length);
  } else if (rest.startsWith("ablob")) {
    prefixWords.push("Blobcat");
    rest = rest.slice("ablob".length);
  } else if (rest.startsWith("blobcat")) {
    prefixWords.push("Blobcat");
    rest = rest.slice("blobcat".length);
  } else if (rest.startsWith("blob")) {
    prefixWords.push("Blobcat");
    rest = rest.slice("blob".length);
  } else if (rest.startsWith("comfy")) {
    prefixWords.push("Comfy");
    rest = rest.slice("comfy".length);
  }

  const words: string[] = [];
  let cursor = rest.replace(/[_0-9]+/g, " ").trim();
  while (cursor.length > 0) {
    if (cursor[0] === " ") {
      cursor = cursor.trimStart();
      continue;
    }
    const matched = BLOBCAT_TOKENS.find((tok) => cursor.startsWith(tok));
    if (matched) {
      words.push(matched);
      cursor = cursor.slice(matched.length);
    } else {
      const spaceIdx = cursor.indexOf(" ");
      if (spaceIdx === -1) {
        words.push(cursor);
        break;
      }
      words.push(cursor.slice(0, spaceIdx));
      cursor = cursor.slice(spaceIdx + 1);
    }
  }

  const normalized = [...prefixWords, ...words]
    .filter(Boolean)
    .map((w) => {
      if (w === "slep") return "Sleep";
      if (w === "angery") return "Angry";
      if (w === "banhammerr") return "Banhammer";
      if (w === "cmereyou") return "Cmere You";
      if (w === "notlikethis") return "Not Like This";
      if (w === "googlycry") return "Googly Cry";
      if (w === "googlytrash") return "Googly Trash";
      if (w === "waitwhat") return "Wait What";
      if (w === "nogood") return "No Good";
      if (w === "openmouth") return "Open Mouth";
      if (w === "highfive") return "High Five";
      if (w === "kissheart") return "Kiss Heart";
      if (w === "fingerguns") return "Finger Guns";
      if (w === "glassesdown") return "Glasses Down";
      if (w === "meltsoblove") return "Melt Sob Love";
      if (w === "meltsob") return "Melt Sob";
      if (w === "meltthumb") return "Melt Thumb";
      if (w === "sobglasses") return "Sob Glasses";
      if (w === "smiletear") return "Smile Tear";
      if (w === "heartpride") return "Heart Pride";
      if (w === "heartbroken") return "Heartbroken";
      if (w === "presentred") return "Present";
      if (w === "sadreach") return "Sad Reach";
      if (w === "sipsweat") return "Sip Sweat";
      if (w === "comftears") return "Comfy Tears";
      if (w === "comfysweat") return "Comfy Sweat";
      if (w === "rev") return "Reverse";
      if (w === "catt") return "Cat";
      return w.charAt(0).toUpperCase() + w.slice(1);
    });

  const title = normalized.join(" ").trim() || "Blobcat";
  return { title, tokens: [stem.toLowerCase(), ...words] };
}

function titleFromSlug(slug: string): string {
  return slug
    .split("-")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

const GAMING_SLUGS = new Set([
  "trophy",
  "crown",
  "gem-stone",
  "rocket",
  "fire",
  "high-voltage",
  "bullseye",
  "video-game",
  "joystick",
  "slot-machine",
  "game-die",
  "money-bag",
  "money-with-wings",
  "dollar-banknote",
  "euro-banknote",
  "coin",
  "chart-increasing",
  "hundred-points",
  "sports-medal",
  "1st-place-medal",
  "2nd-place-medal",
  "3rd-place-medal",
  "military-medal",
  "party-popper",
  "confetti-ball",
  "bottle-with-popping-cork",
  "clinking-glasses",
  "megaphone",
  "loudspeaker",
  "bomb",
  "collision",
  "flexed-biceps",
  "mechanical-arm",
  "magic-wand",
  "crystal-ball",
  "spade-suit",
  "heart-suit",
  "diamond-suit",
  "club-suit",
  "joker",
  "alien-monster",
  "chess-pawn",
  "pool-8-ball",
  "dart",
  "boxing-glove",
  "crossed-swords",
  "shield",
  "bow-and-arrow",
  "dagger",
  "trident-emblem",
  "flying-saucer",
  "comet",
  "zap",
  "battery",
  "magnet",
  "key",
  "old-key",
  "locked",
  "unlocked",
  "bell",
  "alarm-clock",
  "hourglass-done",
  "stopwatch",
]);

const MASCOT_KEYWORDS = [
  "cat",
  "dog",
  "fox",
  "wolf",
  "frog",
  "monkey",
  "gorilla",
  "orangutan",
  "panda",
  "bear",
  "koala",
  "tiger",
  "lion",
  "unicorn",
  "dragon",
  "t-rex",
  "sauropod",
  "shark",
  "whale",
  "dolphin",
  "octopus",
  "penguin",
  "owl",
  "duck",
  "eagle",
  "parrot",
  "flamingo",
  "sloth",
  "otter",
  "hedgehog",
  "rabbit",
  "hamster",
  "mouse",
  "raccoon",
  "badger",
  "bat",
  "bee",
  "butterfly",
  "ghost",
  "alien",
  "robot",
  "ogre",
  "goblin",
  "pig",
  "cow",
  "boar",
  "horse",
  "deer",
  "llama",
  "giraffe",
  "elephant",
  "rhino",
  "hippo",
  "camel",
  "kangaroo",
  "chipmunk",
  "beaver",
  "skunk",
  "swan",
  "peacock",
  "rooster",
  "chick",
  "chicken",
  "turkey",
  "dove",
  "turtle",
  "crocodile",
  "snake",
  "lizard",
  "lobster",
  "crab",
  "shrimp",
  "squid",
  "blowfish",
  "tropical-fish",
  "fish",
  "seal",
  "snail",
  "lady-beetle",
  "spider",
  "scorpion",
  "paw-prints",
];

const FOOD_FUN_KEYWORDS = [
  "pizza",
  "hamburger",
  "french-fries",
  "hot-dog",
  "taco",
  "burrito",
  "tamale",
  "sandwich",
  "stuffed-flatbread",
  "falafel",
  "popcorn",
  "doughnut",
  "cookie",
  "birthday-cake",
  "shortcake",
  "cupcake",
  "pie",
  "chocolate-bar",
  "candy",
  "lollipop",
  "ice-cream",
  "soft-ice-cream",
  "shaved-ice",
  "honey-pot",
  "hot-beverage",
  "bubble-tea",
  "teacup",
  "beverage-box",
  "beer-mug",
  "clinking-beer-mugs",
  "wine-glass",
  "cocktail-glass",
  "tropical-drink",
  "tumbler-glass",
  "sushi",
  "ramen",
  "steaming-bowl",
  "bento-box",
  "curry-rice",
  "spaghetti",
  "dumpling",
  "fried-shrimp",
  "pancakes",
  "waffle",
  "bacon",
  "cut-of-meat",
  "poultry-leg",
  "croissant",
  "pretzel",
  "bagel",
  "cheese-wedge",
  "strawberry",
  "cherries",
  "peach",
  "watermelon",
  "banana",
  "pineapple",
  "mango",
  "avocado",
  "chili-pepper",
  "grapes",
  "melon",
  "lemon",
  "tangerine",
  "apple",
  "pear",
  "kiwi",
  "blueberries",
  "coconut",
  "headphones",
  "microphone",
  "musical-note",
  "musical-notes",
  "guitar",
  "drum",
  "trumpet",
  "saxophone",
  "violin",
  "accordion",
  "banjo",
  "skateboard",
  "roller-skate",
  "basketball",
  "soccer-ball",
  "american-football",
  "baseball",
  "tennis",
  "volleyball",
  "bowling",
  "fishing-pole",
  "camping",
  "beach-with-umbrella",
  "desert-island",
  "rainbow",
  "sparkles",
  "star",
  "glowing-star",
  "shooting-star",
  "sun-with-face",
  "full-moon-face",
  "crescent-moon",
  "snowman",
  "jack-o-lantern",
  "christmas-tree",
  "wrapped-gift",
  "balloon",
  "teddy-bear",
  "pinata",
  "mirror-ball",
  "movie-camera",
  "clapper-board",
  "camera",
  "sunglasses",
];

const REACTION_KEYWORDS = [
  "face",
  "grinning",
  "laughing",
  "rolling-on-the-floor",
  "smiling",
  "winking",
  "star-struck",
  "zany",
  "shushing",
  "saluting",
  "smirking",
  "grimacing",
  "relieved",
  "pensive",
  "sleepy",
  "drooling",
  "sleeping",
  "nauseated",
  "vomiting",
  "sneezing",
  "woozy",
  "exploding-head",
  "partying",
  "disguised",
  "nervous",
  "worried",
  "frowning",
  "astonished",
  "flushed",
  "pleading",
  "crying",
  "screaming",
  "confounded",
  "persevere",
  "disappointed",
  "downcast",
  "weary",
  "tired",
  "yawning",
  "triumph",
  "enraged",
  "angry",
  "cursing",
  "skull",
  "clown",
  "pile-of-poo",
  "eyes",
  "brain",
  "tongue",
  "lips",
  "kiss-mark",
  "heart",
  "thumbs-up",
  "thumbs-down",
  "clapping-hands",
  "raising-hands",
  "folded-hands",
  "handshake",
  "ok-hand",
  "pinched-fingers",
  "victory-hand",
  "crossed-fingers",
  "love-you-gesture",
  "sign-of-the-horns",
  "call-me-hand",
  "waving-hand",
  "middle-finger",
  "writing-hand",
  "nail-polish",
  "selfie",
  "facepalm",
  "shrug",
  "anger-symbol",
  "sweat-droplets",
  "dashing-away",
  "zzz",
  "speech-balloon",
  "thought-balloon",
  "exclamation",
  "question-mark",
];

const FEATURED_SLUGS_BY_PACK: Record<Exclude<OpenStickerPackCategory, "Blobcat">, readonly string[]> = {
  Reactions: [
    "rolling-on-the-floor-laughing",
    "face-with-tears-of-joy",
    "smiling-face-with-heart-eyes",
    "smiling-face-with-sunglasses",
    "exploding-head",
    "partying-face",
    "pleading-face",
    "loudly-crying-face",
    "skull",
    "clown-face",
    "eyes",
    "thinking-face",
    "saluting-face",
    "melting-face",
    "face-holding-back-tears",
    "money-mouth-face",
    "smiling-face-with-horns",
    "face-with-symbols-on-mouth",
    "heart-on-fire",
    "thumbs-up",
    "clapping-hands",
    "folded-hands",
    "person-facepalming",
    "person-shrugging",
  ],
  Gaming: [
    "trophy",
    "crown",
    "gem-stone",
    "rocket",
    "fire",
    "high-voltage",
    "hundred-points",
    "money-bag",
    "money-with-wings",
    "dollar-banknote",
    "coin",
    "slot-machine",
    "game-die",
    "video-game",
    "joystick",
    "party-popper",
    "confetti-ball",
    "bullseye",
    "1st-place-medal",
    "flexed-biceps",
    "bomb",
    "collision",
    "crystal-ball",
    "alien-monster",
  ],
  Mascots: [
    "cat-face",
    "dog-face",
    "fox",
    "frog",
    "monkey-face",
    "see-no-evil-monkey",
    "hear-no-evil-monkey",
    "speak-no-evil-monkey",
    "panda",
    "bear",
    "unicorn",
    "dragon",
    "t-rex",
    "shark",
    "octopus",
    "penguin",
    "owl",
    "duck",
    "sloth",
    "raccoon",
    "ghost",
    "alien",
    "robot",
    "goblin",
  ],
  "Food & Fun": [
    "pizza",
    "hamburger",
    "taco",
    "popcorn",
    "birthday-cake",
    "doughnut",
    "hot-beverage",
    "bubble-tea",
    "clinking-beer-mugs",
    "cocktail-glass",
    "sushi",
    "steaming-bowl",
    "strawberry",
    "avocado",
    "headphones",
    "microphone",
    "guitar",
    "sparkles",
    "rainbow",
    "wrapped-gift",
    "balloon",
    "teddy-bear",
    "mirror-ball",
    "sunglasses",
  ],
};

function classifyFluentSlug(slug: string): OpenStickerPackCategory | null {
  if (
    !slug ||
    slug.startsWith("flag-") ||
    slug.startsWith("keycap-") ||
    slug.startsWith("clock-") ||
    slug.includes("skin-tone") ||
    slug.startsWith("regional-") ||
    slug.startsWith("squared-") ||
    slug.startsWith("japanese-")
  ) {
    return null;
  }
  if (GAMING_SLUGS.has(slug)) return "Gaming";
  if (MASCOT_KEYWORDS.some((kw) => slug === kw || slug.includes(`-${kw}`) || slug.startsWith(`${kw}-`))) {
    if (slug.includes("cat-with-") || slug.includes("grinning-cat") || slug.includes("crying-cat") || slug.includes("pouting-cat") || slug.includes("weary-cat") || slug.includes("kissing-cat")) {
      return "Reactions";
    }
    return "Mascots";
  }
  if (REACTION_KEYWORDS.some((kw) => slug === kw || slug.includes(kw))) {
    return "Reactions";
  }
  if (FOOD_FUN_KEYWORDS.some((kw) => slug === kw || slug.includes(kw))) {
    return "Food & Fun";
  }
  return null;
}

function buildBlobcatPack(source: OpenStickerSource): { entries: OpenStickerCatalogEntry[]; files: Set<string> } {
  const rawFiles = source.blobcatFiles.filter((f) => /^[A-Za-z0-9_.-]+\.png$/i.test(f));
  rawFiles.sort((a, b) => {
    const aAnim = a.toLowerCase().startsWith("ablob") ? 0 : 1;
    const bAnim = b.toLowerCase().startsWith("ablob") ? 0 : 1;
    if (aAnim !== bAnim) return aAnim - bAnim;
    return a.localeCompare(b);
  });

  const files = new Set(rawFiles);
  const entries: OpenStickerCatalogEntry[] = rawFiles.map((file) => {
    const { title, tokens } = formatBlobcatTitle(file);
    const isAnimated = file.toLowerCase().startsWith("ablob");
    const url = `/api/chat/ref/pack/blobcat/${file}`;
    return {
      id: `pack-blobcat-${file.replace(/\.png$/i, "").toLowerCase()}`,
      pack: "Blobcat",
      title,
      tags: `blobcat cat cute ${isAnimated ? "animated " : ""}${tokens.join(" ")}`.trim(),
      url,
      previewUrl: url,
      source: "pack",
    };
  });

  return { entries, files };
}

function buildFluent3dPacks(source: OpenStickerSource): {
  entries: OpenStickerCatalogEntry[];
  files: Set<string>;
} {
  const rawFiles = source.fluentFiles.filter((f) => /^[0-9a-f-]+\.webp$/i.test(f));
  const files = new Set(rawFiles);

  const featuredOrder = new Map<string, number>();
  for (const slugs of Object.values(FEATURED_SLUGS_BY_PACK)) {
    slugs.forEach((slug, idx) => featuredOrder.set(slug, idx));
  }

  const entriesWithRank: Array<{ entry: OpenStickerCatalogEntry; rank: number }> = [];
  const seenUrls = new Set<string>();

  for (const [emoji, slug] of Object.entries(source.emojilib)) {
    const pack = classifyFluentSlug(slug);
    if (!pack) continue;
    const code = [...emoji]
      .map((c) => c.codePointAt(0)?.toString(16))
      .filter(Boolean)
      .join("-");
    if (!code) continue;
    const file = `${code}.webp`;
    if (!files.has(file)) continue;
    const url = `/api/chat/ref/pack/fluent-3d/${file}`;
    if (seenUrls.has(url)) continue;
    seenUrls.add(url);

    const title = titleFromSlug(slug);
    entriesWithRank.push({
      entry: {
        id: `pack-f3d-${code}`,
        pack,
        title,
        tags: `${slug.replace(/-/g, " ")} ${pack.toLowerCase()} 3d`.trim(),
        url,
        previewUrl: url,
        source: "pack",
      },
      rank: featuredOrder.get(slug) ?? 9999,
    });
  }

  entriesWithRank.sort((a, b) => {
    if (a.rank !== b.rank) return a.rank - b.rank;
    return a.entry.title.localeCompare(b.entry.title);
  });

  return { entries: entriesWithRank.map((x) => x.entry), files };
}

type BuiltPack = { entries: OpenStickerCatalogEntry[]; files: Set<string> };
interface BuiltPacks {
  blobcat: BuiltPack;
  fluent: BuiltPack;
  all: readonly OpenStickerCatalogEntry[];
}

const EMPTY_SOURCE: OpenStickerSource = { blobcatFiles: [], fluentFiles: [], emojilib: {} };
let builtPacks: BuiltPacks | null = null;

/** Injects pack file lists (Cloudflare Worker). Rebuilds the catalog on next use. */
export function setOpenStickerSource(source: OpenStickerSource): void {
  injectedSource = {
    blobcatFiles: Array.isArray(source?.blobcatFiles) ? source.blobcatFiles.map(String) : [],
    fluentFiles: Array.isArray(source?.fluentFiles) ? source.fluentFiles.map(String) : [],
    emojilib:
      source?.emojilib && typeof source.emojilib === "object" ? source.emojilib : {},
  };
  builtPacks = null;
}

export function hasOpenStickerSource(): boolean {
  return injectedSource !== null;
}

/** Built lazily so importing this module never touches the filesystem (Worker-safe). */
function getPacks(): BuiltPacks {
  if (builtPacks) return builtPacks;
  const source = injectedSource ?? loadNodeSource() ?? EMPTY_SOURCE;
  const blobcat = buildBlobcatPack(source);
  const fluent = buildFluent3dPacks(source);
  builtPacks = { blobcat, fluent, all: buildInterleavedAllStickers(blobcat, fluent) };
  return builtPacks;
}

/** True when `file` is a real asset of `pack` (used by the Worker to serve packs from static assets). */
export function isOpenStickerPackFile(pack: string, file: string): boolean {
  const packs = getPacks();
  if (pack === "blobcat") return packs.blobcat.files.has(file);
  if (pack === "fluent-3d") return packs.fluent.files.has(file);
  return false;
}

function buildInterleavedAllStickers(
  blobcatPack: BuiltPack,
  fluentPacks: BuiltPack,
): OpenStickerCatalogEntry[] {
  const byPack: Record<OpenStickerPackCategory, OpenStickerCatalogEntry[]> = {
    Blobcat: blobcatPack.entries,
    Reactions: fluentPacks.entries.filter((e) => e.pack === "Reactions"),
    Gaming: fluentPacks.entries.filter((e) => e.pack === "Gaming"),
    Mascots: fluentPacks.entries.filter((e) => e.pack === "Mascots"),
    "Food & Fun": fluentPacks.entries.filter((e) => e.pack === "Food & Fun"),
  };

  const out: OpenStickerCatalogEntry[] = [];
  const order: OpenStickerPackCategory[] = [
    "Blobcat",
    "Reactions",
    "Gaming",
    "Mascots",
    "Food & Fun",
  ];
  const maxLen = Math.max(0, ...order.map((p) => byPack[p].length));
  for (let round = 0; round < maxLen; round += 4) {
    for (const pack of order) {
      const slice = byPack[pack].slice(round, round + 4);
      out.push(...slice);
    }
  }
  return out;
}

const ASSET_CACHE = new Map<string, Buffer>();

export function readOpenStickerPackAsset(
  pack: string,
  file: string,
): { mime: string; bytes: Buffer } | null {
  const cleanPack = String(pack || "").trim();
  const cleanFile = String(file || "").trim();
  if (!cleanPack || !cleanFile || cleanFile.includes("/") || cleanFile.includes("\\")) {
    return null;
  }

  const packs = getPacks();
  if (!nodeDirs) return null; // no node_modules on disk (Worker serves packs from static assets)
  let fullPath = "";
  let mime = "";
  if (cleanPack === "blobcat" && packs.blobcat.files.has(cleanFile)) {
    fullPath = path.join(nodeDirs.blobcatDir, cleanFile);
    mime = "image/png";
  } else if (cleanPack === "fluent-3d" && packs.fluent.files.has(cleanFile)) {
    fullPath = path.join(nodeDirs.fluentDir, cleanFile);
    mime = "image/webp";
  } else {
    return null;
  }

  const cacheKey = `${cleanPack}:${cleanFile}`;
  let bytes = ASSET_CACHE.get(cacheKey);
  if (!bytes) {
    try {
      bytes = fs.readFileSync(fullPath);
    } catch {
      return null;
    }
    if (ASSET_CACHE.size >= 500) {
      const firstKey = ASSET_CACHE.keys().next().value;
      if (firstKey) ASSET_CACHE.delete(firstKey);
    }
    ASSET_CACHE.set(cacheKey, bytes);
  }
  return { mime, bytes };
}

export function queryOpenStickers(opts: {
  category: string;
  q: string;
  translatedQ: string;
  page: number;
  pageSize?: number;
}): { items: OpenStickerCatalogEntry[]; hasMore: boolean } {
  const pageSize = Math.max(12, Math.min(80, opts.pageSize ?? 40));
  const catLower = String(opts.category || "").trim().toLowerCase();
  const qLower = String(opts.q || "").trim().toLowerCase();
  const trLower = String(opts.translatedQ || "").trim().toLowerCase();

  const allStickers = getPacks().all;
  let pool: readonly OpenStickerCatalogEntry[];
  if (!catLower || catLower === "all" || catLower === "trending") {
    pool = allStickers;
  } else if (catLower === "memes") {
    pool = allStickers.filter(
      (s) => s.pack === "Blobcat" || s.pack === "Reactions",
    );
  } else {
    pool = allStickers.filter((s) => s.pack.toLowerCase() === catLower);
  }

  let filtered: OpenStickerCatalogEntry[];
  if (qLower || trLower) {
    const queries = Array.from(new Set([qLower, trLower].filter(Boolean)));
    const scored: Array<{ item: OpenStickerCatalogEntry; score: number }> = [];
    for (const item of pool) {
      const titleLower = item.title.toLowerCase();
      const hay = `${titleLower} ${item.tags.toLowerCase()}`;
      let bestScore = -1;
      for (const term of queries) {
        if (titleLower.startsWith(term)) bestScore = Math.max(bestScore, 3);
        else if (titleLower.includes(term)) bestScore = Math.max(bestScore, 2);
        else if (hay.includes(term)) bestScore = Math.max(bestScore, 1);
      }
      if (bestScore > 0) scored.push({ item, score: bestScore });
    }
    scored.sort((a, b) => b.score - a.score);
    filtered = scored.map((s) => s.item);
  } else {
    filtered = [...pool];
  }

  const start = Math.max(0, (opts.page - 1) * pageSize);
  const items = filtered.slice(start, start + pageSize);
  return {
    items,
    hasMore: start + items.length < filtered.length,
  };
}

#!/usr/bin/env node
/**
 * Builds the simulated Ref Chat history (~2 months, 2500+ messages) as a SQL migration.
 *
 *   node scripts/ref-chat-seed/build.mjs            -> writes migrations/0030_ref_chat_seed_history.sql
 *   node scripts/ref-chat-seed/build.mjs --preview  -> also writes tmp/ref-chat-seed-preview.txt
 *
 * Every message is stored with is_simulated = 1, so Admin -> Ref Chat -> "Clear simulated" removes all of it.
 * Timestamps are absolute (ending at build time); the migration shifts them forward by whole days if it is
 * applied later, so the history always ends "recently" and keeps its day/night rhythm.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { PERSONAS } from "./personas.mjs";
import {
  CITIES, EVENTS, FOODS, GAMES, MOODS, NICKS, POOLS, SHOWS, SLOT_SHORT, SLOTS, TEAMS, THREADS,
} from "./content.mjs";
import { SEVENTV } from "./emotes.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const OUT_SQL = join(ROOT, "migrations", "0030_ref_chat_seed_history.sql");
const OUT_PREVIEW = join(ROOT, "tmp", "ref-chat-seed-preview.txt");
const PREVIEW = process.argv.includes("--preview");

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const DAYS = 62; // day 0 .. day 61 (today, partial)
const ID_BASE = 500_001;
const TARGET_MIN = 2600;

// ---------------------------------------------------------------- PRNG
let seed = 0x6b64656e; // "kden"
function rnd() {
  seed |= 0;
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
const chance = (p) => rnd() < p;
const randInt = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const randRange = (a, b) => a + rnd() * (b - a);
function weighted(items, weightOf) {
  let total = 0;
  for (const it of items) total += Math.max(0, weightOf(it));
  let r = rnd() * total;
  for (const it of items) {
    r -= Math.max(0, weightOf(it));
    if (r <= 0) return it;
  }
  return items[items.length - 1];
}

// ---------------------------------------------------------------- calendar
const NOW = Date.now();
const TODAY0 = Math.floor(NOW / DAY) * DAY;
const dayStart = (d) => TODAY0 - (DAYS - 1 - d) * DAY;
const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];

function fourthThursdayOfNov(year) {
  const d = new Date(Date.UTC(year, 10, 1));
  const firstThu = 1 + ((4 - d.getUTCDay() + 7) % 7);
  return firstThu + 21;
}

// ---------------------------------------------------------------- media
const REACTIONS = {
  fire: ["tw:1f525", "Fire", "1f525"],
  lol: ["tw:1f602", "LOL", "1f602"],
  heart: ["tw:2764", "Heart", "2764"],
  skull: ["tw:1f480", "Skull", "1f480"],
  cry: ["tw:1f62d", "Cry", "1f62d"],
  eyes: ["tw:1f440", "Eyes", "1f440"],
  like: ["tw:1f44d", "Like", "1f44d"],
  party: ["tw:1f389", "Party", "1f389"],
  hundred: ["tw:1f4af", "100", "1f4af"],
  clown: ["tw:1f921", "Clown", "1f921"],
  pray: ["tw:1f64f", "Pray", "1f64f"],
  crown: ["tw:1f451", "Crown", "1f451"],
  gem: ["tw:1f48e", "Gem", "1f48e"],
  rocket: ["tw:1f680", "Rocket", "1f680"],
  money: ["tw:1f4b8", "Money", "1f4b8"],
};
const REACTION_SETS = {
  hype: ["fire", "hundred", "party", "crown", "rocket", "money"],
  fire: ["fire", "gem", "money", "hundred"],
  laugh: ["lol", "skull", "clown", "lol", "skull"],
  love: ["heart", "party", "pray", "like"],
  sad: ["cry", "skull", "pray"],
  eyes: ["eyes", "like"],
};
const twemojiUrl = (code) => `https://cdn.jsdelivr.net/gh/jdecked/twemoji@15.1.0/assets/svg/${code}.svg`;

function resolveEmote(name) {
  const tv = SEVENTV[name];
  if (tv) return { url: tv.url, kind: tv.animated ? "gif" : "sticker", alt: name };
  if (/^blob|^comfy|^ablob/.test(name)) {
    return { url: `/api/chat/ref/pack/blobcat/${name}.png`, kind: "sticker", alt: name.replace(/^a?blob(cat)?/, "blobcat ").trim() };
  }
  return null;
}
function mediaFor(type, mood) {
  const names = MOODS[mood] || MOODS.laugh;
  for (let i = 0; i < 6; i++) {
    const m = resolveEmote(pick(names));
    if (!m) continue;
    if (type === "gif" && m.kind !== "gif" && i < 4) continue;
    return m;
  }
  return resolveEmote("KEKW");
}

// ---------------------------------------------------------------- personas
const BY_NAME = new Map(PERSONAS.map((p) => [p.name, p]));
const STREAMER = PERSONAS.find((p) => p.streamer);
const MODS = PERSONAS.filter((p) => p.mod);
const REGULARS = PERSONAS.filter((p) => !p.streamer);
const activeOn = (p, d) => (p.from ?? 0) <= d && d <= (p.to ?? DAYS);

function pickPeople(n, d, hour, exclude = new Set()) {
  const pool = REGULARS.filter((p) => activeOn(p, d) && !exclude.has(p.name));
  const out = [];
  const used = new Set();
  const lateNight = hour >= 23 || hour < 5;
  for (let i = 0; i < n && used.size < pool.length; i++) {
    const p = weighted(pool.filter((x) => !used.has(x.name)), (x) => x.w * (lateNight && x.night ? 2.5 : 1) * (lateNight && !x.night ? 0.6 : 1));
    used.add(p.name);
    out.push(p);
  }
  return out;
}

// ---------------------------------------------------------------- text
const messages = [];
const recentAuthors = () => messages.slice(-40).map((m) => m.author.name);
const usage = new Map();

function slotName() {
  return pick(SLOTS);
}
function slotSpoken(name) {
  const short = SLOT_SHORT[name];
  return short && chance(0.55) ? pick(short) : name.toLowerCase();
}
function fmtX(x) {
  if (x >= 1000) return `${Math.round(x).toLocaleString("en-US")}x`;
  if (x >= 100) return `${Math.round(x)}x`;
  if (x >= 10) return `${Math.round(x)}x`;
  return `${x.toFixed(x < 1 ? 2 : 1).replace(/\.0$/, "").replace(/^0\./, "0.")}x`;
}
function fmtMoney(v) {
  if (v >= 1000) {
    const k = v / 1000;
    return `$${k >= 10 ? Math.round(k) : k.toFixed(1).replace(/\.0$/, "")}k`;
  }
  return `$${Math.round(v)}`;
}

function ordinal(n) {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  return `${n}${({ 1: "st", 2: "nd", 3: "rd" })[n % 10] || "th"}`;
}

/**
 * A scene keeps placeholder values stable across the lines of one thread / burst, so the same
 * multiplier, slot, food or team is repeated when people talk about it.
 */
function newScene(slot) {
  return { slot: slot || slotName(), vals: new Map() };
}
const SCENE_TOKENS = {
  slot2: (sc) => {
    let s = slotName();
    while (s === sc.slot) s = slotName();
    return s;
  },
  lowx: () => fmtX(randRange(0.1, 4.5)),
  midx: () => fmtX(randRange(12, 140)),
  bigx: () => fmtX(chance(0.2) ? randRange(1000, 5000) : randRange(180, 950)),
  amt: () => fmtMoney(pick([20, 40, 50, 60, 80, 100, 120, 150, 200, 250, 300, 400, 500])),
  bigamt: () => fmtMoney(randInt(8, 95) * 1000),
  loss: () => fmtMoney(randInt(3, 40) * 1000),
  nb: () => String(randInt(12, 45)),
  rank: () => ordinal(randInt(11, 64)),
  food: () => pick(FOODS),
  game: () => pick(GAMES),
  show: () => pick(SHOWS),
  team: () => pick(TEAMS),
  team2: (sc) => {
    let t = pick(TEAMS);
    while (t === sc.vals.get("team")) t = pick(TEAMS);
    return t;
  },
};
function sceneVal(sc, key) {
  if (!sc.vals.has(key)) sc.vals.set(key, SCENE_TOKENS[key](sc));
  return sc.vals.get(key);
}

function fill(text, ctx) {
  const sc = ctx.scene || newScene(ctx.slot);
  let s = text.replace(/\{([^{}]*\|[^{}]*)\}/g, (_, opts) => pick(opts.split("|")));
  s = s
    .replace(/\{slot\}/g, () => slotSpoken(sc.slot))
    .replace(/\{slot2\}/g, () => slotSpoken(sceneVal(sc, "slot2")))
    .replace(/\{kd\}/g, () => pick(NICKS))
    .replace(/\{(lowx|midx|bigx|amt|bigamt|loss|nb|rank|food|game|show|team2|team)\}/g, (_, key) => sceneVal(sc, key))
    .replace(/\{n\}/g, () => String(randInt(2, 9)))
    .replace(/\{city\}/g, () => pick(CITIES))
    .replace(/\{month\}/g, () => MONTHS[new Date(ctx.ts - 35 * DAY).getUTCMonth()]);
  s = s.replace(/\{@\}/g, () => {
    const recent = recentAuthors().filter((n) => n !== ctx.author.name && n !== STREAMER.name);
    const name = recent.length && chance(0.8) ? pick(recent) : pick(REGULARS.filter((p) => p.name !== ctx.author.name)).name;
    return `@${name}`;
  });
  return s.replace(/\s+/g, " ").trim();
}

const SHOUTY = /^(?:[^a-z]*)$/; // already all caps / symbols
const UPBEAT_EMOJI = new Set(["✨", "💖", "🍭", "🍬", "🌸", "🧁", "🍀", "7️⃣", "😇", "🔥", "📈", "💰", "🌠", "⚡"]);
function voice(p, raw, ctxName) {
  let s = raw;
  if (!s) return s;
  const isCapsLine = SHOUTY.test(s) && /[A-Z]/.test(s);
  if (p.tics.length && s.length < 40 && !/[:?]/.test(s) && chance(0.05)) {
    const tic = pick(p.tics);
    if (!s.toLowerCase().includes(tic.toLowerCase())) s = `${s} ${tic}`;
  }
  if (p.streamer) {
    s = s.toLowerCase();
  } else if (!isCapsLine) {
    if ((ctxName === "hype" || ctxName === "live") && chance(p.caps)) {
      s = s.toUpperCase().replace(/(\d)X\b/g, "$1x");
    } else if (!chance(p.lower)) {
      s = s.charAt(0).toUpperCase() + s.slice(1);
      if (p.lower < 0.45 && !/[.!?)"'*]$/.test(s) && !/\p{Extended_Pictographic}$/u.test(s) && chance(0.6)) {
        s += /^(what|why|how|who|is|does|do|anyone|when|can|did|where|which|any)\b/i.test(s) ? "?" : ".";
      }
    }
  }
  if (!isCapsLine && s.length > 6 && chance(0.02)) {
    // a small natural typo: swap two letters inside one longer word
    const words = s.split(" ");
    const idx = words.findIndex((w) => /^[a-z]{5,}$/.test(w));
    if (idx >= 0) {
      const w = words[idx];
      const i = randInt(1, w.length - 3);
      words[idx] = w.slice(0, i) + w[i + 1] + w[i] + w.slice(i + 2);
      s = words.join(" ");
    }
  }
  if (p.emo.length && chance(p.emoRate) && !/\p{Extended_Pictographic}/u.test(s)) {
    const e = pick(p.emo);
    if (!(UPBEAT_EMOJI.has(e) && (ctxName === "loss" || ctxName === "end"))) s = `${s} ${e}`;
  }
  return s.slice(0, 300);
}

function buildPreview(content, media) {
  const clean = String(content || "").replace(/\s+/g, " ").trim();
  if (clean) return clean.length > 90 ? `${clean.slice(0, 89)}…` : clean;
  if (!media) return "";
  if (media.kind === "sticker") return media.alt ? `[Sticker: ${media.alt.slice(0, 40)}]` : "[Sticker]";
  if (media.kind === "gif") return "[GIF]";
  return "[Image]";
}

/**
 * Adds one message. `text` may contain media markers. Returns the message (or null when it came out empty).
 */
function emit({ author, text, ts, ctxName, scene, replyTo = null, mentionReply = false, rx = null }) {
  const ctx = { author, ts, scene };
  let filled = fill(text, ctx);
  let media = null;
  filled = filled.replace(/\[(gif|st):([a-z]+)\]/g, (_, type, mood) => {
    if (!media) media = mediaFor(type === "gif" ? "gif" : "sticker", mood);
    return "";
  }).trim();
  const content = voice(author, filled, ctxName);
  if (!content && !media) return null;

  const mentions = new Set();
  for (const m of content.matchAll(/(?:^|\s)@([A-Za-z0-9_.-]{2,32})/g)) mentions.add(m[1].toLowerCase());
  if (replyTo && mentionReply) mentions.add(replyTo.author.name.toLowerCase());

  const msg = { ts: Math.round(ts), author, content, media, replyTo, mentions: [...mentions].slice(0, 10), reactions: [] };
  messages.push(msg);
  if (rx) addReactions(msg, rx, randInt(2, 7));
  return msg;
}

function addReactions(msg, mood, people) {
  const set = REACTION_SETS[mood] || REACTION_SETS.laugh;
  const kinds = [];
  const nKinds = Math.min(new Set(set).size, people >= 5 ? randInt(1, 3) : randInt(1, 2));
  while (kinds.length < nKinds) {
    const k = pick(set);
    if (!kinds.includes(k)) kinds.push(k);
  }
  const d = Math.floor((msg.ts - dayStart(0)) / DAY);
  const reactors = pickPeople(people, Math.max(0, d), new Date(msg.ts).getUTCHours(), new Set([msg.author.name]));
  for (const k of kinds) {
    const actors = reactors.filter(() => chance(0.75));
    if (!actors.length) actors.push(reactors[0]);
    msg.reactions.push({ kind: k, actors: actors.map((a) => a.name), ts: msg.ts + randInt(3, 240) * 1000 });
  }
}

// ---------------------------------------------------------------- scenes
function chooseThread(ctxName) {
  const list = THREADS.filter((t) => t.ctx === ctxName);
  return weighted(list, (t) => 1 / (1 + 1.8 * (usage.get(t) || 0)));
}

const poolUse = new Map();
const recentPoolLines = [];
const MEDIA_ONLY_MOODS = {
  hype: ["gif:hype", "gif:hype", "st:shock", "gif:vibe"],
  loss: ["st:sad", "st:dead", "st:laugh", "gif:cope", "st:cope", "gif:rage"],
  stream: ["st:laugh", "st:sus", "gif:gamba", "st:fear", "gif:vibe", "st:wait", "st:based", "gif:kappa", "st:happy"],
  live: ["gif:hype", "gif:vibe"],
  pre: ["st:wait", "gif:wait", "st:cope"],
  end: ["st:sleep", "st:happy", "st:sad"],
  gm: ["st:happy", "st:wait"],
  night: ["st:sleep"],
};

function lineFromPool(ctxName, author) {
  const sig = author.sig?.[ctxName === "stream" ? "chat_stream" : ctxName];
  if (sig && sig.length && chance(0.3)) {
    const line = pick(sig);
    if (!recentPoolLines.includes(line)) return line;
  }
  const mediaMoods = MEDIA_ONLY_MOODS[ctxName];
  if (mediaMoods && chance(ctxName === "hype" ? 0.14 : 0.08)) return `[${pick(mediaMoods)}]`;
  const pool = POOLS[ctxName] || POOLS.stream;
  const fresh = pool.filter((l) => !recentPoolLines.includes(l));
  const line = weighted(fresh.length ? fresh : pool, (l) => {
    const short = l.length <= 6; // "W", "lmao", "💀" repeat naturally
    return 1 / (1 + (short ? 0.4 : 2.5) * (poolUse.get(l) || 0));
  });
  poolUse.set(line, (poolUse.get(line) || 0) + 1);
  recentPoolLines.push(line);
  if (recentPoolLines.length > 60) recentPoolLines.shift();
  return line;
}

/** Plays a scripted thread starting at ts. Returns the time after the last line. */
function playThread(thread, { d, ts, ctxName, gap = [6, 60], scene }) {
  usage.set(thread, (usage.get(thread) || 0) + 1);
  const hour = new Date(ts).getUTCHours();
  const letters = [...new Set(thread.lines.map((l) => l[0]).filter((r) => /^[A-F]$/.test(r)))];
  const people = pickPeople(letters.length, d, hour);
  const cast = new Map(letters.map((r, i) => [r, people[i] || pick(REGULARS)]));
  cast.set("K", STREAMER);
  cast.set("M", pick(MODS));
  const emitted = [];
  let t = ts;
  const sc = scene || newScene();
  thread.lines.forEach(([role, text, opts = {}], i) => {
    if (i > 0) t += randInt(gap[0], gap[1]) * 1000 * (text.length > 50 ? 1.4 : 1);
    const author = cast.get(role) || pick(REGULARS);
    let replyTo = null;
    const prev = emitted[i - 1];
    if (typeof opts.r === "number" && emitted[opts.r]) replyTo = emitted[opts.r];
    else if (i > 1 && chance(0.16) && prev && prev.content && prev.author !== author) replyTo = prev;
    const msg = emit({
      author, text, ts: t, ctxName, scene: sc, replyTo,
      mentionReply: replyTo ? chance(0.65) : false, rx: opts.rx || null,
    });
    emitted.push(msg);
  });
  return t;
}

/** Loose pool chatter: n lines from a context, quick succession. */
const RX_FOR_CTX = { hype: ["hype", "fire"], loss: ["laugh", "sad"], stream: ["laugh", "laugh", "eyes"], live: ["hype", "love"], gm: ["love"], end: ["love", "like"], night: ["love"], pre: ["eyes", "laugh"] };
function playBurst(ctxName, { d, ts, n, gap = [4, 40], scene, rxChance = 0.04 }) {
  const sc = scene || newScene();
  let t = ts;
  const hour = new Date(ts).getUTCHours();
  let last = null;
  for (let i = 0; i < n; i++) {
    if (i > 0) t += randInt(gap[0], gap[1]) * 1000;
    let author = pickPeople(1, d, hour)[0];
    if (last && author === last.author) author = pickPeople(1, d, hour, new Set([author.name]))[0] || author;
    const text = lineFromPool(ctxName, author);
    const replyTo = last && last.content && last.content.length > 8 && chance(0.08) ? last : null;
    const rxMood = pick(RX_FOR_CTX[ctxName] || ["laugh"]);
    const rx = chance(rxChance) ? (rxMood === "like" ? "love" : rxMood) : null;
    const msg = emit({ author, text, ts: t, ctxName, scene: sc, replyTo, mentionReply: replyTo ? chance(0.5) : false, rx });
    if (msg) last = msg;
  }
  return t;
}

function playEvent(name, d, ts, gap = [20, 140]) {
  const list = EVENTS[name];
  if (!list || !list.length) return ts;
  return playThread(pick(list), { d, ts, ctxName: "stream", gap });
}

// ---------------------------------------------------------------- the schedule
const STREAM_P = [0.7, 0.55, 0.5, 0.75, 0.75, 0.88, 0.88]; // Sun..Sat
const plan = [];
const legendDay = 24;
const incidentDay = 38;
const micDay = randInt(10, 50);
for (let d = 0; d < DAYS; d++) {
  const start = dayStart(d);
  const date = new Date(start);
  const dow = date.getUTCDay();
  const isToday = d === DAYS - 1;
  let stream = !isToday && chance(STREAM_P[dow]);
  if (d === legendDay - 1 || d === incidentDay - 1 || d === micDay) stream = !isToday;
  plan.push({
    d, start, date, dow, isToday, stream,
    raffle: stream && (dow === 0 || (dow === 3 && chance(0.45))),
    mood: d === legendDay - 1 ? "legend" : d === incidentDay - 1 ? "incident" : pick(["good", "bad", "bad", "mixed", "mixed"]),
  });
}

function offlineDay(day, scale) {
  const { d, start, date, isToday, stream } = day;
  const nowLimit = isToday ? NOW - 8 * MIN : start + DAY;
  const month = date.getUTCMonth();
  const dom = date.getUTCDate();
  const weekend = day.dow === 0 || day.dow === 6;
  const scenes = Math.round((weekend ? randInt(4, 7) : randInt(3, 6)) * scale);
  const slots = [];
  for (let i = 0; i < scenes; i++) {
    // morning-heavy + afternoon, a little late night
    const h = weighted([0.5, 1.5, 7.5, 8.5, 9.5, 11, 12.5, 13.5, 14.5, 15.5, 16.5, 17.5, 23.5], (x) => (x >= 7 && x <= 9.5 ? 1.3 : x < 3 ? 0.35 : x > 22 ? 0.5 : 1));
    slots.push(start + (h + rnd()) * HOUR);
  }
  slots.sort((a, b) => a - b);
  let usedGm = false;
  for (const ts of slots) {
    if (ts > nowLimit) break;
    const hour = new Date(ts).getUTCHours();
    if (stream && ts > start + 17.5 * HOUR) continue; // stream evening handled elsewhere
    if (hour >= 6 && hour < 11 && !usedGm && chance(0.7)) {
      usedGm = true;
      if (chance(0.55)) playThread(chooseThread("gm"), { d, ts, ctxName: "gm", gap: [25, 160] });
      else playBurst("gm", { d, ts, n: randInt(2, 4), gap: [40, 300] });
      continue;
    }
    if (hour < 4 || hour >= 23) {
      playBurst("night", { d, ts, n: randInt(2, 4), gap: [60, 400] });
      continue;
    }
    const ctxName = weighted(["lb", "rafday", "slots", "off", "dayroast", "question"], (c) => ({ lb: 0.17, rafday: 0.09, slots: 0.26, off: 0.25, dayroast: 0.15, question: 0.08 })[c]);
    const t = playThread(chooseThread(ctxName), { d, ts, ctxName, gap: [20, 200] });
    if (chance(0.3)) playBurst("day", { d, ts: t + randInt(2, 15) * MIN, n: randInt(1, 3), gap: [30, 240] });
  }

  // special days
  const ev = (name, h) => { const ts = start + (h + rnd()) * HOUR; if (ts < nowLimit) playEvent(name, d, ts); };
  if (dom === 1) { ev("lbReset", 9); ev("lbReset", 15); }
  if (month === 9 && dom === 31) { ev("halloween", 12); ev("halloween", 16); }
  if (month === 10 && dom === fourthThursdayOfNov(date.getUTCFullYear())) ev("thanksgiving", 14);
  if (month === 10 && dom === fourthThursdayOfNov(date.getUTCFullYear()) + 1) { ev("blackFriday", 11); ev("blackFriday", 15); }
  if (month === 11 && dom >= 4 && chance(0.4)) ev("xmas", randInt(10, 16));
  if (d === legendDay) ev("legend", 10);
  if (d === incidentDay) ev("incident", 11);
  if (!stream && !isToday && chance(0.55)) ev("noStream", 18.5);
  if (isToday) {
    // keep the chat warm right up to "now"
    const ts1 = NOW - randRange(70, 110) * MIN;
    const ts2 = NOW - randRange(14, 40) * MIN;
    const c1 = pick(["slots", "lb", "off", "dayroast"]);
    playThread(chooseThread(c1), { d, ts: ts1, ctxName: c1, gap: [20, 120] });
    const c2 = pick(["slots", "off", "dayroast", "rafday"]);
    playThread(chooseThread(c2), { d, ts: ts2, ctxName: c2, gap: [15, 90] });
  }
}

function streamNight(day, scale) {
  const { d, start, mood, raffle } = day;
  const S = start + randRange(18.4, 20.6) * HOUR;
  const D = randRange(2.6, 5) * HOUR;
  const end = S + D;
  const streamSlot = slotName();
  const target = Math.round(randInt(30, 66) * scale * (mood === "legend" ? 1.6 : 1));
  const before = messages.length;

  // pre-stream
  let t = S - randRange(25, 80) * MIN;
  if (chance(0.6)) t = playThread(chooseThread("pre"), { d, ts: t, ctxName: "pre", gap: [20, 150] });
  if (chance(0.7)) t = playBurst("pre", { d, ts: t + randInt(1, 6) * MIN, n: randInt(1, 4), gap: [20, 120] });

  // going live
  t = S + randInt(10, 90) * 1000;
  if (chance(0.55)) t = playThread(chooseThread("live"), { d, ts: t, ctxName: "live", gap: [3, 20] });
  t = playBurst("live", { d, ts: t + 8000, n: randInt(3, 8), gap: [3, 18] });
  if (d === micDay) t = playEvent("micBroke", d, t + 4 * MIN, [4, 25]);

  // main
  const w = {
    good: { stream: 0.24, roast: 0.17, hype: 0.15, loss: 0.08, burst: 0.36 },
    bad: { stream: 0.24, roast: 0.22, hype: 0.04, loss: 0.17, burst: 0.33 },
    mixed: { stream: 0.24, roast: 0.19, hype: 0.09, loss: 0.12, burst: 0.36 },
    legend: { stream: 0.2, roast: 0.14, hype: 0.22, loss: 0.06, burst: 0.38 },
    incident: { stream: 0.2, roast: 0.24, hype: 0.01, loss: 0.25, burst: 0.3 },
  }[mood];
  let raffleDone = !raffle;
  let currentSlot = streamSlot;
  t += randInt(3, 9) * MIN;
  while (t < end - 15 * MIN && messages.length - before < target) {
    if (chance(0.18)) currentSlot = slotName();
    const scene = newScene(currentSlot);
    if (!raffleDone && t > S + D * 0.55) {
      raffleDone = true;
      t = playThread(chooseThread("raffle"), { d, ts: t, ctxName: "stream", gap: [8, 45], scene });
      if (chance(0.5)) t = playThread(chooseThread("raffle"), { d, ts: t + randInt(2, 6) * MIN, ctxName: "stream", gap: [6, 35], scene });
      t += randInt(2, 8) * MIN;
      continue;
    }
    const seg = weighted(Object.keys(w), (k) => w[k]);
    if (seg === "burst") {
      const burstCtx = weighted(["stream", "hype", "loss"], (c) => (c === "stream" ? 0.7 : c === "hype" ? w.hype : w.loss));
      if (burstCtx === "hype" && chance(0.5)) {
        t = playBurst("stream", { d, ts: t, n: randInt(1, 2), gap: [5, 20], scene });
      }
      t = playBurst(burstCtx, { d, ts: t + 4000, n: randInt(3, burstCtx === "hype" ? 10 : 7), gap: burstCtx === "hype" ? [2, 10] : [5, 40], scene, rxChance: burstCtx === "hype" ? 0.12 : 0.04 });
    } else {
      t = playThread(chooseThread(seg), { d, ts: t, ctxName: seg, gap: seg === "hype" ? [2, 12] : [6, 45], scene });
      if (seg === "hype" && chance(0.6)) t = playBurst("hype", { d, ts: t + 3000, n: randInt(3, 8), gap: [2, 9], scene, rxChance: 0.15 });
    }
    // spread the remaining chatter over the remaining stream time (no dead hour before the outro)
    const remainingMsgs = Math.max(1, target - (messages.length - before));
    const avgGap = (end - 15 * MIN - t) / Math.max(1, remainingMsgs / 5);
    t += Math.min(25 * MIN, Math.max(1 * MIN, avgGap)) * randRange(0.5, 1.4);
  }

  // end of stream
  t = Math.max(t + 2 * MIN, end);
  if (chance(0.5)) t = playThread(chooseThread("end"), { d, ts: t, ctxName: "end", gap: [10, 70] });
  t = playBurst("end", { d, ts: t + 20000, n: randInt(2, 6), gap: [15, 90] });
  if (chance(0.45)) playBurst("night", { d, ts: t + randRange(20, 140) * MIN, n: randInt(1, 4), gap: [60, 500] });
}

function generate(scale) {
  messages.length = 0;
  usage.clear();
  poolUse.clear();
  recentPoolLines.length = 0;
  for (const day of plan) {
    offlineDay(day, scale);
    if (day.stream) streamNight(day, scale);
  }
}

let scale = 1;
generate(scale);
for (let i = 0; i < 6 && messages.length < TARGET_MIN; i++) {
  scale *= (TARGET_MIN * 1.08) / Math.max(1, messages.length);
  seed = 0x6b64656e + i + 1;
  generate(scale);
}

// order + clean up: never in the future, strictly increasing timestamps, replies after their target
messages.sort((a, b) => a.ts - b.ts);
const cutoff = NOW - 2 * MIN;
const finalMsgs = messages.filter((m) => m.ts <= cutoff);
for (let i = 1; i < finalMsgs.length; i++) {
  if (finalMsgs[i].ts <= finalMsgs[i - 1].ts) finalMsgs[i].ts = finalMsgs[i - 1].ts + randInt(1, 4) * 1000;
}
finalMsgs.forEach((m, i) => { m.id = ID_BASE + i; });
const kept = new Set(finalMsgs);
for (const m of finalMsgs) if (m.replyTo && !kept.has(m.replyTo)) m.replyTo = null;

// pinned welcome note at the very start of the history
const firstTs = finalMsgs[0].ts - 3 * HOUR;
const welcome = {
  id: ID_BASE - 1, ts: firstTs, author: BY_NAME.get("vault_raider"),
  content: "Welcome to Ref Chat! Keep it fun: roast kdeen (lovingly), no begging, no spam links. Raffle + leaderboard info is on the site.",
  media: null, replyTo: null, mentions: [], reactions: [],
};
addReactions(welcome, "love", 6);
finalMsgs.unshift(welcome);

// ---------------------------------------------------------------- SQL
const q = (v) => (v === null || v === undefined ? "NULL" : typeof v === "number" ? String(v) : `'${String(v).replace(/'/g, "''")}'`);
const out = [];
const firstId = finalMsgs[0].id;
const lastId = finalMsgs[finalMsgs.length - 1].id;
out.push(`-- 0030_ref_chat_seed_history.sql: Simulated Ref Chat history (${finalMsgs.length} messages over ~${DAYS} days).`);
out.push(`-- Generated by scripts/ref-chat-seed/build.mjs. All rows are is_simulated = 1 (Admin "Clear simulated" removes them).`);
out.push(`-- Message ids ${firstId}..${lastId}. Timestamps end at build time and are shifted forward by whole days below.`);
out.push("");

const newPersonas = PERSONAS.filter((p) => !["slot_wizard", "neon_ace", "vault_raider", "moon_spinner", "lucky_seven", "highroller_x", "crimson_dice", "turbo_bet"].includes(p.name));
for (const p of newPersonas) {
  out.push(`INSERT INTO ref_chat_personas (name, avatar_url, color, badge, created_at)
SELECT ${q(p.name)}, '', ${q(p.color)}, ${q(p.badge)}, ${dayStart(0)}
WHERE NOT EXISTS (SELECT 1 FROM ref_chat_personas WHERE LOWER(name) = LOWER(${q(p.name)}));`);
}
out.push("");

const COLS = "id, person_id, is_simulated, author_name, author_avatar, author_color, author_badge, content, pinned, created_at, reply_to_id, reply_author_name, reply_author_avatar, reply_author_color, reply_preview, media_url, media_kind, media_alt, mentions_json";
for (let i = 0; i < finalMsgs.length; i += 40) {
  const rows = finalMsgs.slice(i, i + 40).map((m) => {
    const r = m.replyTo;
    return `(${[
      m.id, "NULL", 1, q(m.author.name), "''", q(m.author.color), q(m.author.badge), q(m.content), 0, m.ts,
      r ? r.id : "NULL", q(r ? r.author.name : ""), "''", q(r ? r.author.color : ""), q(r ? buildPreview(r.content, r.media) : ""),
      q(m.media ? m.media.url : ""), q(m.media ? m.media.kind : ""), q(m.media ? m.media.alt : ""), q(JSON.stringify(m.mentions)),
    ].join(", ")})`;
  });
  out.push(`INSERT OR IGNORE INTO ref_chat_messages (${COLS}) VALUES\n${rows.join(",\n")};`);
}
out.push("");

const reactionRows = [];
for (const m of finalMsgs) {
  for (const r of m.reactions) {
    const [key, label, code] = REACTIONS[r.kind];
    for (const actor of r.actors) {
      reactionRows.push(`(${[m.id, q(key), q(label), q(twemojiUrl(code)), q(`sim:${actor.toLowerCase()}`), "NULL", q(actor), r.ts].join(", ")})`);
    }
  }
}
for (let i = 0; i < reactionRows.length; i += 80) {
  out.push(`INSERT OR IGNORE INTO ref_chat_reactions (message_id, reaction_key, reaction_label, reaction_url, actor_key, person_id, author_name, created_at) VALUES\n${reactionRows.slice(i, i + 80).join(",\n")};`);
}
out.push("");

const shift = `(MAX(0, (CAST(strftime('%s', 'now') AS INTEGER) * 1000 - ${NOW}) / ${DAY}) * ${DAY})`;
out.push(`UPDATE ref_chat_messages SET created_at = created_at + ${shift} WHERE id BETWEEN ${firstId} AND ${lastId} AND is_simulated = 1;`);
out.push(`UPDATE ref_chat_reactions SET created_at = created_at + ${shift} WHERE message_id BETWEEN ${firstId} AND ${lastId} AND actor_key LIKE 'sim:%';`);
out.push(`UPDATE ref_chat_messages SET pinned = 1 WHERE id = ${welcome.id} AND NOT EXISTS (SELECT 1 FROM ref_chat_messages WHERE pinned = 1 AND id <> ${welcome.id});`);
out.push("");

writeFileSync(OUT_SQL, out.join("\n"), "utf8");

// ---------------------------------------------------------------- stats / preview
const media = finalMsgs.filter((m) => m.media).length;
const replies = finalMsgs.filter((m) => m.replyTo).length;
const withRx = finalMsgs.filter((m) => m.reactions.length).length;
const authors = new Map();
for (const m of finalMsgs) authors.set(m.author.name, (authors.get(m.author.name) || 0) + 1);
const contents = new Map();
for (const m of finalMsgs) if (m.content) contents.set(m.content, (contents.get(m.content) || 0) + 1);
const dupes = [...contents.entries()].filter(([, c]) => c > 1).sort((a, b) => b[1] - a[1]);
console.log(`messages: ${finalMsgs.length} (streams: ${plan.filter((p) => p.stream).length}, scale ${scale.toFixed(2)})`);
console.log(`media: ${media}, replies: ${replies}, with reactions: ${withRx}, reaction rows: ${reactionRows.length}`);
console.log(`first: ${new Date(finalMsgs[0].ts).toISOString()}  last: ${new Date(finalMsgs[finalMsgs.length - 1].ts).toISOString()}`);
console.log(`unique texts: ${contents.size}, top repeats: ${dupes.slice(0, 12).map(([t, c]) => `${c}x "${t}"`).join(", ")}`);
console.log(`top authors: ${[...authors.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([n, c]) => `${n}:${c}`).join(" ")}`);
console.log(`sql: ${OUT_SQL} (${Math.round(out.join("\n").length / 1024)} KB)`);

if (PREVIEW) {
  mkdirSync(dirname(OUT_PREVIEW), { recursive: true });
  const lines = finalMsgs.map((m) => {
    const time = new Date(m.ts).toISOString().replace("T", " ").slice(0, 16);
    const reply = m.replyTo ? ` ↪ ${m.replyTo.author.name}: "${buildPreview(m.replyTo.content, m.replyTo.media).slice(0, 40)}"` : "";
    const med = m.media ? ` [${m.media.kind}:${m.media.alt}]` : "";
    const rx = m.reactions.length ? `  {${m.reactions.map((r) => `${r.kind}×${r.actors.length}`).join(" ")}}` : "";
    return `${time} ${m.author.badge ? `[${m.author.badge}] ` : ""}${m.author.name}: ${m.content}${med}${reply}${rx}`;
  });
  writeFileSync(OUT_PREVIEW, lines.join("\n"), "utf8");
  console.log(`preview: ${OUT_PREVIEW}`);
}

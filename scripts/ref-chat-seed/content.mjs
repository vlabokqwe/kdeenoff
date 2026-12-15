/**
 * Original lines for the simulated Ref Chat history.
 *
 * Placeholders, filled by build.mjs:
 *   {slot} {slot2}  slot names           {kd}     a nickname for the streamer
 *   {lowx} {midx} {bigx}  multipliers    {amt} {bigamt} {loss}  money
 *   {nb}   bonus count                   {n}      small number
 *   {@}    @mention of someone active    {food} {game} {show} {team} {city}
 *   {a|b|c}  pick one variant
 * Media markers (whole message or appended): [gif:mood] animated 7TV emote, [st:mood] sticker.
 */

export const SLOTS = [
  "Gates of Olympus", "Gates of Olympus 1000", "Sweet Bonanza", "Sweet Bonanza 1000", "Sugar Rush 1000",
  "Starlight Princess 1000", "Wanted Dead or a Wild", "Le Bandit", "Le Pharaoh", "Big Bass Splash",
  "The Dog House Megaways", "Zeus vs Hades", "Mental", "San Quentin", "Fire in the Hole 3", "Chaos Crew 2",
  "RIP City", "Dork Unit", "Hand of Anubis", "Duel at Dawn", "Toshi Video Club", "Money Train 4",
  "Fruit Party", "Madame Destiny Megaways", "Wild West Gold", "Brute Force", "Danny Dollar", "Tombstone RIP",
  "Retro Tapes", "Sugar Rush", "Gems Bonanza", "Wisdom of Athena", "Cash Crew", "Rotten", "Mental 2",
  "Bonanza Billion", "Book of Dead", "Fire Portals", "Dead Canary", "Beam Boys",
];
export const SLOT_SHORT = {
  "Gates of Olympus": ["olympus", "zeus", "gates"], "Gates of Olympus 1000": ["olympus 1000", "zeus 1000"],
  "Sweet Bonanza": ["bonanza", "sweet bonanza"], "Sweet Bonanza 1000": ["bonanza 1000"], "Sugar Rush 1000": ["sugar rush 1000", "sugar 1000"],
  "Starlight Princess 1000": ["starlight", "princess 1000"], "Wanted Dead or a Wild": ["wanted", "wanted dead"],
  "Le Bandit": ["le bandit", "the raccoon slot"], "Le Pharaoh": ["le pharaoh"], "Big Bass Splash": ["big bass", "the fish slot"],
  "The Dog House Megaways": ["dog house", "doghouse"], "Fire in the Hole 3": ["fith 3", "fire in the hole"], "Chaos Crew 2": ["chaos crew"],
  "Money Train 4": ["money train", "mt4"], "Madame Destiny Megaways": ["madame destiny"], "Hand of Anubis": ["anubis"],
};

export const NICKS = ["kdeen", "kdeen", "kdeen", "kdeenoff", "kd", "bro", "our guy", "the monkey", "big k", "streamer"];
export const FOODS = ["pizza", "kebab", "sushi", "burger", "pasta", "shawarma", "tacos", "instant noodles", "cereal at 2am", "a sad sandwich", "pelmeni", "wings"];
export const GAMES = ["cs2", "valorant", "fortnite", "rocket league", "fifa", "elden ring", "minecraft", "league", "warzone", "gta online", "apex", "tarkov"];
export const SHOWS = ["breaking bad", "the boys", "one piece", "attack on titan", "the office", "peaky blinders", "squid game", "invincible", "stranger things"];
export const TEAMS = ["arsenal", "madrid", "barca", "city", "united", "liverpool", "chelsea", "bayern", "psg", "inter"];
export const CITIES = ["london", "toronto", "berlin", "dubai", "warsaw", "new york", "manchester", "lisbon", "melbourne", "prague", "amsterdam", "texas"];

/** Mood -> emote names (resolved to real 7TV / sticker URLs in build.mjs). */
export const MOODS = {
  hype: ["LETSGO", "PogU", "POGGERS", "Clap", "peepoClap", "OOOO", "NOWAYING", "WICKED", "GIGACHAD", "EZ", "Pog"],
  laugh: ["KEKW", "OMEGALUL", "LULW", "pepeLaugh", "ICANT", "KEKL", "peepoGiggles", "xdd"],
  sad: ["Sadge", "PepeHands", "widepeepoSad", "peepoSad", "FeelsBadMan", "noooo", "Deadge", "blobcatcry", "blobsob"],
  fear: ["monkaS", "monkaW", "monkaGIGA", "monkaHmm", "blobcatscared"],
  cope: ["Copium", "COPIUM", "Clueless", "Prayge", "Aware"],
  wait: ["Waiting", "PauseChamp", "TeaTime", "Chatting", "blobcatcoffee"],
  rage: ["RAGEY", "Madge", "peepoRiot", "pepeMeltdown", "blobangery"],
  gamba: ["GAMBA", "GAMBACHAMP", "pepeCoin"],
  sus: ["Susge", "Stare", "HUH", "Erm", "Hmm", "blobcatthink"],
  happy: ["Gladge", "widepeepoHappy", "FeelsOkayMan", "Okayge", "peepoShy", "blobcatheart", "FeelsStrongMan"],
  vibe: ["catJAM", "pepeJAM", "ratJAM", "PepePls", "AlienPls", "pepeD"],
  based: ["BASED", "hesRight", "GIGACHAD", "NODDERS"],
  no: ["NOPERS", "blobnogood"],
  sleep: ["Bedge", "comfyslep", "blobcatcomfy"],
  dead: ["Deadge", "blobcatdead", "ICANT", "blobcatmelt"],
  shock: ["NOWAYING", "monkaW", "blobcatshocked", "HUH", "WAYTOODANK"],
  kappa: ["Kappa", "Jebaited", "Smoge"],
};

/** Quick single lines per context, used as filler during bursts. */
export const POOLS = {
  pre: [
    "is he streaming today?", "stream today or nah", "{kd} live at {7|8|9}?", "he posted on x, live soon",
    "waiting room [gif:wait]", "any news on stream tonight", "chat is he late again", "{kd} said 10 minutes. 40 minutes ago",
    "warming up the copium for tonight", "who's here early", "early gang", "first", "ready for the hunt tonight",
    "if he opens with {slot} again i'm leaving (i'm not)", "pre-stream chat is the best chat", "[st:wait]",
    "tonight's the night, i can feel it", "the 'starting soon' screen is my favorite slot", "he's in the shower probably",
    "imagine he's actually on time today", "late streamer arc continues", "bonus hunt tonight?? pls",
    "refreshing kick every 2 minutes", "he's never on time and we're always early, who's the problem", "evening chat",
    "how's everyone's day", "just got home, perfect timing", "let's go tonight", "hope he does {slot} tonight",
  ],
  live: [
    "WE'RE LIVE", "he's live!!", "LIVE LIVE LIVE", "letsgooo [gif:hype]", "first", "yoooo", "hi {kd}", "we are so back",
    "{kd} wake up you're live", "LETSGO", "mic is muted? no ok we're good", "volume is low", "audio is good now",
    "hello chat hello {kd}", "lets get this bread", "[gif:hype]", "[gif:vibe]", "who's ready to lose money vicariously",
    "the face of a man about to buy 40 bonuses", "he looks well rested today, that's scary", "fresh haircut? 👀",
    "what's the start", "what's the starting balance", "how much is the hunt tonight", "chat behave he's live",
    "just got the notification", "notification gang", "made it on time for once", "hi everyone", "evening chat",
    "ok we're back", "the intro song 🔥", "good luck tonight {kd}", "gl kdeen", "gl gl", "he's smiling, uh oh",
  ],
  stream: [
    "lmao", "lmaooo", "KEKW", "bro", "nah", "💀", "W", "L", "true", "real", "fr", "no way", "ok", "gg", "😭",
    "chat is cooking today", "this chat is unhinged", "who's here from the raffle", "hi chat", "what slot is this",
    "what's the bet size", "1 more", "buy it", "dont buy it", "he's gonna buy it", "he bought it 💀",
    "the music today 🔥", "what song is this", "stream lagging for anyone else?", "lag is gone now",
    "{kd} read chat", "he never reads chat", "he read my message!! i'm famous", "{kd} say hi to my mom",
    "what's the balance now", "balance check?", "is he up or down", "he's down bad", "he's up actually",
    "[st:laugh]", "[st:sus]", "[gif:gamba]", "[st:fear]", "[gif:vibe]", "[st:cope]", "[st:wait]",
    "this is the slot that took my last deposit", "i'd have stopped 3 bonuses ago", "he's in the zone",
    "{@} you seeing this", "{@} told you", "where's {@} tonight", "chat moves fast today", "slow down chat",
    "gamba time", "the spins are spinning", "this one feels good", "this one feels bad", "something's coming",
    "i trust the process", "what process", "chill session", "nothing chill about this session",
    "turbo pls", "why is he not on turbo", "he looks stressed", "he looks way too calm, suspicious",
    "the 'calm before the storm' face", "my heart can't take this", "monkaS bet size", "[gif:sus]",
    "what's the rtp on this one", "who picked this slot", "chat picked this slot, chat's fault", "W chat",
    "L slot", "W slot", "it's giving 2x", "it's giving dead bonus", "lowkey decent", "highkey trash",
    "i've been here 3 hours, send help", "work tomorrow but this is more important", "one more bonus then sleep",
  ],
  hype: [
    "WHAT", "NO WAY", "NO SHOT", "LETS GOOOO", "HOLY", "OMG", "W", "WWWWWW", "CLIP IT", "SOMEONE CLIP THAT",
    "NAHHH", "HE DID IT", "MONSTER", "INSANE", "I'M SHAKING", "WAIT WHAT", "THATS CRAZY", "BIG", "HUGE",
    "[gif:hype]", "[gif:hype]", "[st:shock]", "[gif:vibe]", "CASH OUT", "BUY ANOTHER ONE", "THE COMEBACK",
    "we eating tonight", "that's the one", "i literally stood up", "chat we're so back", "my neighbours heard me",
    "{kd} hasn't stopped screaming", "the scream 😭", "his face 💀", "he's speechless", "raffle money secured",
    "{bigx}!!!", "{bigx} LETS GO", "that's a {bigamt} hit", "retire now", "frame this one",
  ],
  loss: [
    "oof", "brutal", "rip", "💀💀", "😭", "nooo", "pain", "rigged (jk)", "unlucky", "it's so over", "sadge",
    "[st:sad]", "[st:sad]", "[st:dead]", "[st:cope]", "[gif:cope]", "[st:laugh]", "{lowx} 💀", "{lowx}...",
    "that bonus was a war crime", "that's not a bonus that's a tax", "dead spins simulator",
    "he's gonna buy another one", "he's buying another one isn't he", "stop loss? never heard of it",
    "this slot hates him personally", "the slot gods are angry tonight", "it's okay he's 'warming up'",
    "can't watch, too painful", "this is a horror stream now", "who chose this slot", "rigged against monkeys",
    "the copium is running low", "we need a raffle to recover emotionally", "sending thoughts and prayers",
  ],
  end: [
    "gn chat", "gn {kd}", "good stream", "gs gs", "W stream", "fun one tonight", "that was a ride",
    "he ended on a {lowx} 💀", "ended on a dead bonus as tradition", "same time tomorrow?", "gn everyone",
    "ty for the stream", "back to reality", "now i have to sleep and i'm wired", "[st:sleep]",
    "best stream this week", "that last bonus will haunt me", "who's staying up", "see you tomorrow chat",
    "good one tonight", "he survived another stream", "balance survived... barely", "the outro music hits after a session like that",
    "i need therapy after that stream", "what a rollercoaster", "ty kdeen, gn", "gn, dream of scatters", "rest well, balance",
    "sleep time, see yall tomorrow", "ended with a smile at least", "he ended before the balance did, growth",
  ],
  gm: [
    "gm chat", "gm", "gm degenerates", "morning", "gm gm", "good morning everyone", "gm, who's awake",
    "gm ☕", "morning chat, anything happen after stream?", "gm, still thinking about last night's bonus",
    "gm from {city}", "[st:happy]", "coffee first then leaderboard", "morning, anyone watch the vod",
  ],
  night: [
    "gn chat", "anyone still up", "3am gang", "can't sleep", "night shift chat", "[st:sleep]",
    "i should sleep", "it's {2|3|4|5}am and i'm here", "night owls rise", "chat dead rn", "quiet in here",
    "who else can't sleep", "vod at 2am hits different", "insomnia gang checking in", "the 3am thoughts are not good thoughts",
    "rewatching the clip from tonight instead of sleeping", "one more video then bed", "why is this chat more active than my group chat",
  ],
  day: [
    "lol", "true", "facts", "real", "lmao", "fr", "same", "W", "💀", "😭", "[st:laugh]", "[st:happy]", "[st:sus]",
    "chat is slow today", "waiting for stream like", "anyone know if he's streaming tonight", "bored at work",
    "just checked the lb, i'm not ok", "who's around", "hello?", "hi chat", "back", "what did i miss",
    "nothing ever happens in here before 6pm", "this chat at 2pm is a ghost town", "anyone here?", "yo",
    "lunch break gang", "so tired today", "countdown to stream", "{@} you good?", "{@} where were you last night",
  ],
};

/**
 * Scripted mini-conversations. [role, text, opts]
 *   role: A/B/C/D random regulars, K = kdeenoff, M = a mod
 *   opts.r = index of the line this one replies to, opts.m = ping the replied author,
 *   opts.rx = reaction mood for this message ("hype" | "laugh" | "love" | "sad" | "fire")
 */
export const THREADS = [
  // ---------------- pre-stream ----------------
  { ctx: "pre", lines: [["A", "is he streaming tonight?"], ["B", "should be, he posted on x earlier", { r: 0 }], ["A", "W"]] },
  { ctx: "pre", lines: [["A", "{kd} said live at {8|9} right"], ["B", "yeah but you know how his clock works"], ["C", "kdeen time = real time + 40 min", { rx: "laugh" }], ["A", "true [st:laugh]"]] },
  { ctx: "pre", lines: [["A", "what are we opening with tonight"], ["B", "{slot} for sure"], ["C", "nah he's gonna do a bonus hunt, it's been a while"], ["B", "he did a hunt 2 days ago lol"], ["C", "exactly, been a while"]] },
  { ctx: "pre", lines: [["A", "predictions for tonight"], ["B", "he opens with {slot}, buys {nb} bonuses, gets one {midx}, says 'decent'"], ["C", "too accurate", { r: 1 }], ["D", "you forgot 'one last bonus' x10", { rx: "laugh" }]] },
  { ctx: "pre", lines: [["A", "who's ready"], ["B", "born ready"], ["C", "copium loaded [gif:cope]"], ["A", "lets goo"]] },
  { ctx: "pre", lines: [["A", "starting soon screen been up for 20 min [st:wait]"], ["B", "he's making a coffee, relax"], ["C", "he's making a whole breakfast at this point"]] },
  { ctx: "pre", lines: [["A", "anyone know if there's a raffle tonight"], ["M", "check the raffles page, it's all there"], ["A", "ty", { r: 1 }]] },
  { ctx: "pre", lines: [["A", "i have a feeling tonight's the {slot} max win"], ["B", "you say that every night"], ["A", "and one day i'll be right", { rx: "laugh" }]] },
  { ctx: "pre", lines: [["A", "stream notification just went off"], ["B", "false alarm, it's the starting soon screen"], ["C", "the starting soon screen is a stream too if you believe"]] },
  { ctx: "pre", lines: [["A", "what time is stream for you guys"], ["B", "{8|9|10}pm"], ["C", "3am 💀"], ["D", "lunch time lol"]] },
  { ctx: "pre", lines: [["A", "bets on the first slot"], ["B", "{slot}"], ["C", "{slot2}"], ["D", "bonus hunt list first"], ["A", "we'll see"]] },

  // ---------------- going live ----------------
  { ctx: "live", lines: [["A", "HE'S LIVE"], ["B", "[gif:hype]"], ["C", "yooo"], ["D", "lets goo chat"]] },
  { ctx: "live", lines: [["A", "we're live boys"], ["B", "first"], ["C", "second"], ["D", "who cares about first 💀"]] },
  { ctx: "live", lines: [["A", "his mic is so loud today"], ["B", "nah it's fine for me"], ["A", "ok it got fixed"]] },
  { ctx: "live", lines: [["A", "he's wearing the hoodie again"], ["B", "lucky hoodie"], ["C", "that hoodie has never been lucky once", { rx: "laugh" }]] },
  { ctx: "live", lines: [["A", "what's the start balance"], ["B", "didn't say yet"], ["C", "he's hiding it, means it's big"], ["D", "or embarrassing"]] },
  { ctx: "live", lines: [["K", "yo chat, we're live 🐒"], ["A", "YOOO KDEEN"], ["B", "hi king"], ["C", "you're late"], ["K", "i'm never late, the stream is early"], ["D", "kdeen logic [st:laugh]", { rx: "laugh" }]] },
  { ctx: "live", lines: [["K", "chill stream today, no crazy bets"], ["A", "clip this for later"], ["B", "'chill stream' 💀"], ["C", "we've heard this one before", { rx: "laugh" }]] },
  { ctx: "live", lines: [["A", "he looks happy, he must have won off stream"], ["B", "or he's about to lose on stream"], ["C", "balance"]] },
  { ctx: "live", lines: [["A", "new overlay?"], ["B", "looks clean"], ["C", "overlay up, balance down"], ["D", "💀"]] },
  { ctx: "live", lines: [["K", "what's up chat, how was your day"], ["A", "better than your bonuses will be"], ["B", "LMAO", { rx: "laugh" }], ["K", "we'll see about that"], ["C", "famous last words"]] },
  { ctx: "live", lines: [["A", "stream title says 'chill session'"], ["B", "nothing about this will be chill"], ["C", "chill until the first bonus buy"]] },

  // ---------------- mid stream: general ----------------
  { ctx: "stream", lines: [["A", "what slot is this"], ["B", "{slot}", { r: 0 }], ["A", "never played it, any good?"], ["C", "if you like losing money, yes"]] },
  { ctx: "stream", lines: [["A", "what's the bet"], ["B", "{amt} a spin i think"], ["C", "casual"], ["A", "casual for him, rent for me"]] },
  { ctx: "stream", lines: [["A", "{kd} turn the music up"], ["B", "no turn it down"], ["C", "democracy says leave it"], ["A", "democracy is rigged like this slot"]] },
  { ctx: "stream", lines: [["A", "stream lagging for anyone else?"], ["B", "nope fine here"], ["C", "refresh fixed it for me"], ["A", "ok yeah refresh worked", { r: 2 }]] },
  { ctx: "stream", lines: [["A", "how long has he been on {slot}"], ["B", "like 40 min"], ["C", "40 min of pain"], ["D", "and 2 decent bonuses, be fair"], ["C", "2 decent in 40 min is pain"]] },
  { ctx: "stream", lines: [["A", "chat which slot next"], ["B", "{slot}"], ["C", "{slot2}"], ["D", "{slot}"], ["A", "{slot} wins, democracy"]] },
  { ctx: "stream", lines: [["A", "first time catching the stream live, chat is crazy"], ["B", "welcome to the asylum"], ["C", "welcome, the copium is free [gif:cope]"], ["A", "lmao ty"]] },
  { ctx: "stream", lines: [["A", "{kd} what's the plan tonight"], ["K", "hunt then some buys, maybe raffle"], ["B", "'maybe raffle' 👀"], ["C", "he said maybe raffle, i'm staying"]] },
  { ctx: "stream", lines: [["A", "who's watching from {city}"], ["B", "{city} here"], ["C", "{city}"], ["D", "{city}, it's 3am, help"]] },
  { ctx: "stream", lines: [["A", "how many bonuses in the hunt"], ["B", "{nb}"], ["C", "break even?"], ["B", "like {midx} average i think"], ["C", "we're cooked [st:dead]"]] },
  { ctx: "stream", lines: [["A", "he's been quiet for 5 minutes"], ["B", "that's the 'i'm losing' silence"], ["C", "nah that's the 'i'm about to buy a 2k bonus' silence"], ["D", "both"]] },
  { ctx: "stream", lines: [["A", "this game is so loud"], ["B", "the music on {slot} lives in my head rent free"], ["C", "i hear it in my sleep"]] },
  { ctx: "stream", lines: [["A", "anyone else here just for chat"], ["B", "chat > stream"], ["C", "don't let him see this"], ["K", "i see everything"], ["D", "OMEGALUL caught", { rx: "laugh" }]] },
  { ctx: "stream", lines: [["A", "{kd} turbo on please"], ["B", "he can't hear you"], ["A", "{kd} TURBO"], ["C", "he turned it on 👀"], ["A", "i have power"]] },
  { ctx: "stream", lines: [["A", "this bonus feels different"], ["B", "you say that every bonus"], ["A", "and this time i mean it"], ["C", "{lowx}"], ["A", "never mind [st:sad]"]] },
  { ctx: "stream", lines: [["A", "can we get a W in chat for the mods"], ["B", "W mods"], ["C", "W"], ["M", "ty chat, still not unbanning anyone"]] },
  { ctx: "stream", lines: [["A", "he's hydrating, good sign"], ["B", "water before big buys, it's tradition"], ["C", "that's an energy drink bro"]] },
  { ctx: "stream", lines: [["A", "what's his record on this slot"], ["B", "like {bigx} i think"], ["C", "that was months ago, been dead since"], ["B", "it's due then"], ["D", "that's not how it works 💀"]] },
  { ctx: "stream", lines: [["A", "chat if he hits this i'm buying {food}"], ["B", "you're not getting {food}"], ["A", "rip my {food}"]] },
  { ctx: "stream", lines: [["A", "i set an alarm for this stream"], ["B", "dedication"], ["C", "you should set an alarm to stop gambling 💀"], ["A", "ouch", { rx: "laugh" }]] },
  { ctx: "stream", lines: [["A", "is it just me or is chat extra toxic tonight"], ["B", "toxic? we're just honest"], ["C", "honesty hurts kdeen's feelings"], ["K", "my feelings are fine, my balance is not"], ["D", "LMAO", { rx: "laugh" }]] },
  { ctx: "stream", lines: [["A", "someone explain this slot to me"], ["B", "you lose money but in a fun way"], ["C", "multipliers drop, sometimes they stack, mostly they don't"], ["A", "got it ty"]] },
  { ctx: "stream", lines: [["A", "{kd} how much you down"], ["K", "we don't talk about that"], ["B", "that means a lot", { rx: "laugh" }], ["C", "we're cooked chat"]] },
  { ctx: "stream", lines: [["A", "he switched slots, the last one must have hurt"], ["B", "{slot} didn't pay so now we try {slot2}"], ["C", "the circle of life"]] },
  { ctx: "stream", lines: [["A", "doing my own spins while watching, synchronised losing"], ["B", "same lol"], ["C", "this is the way"], ["D", "how are you doing"], ["A", "worse than him somehow"]] },

  // ---------------- big win ----------------
  { ctx: "hype", lines: [["A", "WAIT"], ["B", "NO WAY [gif:hype]"], ["C", "{bigx}!!!!", { rx: "hype" }], ["D", "CLIP IT"], ["A", "I'M SCREAMING"]] },
  { ctx: "hype", lines: [["A", "THE MULTIS"], ["B", "KEEP GOING"], ["C", "ONE MORE"], ["D", "HOLY {bigx}", { rx: "fire" }], ["B", "[gif:hype]"]] },
  { ctx: "hype", lines: [["A", "he's not even talking 💀"], ["B", "speechless kdeen is rare"], ["C", "frame it"], ["K", "chat... CHAT"], ["D", "HE'S BACK [gif:hype]", { rx: "hype" }]] },
  { ctx: "hype", lines: [["A", "{bigamt} hit"], ["B", "raffle money!!"], ["C", "raffle money raffle money raffle money"], ["D", "he heard us 👀"], ["K", "ok ok bigger raffle this week, calm down"], ["A", "W STREAMER", { rx: "love" }]] },
  { ctx: "hype", lines: [["A", "THE COMEBACK IS REAL"], ["B", "i said next one pays"], ["C", "you say that every time"], ["B", "and today i was right [gif:based]"]] },
  { ctx: "hype", lines: [["A", "{bigx} on {slot} 😭"], ["B", "he's been chasing that for weeks"], ["C", "persistence pays (sometimes)"], ["D", "don't teach him that lesson 💀", { rx: "laugh" }]] },
  { ctx: "hype", lines: [["A", "cash out now", { rx: "laugh" }], ["B", "he's never cashing out"], ["C", "he's already looking at the bonus buy button"], ["D", "he's buying another one isn't he"], ["E", "he bought it [st:dead]"]] },
  { ctx: "hype", lines: [["A", "THAT SCREAM"], ["B", "my ears 😭"], ["C", "neighbors called the cops"], ["D", "worth it [gif:hype]"]] },
  { ctx: "hype", lines: [["A", "chat is that a top 5 hit ever on stream"], ["B", "top 3 easy"], ["C", "the {slot2} one was bigger"], ["B", "nah this is bigger"], ["C", "ok fair"]] },
  { ctx: "hype", lines: [["A", "i literally just tuned in, what happened"], ["B", "{bigx} on {slot}"], ["A", "and i missed it 😭"], ["C", "check the clips"], ["A", "never leaving stream again"]] },

  // ---------------- brutal loss ----------------
  { ctx: "loss", lines: [["A", "{lowx}"], ["B", "💀"], ["C", "that bonus was a war crime"], ["D", "next one pays trust"], ["A", "it never pays"]] },
  { ctx: "loss", lines: [["A", "how many dead bonuses in a row is that"], ["B", "i lost count after 6"], ["C", "7"], ["D", "8 now [st:dead]"]] },
  { ctx: "loss", lines: [["A", "he bought the super bonus and got {lowx}"], ["B", "the slot just laughed at him"], ["C", "kdeen vs {slot}: 0-12"], ["D", "this rivalry is getting one sided", { rx: "laugh" }]] },
  { ctx: "loss", lines: [["A", "he's saying 'last one' again"], ["B", "that's the 4th last one"], ["C", "last one of the first batch of last ones", { rx: "laugh" }], ["D", "[st:laugh]"]] },
  { ctx: "loss", lines: [["A", "his face 😭"], ["B", "the thousand yard stare"], ["C", "he's seen things"], ["D", "he's seen {lowx}"]] },
  { ctx: "loss", lines: [["A", "this slot is rigged against monkeys"], ["B", "the monkey logo is cursed"], ["C", "change the logo to a cat maybe it helps [gif:vibe]"], ["D", "a cat would play better honestly", { rx: "laugh" }]] },
  { ctx: "loss", lines: [["A", "{kd} take a break"], ["B", "he'll take a break when the balance does"], ["C", "the balance is already taking a long break"]] },
  { ctx: "loss", lines: [["A", "4 scatters and {lowx}?"], ["B", "how is that even possible"], ["C", "talent"], ["D", "only kdeen can do that", { rx: "laugh" }]] },
  { ctx: "loss", lines: [["K", "this slot is personally attacking me"], ["A", "it's not the slot, it's the buyer"], ["B", "OMEGALUL"], ["C", "skill issue honestly", { rx: "laugh" }], ["K", "you're all banned (not really)"]] },
  { ctx: "loss", lines: [["A", "hunt results: {nb} bonuses, average {lowx}"], ["B", "that's a profit of... no"], ["C", "we don't talk about this hunt"], ["D", "the hunt hunted him"]] },
  { ctx: "loss", lines: [["A", "he's gonna switch to {slot2} to 'reset the luck'"], ["B", "the luck reset strat"], ["C", "has it ever worked"], ["A", "once in october"]] },
  { ctx: "loss", lines: [["A", "i can't watch this"], ["B", "you will watch and you will suffer with him"], ["A", "fine [st:sad]"]] },

  // ---------------- roasting the streamer ----------------
  { ctx: "roast", lines: [["A", "kdeen's 'strategy': buy, cry, repeat"], ["B", "you forgot 'say decent at 3x'"], ["C", "the 3x 'decent' is iconic", { rx: "laugh" }]] },
  { ctx: "roast", lines: [["A", "he called a {lowx} 'not bad'"], ["B", "the bar is underground"], ["C", "the bar is in the earth's core"], ["D", "[st:laugh]"]] },
  { ctx: "roast", lines: [["A", "bro talks to the slot like it's his ex"], ["B", "'come on baby just one more'"], ["C", "and she leaves him every time", { rx: "laugh" }]] },
  { ctx: "roast", lines: [["A", "has anyone ever seen kdeen withdraw"], ["B", "withdraw? in this economy?"], ["C", "the withdraw button is just decoration for him", { rx: "laugh" }], ["K", "i withdraw all the time"], ["D", "proof or it didn't happen"]] },
  { ctx: "roast", lines: [["A", "{kd} reading chat be like: 'thanks for the follow'"], ["B", "selective reading"], ["C", "he only reads the nice ones"], ["D", "so he reads nothing"], ["K", "i read this one"]] },
  { ctx: "roast", lines: [["A", "kdeen's chair is the only thing in that room that never loses"], ["B", "the chair is up all time"], ["C", "W chair", { rx: "laugh" }]] },
  { ctx: "roast", lines: [["A", "he plays slots like he's defusing a bomb"], ["B", "and the bomb always goes off"], ["C", "💀"]] },
  { ctx: "roast", lines: [["A", "'i'll stop after this bonus' - kdeen, 4 hours ago"], ["B", "historical quotes"], ["C", "put it on a t-shirt", { rx: "laugh" }], ["D", "merch idea fr"]] },
  { ctx: "roast", lines: [["A", "kdeen when he hits a 2x: 🗣️"], ["B", "kdeen when he hits a 200x: *silence*"], ["C", "the volume scale is inverted", { rx: "laugh" }]] },
  { ctx: "roast", lines: [["A", "he's been saying 'the slot is warming up' since {month}"], ["B", "it's still cold"], ["C", "slot is in an ice age"]] },
  { ctx: "roast", lines: [["A", "i'm convinced the slot can hear kdeen begging"], ["B", "and it enjoys it"], ["C", "slot is a sadist", { rx: "laugh" }]] },
  { ctx: "roast", lines: [["A", "kdeen's mic picks up every sigh 💀"], ["B", "the sighs tell the real balance"], ["C", "one sigh = -1k"], ["D", "he sighed 6 times in a row"]] },
  { ctx: "roast", lines: [["A", "monkey logo, monkey luck"], ["B", "monke press button, monke get {lowx}", { rx: "laugh" }], ["C", "🐒🍌"]] },
  { ctx: "roast", lines: [["A", "kdeen's camera angle makes him look like he's hiding from the casino"], ["B", "he is hiding from his bank"], ["C", "LMAO", { rx: "laugh" }]] },
  { ctx: "roast", lines: [["A", "the way he says 'okay okay okay' before every bonus"], ["B", "okay okay okay {lowx}"], ["C", "okay okay okay [st:dead]"]] },
  { ctx: "roast", lines: [["A", "kdeen if bonus buys were a sport: hall of fame"], ["B", "if winning was a sport: amateur league"], ["C", "💀💀", { rx: "laugh" }], ["K", "i'm literally up this month"], ["D", "he says that every month"]] },
  { ctx: "roast", lines: [["A", "he does the hand rub before buying"], ["B", "the hand rub is -100% rtp"], ["C", "ban the hand rub", { rx: "laugh" }]] },
  { ctx: "roast", lines: [["A", "kdeen's hairline is the only thing that dropped tonight"], ["B", "OMEGALUL"], ["C", "nah that's too far 😭"], ["D", "it's accurate though"], ["K", "my hairline is perfect"]] },
  { ctx: "roast", lines: [["A", "pov: you are a scatter and kdeen needs you"], ["B", "you simply don't show up"], ["C", "the scatter's favorite pastime", { rx: "laugh" }]] },
  { ctx: "roast", lines: [["A", "his 'trust me' is the least trustworthy thing on the internet"], ["B", "'trust me this slot is paying' [st:laugh]"], ["C", "still trusting him though"], ["D", "we're all addicted to the trust"]] },
  { ctx: "roast", lines: [["A", "he has the gambling knowledge of a goldfish"], ["B", "don't insult goldfish"], ["C", "goldfish at least swims away from bad decisions", { rx: "laugh" }]] },
  { ctx: "roast", lines: [["A", "kdeen says he's 'reading the slot'"], ["B", "he can't read the slot, he can barely read chat"], ["C", "illiterate gambler arc", { rx: "laugh" }]] },
  { ctx: "roast", lines: [["A", "remember when he said 'last stream on {slot}' 3 streams ago"], ["B", "he can't quit her"], ["C", "toxic relationship"]] },
  { ctx: "roast", lines: [["A", "kdeen's energy drink is working harder than his bonuses"], ["B", "the can is up more than him"], ["C", "W can", { rx: "laugh" }]] },
  { ctx: "roast", lines: [["A", "the slot provider should sponsor kdeen, he's their best customer"], ["B", "he's funding their christmas party"], ["C", "they named a server after him probably", { rx: "laugh" }]] },

  // ---------------- raffle on stream ----------------
  { ctx: "raffle", lines: [["A", "raffle in 10 min?"], ["B", "he said after this bonus"], ["C", "so 40 minutes"], ["A", "kdeen minutes"]] },
  { ctx: "raffle", lines: [["A", "entered the raffle, wish me luck"], ["B", "good luck, you'll need it"], ["C", "everyone entered, odds are terrible"], ["A", "odds were never my friend"]] },
  { ctx: "raffle", lines: [["A", "RAFFLE TIME"], ["B", "[gif:gamba]"], ["C", "not me again pls"], ["D", "it's never me"], ["A", "spinning..."], ["B", "congrats {@}!!", { rx: "love" }]] },
  { ctx: "raffle", lines: [["A", "i've entered every raffle for 2 months and won nothing"], ["B", "same"], ["C", "won once and never again"], ["A", "you've used up your luck"]] },
  { ctx: "raffle", lines: [["A", "who won?"], ["B", "{@}", { r: 0 }], ["C", "gg"], ["D", "rigged (i'm joking mods)"], ["M", "noted 📝", { rx: "laugh" }]] },
  { ctx: "raffle", lines: [["A", "make sure your partner username is saved or you can't win"], ["B", "wait really"], ["A", "yeah account settings"], ["B", "omg i never saved it 😭", { rx: "laugh" }]] },
  { ctx: "raffle", lines: [["A", "congrats to the winner"], ["B", "gg"], ["C", "next week is mine"], ["D", "you said that last week"], ["C", "and the week before"]] },
  { ctx: "raffle", lines: [["K", "raffle's live, enter on the site"], ["A", "entered!"], ["B", "done"], ["C", "entered, pray for me [st:cope]"]] },

  // ---------------- end of stream ----------------
  { ctx: "end", lines: [["A", "he ended?"], ["B", "yeah, ended on a {lowx}"], ["C", "classic ending"], ["A", "gn chat"]] },
  { ctx: "end", lines: [["A", "good stream ngl"], ["B", "W stream"], ["C", "the {slot} hit carried"], ["D", "everything else was pain though"]] },
  { ctx: "end", lines: [["A", "gn chat"], ["B", "gn"], ["C", "gn, see you tomorrow"], ["D", "[st:sleep]"]] },
  { ctx: "end", lines: [["A", "final balance?"], ["B", "don't ask"], ["C", "down but the vibes were up"], ["A", "vibes don't pay rent"]] },
  { ctx: "end", lines: [["K", "gn chat, thanks for hanging out 🫡"], ["A", "gn king"], ["B", "gn kdeen"], ["C", "ty for the stream"], ["D", "gn, next one pays"]] },
  { ctx: "end", lines: [["A", "that last bonus was so rude"], ["B", "ended on a {lowx} after a {bigx} earlier, balance"], ["C", "the universe is fair"]] },
  { ctx: "end", lines: [["A", "he ended mid bonus hunt??"], ["B", "he'll open the rest tomorrow"], ["C", "cliffhanger stream"], ["D", "netflix could never"]] },
  { ctx: "end", lines: [["K", "that's it for tonight, thanks for the support 🐒"], ["A", "gn kdeen"], ["B", "W stream"], ["C", "stop buying bonuses off stream"], ["K", "no promises"]] },
  { ctx: "end", lines: [["A", "stream recap: {nb} bonuses, one {bigx}, 40 'last ones'"], ["B", "accurate recap"], ["C", "put it in the vod title", { rx: "laugh" }]] },
  { ctx: "end", lines: [["A", "how long was that stream"], ["B", "like 4 hours"], ["C", "felt like 20 minutes"], ["D", "felt like 20 hours for his balance"]] },
  { ctx: "end", lines: [["A", "chat where do we go now"], ["B", "sleep"], ["C", "vod"], ["D", "the leaderboard page to cry"]] },

  // ---------------- offline: morning ----------------
  { ctx: "gm", lines: [["A", "gm chat"], ["B", "gm"], ["C", "gm, anyone catch the end of stream?"], ["B", "ended on a dead bonus as usual"]] },
  { ctx: "gm", lines: [["A", "gm degenerates"], ["B", "gm"], ["C", "gm, coffee and the leaderboard"], ["A", "the holy morning routine"]] },
  { ctx: "gm", lines: [["A", "gm, what did i miss last night"], ["B", "{kd} hit {bigx} on {slot} then lost it all"], ["A", "classic"], ["C", "you missed nothing new"]] },
  { ctx: "gm", lines: [["A", "morning chat"], ["B", "morning"], ["A", "my head hurts from staying up for that stream"], ["C", "worth it though"]] },

  // ---------------- offline: leaderboard ----------------
  { ctx: "lb", lines: [["A", "lb is crazy this month"], ["B", "top 1 wagering like it's a job"], ["C", "it might be his job"], ["A", "dream job"]] },
  { ctx: "lb", lines: [["A", "how much do you need for top 10"], ["B", "way more than you think"], ["C", "check the leaderboard page, numbers move every day"], ["A", "ty"]] },
  { ctx: "lb", lines: [["A", "i'm {rank} on the lb lol"], ["B", "W"], ["C", "that's actually decent"], ["A", "decent for my wallet, deadly for my bank"]] },
  { ctx: "lb", lines: [["A", "when does the lb reset again"], ["B", "first of the month"], ["A", "ty", { r: 1 }]] },
  { ctx: "lb", lines: [["A", "anyone else grinding the lb or just me"], ["B", "grinding is a strong word"], ["C", "i'm 'grinding' at 0.40 a spin"], ["D", "the slowest grind in history"]] },
  { ctx: "lb", lines: [["A", "the top 3 on the lb are not human"], ["B", "they're machines"], ["C", "they're rich, that's the difference"], ["A", "being rich is cheating"]] },
  { ctx: "lb", lines: [["A", "climbed {n} spots on the lb today"], ["B", "nice"], ["C", "at what cost though"], ["A", "don't ask"]] },
  { ctx: "lb", lines: [["A", "the {8|8|10}k lb is so stacked this month"], ["B", "every month is stacked"], ["C", "this month more though"], ["D", "says every month"]] },
  { ctx: "lb", lines: [["A", "is it worth chasing lb or nah"], ["B", "only if you were gonna play anyway"], ["C", "never wager just for the lb, that's how you go broke"], ["D", "facts", { r: 2 }]] },
  { ctx: "lb", lines: [["A", "lb update: still not top 10"], ["B", "lb update: still broke"], ["C", "lb update: still here"], ["D", "the lb update gang"]] },
  { ctx: "lb", lines: [["A", "does the lb count bonus buys"], ["B", "it counts wager, bonus buys are wager"], ["A", "oh nice"], ["C", "that's why kdeen would be top 1 if he was allowed lol"]] },

  // ---------------- offline: raffle talk ----------------
  { ctx: "rafday", lines: [["A", "new raffle is up"], ["B", "entered"], ["C", "entered, not winning but entered"]] },
  { ctx: "rafday", lines: [["A", "how do i enter the raffles"], ["B", "sign in, save your partner username in account settings, then hit enter on the raffle"], ["A", "ty legend", { r: 1 }]] },
  { ctx: "rafday", lines: [["A", "anyone won a raffle here before"], ["B", "yeah once"], ["C", "never 😭"], ["D", "twice, sorry"], ["C", "i hate you", { rx: "laugh" }]] },
  { ctx: "rafday", lines: [["A", "when's the next raffle"], ["B", "should be on the raffles page"], ["C", "usually on stream on sundays"]] },
  { ctx: "rafday", lines: [["A", "i feel like this is my week for the raffle"], ["B", "manifesting for you"], ["C", "manifesting against you, i want it"]] },

  // ---------------- offline: slots chat ----------------
  { ctx: "slots", lines: [["A", "olympus or bonanza"], ["B", "olympus"], ["C", "bonanza forever 🍭"], ["D", "neither, sugar rush"], ["A", "chaos"]] },
  { ctx: "slots", lines: [["A", "anyone tried {slot} recently"], ["B", "yeah it ate {amt} in 10 min"], ["A", "so it's working as intended"]] },
  { ctx: "slots", lines: [["A", "hit {midx} on {slot} today"], ["B", "nice"], ["C", "on what bet"], ["A", "0.40 💀"], ["C", "still counts"]] },
  { ctx: "slots", lines: [["A", "hacksaw or pragmatic"], ["B", "hacksaw when i want pain"], ["C", "pragmatic when i want slower pain"], ["D", "nolimit when i want instant pain"]] },
  { ctx: "slots", lines: [["A", "what's everyone's favorite slot"], ["B", "{slot}"], ["C", "{slot2}"], ["D", "the one that pays (it doesn't exist)"]] },
  { ctx: "slots", lines: [["A", "{slot} has been so dead for me lately"], ["B", "same, 20 bonuses nothing over 30x"], ["C", "switch slots, take a break from it"], ["A", "good advice, gonna ignore it"]] },
  { ctx: "slots", lines: [["A", "new slot dropped, anyone tried it"], ["B", "which one"], ["A", "{slot}"], ["B", "that's not new 💀"], ["A", "new to me"]] },
  { ctx: "slots", lines: [["A", "why do i always win on low bets and lose on high bets"], ["B", "the casino knows"], ["C", "it's called variance and also bad luck"], ["D", "it's called being a gambler"]] },
  { ctx: "slots", lines: [["A", "bonus buy or base game spins"], ["B", "bonus buy, life's too short"], ["C", "base game, i like suffering slowly"], ["D", "depends on the slot honestly"]] },
  { ctx: "slots", lines: [["A", "stopped at +{amt} today"], ["B", "self control king"], ["C", "W"], ["A", "first time in my life"]] },
  { ctx: "slots", lines: [["A", "the {slot} music is stuck in my head"], ["B", "it never leaves"], ["C", "i hum it at work"]] },
  { ctx: "slots", lines: [["A", "is {slot} worth it on low balance"], ["B", "nah too volatile"], ["C", "go {slot2}, more chill"], ["A", "ty"]] },
  { ctx: "slots", lines: [["A", "had a 5 scatter bonus on {slot} today"], ["B", "and?"], ["A", "{lowx}"], ["C", "💀"], ["D", "that's a kdeen moment"]] },
  { ctx: "slots", lines: [["A", "what's a good slot for a $50 session"], ["B", "{slot}"], ["C", "set a stop loss whatever you play"], ["A", "yes dad", { rx: "laugh" }]] },
  { ctx: "slots", lines: [["A", "anyone else get the 'scatter tease' on every spin"], ["B", "2 scatters, never 3"], ["C", "the slot knows you want it"]] },
  { ctx: "slots", lines: [["A", "i'm taking a break from gambling this week"], ["B", "respect"], ["C", "proud of you"], ["D", "see you tomorrow then", { rx: "laugh" }]] },
  { ctx: "slots", lines: [["A", "rakeback came in, back in business"], ["B", "rakeback day is the best day"], ["C", "the weekly payday"]] },
  { ctx: "slots", lines: [["A", "best multiplier you've ever hit?"], ["B", "{bigx} on {slot}"], ["C", "like {midx} lol"], ["D", "kdeen-level luck here, {lowx} max"]] },

  // ---------------- offline: off-topic ----------------
  { ctx: "off", lines: [["A", "anyone watching the game tonight"], ["B", "{team} vs {team2}?"], ["A", "yeah"], ["C", "{team} gonna lose like kdeen's last hunt"]] },
  { ctx: "off", lines: [["A", "what's everyone eating"], ["B", "{food}"], ["C", "{food}"], ["D", "nothing, i spent my food money on {slot}"]] },
  { ctx: "off", lines: [["A", "anyone play {game}"], ["B", "yeah"], ["C", "used to, now i just watch slots"], ["A", "we've all fallen"]] },
  { ctx: "off", lines: [["A", "started watching {show}"], ["B", "w show"], ["C", "no spoilers pls"], ["A", "i'm on episode 2 i can't spoil anything"]] },
  { ctx: "off", lines: [["A", "monday again"], ["B", "mondays should be illegal"], ["C", "kdeen doesn't know what day it is anyway"]] },
  { ctx: "off", lines: [["A", "work is killing me today"], ["B", "same"], ["C", "just waiting for stream to start"], ["A", "the only reason i survive the day"]] },
  { ctx: "off", lines: [["A", "gym or stream tonight"], ["B", "both"], ["C", "stream, gym is overrated"], ["D", "gym during stream, multitask"]] },
  { ctx: "off", lines: [["A", "it's so cold today"], ["B", "where are you"], ["A", "{city}"], ["C", "rip"], ["D", "it's 25 degrees here 😎"]] },
  { ctx: "off", lines: [["A", "my cat just walked on my keyboard"], ["B", "did it buy a bonus"], ["A", "almost 💀"], ["C", "cat has better luck than kdeen probably"]] },
  { ctx: "off", lines: [["A", "is anyone else's internet dying today"], ["B", "mine's fine"], ["C", "mine died for 10 min earlier"]] },
  { ctx: "off", lines: [["A", "pizza or kebab"], ["B", "kebab"], ["C", "pizza"], ["D", "both, gambler's diet"]] },
  { ctx: "off", lines: [["A", "anyone got song recs"], ["B", "whatever kdeen plays on stream"], ["C", "that's just the same 5 songs"], ["A", "and i love them"]] },
  { ctx: "off", lines: [["A", "i fell asleep at my desk again"], ["B", "streams are too late"], ["C", "or you're getting old"], ["A", "both"]] },
  { ctx: "off", lines: [["A", "what's everyone up to today"], ["B", "work then stream"], ["C", "sleeping"], ["D", "losing at {game}"]] },
  { ctx: "off", lines: [["A", "this chat is the only social life i have"], ["B", "same honestly"], ["C", "we're a family"], ["D", "a broke family"]] },
  { ctx: "off", lines: [["A", "anyone else get paid today"], ["B", "yes"], ["C", "yes and it's already gone"], ["A", "💀"]] },
  { ctx: "off", lines: [["A", "how's everyone's week going"], ["B", "mid"], ["C", "better than kdeen's bonuses"], ["D", "low bar"]] },
  { ctx: "off", lines: [["A", "i'm learning to cook"], ["B", "what did you make"], ["A", "{food}"], ["C", "that's not cooking"], ["A", "it is for me"]] },
  { ctx: "off", lines: [["A", "who else is on night shift"], ["B", "me"], ["C", "security guard gang"], ["A", "watching the vod on my phone"]] },
  { ctx: "off", lines: [["A", "weekend plans?"], ["B", "stream"], ["C", "stream"], ["D", "stream and {food}"]] },

  // ---------------- offline: banter about the streamer ----------------
  { ctx: "dayroast", lines: [["A", "kdeen is probably asleep dreaming about scatters"], ["B", "dreaming about 4 scatters and waking up at {lowx}"], ["C", "even in dreams it doesn't pay"]] },
  { ctx: "dayroast", lines: [["A", "did kdeen post anything today"], ["B", "a picture of his coffee"], ["C", "content"], ["A", "peak content"]] },
  { ctx: "dayroast", lines: [["A", "someone clip yesterday's 'one last bonus' compilation"], ["B", "it would be 2 hours long"], ["C", "it would be the whole stream", { rx: "laugh" }]] },
  { ctx: "dayroast", lines: [["A", "the clip of him yelling at {slot} yesterday 😭"], ["B", "i watched it 10 times"], ["C", "the slot didn't care at all"]] },
  { ctx: "dayroast", lines: [["A", "kdeen should do a no bonus buy stream"], ["B", "he would last 15 minutes"], ["C", "10"], ["D", "he'd buy one in the first 5 'by accident'", { rx: "laugh" }]] },
  { ctx: "dayroast", lines: [["A", "what if kdeen streamed at a normal hour"], ["B", "chaos"], ["C", "the world isn't ready"]] },
  { ctx: "dayroast", lines: [["A", "rate kdeen's bonus buying skills 1-10"], ["B", "3"], ["C", "2"], ["D", "11 for entertainment, 2 for results"], ["A", "accurate", { r: 3 }]] },
  { ctx: "dayroast", lines: [["A", "do you think kdeen reads this chat"], ["B", "100%"], ["C", "he reads it and cries"], ["D", "he reads it and buys another bonus to cope", { rx: "laugh" }]] },
  { ctx: "dayroast", lines: [["A", "kdeen's luck in one word"], ["B", "selective"], ["C", "dead"], ["D", "{lowx}"], ["E", "copium"]] },

  // ---------------- newcomer questions ----------------
  { ctx: "question", lines: [["A", "new here, how does this chat work"], ["B", "welcome! you roast kdeen, talk slots, enter raffles"], ["C", "mostly the roasting part"], ["A", "lmao ok i'm in"]] },
  { ctx: "question", lines: [["A", "what's the code again"], ["B", "KDEENOFF"], ["A", "ty", { r: 1 }]] },
  { ctx: "question", lines: [["A", "how do i get my wager tracked for the lb"], ["B", "sign up with the code and it tracks automatically"], ["C", "can take a bit to update"], ["A", "ty both"]] },
  { ctx: "question", lines: [["A", "is the stream on kick?"], ["B", "yeah kick.com/kdeenoff"], ["A", "ty"]] },
  { ctx: "question", lines: [["A", "how often does he stream"], ["B", "most nights"], ["C", "basically every night except when he's 'resting'"], ["D", "resting = losing off stream", { rx: "laugh" }]] },
  { ctx: "question", lines: [["A", "why can't i type in the chat sometimes"], ["M", "you need your partner username saved and some wager on it"], ["A", "ah got it ty", { r: 1 }]] },
  { ctx: "question", lines: [["A", "does the raffle need tokens or is it free"], ["B", "check the raffle page, it says what you need"], ["A", "ok ty"]] },
  { ctx: "question", lines: [["A", "is there a discord too or just this chat"], ["B", "this chat is where the degenerates live"], ["C", "and kick chat during streams"], ["A", "perfect"]] },

  // ---------------- extra variety ----------------
  { ctx: "stream", lines: [["A", "he's doing the math on stream 💀"], ["B", "kdeen math: buy 10 bonuses, win 1, he's 'up'"], ["C", "the calculator is crying"], ["D", "new math just dropped", { rx: "laugh" }]] },
  { ctx: "stream", lines: [["A", "he's playing {slot} at 3am energy at 8pm"], ["B", "desperate hours started early"], ["C", "it's always desperate hours"]] },
  { ctx: "stream", lines: [["A", "chat rate this slot 1-10"], ["B", "2"], ["C", "7 for the music, 1 for the payouts"], ["D", "-5"], ["A", "brutal"]] },
  { ctx: "stream", lines: [["A", "he's eating on stream"], ["B", "what is that"], ["C", "looks like {food}"], ["D", "bro is eating better than his bonuses are paying"]] },
  { ctx: "stream", lines: [["A", "his cam froze 💀"], ["B", "perfect freeze frame on the 'sad face'"], ["C", "screenshot it, new emote"], ["D", "it's back"]] },
  { ctx: "stream", lines: [["A", "{kd} you good? you look tired"], ["K", "i'm fine, the slot is tired"], ["B", "the slot is tired of paying you nothing"], ["C", "OMEGALUL", { rx: "laugh" }]] },
  { ctx: "stream", lines: [["A", "bonus hunt opening in 5"], ["B", "praying for at least one 100x"], ["C", "praying for at least one 10x"], ["D", "realistic expectations gang"]] },
  { ctx: "stream", lines: [["A", "he got 3 scatters in base on {slot}"], ["B", "retrigger pls"], ["C", "one more scatter"], ["D", "no retrigger [st:sad]"], ["A", "of course"]] },
  { ctx: "stream", lines: [["A", "is this the same {slot} that paid {bigx} last week"], ["B", "same slot, different mood"], ["C", "slots have moods now"], ["B", "they always had moods"]] },
  { ctx: "stream", lines: [["A", "he keeps hovering over the bonus buy button"], ["B", "he's fighting the urge"], ["C", "he lost the fight"], ["D", "he never wins that fight [st:laugh]"]] },
  { ctx: "stream", lines: [["A", "anyone know the hunt start"], ["B", "he said {bigamt}"], ["C", "break even at {midx}"], ["D", "so we need miracles"]] },
  { ctx: "stream", lines: [["K", "chat which one next, {slot} or {slot2}"], ["A", "{slot}"], ["B", "{slot2}"], ["C", "{slot}"], ["K", "ok {slot} it is, blame chat if it's dead"], ["D", "it's always chat's fault", { rx: "laugh" }]] },
  { ctx: "stream", lines: [["A", "his cat walked in front of the cam 😭"], ["B", "CAT"], ["C", "more cat less slots"], ["D", "the cat is the real streamer", { rx: "love" }]] },
  { ctx: "roast", lines: [["A", "he keeps saying 'it's coming'"], ["B", "it's been coming since the start of stream"], ["C", "it's coming next month probably"], ["D", "it's on a boat from china", { rx: "laugh" }]] },
  { ctx: "roast", lines: [["A", "kdeen's bonus buys have the same energy as my ex's promises"], ["B", "big talk, no delivery"], ["C", "💀💀"]] },
  { ctx: "roast", lines: [["A", "who taught him how to gamble"], ["B", "youtube shorts"], ["C", "a fortune cookie"], ["D", "the monkey on his logo", { rx: "laugh" }]] },
  { ctx: "roast", lines: [["A", "he just said 'i'm a professional' 💀"], ["B", "professional at what"], ["C", "professional bonus collector, not winner"], ["K", "i heard that"], ["D", "good", { rx: "laugh" }]] },
  { ctx: "roast", lines: [["A", "if kdeen had a dollar for every dead bonus"], ["B", "he'd buy more bonuses with it"], ["C", "and they'd be dead too"], ["D", "the cycle continues"]] },
  { ctx: "roast", lines: [["A", "kdeen is the only streamer who celebrates breaking even like it's a max win"], ["B", "because for him it is"], ["C", "breaking even is his max win", { rx: "laugh" }]] },
  { ctx: "roast", lines: [["A", "he plays like his balance has a subscription renewal tomorrow"], ["B", "it does probably"], ["C", "LMAO"]] },
  { ctx: "roast", lines: [["A", "chat should we start a fund for kdeen"], ["B", "he'd spend it on {slot}"], ["C", "in one bonus"], ["D", "and get {lowx}", { rx: "laugh" }]] },
  { ctx: "loss", lines: [["A", "he's down so bad he's talking about 'long term rtp'"], ["B", "the long term is not coming for him"], ["C", "short term pain, long term pain"]] },
  { ctx: "loss", lines: [["A", "{nb} spins no scatter"], ["B", "the slot is asleep"], ["C", "wake it up kdeen"], ["D", "he's trying, the slot hit snooze"]] },
  { ctx: "loss", lines: [["A", "10 bonuses, best one {midx}, rest dust"], ["B", "the {midx} carried"], ["C", "the {midx} is doing all the work"], ["D", "MVP {midx}"]] },
  { ctx: "hype", lines: [["A", "the multi just landed on the last spin"], ["B", "LAST SPIN MAGIC"], ["C", "{bigx}!!", { rx: "hype" }], ["D", "i love this game"], ["E", "you hated it 5 minutes ago"], ["D", "we don't talk about 5 minutes ago"]] },
  { ctx: "hype", lines: [["A", "FULL SCREEN"], ["B", "FULL SCREEN WILDS"], ["C", "HOLY [gif:hype]"], ["D", "that's like {bigamt}", { rx: "fire" }]] },
  { ctx: "hype", lines: [["A", "he's dancing 😭"], ["B", "the victory dance"], ["C", "[gif:vibe]"], ["D", "someone clip the dance pls", { rx: "laugh" }]] },
  { ctx: "off", lines: [["A", "anyone else waiting for stream like it's a tv show"], ["B", "it is a tv show"], ["C", "a drama series"], ["D", "a horror series some nights"]] },
  { ctx: "off", lines: [["A", "just finished work, what did i miss"], ["B", "nothing, chat was dead"], ["C", "we talked about {food} for an hour"], ["A", "sounds about right"]] },
  { ctx: "off", lines: [["A", "my mom asked what i'm watching"], ["B", "what did you say"], ["A", "'a man losing money professionally'"], ["C", "most accurate description", { rx: "laugh" }]] },
  { ctx: "off", lines: [["A", "i need a new hobby that isn't watching slots"], ["B", "watching blackjack"], ["C", "that's the same hobby"], ["D", "gym"], ["A", "i said a hobby not torture"]] },
  { ctx: "slots", lines: [["A", "the {slot} buy is so expensive now"], ["B", "inflation hit the slots too"], ["C", "everything costs 100x now"], ["D", "some cost 500x"]] },
  { ctx: "slots", lines: [["A", "won {amt} then lost {amt} in 5 minutes"], ["B", "balanced, as all things should be"], ["C", "thanos gambling"]] },
  { ctx: "lb", lines: [["A", "someone jumped 15 spots on the lb overnight"], ["B", "whale spotted"], ["C", "🐳"], ["D", "respect the whale"]] },
  { ctx: "dayroast", lines: [["A", "kdeen's 'starting soon' screen has more watch time than some streamers"], ["B", "the starting soon screen deserves a partner deal"], ["C", "W screen"]] },
  { ctx: "dayroast", lines: [["A", "kdeen probably checking this chat right now"], ["B", "hi kdeen 👋"], ["C", "hi kdeen, buy less bonuses"], ["K", "no"], ["D", "LMAO", { rx: "laugh" }]] },
];

/** One-off themed threads that only appear on specific days (dayIndex from oldest). */
export const EVENTS = {
  halloween: [
    { lines: [["A", "halloween stream tonight?"], ["B", "he better be in costume"], ["C", "he's going as a dead bonus"], ["D", "scariest costume possible", { rx: "laugh" }]] },
    { lines: [["A", "happy halloween chat 🎃"], ["B", "🎃"], ["C", "the scariest thing tonight will be kdeen's balance"]] },
    { lines: [["K", "spooky stream tonight 🎃"], ["A", "spooky = 0.1x bonuses"], ["B", "trick or treat, kdeen gets tricked"]] },
  ],
  lbReset: [
    { lines: [["A", "lb reset!!"], ["B", "new month new me"], ["C", "same balance though"], ["D", "fresh start for everyone"]] },
    { lines: [["A", "congrats to last month's top 3"], ["B", "insane wagers"], ["C", "they're built different"], ["D", "this month i'm going for top 10 (i say every month)"]] },
    { lines: [["A", "the lb reset and i'm already behind"], ["B", "it's been 3 hours"], ["A", "and someone wagered 20k already"]] },
  ],
  blackFriday: [
    { lines: [["A", "black friday deals on bonus buys when"], ["B", "50% off dead bonuses"], ["C", "kdeen would buy 1000"]] },
    { lines: [["A", "spent my black friday money on {slot}"], ["B", "best deal you'll get"], ["C", "that's a 100% discount on your money"]] },
  ],
  thanksgiving: [
    { lines: [["A", "happy thanksgiving to whoever celebrates"], ["B", "thankful for this chat honestly"], ["C", "thankful for raffles"], ["D", "thankful kdeen isn't my financial advisor", { rx: "laugh" }]] },
  ],
  xmas: [
    { lines: [["A", "christmas raffle when"], ["B", "he better do a big one"], ["C", "kdeen santa hat stream pls"]] },
    { lines: [["A", "only {n} days till christmas"], ["B", "and i'm already broke"], ["C", "santa's not bringing scatters"]] },
    { lines: [["A", "kdeen please do a christmas bonus hunt"], ["B", "12 bonuses of christmas"], ["C", "12 dead bonuses of christmas", { rx: "laugh" }]] },
  ],
  noStream: [
    { lines: [["A", "no stream today?"], ["M", "day off today, back tomorrow"], ["B", "rip"], ["C", "what do i do with my evening now"]] },
    { lines: [["A", "is he streaming"], ["B", "he said day off"], ["C", "his balance needs a day off too"]] },
  ],
  legend: [
    { lines: [["A", "chat we're still talking about yesterday's hit"], ["B", "that {bigx} on {slot} will be in the history books"], ["C", "i've watched the clip 20 times"], ["D", "kdeen's going to say 'remember the {slot} hit' for a year now"]] },
  ],
  incident: [
    { lines: [["A", "we don't talk about yesterday's stream"], ["B", "what stream? i don't remember any stream"], ["C", "the incident 💀"], ["D", "rip balance"]] },
  ],
  micBroke: [
    { lines: [["A", "his mic is dead"], ["B", "{kd} MIC"], ["C", "MIC MIC MIC"], ["D", "he's talking to nobody 💀"], ["E", "it's back"], ["A", "chat saved the stream"]] },
  ],
};

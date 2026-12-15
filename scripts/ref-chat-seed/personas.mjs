/**
 * Simulated Ref Chat regulars. Every name is invented; none of them is copied from a real community.
 *
 * w        activity weight (how often they talk)
 * from/to  first / last active day (0 = oldest day of the seeded history, 62 = today)
 * night    prefers late hours
 * lower    chance a line stays all-lowercase (else first letter is capitalised)
 * caps     chance a hype line is SHOUTED
 * emo      emoji this person tends to append, emoRate = how often
 * tics     short add-ons they like to tack on
 * sig      signature lines keyed by context (mixed in when that person talks in that context)
 */
export const PERSONAS = [
  // --- existing studio personas (kept, so the studio and the history line up) ---
  {
    name: "Wizzy93", color: "#38BDF8", badge: "VIP", w: 2.2, lower: 0.6, caps: 0.1,
    emo: ["🧙", "🔮", "📈"], emoRate: 0.12, tics: ["trust", "mark my words"],
    sig: {
      slots: ["{slot} is in a hot cycle rn, mark my words", "rtp on {slot} is 96.5 at most casinos, check before you spin", "if you're buying bonuses on {slot} do it in sets of 3, variance is insane"],
      hype: ["told yall {slot} was due", "the wizard called it 🔮"],
    },
  },
  { name: "noahhk", color: "#38BDF8", badge: "", w: 1.2, lower: 0.9, caps: 0.2, emo: ["⚡"], emoRate: 0.08, tics: ["fr"], sig: {} },
  {
    name: "MattyV", color: "#F472B6", badge: "MOD", w: 1.6, lower: 0.5, caps: 0.05,
    emo: ["🛡️"], emoRate: 0.05, tics: [], mod: true,
    sig: {
      roast: ["as a mod i'm not allowed to agree with this. but i do", "i'm timing everyone out who's right"],
    },
  },
  { name: "lunaxo", color: "#A78BFA", badge: "", w: 1.3, night: true, lower: 0.95, caps: 0.1, emo: ["🌙", "✨"], emoRate: 0.15, tics: [], sig: { gn: ["moon shift starting, the rest of you go sleep 🌙"] } },
  { name: "jordy7", color: "#22C55E", badge: "VIP", w: 1.4, lower: 0.7, caps: 0.15, emo: ["🍀", "7️⃣"], emoRate: 0.15, tics: [], sig: { hype: ["lucky seven blessed this hit 🍀"] } },
  { name: "danny_hr", color: "#F59E0B", badge: "", w: 1.1, lower: 0.8, caps: 0.15, emo: ["💸"], emoRate: 0.1, tics: [], sig: { slots: ["min bet is for cowards", "only real ones buy the 500x feature"] } },
  { name: "crimsn", color: "#EF4444", badge: "", w: 0.9, lower: 0.95, caps: 0.2, emo: ["🎲"], emoRate: 0.1, tics: [], sig: {} },
  { name: "tomkk", color: "#14B8A6", badge: "", w: 0.9, lower: 0.95, caps: 0.1, emo: ["🏎️"], emoRate: 0.08, tics: ["turbo on"], sig: { slots: ["turbo spin or i'm leaving the casino", "i can't watch normal speed spins anymore, too slow"] } },

  // --- the streamer himself (rare, answers the roasting) ---
  {
    name: "kdeenoff", color: "#53FC18", badge: "STREAMER", w: 0.55, streamer: true, lower: 0.9, caps: 0.15,
    emo: ["🐒", "😤", "🫡"], emoRate: 0.25, tics: [], sig: {},
  },

  // --- regulars ---
  {
    name: "tony_g88", color: "#FB923C", badge: "", w: 3.0, lower: 0.97, caps: 0.35,
    emo: ["💀", "😤"], emoRate: 0.18, tics: ["bro", "ffs", "lmao"],
    sig: {
      loss: ["i'm actually tilted for him", "this slot owes kdeen a house at this point", "bro i would've thrown my monitor"],
      slots: ["{slot} took my rent again, see you next month", "never touching {slot} again (i will tomorrow)"],
      roast: ["kdeen tilts faster than my windows laptop"],
    },
  },
  {
    name: "barryb", color: "#FACC15", badge: "", w: 2.0, lower: 0.95, caps: 0.3,
    emo: ["🎰"], emoRate: 0.12, tics: ["buy it"],
    sig: {
      chat_stream: ["BUY THE SUPER BONUS", "kdeen buy 5 more you're due", "spinning base game is for people with patience. i have none"],
      slots: ["bought 10 bonuses on {slot}, 9 dead 1 decent. classic", "base game? never heard of it"],
    },
  },
  {
    name: "kaylaa_", color: "#F472B6", badge: "VIP", w: 2.6, lower: 0.5, caps: 0.25,
    emo: ["✨", "😭", "💖"], emoRate: 0.3, tics: [],
    sig: {
      hype: ["I'm screaming this is so good", "chat we are so back ✨"],
      gm: ["Good morning chat! Coffee and leaderboard check ☕"],
      raffle: ["congrats to the winner!! 💖 next one is mine though"],
    },
  },
  {
    name: "lukey21", color: "#60A5FA", badge: "", w: 2.2, lower: 0.98, caps: 0.1,
    emo: ["🥲"], emoRate: 0.2, tics: [],
    sig: {
      slots: ["$20 balance gang where you at", "spinning 0.20 bets like a king", "i watch kdeen bet my monthly budget per spin and feel things"],
      loss: ["that was more than my car worth", "kdeen lost my yearly salary in one spin 🥲"],
    },
  },
  {
    name: "rickyc", color: "#C084FC", badge: "", w: 2.8, lower: 0.97, caps: 0.15,
    emo: ["🫠"], emoRate: 0.12, tics: ["trust", "next one pays"],
    sig: {
      loss: ["next one pays trust", "it's a warm up session, he's setting up the big one", "variance owes him, he's actually up if you think about it"],
      chat_stream: ["copium tanks refilled, ready for the hunt", "free copium in chat, take one"],
    },
  },
  {
    name: "brando420", color: "#A3E635", badge: "", w: 2.0, lower: 1, caps: 0.1,
    emo: ["😂"], emoRate: 0.15, tics: [],
    sig: {
      chat_stream: ["first stream i caught live this week, what did i miss", "who else is here from the leaderboard page"],
      gm: ["gm chat, stream tonight?"],
    },
  },
  {
    name: "marvv", color: "#F87171", badge: "", w: 1.4, lower: 0.9, caps: 0.3, emo: ["💰"], emoRate: 0.12, tics: [],
    sig: { chat_stream: ["kdeen up the bet you coward", "double the bet, double the content"], slots: ["max bet or don't bet that's my motto (i'm broke)"] },
  },
  { name: "ashzz", color: "#94A3B8", badge: "", w: 1.5, night: true, lower: 1, caps: 0, emo: ["😴"], emoRate: 0.2, tics: [], sig: { gn: ["why am i still awake", "ok last bonus and i sleep (lie)"] } },
  {
    name: "Hendrik_V", color: "#2DD4BF", badge: "", w: 1.6, lower: 0.4, caps: 0.02, emo: [], emoRate: 0, tics: ["statistically"],
    sig: {
      slots: ["Statistically you need around 200 bonuses on {slot} before the average means anything.", "Bonus buy rtp is usually a bit higher than base game on {slot}, fyi.", "Volatility 5/5 on {slot}. Bring snacks."],
      loss: ["That's just variance. Brutal variance, but variance."],
    },
  },
  { name: "samnoods", color: "#FDBA74", badge: "", w: 1.4, lower: 1, caps: 0.1, emo: ["🍜"], emoRate: 0.3, tics: [], sig: { offtopic: ["ramen for the 4th time this week, the lb is not paying for my food", "made instant noodles with an egg, i'm basically a chef now 🍜"] } },
  { name: "gh0stie", color: "#E5E7EB", badge: "", w: 0.8, lower: 1, caps: 0.1, emo: ["👻"], emoRate: 0.15, tics: [], sig: { chat_stream: ["lurking as usual", "👀"] } },
  { name: "jvnny", color: "#818CF8", badge: "", w: 2.3, lower: 0.95, caps: 0.6, emo: ["🔥"], emoRate: 0.2, tics: ["W"], sig: { hype: ["W W W W", "HE DID IT AGAIN"] } },
  { name: "picklz", color: "#4ADE80", badge: "", w: 1.4, lower: 1, caps: 0.15, emo: ["🥒"], emoRate: 0.2, tics: [], sig: {} },
  { name: "fr0sty_", color: "#67E8F9", badge: "", w: 1.7, lower: 1, caps: 0.2, emo: [], emoRate: 0, tics: ["fr", "no shot"], sig: {} },
  { name: "milo_b", color: "#FCA5A5", badge: "", w: 1.6, lower: 1, caps: 0.2, emo: ["🥲", "💀"], emoRate: 0.2, tics: [], sig: { slots: ["deposited, lost, deposited again. character development", "my bank app sends me concerned notifications now"] } },
  { name: "robbie_r", color: "#FDE047", badge: "", w: 1.2, lower: 0.9, caps: 0.1, emo: ["🔁"], emoRate: 0.1, tics: [], sig: { slots: ["rakeback hit, back in action", "waiting for the weekly reload like it's payday"] } },
  {
    name: "santi_v", color: "#FBBF24", badge: "VIP", w: 2.2, lower: 0.85, caps: 0.1, emo: ["🙏", "😇"], emoRate: 0.3, tics: [],
    sig: {
      slots: ["rule 1: never chase. rule 2: see rule 1. rule 3: i broke rule 1 yesterday", "set a stop loss and actually stick to it, that's the real win 🙏"],
      loss: ["prayers up for kdeen's balance 🙏"],
    },
  },
  {
    name: "joeyb_", color: "#D97706", badge: "", w: 2.4, lower: 1, caps: 0.3, emo: ["🐒", "🍌"], emoRate: 0.45, tics: [],
    sig: {
      roast: ["monke see scatter, monke press buy", "the monkey logo makes sense now. he plays like one", "give the man a banana and he'll buy 10 bonuses"],
      hype: ["MONKE STRONG 🐒", "banana for everyone 🍌"],
    },
  },
  { name: "carlw", color: "#34D399", badge: "", w: 1.5, lower: 0.95, caps: 0.4, emo: ["🏦"], emoRate: 0.1, tics: [], sig: { hype: ["CASH OUT NOW", "WITHDRAW. RIGHT. NOW."], chat_stream: ["has kdeen ever withdrawn in his life", "i'm the only one in here who says cash out and nobody listens"] } },
  { name: "yukiii", color: "#F9A8D4", badge: "", w: 1.2, lower: 0.9, caps: 0.1, emo: ["🌸", "😳"], emoRate: 0.3, tics: [], sig: { offtopic: ["new episode of my anime dropped and i'm watching it instead of the stream sorry kdeen 🌸"] } },
  { name: "dwaynej", color: "#93C5FD", badge: "", w: 1.3, lower: 0.8, caps: 0.2, emo: ["⚽"], emoRate: 0.2, tics: [], sig: { offtopic: ["anyone watching the game tonight", "my team is playing worse than kdeen's last bonus hunt"] } },
  { name: "leo_m", color: "#BEF264", badge: "", w: 0.9, lower: 1, caps: 0, emo: [], emoRate: 0, tics: [], sig: {} },
  { name: "megz", color: "#FB7185", badge: "", w: 1.1, lower: 1, caps: 0.05, emo: ["🐟"], emoRate: 0.2, tics: [], sig: { question: ["wait what's the code again", "when does the lb reset again sorry i forgot"] } },
  { name: "kevo", color: "#7DD3FC", badge: "", w: 1.2, lower: 0.9, caps: 0.1, emo: ["💻"], emoRate: 0.1, tics: [], sig: { offtopic: ["my pc fans sound like a jet when the stream is in 1080p lol"] } },
  { name: "alfie_c", color: "#FDE68A", badge: "", w: 1.4, lower: 0.9, caps: 0.2, emo: [], emoRate: 0, tics: ["mate", "innit"], sig: { chat_stream: ["proper session this mate", "kdeen's having a mare innit"] } },
  { name: "vinnyy", color: "#D8B4FE", badge: "", w: 1.0, lower: 1, caps: 0.1, emo: ["🎧"], emoRate: 0.25, tics: [], sig: { chat_stream: ["what's this song?? need it", "the stream music is carrying today 🎧"] } },
  { name: "ahmedd", color: "#86EFAC", badge: "", w: 1.3, lower: 0.85, caps: 0.2, emo: ["😂"], emoRate: 0.2, tics: [], sig: {} },
  {
    name: "dimakov", color: "#F0ABFC", badge: "MOD", w: 1.4, lower: 0.6, caps: 0.05, emo: [], emoRate: 0, tics: [], mod: true,
    sig: { roast: ["mod hat off for a sec: that bonus was embarrassing", "i would ban you but you're correct"] },
  },
  { name: "luispapi", color: "#FCD34D", badge: "", w: 1.3, lower: 0.9, caps: 0.3, emo: ["🍭", "🍬"], emoRate: 0.3, tics: ["vamos"], sig: { slots: ["sweet bonanza is the only slot that loves me back 🍭", "candy slots > everything else"] } },
  { name: "wolfie_r", color: "#A5B4FC", badge: "", w: 1.6, lower: 0.85, caps: 0.1, emo: ["🐺"], emoRate: 0.15, tics: [], sig: { lb: ["grinding for top 10 this month, don't look at my balance", "the wolf is hunting the leaderboard 🐺"] } },
  { name: "MrJenkins", color: "#CBD5E1", badge: "OG", w: 1.0, lower: 0.1, caps: 0, emo: [], emoRate: 0, tics: [], sig: { roast: ["Back in my day kdeen played 0.40 spins and said it was high stakes.", "I have been here since the 30 viewer streams. He has not improved at bonus buying."] } },
  { name: "mollyy", color: "#FDA4AF", badge: "", w: 0.9, lower: 1, caps: 0.1, emo: ["🧁"], emoRate: 0.35, tics: [], sig: {} },
  { name: "zedd_", color: "#5EEAD4", badge: "", w: 0.9, lower: 0.5, caps: 0, emo: [], emoRate: 0, tics: [], sig: { slots: ["house edge says hi", "expected value is negative but the vibes are positive"] } },
  { name: "tyrizz", color: "#F9A8D4", badge: "", w: 1.4, lower: 1, caps: 0.2, emo: ["😮‍💨"], emoRate: 0.15, tics: ["ong", "no cap", "fr fr"], sig: { hype: ["aura +10000", "kdeen's aura is unmatched rn"], loss: ["-1000 aura"] } },
  { name: "gusg", color: "#FCA5A5", badge: "", w: 1.0, lower: 1, caps: 0.3, emo: ["😡"], emoRate: 0.1, tics: [], sig: { slots: ["hacksaw slots are designed by people who hate us", "every hacksaw game is 3 scatters then 0.2x i swear"] } },
  // late joiners / quieter ones, they show up part-way through the history
  { name: "brettt", color: "#FDBA74", badge: "", w: 1.0, from: 14, lower: 1, caps: 0.15, emo: ["🥯"], emoRate: 0.2, tics: [], sig: { gm: ["gm from the toaster 🥯"] } },
  { name: "novaa", color: "#C4B5FD", badge: "", w: 1.2, from: 27, lower: 0.8, caps: 0.2, emo: ["🌠"], emoRate: 0.2, tics: [], sig: { question: ["new here, how do raffles work?", "first week here, this chat is unhinged in the best way"] } },
  { name: "benjib", color: "#FCD34D", badge: "", w: 1.1, from: 40, lower: 1, caps: 0.4, emo: ["🐶"], emoRate: 0.15, tics: [], sig: {} },
  { name: "quinnie", color: "#A7F3D0", badge: "", w: 0.6, to: 45, lower: 0.6, caps: 0, emo: [], emoRate: 0, tics: [], sig: {} },
];

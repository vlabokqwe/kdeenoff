import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { invalidateBoardsCache, invalidateSiteSettingsCache } from "../lib/boards";
import { reduceMotion } from "../lib/format";

const MENU_KEY = "kdeenoff-menu";
const CHAT_KEY = "kdeenoff-chat";
const CHAT_MODE_KEY = "kdeenoff-chat-mode";
const DATA_REV_KEY = "kdeenoff-data-rev";
const ADMIN_CHANNEL = "kdeenoff-admin";
const ADMIN_REOPEN_KEY = "kdeenoff-admin-reopen";
const ADMIN_RELOAD_GUARD_KEY = "kdeenoff-admin-bundle";

export type ChatMode = "kick" | "ref";
export type HomeSection = "home" | "bonus" | "contacts";
export type LoaderMode = "initial" | "demo";
export type AdminTab =
  | "overview"
  | "leaderboards"
  | "raffles"
  | "blog"
  | "chat"
  | "users"
  | "roles"
  | "settings"
  | "audit";
export type RaffleModalKind = "joined" | "kick-required";
export type AuthModalMode = "login" | "register";

export interface RaffleModalState {
  kind: RaffleModalKind;
  raffleId?: number;
  raffleTitle?: string;
  rafflePrize?: string;
}

export type AdminBlogFocus =
  | { mode: "create" }
  | { mode: "edit"; id: number }
  | { mode: "header" }
  | null;

export interface OpenAdminOptions {
  tab?: AdminTab;
  boardSlug?: string | null;
  blogFocus?: AdminBlogFocus;
}

export interface UiValue {
  /** Left drawer expanded (`body.drawer-open`), remembered per tab. */
  drawerOpen: boolean;
  /** True once the drawer was set at least once (the toggle label switches from "Open menu"). */
  drawerTouched: boolean;
  /** The drawer scrim shows only for an open drawer on narrow screens (checked when toggled). */
  scrimVisible: boolean;
  setDrawer: (open: boolean) => void;
  /** Kick chat column (`body.chat-open`); the first value comes from the pre-paint script. */
  chatOpen: boolean;
  setChat: (open: boolean) => void;
  /** Active sidebar chat tab (`kick` or `ref`). */
  chatMode: ChatMode;
  setChatMode: (mode: ChatMode) => void;
  /** Home scrollspy: which section is in the middle of the screen. */
  homeSection: HomeSection;
  setHomeSection: (section: HomeSection) => void;
  /** Active loading screen run (> 0 while visible; incremented on each replay). */
  loaderRun: number;
  /** True while the opaque brand loading screen still covers the viewport (before fade-out begins). */
  loaderCovering: boolean;
  loaderMode: LoaderMode;
  playLoader: () => void;
  startLoaderLeave: (run: number) => void;
  finishLoader: (run: number) => void;
  /** Full-screen interactive Admin Dashboard modal state. */
  adminOpen: boolean;
  adminTab: AdminTab;
  adminBoardSlug: string | null;
  adminBlogFocus: AdminBlogFocus;
  openAdmin: (options?: OpenAdminOptions) => void;
  closeAdmin: () => void;
  setAdminTab: (tab: AdminTab) => void;
  setAdminBoardSlug: (slug: string | null) => void;
  clearAdminBlogFocus: () => void;
  /** Raffle participation onboarding / confirmation modals. */
  raffleModal: RaffleModalState | null;
  openRaffleModal: (modal: RaffleModalState) => void;
  closeRaffleModal: () => void;
  /** Email sign-in / sign-up dialog (`.auth-dialog`). */
  authModal: AuthModalMode | null;
  openAuthModal: (mode?: AuthModalMode) => void;
  closeAuthModal: () => void;
  /** Bumped whenever admin dashboard mutates boards/raffles/settings so live pages refresh. */
  dataRev: number;
  bumpDataRev: () => void;
}

const UiContext = createContext<UiValue | null>(null);

function storedMenu(): boolean {
  try {
    return sessionStorage.getItem(MENU_KEY) === "1";
  } catch {
    return false;
  }
}

function storedChatMode(): ChatMode {
  try {
    return localStorage.getItem(CHAT_MODE_KEY) === "ref" ? "ref" : "kick";
  } catch {
    return "kick";
  }
}

const VALID_ADMIN_TABS: ReadonlySet<AdminTab> = new Set([
  "overview",
  "leaderboards",
  "raffles",
  "blog",
  "chat",
  "users",
  "roles",
  "settings",
  "audit",
]);

function readPendingAdminReopen(): OpenAdminOptions | null {
  try {
    const raw = sessionStorage.getItem(ADMIN_REOPEN_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== "object") return null;
    const tab =
      typeof parsed.tab === "string" && VALID_ADMIN_TABS.has(parsed.tab as AdminTab)
        ? (parsed.tab as AdminTab)
        : "overview";
    const boardSlug = typeof parsed.boardSlug === "string" ? parsed.boardSlug : null;
    let blogFocus: AdminBlogFocus = null;
    if (parsed.blogFocus && typeof parsed.blogFocus === "object") {
      const bf = parsed.blogFocus as Record<string, unknown>;
      if (bf.mode === "create" || bf.mode === "header") {
        blogFocus = { mode: bf.mode };
      } else if (bf.mode === "edit" && typeof bf.id === "number" && Number.isFinite(bf.id)) {
        blogFocus = { mode: "edit", id: bf.id };
      }
    }
    return { tab, boardSlug, blogFocus };
  } catch {
    return null;
  }
}

async function refreshIfStaleBundle(reopenState: OpenAdminOptions): Promise<void> {
  try {
    const currentScript = document
      .querySelector<HTMLScriptElement>('script[type="module"][src*="/assets/index-"]')
      ?.getAttribute("src");
    if (!currentScript) return;
    const res = await fetch(`/?__b=${Date.now()}`, {
      cache: "no-store",
      credentials: "same-origin",
    });
    if (!res.ok) return;
    const html = await res.text();
    const match = /\/assets\/index-[A-Za-z0-9_-]+\.js/.exec(html);
    if (!match) return;
    const freshScript = match[0];
    if (freshScript === currentScript) return;
    if (sessionStorage.getItem(ADMIN_RELOAD_GUARD_KEY) === freshScript) return;
    sessionStorage.setItem(ADMIN_RELOAD_GUARD_KEY, freshScript);
    sessionStorage.setItem(ADMIN_REOPEN_KEY, JSON.stringify(reopenState));
    window.location.reload();
  } catch {
    /* ignore transient network or storage errors */
  }
}

export function UiProvider({ children }: { children: ReactNode }) {
  const initialDrawer = useRef(storedMenu()).current;
  const pendingAdmin = useRef<OpenAdminOptions | null>(readPendingAdminReopen()).current;
  const loaderSeq = useRef(pendingAdmin || reduceMotion ? 0 : 1);
  const leaveTimer = useRef(0);
  const collapseTimer = useRef(0);
  const scrimTimer = useRef(0);
  const chatResizeTimer = useRef(0);
  const [drawerOpen, setDrawerOpen] = useState(initialDrawer);
  const [drawerTouched, setDrawerTouched] = useState(initialDrawer);
  const [scrimVisible, setScrimVisible] = useState(false);
  const [chatOpen, setChatOpen] = useState(() => document.body.classList.contains("chat-open"));
  const [chatMode, setChatModeState] = useState<ChatMode>(storedChatMode);
  const [homeSection, setHomeSection] = useState<HomeSection>("home");
  const [loaderRun, setLoaderRun] = useState<number>(() => (pendingAdmin || reduceMotion ? 0 : 1));
  const [leavingRun, setLeavingRun] = useState<number>(0);
  const [loaderMode, setLoaderMode] = useState<LoaderMode>("initial");
  const [adminOpen, setAdminOpen] = useState<boolean>(() => Boolean(pendingAdmin));
  const [adminTab, setAdminTab] = useState<AdminTab>(() => pendingAdmin?.tab ?? "overview");
  const [adminBoardSlug, setAdminBoardSlug] = useState<string | null>(
    () => pendingAdmin?.boardSlug ?? null,
  );
  const [adminBlogFocus, setAdminBlogFocus] = useState<AdminBlogFocus>(
    () => pendingAdmin?.blogFocus ?? null,
  );
  const [raffleModal, setRaffleModal] = useState<RaffleModalState | null>(null);
  const [authModal, setAuthModal] = useState<AuthModalMode | null>(null);
  const [dataRev, setDataRev] = useState(0);

  const adminTabRef = useRef(adminTab);
  const adminBoardSlugRef = useRef(adminBoardSlug);
  const adminBlogFocusRef = useRef(adminBlogFocus);
  adminTabRef.current = adminTab;
  adminBoardSlugRef.current = adminBoardSlug;
  adminBlogFocusRef.current = adminBlogFocus;

  useEffect(() => {
    try {
      sessionStorage.removeItem(ADMIN_REOPEN_KEY);
    } catch {
      /* ignore */
    }
  }, []);

  const openAdmin = useCallback((options?: OpenAdminOptions) => {
    const nextTab = options?.tab ?? adminTabRef.current;
    const nextBoardSlug =
      options?.boardSlug !== undefined ? options.boardSlug : adminBoardSlugRef.current;
    const nextBlogFocus =
      options?.blogFocus !== undefined ? options.blogFocus : adminBlogFocusRef.current;
    if (options?.tab) setAdminTab(options.tab);
    if (options?.boardSlug !== undefined) setAdminBoardSlug(options.boardSlug);
    if (options?.blogFocus !== undefined) setAdminBlogFocus(options.blogFocus);
    setAdminOpen(true);
    void refreshIfStaleBundle({
      tab: nextTab,
      boardSlug: nextBoardSlug,
      blogFocus: nextBlogFocus,
    });
  }, []);

  const clearAdminBlogFocus = useCallback(() => {
    setAdminBlogFocus(null);
  }, []);

  const closeAdmin = useCallback(() => {
    setAdminOpen(false);
  }, []);

  const openRaffleModal = useCallback((modal: RaffleModalState) => {
    setRaffleModal(modal);
  }, []);

  const closeRaffleModal = useCallback(() => {
    setRaffleModal(null);
  }, []);

  const openAuthModal = useCallback((mode: AuthModalMode = "register") => {
    setAuthModal(mode === "login" ? "login" : "register");
  }, []);

  const closeAuthModal = useCallback(() => {
    setAuthModal(null);
  }, []);

  const bumpDataRev = useCallback(() => {
    setDataRev((n) => n + 1);
  }, []);

  useEffect(() => {
    let lastFocusRefresh = 0;
    const syncLiveData = () => {
      invalidateBoardsCache();
      invalidateSiteSettingsCache();
      setDataRev((n) => n + 1);
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === DATA_REV_KEY) syncLiveData();
    };
    const onFocus = () => {
      const now = Date.now();
      if (now - lastFocusRefresh < 1500) return;
      lastFocusRefresh = now;
      syncLiveData();
    };

    window.addEventListener("storage", onStorage);
    window.addEventListener("focus", onFocus);

    let bc: BroadcastChannel | null = null;
    try {
      if (typeof BroadcastChannel !== "undefined") {
        bc = new BroadcastChannel(ADMIN_CHANNEL);
        bc.onmessage = () => syncLiveData();
      }
    } catch {
      bc = null;
    }

    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("focus", onFocus);
      try {
        bc?.close();
      } catch {
        /* ignore */
      }
    };
  }, []);

  const playLoader = useCallback(() => {
    const next = ++loaderSeq.current;
    setLoaderMode("demo");
    setLoaderRun(next);
  }, []);

  const startLoaderLeave = useCallback((run: number) => {
    setLeavingRun((cur) => (run > cur ? run : cur));
  }, []);

  const finishLoader = useCallback((run: number) => {
    setLoaderRun((cur) => (cur === run ? 0 : cur));
  }, []);

  const loaderCovering = loaderRun > 0 && leavingRun !== loaderRun;

  useEffect(() => {
    document.body.classList.remove("site-booting");
  }, []);

  useEffect(() => {
    document.body.classList.toggle("site-loading", loaderRun > 0);
    return () => {
      document.body.classList.remove("site-loading");
    };
  }, [loaderRun]);

  useEffect(
    () => () => {
      window.clearTimeout(leaveTimer.current);
      window.clearTimeout(collapseTimer.current);
      window.clearTimeout(scrimTimer.current);
      window.clearTimeout(chatResizeTimer.current);
      document.body.classList.remove("drawer-leaving", "drawer-collapsing");
    },
    [],
  );

  const setDrawer = useCallback((open: boolean) => {
    const wasExpanded =
      document.body.classList.contains("drawer-open") &&
      !document.body.classList.contains("drawer-leaving");
    const narrow = window.matchMedia("(max-width: 800px)").matches;
    window.clearTimeout(leaveTimer.current);
    window.clearTimeout(collapseTimer.current);
    window.clearTimeout(scrimTimer.current);

    if (open) {
      document.body.classList.remove("drawer-leaving", "drawer-collapsing");
      document.body.classList.add("drawer-open");
      setScrimVisible(narrow);
    } else if (wasExpanded && !reduceMotion) {
      document.body.classList.remove("drawer-collapsing");
      document.body.classList.add("drawer-leaving");
      leaveTimer.current = window.setTimeout(() => {
        document.body.classList.remove("drawer-open", "drawer-leaving");
        void document.body.offsetWidth;
        document.body.classList.add("drawer-collapsing");
        collapseTimer.current = window.setTimeout(() => {
          document.body.classList.remove("drawer-collapsing");
        }, 950);
      }, 235);
      if (narrow) {
        scrimTimer.current = window.setTimeout(() => {
          setScrimVisible(false);
        }, 340);
      } else {
        setScrimVisible(false);
      }
    } else if (!document.body.classList.contains("drawer-leaving")) {
      document.body.classList.remove("drawer-open", "drawer-collapsing");
      setScrimVisible(false);
    }

    try {
      sessionStorage.setItem(MENU_KEY, open ? "1" : "0");
    } catch {
      /* private mode */
    }
    setDrawerTouched(true);
    setDrawerOpen(open);
  }, []);

  const setChat = useCallback((open: boolean) => {
    document.body.classList.toggle("chat-open", open);
    try {
      localStorage.setItem(CHAT_KEY, open ? "1" : "0");
    } catch {
      /* private mode */
    }
    window.dispatchEvent(new Event("resize"));
    window.clearTimeout(chatResizeTimer.current);
    if (!reduceMotion) {
      chatResizeTimer.current = window.setTimeout(() => {
        window.dispatchEvent(new Event("resize"));
      }, 500);
    }
    setChatOpen(open);
  }, []);

  const setChatMode = useCallback((mode: ChatMode) => {
    setChatModeState(mode);
    try {
      localStorage.setItem(CHAT_MODE_KEY, mode);
    } catch {
      /* private mode */
    }
  }, []);

  // Restore the remembered drawer, then enable the slide transition on the next frame.
  useEffect(() => {
    if (initialDrawer) setDrawer(true);
    const raf = requestAnimationFrame(() => document.body.classList.add("drawer-ready"));
    return () => cancelAnimationFrame(raf);
  }, [initialDrawer, setDrawer]);

  // Escape closes the drawer (menus that sit on top of it stop the key first).
  useEffect(() => {
    if (!drawerOpen || adminOpen || raffleModal || authModal) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setDrawer(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [drawerOpen, adminOpen, raffleModal, authModal, setDrawer]);

  const value = useMemo<UiValue>(
    () => ({
      drawerOpen,
      drawerTouched,
      scrimVisible,
      setDrawer,
      chatOpen,
      setChat,
      chatMode,
      setChatMode,
      homeSection,
      setHomeSection,
      loaderRun,
      loaderCovering,
      loaderMode,
      playLoader,
      startLoaderLeave,
      finishLoader,
      adminOpen,
      adminTab,
      adminBoardSlug,
      adminBlogFocus,
      openAdmin,
      closeAdmin,
      setAdminTab,
      setAdminBoardSlug,
      clearAdminBlogFocus,
      raffleModal,
      openRaffleModal,
      closeRaffleModal,
      authModal,
      openAuthModal,
      closeAuthModal,
      dataRev,
      bumpDataRev,
    }),
    [
      drawerOpen,
      drawerTouched,
      scrimVisible,
      setDrawer,
      chatOpen,
      setChat,
      chatMode,
      setChatMode,
      homeSection,
      loaderRun,
      loaderCovering,
      loaderMode,
      playLoader,
      startLoaderLeave,
      finishLoader,
      adminOpen,
      adminTab,
      adminBoardSlug,
      adminBlogFocus,
      openAdmin,
      closeAdmin,
      clearAdminBlogFocus,
      raffleModal,
      openRaffleModal,
      closeRaffleModal,
      authModal,
      openAuthModal,
      closeAuthModal,
      dataRev,
      bumpDataRev,
    ],
  );

  return <UiContext.Provider value={value}>{children}</UiContext.Provider>;
}

export function useUi(): UiValue {
  const value = useContext(UiContext);
  if (!value) throw new Error("useUi outside UiProvider");
  return value;
}

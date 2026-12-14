import { Component, useCallback, useEffect, useRef, useState, type ErrorInfo, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useLocation, useNavigate } from "react-router-dom";
import { adminApi, errorCode } from "../../lib/api";
import { invalidateBoardsCache, invalidateSiteSettingsCache, slugFromPath } from "../../lib/boards";
import { useUi, type AdminTab } from "../../state/ui";
import {
  IconActivity,
  IconChat,
  IconClose,
  IconMoon,
  IconNews,
  IconOverview,
  IconRefresh,
  IconShield,
  IconSliders,
  IconSun,
  IconTicket,
  IconTrophy,
  IconUsers,
} from "./AdminIcons";
import { AuditLogTab } from "./AuditLogTab";
import { FollowersChatTab } from "./FollowersChatTab";
import { LeaderboardsTab } from "./LeaderboardsTab";
import { NewsTab } from "./NewsTab";
import { OverviewTab } from "./OverviewTab";
import { RafflesTab } from "./RafflesTab";
import { RolesTab } from "./RolesTab";
import { SiteSettingsTab } from "./SiteSettingsTab";
import { UsersTab } from "./UsersTab";
import type { AdminOverviewData, ToastItem, ToastKind } from "./adminTypes";

const TAB_META: Record<AdminTab, { title: string; subtitle: string }> = {
  overview: {
    title: "Command Overview",
    subtitle: "Live telemetry across leaderboards, raffles, users, and operations",
  },
  leaderboards: {
    title: "Leaderboards & Race Studio",
    subtitle: "Manage wager races, contenders, prize pools, spot payouts, and growth schedules",
  },
  raffles: {
    title: "Stream Raffles & Winner Studio",
    subtitle: "Launch giveaways, inspect Kick entrants, and draw cryptographic winners",
  },
  news: {
    title: "Channel News Studio",
    subtitle: "Publish visual cards, highlighted inline text links, and page layout for /news/",
  },
  chat: {
    title: "Followers Chat & Discord Bridge",
    subtitle: "Send Discord/Site messages, manage personas, and configure wager-gate rules",
  },
  users: {
    title: "Community Accounts",
    subtitle: "Inspect Kick & email identities, active browser sessions, and raffle history",
  },
  roles: {
    title: "Roles & Permissions",
    subtitle: "Create custom staff roles, badges, and granular studio permissions",
  },
  settings: {
    title: "Site Configuration",
    subtitle: "Global promo codes, partner links, and stream community channels",
  },
  audit: {
    title: "Security & Audit Log",
    subtitle: "Immutable trail of administrative actions and state mutations",
  },
};

function readCurrentTheme(): "dark" | "light" {
  if (typeof document === "undefined") return "dark";
  return document.documentElement.getAttribute("data-theme") === "light" ? "light" : "dark";
}

function applySiteTheme(next: "dark" | "light"): void {
  document.documentElement.setAttribute("data-theme", next);
  try {
    localStorage.setItem("kdeenoff-theme-v2", next);
  } catch {
    /* ignore */
  }
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute("content", next === "dark" ? "#0c1218" : "#f7f7f7");
  }
  window.dispatchEvent(new Event("resize"));
}

class AdminTabErrorBoundary extends Component<
  { resetKey: string; onRetry: () => void; children: ReactNode },
  { error: Error | null }
> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidUpdate(prevProps: { resetKey: string }) {
    if (prevProps.resetKey !== this.props.resetKey && this.state.error) {
      this.setState({ error: null });
    }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("[AdminDashboardModal]", error, info.componentStack);
  }

  render() {
    if (this.state.error) {
      return (
        <div className="kadm-panel" style={{ padding: 24, display: "grid", gap: 12 }}>
          <strong>Failed to render this section</strong>
          <p className="kadm-muted" style={{ margin: 0 }}>
            {this.state.error.message || "Unexpected rendering error."}
          </p>
          <div>
            <button
              type="button"
              className="kadm-btn kadm-btn--secondary kadm-btn--sm"
              onClick={() => {
                this.setState({ error: null });
                this.props.onRetry();
              }}
            >
              Retry
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function AdminDashboardModal() {
  const location = useLocation();
  const navigate = useNavigate();
  const {
    adminTab,
    adminBoardSlug,
    closeAdmin,
    setAdminTab,
    setAdminBoardSlug,
    bumpDataRev,
  } = useUi();

  const [overview, setOverview] = useState<AdminOverviewData | null>(null);
  const [overviewLoading, setOverviewLoading] = useState(true);
  const [overviewError, setOverviewError] = useState<string | null>(null);

  const [liveSync, setLiveSync] = useState(true);
  const [refreshNonce, setRefreshNonce] = useState(0);
  const [theme, setTheme] = useState<"dark" | "light">(readCurrentTheme);

  const [createBoardTrigger, setCreateBoardTrigger] = useState(0);
  const [createRaffleTrigger, setCreateRaffleTrigger] = useState(0);

  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const toastSeq = useRef(0);

  const currentPageSlug = slugFromPath(location.pathname);

  const notify = useCallback((text: string, kind: ToastKind = "info") => {
    const id = ++toastSeq.current;
    setToasts((prev) => [...prev.slice(-4), { id, text, kind }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3800);
  }, []);

  const dismissToast = (id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  const fetchOverview = useCallback(async (silent = false) => {
    if (!silent) setOverviewLoading(true);
    try {
      const res = await adminApi<AdminOverviewData>("/api/admin/overview");
      setOverview(res);
      setOverviewError(null);
    } catch (err) {
      setOverviewError(errorCode(err));
    } finally {
      if (!silent) setOverviewLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchOverview(false);
  }, [fetchOverview]);

  // Auto-sync overview every 15s when enabled
  useEffect(() => {
    if (!liveSync) return;
    const id = window.setInterval(() => {
      if (!document.hidden) {
        void fetchOverview(true);
      }
    }, 15_000);
    return () => window.clearInterval(id);
  }, [liveSync, fetchOverview]);

  // Lock body scroll & handle Escape in capture phase so background drawers/menus stay untouched
  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.body.classList.add("admin-modal-open");

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        closeAdmin();
      }
    };
    document.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.body.classList.remove("admin-modal-open");
      document.removeEventListener("keydown", onKeyDown, true);
    };
  }, [closeAdmin]);

  const handleDataChanged = useCallback(() => {
    invalidateBoardsCache();
    invalidateSiteSettingsCache();
    bumpDataRev();
    void fetchOverview(true);
  }, [bumpDataRev, fetchOverview]);

  const handleNavigateTab = useCallback(
    (tab: AdminTab, boardSlug?: string | null) => {
      setAdminTab(tab);
      if (boardSlug !== undefined) {
        setAdminBoardSlug(boardSlug);
      }
    },
    [setAdminTab, setAdminBoardSlug],
  );

  const handleQuickCreateBoard = useCallback(() => {
    setAdminBoardSlug(null);
    setAdminTab("leaderboards");
    setCreateBoardTrigger((n) => n + 1);
  }, [setAdminBoardSlug, setAdminTab]);

  const handleQuickCreateRaffle = useCallback(() => {
    setAdminTab("raffles");
    setCreateRaffleTrigger((n) => n + 1);
  }, [setAdminTab]);

  const handleOpenPublicPath = useCallback(
    (path: string) => {
      closeAdmin();
      navigate(path);
    },
    [closeAdmin, navigate],
  );

  const handleManualRefresh = () => {
    void fetchOverview(false);
    setRefreshNonce((n) => n + 1);
  };

  const toggleTheme = () => {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    applySiteTheme(next);
  };

  const meta = TAB_META[adminTab];
  const kpis = overview?.kpis;

  return createPortal(
    <div
      className="kadm-overlay"
      style={{ position: "fixed", inset: 0, zIndex: 940, display: "grid", placeItems: "center" }}
      role="dialog"
      aria-modal="true"
      aria-label="KDeenOff Admin Dashboard"
      data-admin-dashboard=""
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) closeAdmin();
      }}
    >
      <div className="kadm-shell">
        {/* Sidebar Navigation */}
        <aside className="kadm-sidebar">
          <div className="kadm-sidebar__brand">
            <img src="/img/brand/mark-muzzle.png" alt="" width={32} height={22} />
            <div className="kadm-sidebar__brand-copy">
              <strong>KDEENOFF</strong>
              <span className="kadm-sidebar__tag">Admin Panel</span>
            </div>
          </div>

          <nav className="kadm-nav" aria-label="Admin sections">
            <button
              type="button"
              className={`kadm-nav__item${adminTab === "overview" ? " is-active" : ""}`}
              onClick={() => handleNavigateTab("overview")}
            >
              <IconOverview size={17} />
              <span>Overview</span>
            </button>

            <button
              type="button"
              className={`kadm-nav__item${adminTab === "leaderboards" ? " is-active" : ""}`}
              onClick={() => handleNavigateTab("leaderboards")}
            >
              <IconTrophy size={17} />
              <span>Leaderboards</span>
              {kpis != null && (
                <span className="kadm-nav__count">{kpis.activeBoards}</span>
              )}
            </button>

            <button
              type="button"
              className={`kadm-nav__item${adminTab === "raffles" ? " is-active" : ""}`}
              onClick={() => handleNavigateTab("raffles")}
            >
              <IconTicket size={17} />
              <span>Raffles</span>
              {kpis != null && (
                <span
                  className={`kadm-nav__count${kpis.awaitingWinnerRaffles > 0 ? " is-warn" : ""}`}
                  title={
                    kpis.awaitingWinnerRaffles > 0
                      ? `${kpis.awaitingWinnerRaffles} awaiting winner draw`
                      : undefined
                  }
                >
                  {kpis.liveRaffles}
                </span>
              )}
            </button>

            <button
              type="button"
              className={`kadm-nav__item${adminTab === "news" ? " is-active" : ""}`}
              onClick={() => handleNavigateTab("news")}
            >
              <IconNews size={17} />
              <span>Channel News</span>
            </button>

            <button
              type="button"
              className={`kadm-nav__item${adminTab === "chat" ? " is-active" : ""}`}
              onClick={() => handleNavigateTab("chat")}
            >
              <IconChat size={17} />
              <span>Followers Chat</span>
            </button>

            <button
              type="button"
              className={`kadm-nav__item${adminTab === "users" ? " is-active" : ""}`}
              onClick={() => handleNavigateTab("users")}
            >
              <IconUsers size={17} />
              <span>Users</span>
              {kpis != null && (
                <span className="kadm-nav__count">{kpis.totalUsers}</span>
              )}
            </button>

            <button
              type="button"
              className={`kadm-nav__item${adminTab === "roles" ? " is-active" : ""}`}
              onClick={() => handleNavigateTab("roles")}
            >
              <IconShield size={17} />
              <span>Roles</span>
            </button>

            <button
              type="button"
              className={`kadm-nav__item${adminTab === "settings" ? " is-active" : ""}`}
              onClick={() => handleNavigateTab("settings")}
            >
              <IconSliders size={17} />
              <span>Site Settings</span>
            </button>

            <button
              type="button"
              className={`kadm-nav__item${adminTab === "audit" ? " is-active" : ""}`}
              onClick={() => handleNavigateTab("audit")}
            >
              <IconActivity size={17} />
              <span>Audit Log</span>
              {kpis != null && kpis.auditLast24h > 0 && (
                <span className="kadm-nav__count">{kpis.auditLast24h}</span>
              )}
            </button>
          </nav>

          {currentPageSlug && (
            <div className="kadm-sidebar__context">
              <span className="kadm-mini-label">Current Page Shortcut</span>
              <button
                type="button"
                className="kadm-btn kadm-btn--secondary kadm-btn--sm"
                style={{ width: "100%", justifyContent: "flex-start" }}
                onClick={() => handleNavigateTab("leaderboards", currentPageSlug)}
              >
                <IconTrophy size={14} />
                <span className="kadm-truncate">Edit {currentPageSlug}</span>
              </button>
            </div>
          )}

          <div className="kadm-sidebar__foot">
            <div className="kadm-sidebar__actor">
              <IconShield size={15} />
              <span className="kadm-truncate">{overview?.actor.email || "Admin"}</span>
            </div>
            <button
              type="button"
              className="kadm-btn kadm-btn--ghost kadm-btn--sm"
              style={{ width: "100%" }}
              onClick={closeAdmin}
            >
              Back to Site (Esc)
            </button>
          </div>
        </aside>

        {/* Main Workspace */}
        <div className="kadm-main">
          <header className="kadm-topbar">
            <div className="kadm-topbar__titles">
              <h1 className="kadm-topbar__title">{meta.title}</h1>
              <p className="kadm-topbar__sub">{meta.subtitle}</p>
            </div>

            <div className="kadm-topbar__controls">
              <button
                type="button"
                className={`kadm-btn kadm-btn--ghost kadm-btn--sm${liveSync ? " is-active" : ""}`}
                onClick={() => setLiveSync((v) => !v)}
                title="Toggle 15-second live metrics refresh"
              >
                <span className={`kadm-live-dot${liveSync ? " is-on" : ""}`} />
                <span>{liveSync ? "Live 15s" : "Paused"}</span>
              </button>

              <button
                type="button"
                className="kadm-btn kadm-btn--secondary kadm-btn--sm"
                onClick={handleManualRefresh}
                title="Refresh dashboard data"
              >
                <IconRefresh size={14} />
                <span>Refresh</span>
              </button>

              <button
                type="button"
                className="kadm-btn kadm-btn--ghost kadm-btn--sm"
                onClick={toggleTheme}
                aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
                title={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
              >
                {theme === "dark" ? <IconSun size={15} /> : <IconMoon size={15} />}
              </button>

              <button
                type="button"
                className="kadm-btn kadm-btn--secondary kadm-btn--sm"
                data-admin-close=""
                onClick={closeAdmin}
                aria-label="Close Admin Dashboard"
              >
                <IconClose size={16} />
                <span>Close</span>
              </button>
            </div>
          </header>

          <div className="kadm-content" key={refreshNonce}>
            <AdminTabErrorBoundary
              resetKey={`${adminTab}:${refreshNonce}`}
              onRetry={handleManualRefresh}
            >
              {adminTab === "overview" && (
                <OverviewTab
                  data={overview}
                  loading={overviewLoading}
                  error={overviewError}
                  onNavigateTab={handleNavigateTab}
                  onQuickCreateBoard={handleQuickCreateBoard}
                  onQuickCreateRaffle={handleQuickCreateRaffle}
                  onOpenPublicPath={handleOpenPublicPath}
                  notify={notify}
                  onChanged={handleDataChanged}
                />
              )}

              {adminTab === "leaderboards" && (
                <LeaderboardsTab
                  boardSlug={adminBoardSlug}
                  createTrigger={createBoardTrigger}
                  onSelectBoardSlug={setAdminBoardSlug}
                  notify={notify}
                  onChanged={handleDataChanged}
                  onOpenPublicPath={handleOpenPublicPath}
                />
              )}

              {adminTab === "raffles" && (
                <RafflesTab
                  createTrigger={createRaffleTrigger}
                  notify={notify}
                  onChanged={handleDataChanged}
                  onOpenPublicPath={handleOpenPublicPath}
                />
              )}

              {adminTab === "news" && (
                <NewsTab
                  notify={notify}
                  onChanged={handleDataChanged}
                  onOpenPublicPath={handleOpenPublicPath}
                />
              )}

              {adminTab === "chat" && (
                <FollowersChatTab notify={notify} onChanged={handleDataChanged} />
              )}

              {adminTab === "users" && (
                <UsersTab notify={notify} onChanged={handleDataChanged} />
              )}

              {adminTab === "roles" && (
                <RolesTab notify={notify} onChanged={handleDataChanged} />
              )}

              {adminTab === "settings" && (
                <SiteSettingsTab notify={notify} onChanged={handleDataChanged} />
              )}

              {adminTab === "audit" && <AuditLogTab notify={notify} />}
            </AdminTabErrorBoundary>
          </div>
        </div>

        {/* Floating Toasts */}
        {toasts.length > 0 && (
          <div className="kadm-toast-stack" role="status" aria-live="polite">
            {toasts.map((t) => (
              <div key={t.id} className={`kadm-toast kadm-toast--${t.kind}`}>
                <span>{t.text}</span>
                <button
                  type="button"
                  className="kadm-toast__close"
                  aria-label="Dismiss notification"
                  onClick={() => dismissToast(t.id)}
                >
                  <IconClose size={13} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { Link } from "react-router-dom";
import { adminApi, errorCode, getJson, postJson } from "../lib/api";
import { kickColor, renderKickContent } from "../lib/chatFormat";
import { safeAvatar } from "../lib/format";
import {
  hasAdminPermission,
  type FollowersChatEligibility,
  type FollowersChatMessage,
  type FollowersChatResponse,
  type FollowersChatSettings,
} from "../lib/types";
import { useSession } from "../state/session";
import { useUi } from "../state/ui";

const TIME_FMT = new Intl.DateTimeFormat("en-US", {
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

const DAY_TIME_FMT = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

const FULL_TIME_FMT = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

function formatChatTime(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return "";
  const d = new Date(ms);
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  return sameDay ? TIME_FMT.format(d) : DAY_TIME_FMT.format(d);
}

function formatChatFullTime(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return "";
  return FULL_TIME_FMT.format(ms);
}

function toLocalInputValue(ms: number | null | undefined): string {
  const n = Number(ms);
  if (!Number.isFinite(n) || n <= 0) return "";
  const d = new Date(n);
  const pad = (x: number) => String(x).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function fromLocalInputValue(value: string | null | undefined): number | null {
  const s = String(value || "").trim();
  if (!s) return null;
  const t = new Date(s).getTime();
  return Number.isFinite(t) ? t : null;
}

function formatUsdCents(cents: number): string {
  const dollars = cents / 100;
  return dollars >= 100 || Number.isInteger(dollars)
    ? `$${dollars.toLocaleString("en-US", { maximumFractionDigits: 0 })}`
    : `$${dollars.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function DiscordMark({ size = 14 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994.021-.041.001-.09-.041-.106a13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.028zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z" />
    </svg>
  );
}

function LockIcon() {
  return (
    <svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x={4} y={11} width={16} height={10} rx={2} />
      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </svg>
  );
}

function PinMiniIcon() {
  return (
    <svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 17v5" />
      <path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z" />
    </svg>
  );
}

function SendArrowIcon() {
  return (
    <svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <line x1={22} y1={2} x2={11} y2={13} />
      <polygon points="22 2 15 22 11 13 2 9 22 2" />
    </svg>
  );
}

function EditMiniIcon() {
  return (
    <svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.1} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
    </svg>
  );
}

function TrashMiniIcon() {
  return (
    <svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.1} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polyline points="3 6 5 6 21 6" />
      <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
    </svg>
  );
}

const SEND_ERRORS: Record<string, string> = {
  slow_down: "Slow down a moment before sending again.",
  empty: "Enter a message first.",
  not_signed_in: "Sign in to post in Followers Chat.",
  no_partner_username: "Save your partner username in Account Settings first.",
  insufficient_wager: "Play under the channel code to unlock chat.",
  chat_locked: "Followers Chat is temporarily read-only.",
  muted: "Your account is muted in Followers Chat.",
};

interface FollowersChatPanelProps {
  active: boolean;
  chatOpen: boolean;
  onUnreadChange: (hasUnread: boolean) => void;
}

export function FollowersChatPanel({
  active,
  chatOpen,
  onUnreadChange,
}: FollowersChatPanelProps) {
  const { account, signedIn, accountRev } = useSession();
  const { dataRev, openAuthModal, openAdmin } = useUi();
  const canModerateChat = Boolean(
    signedIn &&
      (hasAdminPermission(account, "chat_moderate") ||
        hasAdminPermission(account, "chat_studio")),
  );

  const [messages, setMessages] = useState<FollowersChatMessage[]>([]);
  const [pinnedMessage, setPinnedMessage] = useState<FollowersChatMessage | null>(null);
  const [eligibility, setEligibility] = useState<FollowersChatEligibility | null>(null);
  const [settings, setSettings] = useState<FollowersChatSettings>({
    discordLabel: "#followers-chat",
    discordUrl: "",
    locked: false,
    minWageredCents: 1,
  });
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState("");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editingDraft, setEditingDraft] = useState("");
  const [editingTimeDraft, setEditingTimeDraft] = useState("");
  const [editingOrigTimeIso, setEditingOrigTimeIso] = useState("");
  const [editError, setEditError] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  const logRef = useRef<HTMLDivElement | null>(null);
  const pinnedScrollRef = useRef(true);
  const lastSeenIdRef = useRef(0);
  const activeRef = useRef(active);
  activeRef.current = active;

  const stickToBottom = useCallback(() => {
    const log = logRef.current;
    if (!log || !pinnedScrollRef.current) return;
    log.scrollTop = log.scrollHeight;
  }, []);

  const loadChat = useCallback(
    async (signal?: AbortSignal) => {
      try {
        const res = await getJson<FollowersChatResponse>("/api/chat/followers", {
          cache: "no-store",
          signal,
        });
        if (signal?.aborted) return;
        const incoming = Array.isArray(res.messages) ? res.messages : [];
        setMessages(incoming);
        setPinnedMessage(res.pinnedMessage || null);
        setEligibility(res.eligibility || null);
        if (res.settings) setSettings(res.settings);

        const newestId = incoming.reduce((max, m) => (m.id > max ? m.id : max), 0);
        if (activeRef.current) {
          if (newestId > lastSeenIdRef.current) lastSeenIdRef.current = newestId;
          onUnreadChange(false);
        } else if (lastSeenIdRef.current > 0 && newestId > lastSeenIdRef.current) {
          onUnreadChange(true);
        } else if (lastSeenIdRef.current === 0 && newestId > 0) {
          lastSeenIdRef.current = newestId;
        }
      } catch {
        /* keep current messages on transient error */
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [onUnreadChange],
  );

  useEffect(() => {
    if (active) {
      const newestId = messages.reduce((max, m) => (m.id > max ? m.id : max), 0);
      if (newestId > lastSeenIdRef.current) lastSeenIdRef.current = newestId;
      onUnreadChange(false);
      pinnedScrollRef.current = true;
      stickToBottom();
    }
  }, [active, messages, onUnreadChange, stickToBottom]);

  useEffect(() => {
    stickToBottom();
  }, [messages, stickToBottom]);

  useEffect(() => {
    const ctrl = new AbortController();
    void loadChat(ctrl.signal);
    return () => ctrl.abort();
  }, [loadChat, dataRev, accountRev]);

  useEffect(() => {
    if (!chatOpen) return;
    const pollMs = active ? 4_000 : 15_000;
    const arm = () => {
      if (document.hidden || !chatOpen) return 0;
      return window.setInterval(() => {
        void loadChat();
      }, pollMs);
    };
    let timer = arm();
    const onVis = () => {
      window.clearInterval(timer);
      if (!document.hidden) void loadChat();
      timer = arm();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [chatOpen, active, loadChat]);

  const onScroll = () => {
    const log = logRef.current;
    if (!log) return;
    pinnedScrollRef.current = log.scrollHeight - log.scrollTop - log.clientHeight < 80;
  };

  const handleSend = async (event: FormEvent) => {
    event.preventDefault();
    const text = draft.trim();
    if (!text || sending) return;
    setSending(true);
    setSendError("");
    try {
      const res = await postJson<{ ok?: boolean; message?: FollowersChatMessage }>(
        "/api/chat/followers",
        { content: text },
      );
      setDraft("");
      pinnedScrollRef.current = true;
      if (res.message) {
        const msg = res.message;
        setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
        lastSeenIdRef.current = Math.max(lastSeenIdRef.current, msg.id);
      } else {
        await loadChat();
      }
    } catch (err) {
      const code = errorCode(err);
      setSendError(SEND_ERRORS[code] || "Could not send message. Try again.");
      if (code === "not_signed_in" || code === "insufficient_wager" || code === "chat_locked" || code === "muted") {
        void loadChat();
      }
    } finally {
      setSending(false);
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await adminApi(`/api/chat/followers/${id}`, { method: "DELETE" });
      setMessages((prev) => prev.filter((m) => m.id !== id));
      if (pinnedMessage?.id === id) setPinnedMessage(null);
      if (editingId === id) {
        setEditingId(null);
        setEditingDraft("");
      }
    } catch {
      /* ignore */
    }
  };

  const handleTogglePin = async (msg: FollowersChatMessage) => {
    const nextPinned = msg.pinned ? 0 : 1;
    try {
      const res = await adminApi<{ ok?: boolean; message?: FollowersChatMessage }>(
        `/api/chat/followers/${msg.id}`,
        { method: "PATCH", body: { pinned: nextPinned } },
      );
      const updated = res.message || { ...msg, pinned: nextPinned };
      setMessages((prev) =>
        prev.map((m) => {
          if (m.id === msg.id) return updated;
          return nextPinned ? { ...m, pinned: 0 } : m;
        }),
      );
      if (nextPinned) {
        setPinnedMessage(updated);
      } else if (pinnedMessage?.id === msg.id) {
        setPinnedMessage(null);
      }
    } catch {
      /* ignore */
    }
  };

  const startEditingMessage = (msg: FollowersChatMessage) => {
    const iso = toLocalInputValue(msg.created_at);
    setEditingId(msg.id);
    setEditingDraft(msg.content);
    setEditingTimeDraft(iso);
    setEditingOrigTimeIso(iso);
    setEditError("");
  };

  const cancelEditingMessage = () => {
    setEditingId(null);
    setEditingDraft("");
    setEditingTimeDraft("");
    setEditingOrigTimeIso("");
    setEditError("");
  };

  const handleSaveEdit = async (id: number) => {
    const clean = editingDraft.trim();
    if (!clean || savingEdit) return;
    const patchBody: { content: string; created_at?: number } = { content: clean };
    if (editingTimeDraft !== editingOrigTimeIso) {
      const ts = fromLocalInputValue(editingTimeDraft);
      if (ts === null) {
        setEditError("Enter a valid date and time");
        return;
      }
      patchBody.created_at = ts;
    }
    setSavingEdit(true);
    setEditError("");
    try {
      const res = await adminApi<{ ok?: boolean; message?: FollowersChatMessage }>(
        `/api/chat/followers/${id}`,
        { method: "PATCH", body: patchBody },
      );
      const updated = res.message;
      if (updated) {
        setMessages((prev) =>
          prev
            .map((m) => (m.id === id ? updated : m))
            .sort((a, b) => (a.created_at - b.created_at) || (a.id - b.id)),
        );
        if (pinnedMessage?.id === id) setPinnedMessage(updated);
      } else {
        await loadChat();
      }
      cancelEditingMessage();
    } catch (err) {
      setEditError(errorCode(err) || "Failed to save changes");
    } finally {
      setSavingEdit(false);
    }
  };

  const promoCode = eligibility?.promoCode || "KDEENOFF";
  const minCents = eligibility?.minWageredCents ?? settings.minWageredCents;
  const userCents = eligibility?.userWageredCents ?? 0;

  return (
    <div
      className="fchat-panel"
      hidden={!active}
      aria-hidden={!active || undefined}
      role="tabpanel"
      id="followers-chat-panel"
    >
      <div className="fchat-subbar">
        <span className="fchat-subbar__left">
          <DiscordMark size={14} />
          <span className="fchat-subbar__chan">{settings.discordLabel}</span>
          <span className="fchat-subbar__sep" aria-hidden="true">·</span>
          <span>Discord &amp; Site</span>
        </span>
        <span className="fchat-subbar__actions">
          {canModerateChat && (
            <button
              type="button"
              className="fchat-subbar__btn"
              tabIndex={chatOpen && active ? 0 : -1}
              onClick={() => openAdmin({ tab: "chat" })}
            >
              Studio
            </button>
          )}
          {settings.discordUrl && (
            <a
              className="fchat-subbar__link"
              href={settings.discordUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              Join
            </a>
          )}
        </span>
      </div>

      {pinnedMessage && (
        <div className="fchat-pinned" title={pinnedMessage.content}>
          <span className="fchat-pinned__icon">
            <PinMiniIcon />
          </span>
          <div className="fchat-pinned__body">
            <strong>{pinnedMessage.author_name}:</strong>{" "}
            <span>{pinnedMessage.content}</span>
          </div>
        </div>
      )}

      <div
        ref={logRef}
        className="kick-chat__log fchat-log"
        id="followers-chat-log"
        tabIndex={chatOpen && active ? 0 : -1}
        onScroll={onScroll}
      >
        {loading && messages.length === 0 ? (
          <p className="kick-chat__status">Loading followers chat…</p>
        ) : messages.length === 0 ? (
          <p className="kick-chat__status">No messages yet. Say hello to the community.</p>
        ) : (
          messages.map((msg) => {
            const avatar = safeAvatar(msg.author_avatar);
            const color = kickColor(msg.author_color);
            const isDiscord = msg.source === "discord";
            return (
              <div key={msg.id} className="kick-chat__msg fchat-msg">
                <div className="fchat-msg__line">
                  {avatar && (
                    <img
                      className="kick-chat__avatar"
                      src={avatar}
                      alt=""
                      width={20}
                      height={20}
                      loading="lazy"
                      decoding="async"
                    />
                  )}
                  {isDiscord && (
                    <span
                      className="fchat-badge fchat-badge--discord"
                      title={msg.discord_tag ? `Discord: ${msg.discord_tag}` : "Sent from Discord"}
                    >
                      <DiscordMark size={10} />
                      <span>DISCORD</span>
                    </span>
                  )}
                  {msg.author_badge && (
                    <span className="fchat-badge fchat-badge--role">{msg.author_badge}</span>
                  )}
                  <span
                    className="kick-chat__name"
                    style={color ? { color } : undefined}
                  >
                    {msg.author_name}
                  </span>
                  {editingId === msg.id ? (
                    <form
                      className="fchat-edit-form"
                      onSubmit={(e) => {
                        e.preventDefault();
                        void handleSaveEdit(msg.id);
                      }}
                    >
                      <input
                        type="text"
                        className="fchat-edit-form__input"
                        maxLength={320}
                        value={editingDraft}
                        disabled={savingEdit}
                        autoFocus
                        onChange={(e) => setEditingDraft(e.target.value)}
                      />
                      <div className="fchat-edit-form__row">
                        <input
                          type="datetime-local"
                          className="fchat-edit-form__time"
                          aria-label="Message time"
                          value={editingTimeDraft}
                          disabled={savingEdit}
                          onChange={(e) => {
                            setEditingTimeDraft(e.target.value);
                            if (editError) setEditError("");
                          }}
                        />
                        <button
                          type="button"
                          className="fchat-edit-form__btn"
                          disabled={savingEdit}
                          onClick={() => {
                            setEditingTimeDraft(toLocalInputValue(Date.now()));
                            setEditingOrigTimeIso("");
                            if (editError) setEditError("");
                          }}
                        >
                          Now
                        </button>
                      </div>
                      {editError && (
                        <span className="fchat-edit-form__err" role="alert">
                          {editError}
                        </span>
                      )}
                      <div className="fchat-edit-form__actions">
                        <button
                          type="submit"
                          className="fchat-edit-form__btn fchat-edit-form__btn--save"
                          disabled={savingEdit || !editingDraft.trim()}
                        >
                          {savingEdit ? "Saving…" : "Save"}
                        </button>
                        <button
                          type="button"
                          className="fchat-edit-form__btn"
                          disabled={savingEdit}
                          onClick={cancelEditingMessage}
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                  ) : (
                    <span className="fchat-msg__text">{renderKickContent(msg.content)}</span>
                  )}
                </div>
                <div className="fchat-msg__meta">
                  {canModerateChat ? (
                    <button
                      type="button"
                      className="fchat-time fchat-time--editable"
                      title={`Edit timestamp (${formatChatFullTime(msg.created_at)})`}
                      onClick={() => startEditingMessage(msg)}
                    >
                      <time>{formatChatTime(msg.created_at)}</time>
                    </button>
                  ) : (
                    <time className="fchat-time" title={formatChatFullTime(msg.created_at)}>
                      {formatChatTime(msg.created_at)}
                    </time>
                  )}
                  {canModerateChat && (
                    <>
                      <button
                        type="button"
                        className="fchat-act"
                        aria-label={`Edit message from ${msg.author_name}`}
                        title="Edit message & time"
                        onClick={() => startEditingMessage(msg)}
                      >
                        <EditMiniIcon />
                      </button>
                      <button
                        type="button"
                        className={`fchat-act${msg.pinned ? " is-pinned" : ""}`}
                        aria-label={`${msg.pinned ? "Unpin" : "Pin"} message from ${msg.author_name}`}
                        title={msg.pinned ? "Unpin message" : "Pin message"}
                        onClick={() => void handleTogglePin(msg)}
                      >
                        <PinMiniIcon />
                      </button>
                      <button
                        type="button"
                        className="fchat-del"
                        aria-label={`Delete message from ${msg.author_name}`}
                        title="Delete message"
                        onClick={() => void handleDelete(msg.id)}
                      >
                        <TrashMiniIcon />
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      <div className="fchat-foot">
        {eligibility?.canWrite ? (
          <form className="fchat-form" onSubmit={(e) => void handleSend(e)}>
            {sendError && (
              <p className="fchat-form__err" role="alert">
                {sendError}
              </p>
            )}
            <div className="fchat-form__row">
              <input
                type="text"
                className="fchat-input"
                placeholder="Message followers chat…"
                maxLength={320}
                value={draft}
                disabled={sending}
                tabIndex={chatOpen && active ? 0 : -1}
                onChange={(e) => {
                  setDraft(e.target.value);
                  if (sendError) setSendError("");
                }}
              />
              <button
                type="submit"
                className="fchat-send"
                disabled={sending || !draft.trim()}
                aria-label="Send message"
                tabIndex={chatOpen && active ? 0 : -1}
              >
                <SendArrowIcon />
              </button>
            </div>
          </form>
        ) : (
          <div className="fchat-locked">
            <span className="fchat-locked__icon">
              <LockIcon />
            </span>
            <div className="fchat-locked__copy">
              {eligibility?.reason === "not_signed_in" ? (
                <>
                  <span>
                    Sign in &amp; play with code <strong>{promoCode}</strong> to chat.
                  </span>
                  <button
                    type="button"
                    className="fchat-locked__btn"
                    tabIndex={chatOpen && active ? 0 : -1}
                    onClick={() => openAuthModal("login")}
                  >
                    Sign in
                  </button>
                </>
              ) : eligibility?.reason === "no_partner_username" ? (
                <>
                  <span>
                    Save your partner username (code <strong>{promoCode}</strong>) to chat.
                  </span>
                  <Link
                    className="fchat-locked__btn"
                    to="/account/"
                    tabIndex={chatOpen && active ? 0 : -1}
                  >
                    Account
                  </Link>
                </>
              ) : eligibility?.reason === "insufficient_wager" ? (
                <>
                  <span>
                    {minCents <= 1
                      ? <>Wager with code <strong>{promoCode}</strong> on a partner site to unlock chat.</>
                      : <>Wager {formatUsdCents(minCents)} with code <strong>{promoCode}</strong> to unlock chat ({formatUsdCents(userCents)} / {formatUsdCents(minCents)}).</>}
                  </span>
                  <Link
                    className="fchat-locked__btn"
                    to="/bonuses/"
                    tabIndex={chatOpen && active ? 0 : -1}
                  >
                    Bonuses
                  </Link>
                </>
              ) : eligibility?.reason === "muted" ? (
                <span>Your account is muted in Followers Chat.</span>
              ) : (
                <span>Followers Chat is currently in read-only mode.</span>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

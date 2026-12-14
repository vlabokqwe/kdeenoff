import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { adminApi, errorCode } from "../../lib/api";
import { safeAvatar } from "../../lib/format";
import { hasAdminPermission } from "../../lib/types";
import { useSession } from "../../state/session";
import {
  IconCheck,
  IconDiscord,
  IconEdit,
  IconPlus,
  IconRefresh,
  IconTrash,
} from "./AdminIcons";
import {
  fmtDateTime,
  fmtShortDate,
  fromLocalISO,
  relTime,
  toLocalISO,
  type AdminChatMessage,
  type AdminChatPersona,
  type AdminChatSettings,
  type ToastKind,
} from "./adminTypes";

interface FollowersChatTabProps {
  notify: (text: string, kind?: ToastKind) => void;
  onChanged: () => void;
}

interface LeaderboardPlayerOption {
  username: string;
  wagered_cents: number;
}

type FeedFilter = "all" | "discord" | "site" | "real" | "simulated";

export function FollowersChatTab({ notify, onChanged }: FollowersChatTabProps) {
  const { account } = useSession();
  const canStudio = hasAdminPermission(account, "chat_studio");
  const canModerate = hasAdminPermission(account, "chat_moderate") || canStudio;

  const [messages, setMessages] = useState<AdminChatMessage[]>([]);
  const [personas, setPersonas] = useState<AdminChatPersona[]>([]);
  const [lbPlayers, setLbPlayers] = useState<LeaderboardPlayerOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<FeedFilter>("all");

  // Inline message editing
  const [editingMsgId, setEditingMsgId] = useState<number | null>(null);
  const [editingText, setEditingText] = useState("");
  const [editingTime, setEditingTime] = useState("");
  const [editingOrigTimeIso, setEditingOrigTimeIso] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  // Compose as Site Follower or Discord Member
  const [source, setSource] = useState<"discord" | "site">("discord");
  const [authorName, setAuthorName] = useState("slot_wizard");
  const [authorBadge, setAuthorBadge] = useState("VIP");
  const [authorColor, setAuthorColor] = useState("#5865F2");
  const [discordTag, setDiscordTag] = useState("slot_wizard#0420");
  const [authorAvatar, setAuthorAvatar] = useState("");
  const [content, setContent] = useState("");
  const [sendTime, setSendTime] = useState("");
  const [pinMsg, setPinMsg] = useState(false);
  const [sending, setSending] = useState(false);
  const [savingPersona, setSavingPersona] = useState(false);

  // Bridge & Wager Gate Settings
  const [minWagerDollars, setMinWagerDollars] = useState("0.01");
  const [discordLabel, setDiscordLabel] = useState("#followers-chat");
  const [discordUrl, setDiscordUrl] = useState("");
  const [locked, setLocked] = useState(false);
  const [autoSimEnabled, setAutoSimEnabled] = useState(false);
  const [autoSimIntervalSec, setAutoSimIntervalSec] = useState("90");
  const [savingSettings, setSavingSettings] = useState(false);
  const [clearingMode, setClearingMode] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApi<{
        messages?: AdminChatMessage[];
        personas?: AdminChatPersona[];
        leaderboardPlayers?: LeaderboardPlayerOption[];
        settings?: AdminChatSettings;
      }>("/api/admin/chat");
      setMessages(Array.isArray(res.messages) ? res.messages : []);
      setPersonas(Array.isArray(res.personas) ? res.personas : []);
      setLbPlayers(Array.isArray(res.leaderboardPlayers) ? res.leaderboardPlayers : []);
      if (res.settings) {
        setMinWagerDollars((res.settings.minWageredCents / 100).toFixed(2));
        setDiscordLabel(res.settings.discordLabel || "#followers-chat");
        setDiscordUrl(res.settings.discordUrl || "");
        setLocked(Boolean(res.settings.locked));
        setAutoSimEnabled(Boolean(res.settings.autoSimEnabled));
        setAutoSimIntervalSec(String(res.settings.autoSimIntervalSec || 90));
      }
    } catch (err) {
      notify(`Failed to load followers chat: ${errorCode(err)}`, "error");
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    void load();
  }, [load]);

  const applyPersona = (p: AdminChatPersona) => {
    setSource(p.source);
    setAuthorName(p.name);
    setAuthorBadge(p.badge || "");
    setAuthorColor(p.color || (p.source === "discord" ? "#5865F2" : "#22C55E"));
    setDiscordTag(p.discord_tag || p.name);
    setAuthorAvatar(p.raw_avatar_url || "");
  };

  const applyLeaderboardPlayer = (username: string) => {
    setSource("site");
    setAuthorName(username);
    setAuthorBadge("");
    setAuthorColor("#22C55E");
    setDiscordTag("");
    setAuthorAvatar("");
  };

  const handleSend = async (e?: FormEvent) => {
    e?.preventDefault();
    if (!authorName.trim() || !content.trim()) {
      notify("Author name and message are required", "error");
      return;
    }
    let createdAt: number | undefined;
    if (sendTime.trim()) {
      const parsed = fromLocalISO(sendTime);
      if (parsed === null) {
        notify("Enter a valid message date and time", "error");
        return;
      }
      createdAt = parsed;
    }
    setSending(true);
    try {
      await adminApi("/api/admin/chat/send", {
        method: "POST",
        body: {
          source,
          author_name: authorName.trim(),
          author_badge: authorBadge,
          author_color: authorColor.trim(),
          author_avatar: authorAvatar.trim(),
          discord_tag: source === "discord" ? (discordTag.trim() || authorName.trim()) : "",
          content: content.trim(),
          pinned: pinMsg,
          ...(createdAt !== undefined ? { created_at: createdAt } : {}),
        },
      });
      setContent("");
      setSendTime("");
      setPinMsg(false);
      await load();
      onChanged();
      notify(`Sent ${source === "discord" ? "Discord" : "Site"} follower message`, "success");
    } catch (err) {
      notify(`Send failed: ${errorCode(err)}`, "error");
    } finally {
      setSending(false);
    }
  };

  const nudgeSendTime = (deltaMs: number) => {
    const base = fromLocalISO(sendTime) ?? Date.now();
    setSendTime(toLocalISO(base + deltaMs));
  };

  const handleSavePersona = async () => {
    if (!authorName.trim()) {
      notify("Enter an author name to save as a persona", "error");
      return;
    }
    setSavingPersona(true);
    try {
      await adminApi("/api/admin/chat/personas", {
        method: "POST",
        body: {
          source,
          name: authorName.trim(),
          badge: authorBadge,
          color: authorColor.trim(),
          avatar_url: authorAvatar.trim(),
          discord_tag: source === "discord" ? (discordTag.trim() || authorName.trim()) : "",
        },
      });
      await load();
      notify(`Saved persona "${authorName.trim()}"`, "success");
    } catch (err) {
      notify(`Could not save persona: ${errorCode(err)}`, "error");
    } finally {
      setSavingPersona(false);
    }
  };

  const handleDeletePersona = async (id: number) => {
    try {
      await adminApi(`/api/admin/chat/personas/${id}`, { method: "DELETE" });
      await load();
    } catch (err) {
      notify(`Delete failed: ${errorCode(err)}`, "error");
    }
  };

  const handleTogglePin = async (msg: AdminChatMessage) => {
    try {
      await adminApi(`/api/admin/chat/messages/${msg.id}`, {
        method: "PATCH",
        body: { pinned: msg.pinned ? 0 : 1 },
      });
      await load();
      onChanged();
    } catch (err) {
      notify(`Pin update failed: ${errorCode(err)}`, "error");
    }
  };

  const startEditingMessage = (msg: AdminChatMessage) => {
    const iso = toLocalISO(msg.created_at);
    setEditingMsgId(msg.id);
    setEditingText(msg.content);
    setEditingTime(iso);
    setEditingOrigTimeIso(iso);
  };

  const nudgeEditingTime = (deltaMs: number) => {
    const base = fromLocalISO(editingTime) ?? Date.now();
    setEditingTime(toLocalISO(base + deltaMs));
    setEditingOrigTimeIso("");
  };

  const setEditingTimeNow = () => {
    setEditingTime(toLocalISO(Date.now()));
    setEditingOrigTimeIso("");
  };

  const handleSaveEdit = async (id: number) => {
    const clean = editingText.trim();
    if (!clean) {
      notify("Message content is required", "error");
      return;
    }
    const patchBody: { content: string; created_at?: number } = { content: clean };
    if (editingTime !== editingOrigTimeIso) {
      const ts = fromLocalISO(editingTime);
      if (ts === null) {
        notify("Enter a valid date and time", "error");
        return;
      }
      patchBody.created_at = ts;
    }
    setSavingEdit(true);
    try {
      const res = await adminApi<{ ok?: boolean; message?: AdminChatMessage }>(
        `/api/admin/chat/messages/${id}`,
        { method: "PATCH", body: patchBody },
      );
      if (res.message) {
        const updated = res.message;
        setMessages((prev) =>
          prev
            .map((m) => (m.id === id ? updated : m))
            .sort((a, b) => (a.created_at - b.created_at) || (a.id - b.id)),
        );
      } else {
        await load();
      }
      setEditingMsgId(null);
      setEditingText("");
      setEditingTime("");
      setEditingOrigTimeIso("");
      onChanged();
      notify("Updated message", "success");
    } catch (err) {
      notify(`Edit failed: ${errorCode(err)}`, "error");
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeleteMessage = async (id: number) => {
    try {
      await adminApi(`/api/admin/chat/messages/${id}`, { method: "DELETE" });
      setMessages((prev) => prev.filter((m) => m.id !== id));
      onChanged();
    } catch (err) {
      notify(`Delete failed: ${errorCode(err)}`, "error");
    }
  };

  const handleClear = async (mode: "simulated" | "all") => {
    setClearingMode(mode);
    try {
      const res = await adminApi<{ deleted?: number }>("/api/admin/chat/clear", {
        method: "POST",
        body: { mode },
      });
      await load();
      onChanged();
      notify(`Cleared ${res.deleted ?? 0} messages`, "info");
    } catch (err) {
      notify(`Clear failed: ${errorCode(err)}`, "error");
    } finally {
      setClearingMode(null);
    }
  };

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    const dollars = Number(minWagerDollars);
    if (!Number.isFinite(dollars) || dollars < 0) {
      notify("Minimum wagered must be 0 or greater", "error");
      return;
    }
    setSavingSettings(true);
    try {
      await adminApi("/api/admin/chat/settings", {
        method: "PUT",
        body: {
          minWageredCents: Math.round(dollars * 100),
          discordLabel: discordLabel.trim() || "#followers-chat",
          discordUrl: discordUrl.trim(),
          locked,
          autoSimEnabled,
          autoSimIntervalSec: Math.max(15, Math.min(3600, Number(autoSimIntervalSec) || 90)),
        },
      });
      await load();
      onChanged();
      notify("Followers chat settings saved", "success");
    } catch (err) {
      notify(`Save failed: ${errorCode(err)}`, "error");
    } finally {
      setSavingSettings(false);
    }
  };

  const filteredMessages = useMemo(() => {
    return messages.filter((m) => {
      if (filter === "discord") return m.source === "discord";
      if (filter === "site") return m.source === "site";
      if (filter === "real") return !m.is_simulated;
      if (filter === "simulated") return Boolean(m.is_simulated);
      return true;
    });
  }, [messages, filter]);

  return (
    <div className="kadm-stack">
      <div className="kadm-toolbar">
        <div>
          <h2 className="kadm-section-title">
            {canStudio ? "Followers Chat & Discord Bridge Studio" : "Followers Chat Moderation"}
          </h2>
          <p className="kadm-muted">
            {canStudio
              ? "Post as Discord or Site followers, edit or moderate messages, and configure wager-gate rules."
              : "Edit, pin/unpin, and delete messages in the shared Followers Chat feed."}
          </p>
        </div>
        <div className="kadm-toolbar__actions">
          <button
            type="button"
            className="kadm-btn kadm-btn--secondary kadm-btn--sm"
            onClick={() => void load()}
          >
            <IconRefresh size={14} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      <div
        className="kadm-chat-studio"
        style={!canStudio ? { gridTemplateColumns: "1fr" } : undefined}
      >
        {/* Left: Bridge Composer + Settings */}
        {canStudio && (
        <div className="kadm-stack">
          <form className="kadm-card kadm-panel" onSubmit={(e) => void handleSend(e)}>
            <div className="kadm-panel__head">
              <h3 className="kadm-panel__title">Send as Follower / Discord Bridge</h3>
              <div className="kadm-seg" role="radiogroup" aria-label="Message origin">
                <button
                  type="button"
                  role="radio"
                  aria-checked={source === "discord"}
                  className={`kadm-seg__btn${source === "discord" ? " is-active" : ""}`}
                  onClick={() => {
                    setSource("discord");
                    if (!discordTag) setDiscordTag(authorName);
                  }}
                >
                  Discord
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={source === "site"}
                  className={`kadm-seg__btn${source === "site" ? " is-active" : ""}`}
                  onClick={() => setSource("site")}
                >
                  Site Follower
                </button>
              </div>
            </div>

            {personas.length > 0 && (
              <div className="kadm-field" style={{ marginBottom: 12 }}>
                <span className="kadm-field__label">Quick Personas</span>
                <div className="kadm-persona-chips">
                  {personas.map((p) => (
                    <div key={p.id} className="kadm-persona-chip">
                      <button
                        type="button"
                        className="kadm-persona-chip__pick"
                        onClick={() => applyPersona(p)}
                      >
                        {p.source === "discord" && <IconDiscord size={12} />}
                        <span style={p.color ? { color: p.color } : undefined}>{p.name}</span>
                      </button>
                      <button
                        type="button"
                        className="kadm-persona-chip__del"
                        aria-label={`Remove persona ${p.name}`}
                        onClick={() => void handleDeletePersona(p.id)}
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {lbPlayers.length > 0 && (
              <label className="kadm-field" style={{ marginBottom: 12 }}>
                <span className="kadm-field__label">Pick Active Leaderboard Player</span>
                <select
                  className="kadm-select"
                  value=""
                  onChange={(e) => {
                    if (e.target.value) applyLeaderboardPlayer(e.target.value);
                  }}
                >
                  <option value="">Choose a leaderboard contender…</option>
                  {lbPlayers.map((p) => (
                    <option key={p.username} value={p.username}>
                      {p.username} (${(p.wagered_cents / 100).toLocaleString("en-US", { maximumFractionDigits: 0 })} wagered)
                    </option>
                  ))}
                </select>
              </label>
            )}

            <div className="kadm-form-grid">
              <label className="kadm-field">
                <span className="kadm-field__label">Author Name</span>
                <input
                  type="text"
                  className="kadm-input"
                  maxLength={48}
                  value={authorName}
                  onChange={(e) => setAuthorName(e.target.value)}
                />
              </label>

              <label className="kadm-field">
                <span className="kadm-field__label">Role Badge</span>
                <input
                  type="text"
                  className="kadm-input"
                  list="kadm-chat-badge-list"
                  maxLength={16}
                  placeholder="Optional (e.g. VIP, MOD)"
                  value={authorBadge}
                  onChange={(e) => setAuthorBadge(e.target.value.toUpperCase())}
                />
                <datalist id="kadm-chat-badge-list">
                  <option value="VIP" />
                  <option value="MOD" />
                  <option value="STREAMER" />
                  <option value="HOST" />
                  <option value="EDITOR" />
                </datalist>
              </label>

              <label className="kadm-field">
                <span className="kadm-field__label">Name Color</span>
                <div style={{ display: "flex", gap: 8 }}>
                  <input
                    type="color"
                    value={/^#[0-9a-fA-F]{6}$/.test(authorColor) ? authorColor : "#5865F2"}
                    onChange={(e) => setAuthorColor(e.target.value)}
                    style={{ width: 42, height: 38, padding: 2, borderRadius: 8, border: "1px solid var(--field-line)", background: "var(--field-high)" }}
                  />
                  <input
                    type="text"
                    className="kadm-input"
                    placeholder="#5865F2"
                    value={authorColor}
                    onChange={(e) => setAuthorColor(e.target.value)}
                  />
                </div>
              </label>

              {source === "discord" ? (
                <label className="kadm-field">
                  <span className="kadm-field__label">Discord Tag</span>
                  <input
                    type="text"
                    className="kadm-input"
                    placeholder="username#0420"
                    maxLength={48}
                    value={discordTag}
                    onChange={(e) => setDiscordTag(e.target.value)}
                  />
                </label>
              ) : (
                <label className="kadm-field">
                  <span className="kadm-field__label">Avatar URL (Optional)</span>
                  <input
                    type="text"
                    className="kadm-input"
                    placeholder="Blank = KDeenOff avatar"
                    value={authorAvatar}
                    onChange={(e) => setAuthorAvatar(e.target.value)}
                  />
                </label>
              )}

              <label className="kadm-field kadm-field--full">
                <span className="kadm-field__label">Message</span>
                <textarea
                  className="kadm-textarea"
                  rows={3}
                  maxLength={320}
                  placeholder="Write message as this follower…"
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      void handleSend();
                    }
                  }}
                />
              </label>

              <div className="kadm-field kadm-field--full">
                <span className="kadm-field__label">Message Time (Optional)</span>
                <div className="kadm-chat-time-row">
                  <input
                    type="datetime-local"
                    className="kadm-input kadm-input--compact"
                    value={sendTime}
                    onChange={(e) => setSendTime(e.target.value)}
                  />
                  <div className="kadm-preset-row">
                    <button
                      type="button"
                      className={`kadm-btn kadm-btn--xs ${!sendTime ? "kadm-btn--primary" : "kadm-btn--secondary"}`}
                      onClick={() => setSendTime("")}
                    >
                      Live (Now)
                    </button>
                    <button
                      type="button"
                      className="kadm-btn kadm-btn--secondary kadm-btn--xs"
                      onClick={() => nudgeSendTime(-5 * 60_000)}
                    >
                      -5m
                    </button>
                    <button
                      type="button"
                      className="kadm-btn kadm-btn--secondary kadm-btn--xs"
                      onClick={() => nudgeSendTime(-15 * 60_000)}
                    >
                      -15m
                    </button>
                    <button
                      type="button"
                      className="kadm-btn kadm-btn--secondary kadm-btn--xs"
                      onClick={() => nudgeSendTime(-60 * 60_000)}
                    >
                      -1h
                    </button>
                  </div>
                </div>
                <span className="kadm-field__hint">
                  Leave blank to post at the current time, or set a custom date and time.
                </span>
              </div>
            </div>

            <div className="kadm-form-foot" style={{ justifyContent: "space-between" }}>
              <label className="kadm-switch-label">
                <input
                  type="checkbox"
                  checked={pinMsg}
                  onChange={(e) => setPinMsg(e.target.checked)}
                />
                <span>Pin message</span>
              </label>
              <div style={{ display: "flex", gap: 8 }}>
                <button
                  type="button"
                  className="kadm-btn kadm-btn--secondary kadm-btn--sm"
                  disabled={savingPersona}
                  onClick={() => void handleSavePersona()}
                >
                  <IconPlus size={14} />
                  <span>Save Persona</span>
                </button>
                <button
                  type="submit"
                  className="kadm-btn kadm-btn--primary kadm-btn--sm"
                  disabled={sending || !content.trim()}
                >
                  <IconCheck size={14} />
                  <span>{sending ? "Sending…" : "Send Message"}</span>
                </button>
              </div>
            </div>
          </form>

          <form className="kadm-card kadm-panel" onSubmit={(e) => void handleSaveSettings(e)}>
            <div className="kadm-panel__head">
              <h3 className="kadm-panel__title">Bridge &amp; Wager Gate Settings</h3>
            </div>
            <div className="kadm-form-grid">
              <label className="kadm-field">
                <span className="kadm-field__label">Minimum Wagered ($)</span>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  className="kadm-input kadm-input--num"
                  value={minWagerDollars}
                  onChange={(e) => setMinWagerDollars(e.target.value)}
                />
                <span className="kadm-field__hint">
                  0.01 = any wager &gt; $0 under channel code. 0 = saved partner username only.
                </span>
              </label>

              <label className="kadm-field">
                <span className="kadm-field__label">Discord Channel Label</span>
                <input
                  type="text"
                  className="kadm-input"
                  maxLength={40}
                  value={discordLabel}
                  onChange={(e) => setDiscordLabel(e.target.value)}
                />
              </label>

              <label className="kadm-field kadm-field--full">
                <span className="kadm-field__label">Discord Invite URL (Optional)</span>
                <input
                  type="url"
                  className="kadm-input"
                  placeholder="https://discord.gg/..."
                  value={discordUrl}
                  onChange={(e) => setDiscordUrl(e.target.value)}
                />
              </label>

              <label className="kadm-switch-row kadm-field--full">
                <div>
                  <strong>Read-Only Lock</strong>
                  <span className="kadm-field__hint">
                    Pause public follower messages while keeping admins/streamers active.
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={locked}
                  onChange={(e) => setLocked(e.target.checked)}
                />
              </label>

              <label className="kadm-switch-row kadm-field--full">
                <div>
                  <strong>Auto-Bridge Chatter Simulation</strong>
                  <span className="kadm-field__hint">
                    Periodically post ambient messages from saved Discord &amp; Site personas.
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={autoSimEnabled}
                  onChange={(e) => setAutoSimEnabled(e.target.checked)}
                />
              </label>

              {autoSimEnabled && (
                <label className="kadm-field">
                  <span className="kadm-field__label">Auto Interval (Seconds)</span>
                  <input
                    type="number"
                    min={15}
                    max={3600}
                    className="kadm-input kadm-input--num"
                    value={autoSimIntervalSec}
                    onChange={(e) => setAutoSimIntervalSec(e.target.value)}
                  />
                </label>
              )}
            </div>

            <div className="kadm-form-foot">
              <button
                type="submit"
                className="kadm-btn kadm-btn--primary kadm-btn--sm"
                disabled={savingSettings}
              >
                <IconCheck size={14} />
                <span>{savingSettings ? "Saving…" : "Save Gate Settings"}</span>
              </button>
            </div>
          </form>
        </div>
        )}

        {/* Right: Unified Message Moderation Feed */}
        <div className="kadm-card kadm-panel">
          <div className="kadm-panel__head" style={{ flexWrap: "wrap", gap: 10 }}>
            <h3 className="kadm-panel__title">Live Feed ({filteredMessages.length})</h3>
            {canStudio && (
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                <button
                  type="button"
                  className="kadm-btn kadm-btn--secondary kadm-btn--xs"
                  disabled={clearingMode !== null}
                  onClick={() => void handleClear("simulated")}
                >
                  Clear Sim
                </button>
                <button
                  type="button"
                  className="kadm-btn kadm-btn--danger kadm-btn--xs"
                  disabled={clearingMode !== null}
                  onClick={() => void handleClear("all")}
                >
                  Clear All
                </button>
              </div>
            )}
          </div>

          <div className="kadm-seg" style={{ marginBottom: 12 }}>
            {(
              [
                ["all", "All"],
                ["discord", "Discord"],
                ["site", "Site"],
                ["real", "Real Users"],
                ["simulated", "Simulated"],
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                className={`kadm-seg__btn${filter === k ? " is-active" : ""}`}
                onClick={() => setFilter(k)}
              >
                {lbl}
              </button>
            ))}
          </div>

          {loading && messages.length === 0 ? (
            <p className="kadm-muted">Loading messages…</p>
          ) : filteredMessages.length === 0 ? (
            <p className="kadm-muted">No messages match this filter.</p>
          ) : (
            <div className="kadm-chat-feed">
              {filteredMessages
                .slice()
                .reverse()
                .map((msg) => {
                  const avatar = safeAvatar(msg.author_avatar);
                  return (
                    <div
                      key={msg.id}
                      className={`kadm-chat-item${msg.pinned ? " is-pinned" : ""}`}
                    >
                      <div className="kadm-chat-item__head">
                        <div className="kadm-chat-item__who">
                          {avatar && (
                            <img
                              src={avatar}
                              alt=""
                              width={20}
                              height={20}
                              style={{ borderRadius: "50%", objectFit: "cover" }}
                            />
                          )}
                          <span
                            className={`kadm-badge ${
                              msg.source === "discord" ? "kadm-badge--info" : "kadm-badge--live"
                            }`}
                          >
                            {msg.source === "discord" ? "DISCORD" : "SITE"}
                          </span>
                          {msg.author_badge && (
                            <span className="kadm-badge kadm-badge--warn">{msg.author_badge}</span>
                          )}
                          <span className="kadm-badge kadm-badge--muted">
                            {msg.is_simulated ? "SIM" : "USER"}
                          </span>
                          <strong style={msg.author_color ? { color: msg.author_color } : undefined}>
                            {msg.author_name}
                          </strong>
                          {canModerate ? (
                            <button
                              type="button"
                              className="kadm-chat-time-btn"
                              title={`Edit timestamp (${fmtDateTime(msg.created_at)})`}
                              onClick={() => startEditingMessage(msg)}
                            >
                              {fmtShortDate(msg.created_at)} · {relTime(msg.created_at)}
                            </button>
                          ) : (
                            <span className="kadm-subtext" title={fmtDateTime(msg.created_at)}>
                              {fmtShortDate(msg.created_at)} · {relTime(msg.created_at)}
                            </span>
                          )}
                        </div>
                        {canModerate && (
                          <div className="kadm-row-actions">
                            <button
                              type="button"
                              className="kadm-btn kadm-btn--ghost kadm-btn--xs"
                              onClick={() => startEditingMessage(msg)}
                            >
                              <IconEdit size={12} />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              className="kadm-btn kadm-btn--ghost kadm-btn--xs"
                              onClick={() => void handleTogglePin(msg)}
                            >
                              {msg.pinned ? "Unpin" : "Pin"}
                            </button>
                            <button
                              type="button"
                              className="kadm-icon-btn"
                              title="Delete message"
                              onClick={() => void handleDeleteMessage(msg.id)}
                            >
                              <IconTrash size={13} />
                            </button>
                          </div>
                        )}
                      </div>
                      {editingMsgId === msg.id ? (
                        <form
                          className="kadm-chat-edit"
                          onSubmit={(e) => {
                            e.preventDefault();
                            void handleSaveEdit(msg.id);
                          }}
                        >
                          <input
                            type="text"
                            className="kadm-input kadm-input--compact"
                            maxLength={320}
                            value={editingText}
                            disabled={savingEdit}
                            autoFocus
                            onChange={(e) => setEditingText(e.target.value)}
                          />
                          <div className="kadm-chat-edit__row">
                            <input
                              type="datetime-local"
                              className="kadm-input kadm-input--compact"
                              aria-label="Message timestamp"
                              value={editingTime}
                              disabled={savingEdit}
                              onChange={(e) => setEditingTime(e.target.value)}
                            />
                            <div className="kadm-preset-row">
                              <button
                                type="button"
                                className="kadm-btn kadm-btn--secondary kadm-btn--xs"
                                disabled={savingEdit}
                                onClick={setEditingTimeNow}
                              >
                                Now
                              </button>
                              <button
                                type="button"
                                className="kadm-btn kadm-btn--secondary kadm-btn--xs"
                                disabled={savingEdit}
                                onClick={() => nudgeEditingTime(-5 * 60_000)}
                              >
                                -5m
                              </button>
                              <button
                                type="button"
                                className="kadm-btn kadm-btn--secondary kadm-btn--xs"
                                disabled={savingEdit}
                                onClick={() => nudgeEditingTime(-15 * 60_000)}
                              >
                                -15m
                              </button>
                              <button
                                type="button"
                                className="kadm-btn kadm-btn--secondary kadm-btn--xs"
                                disabled={savingEdit}
                                onClick={() => nudgeEditingTime(-60 * 60_000)}
                              >
                                -1h
                              </button>
                              <button
                                type="button"
                                className="kadm-btn kadm-btn--secondary kadm-btn--xs"
                                disabled={savingEdit}
                                onClick={() => nudgeEditingTime(5 * 60_000)}
                              >
                                +5m
                              </button>
                            </div>
                            <div className="kadm-chat-edit__actions">
                              <button
                                type="submit"
                                className="kadm-btn kadm-btn--primary kadm-btn--xs"
                                disabled={savingEdit || !editingText.trim()}
                              >
                                {savingEdit ? "Saving…" : "Save"}
                              </button>
                              <button
                                type="button"
                                className="kadm-btn kadm-btn--ghost kadm-btn--xs"
                                disabled={savingEdit}
                                onClick={() => {
                                  setEditingMsgId(null);
                                  setEditingText("");
                                  setEditingTime("");
                                  setEditingOrigTimeIso("");
                                }}
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        </form>
                      ) : (
                        <p className="kadm-chat-item__body">{msg.content}</p>
                      )}
                    </div>
                  );
                })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

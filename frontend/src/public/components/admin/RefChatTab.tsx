import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import { adminApi, errorCode, getJson } from "../../lib/api";
import { encodeChatMediaFile } from "../../lib/chatCatalog";
import { renderRefChatContent } from "../../lib/chatFormat";
import { safeAvatar } from "../../lib/format";
import {
  hasAdminPermission,
  type RefChatMediaKind,
  type RefChatStickerItem,
} from "../../lib/types";
import { useSession } from "../../state/session";
import {
  IconCheck,
  IconEdit,
  IconPlus,
  IconRefresh,
  IconTrash,
  IconUpload,
} from "./AdminIcons";
import {
  fmtDateTime,
  fmtShortDate,
  fromLocalISO,
  relTime,
  toLocalISO,
  type AdminChatCatalogItem,
  type AdminChatMessage,
  type AdminChatPersona,
  type AdminChatSettings,
  type ToastKind,
} from "./adminTypes";

interface RefChatTabProps {
  notify: (text: string, kind?: ToastKind) => void;
  onChanged: () => void;
}

interface LeaderboardPlayerOption {
  username: string;
  wagered_cents: number;
}

type FeedFilter = "all" | "real" | "simulated";

export function RefChatTab({ notify, onChanged }: RefChatTabProps) {
  const { account } = useSession();
  const canStudio = hasAdminPermission(account, "chat_studio");
  const canModerate = hasAdminPermission(account, "chat_moderate") || canStudio;

  const [messages, setMessages] = useState<AdminChatMessage[]>([]);
  const [personas, setPersonas] = useState<AdminChatPersona[]>([]);
  const [lbPlayers, setLbPlayers] = useState<LeaderboardPlayerOption[]>([]);
  const [catalog, setCatalog] = useState<AdminChatCatalogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<FeedFilter>("all");

  // Inline message editing
  const [editingMsgId, setEditingMsgId] = useState<number | null>(null);
  const [editingText, setEditingText] = useState("");
  const [editingTime, setEditingTime] = useState("");
  const [editingOrigTimeIso, setEditingOrigTimeIso] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  // Compose as Player / Persona
  const [authorName, setAuthorName] = useState("lucky_seven");
  const [authorBadge, setAuthorBadge] = useState("VIP");
  const [authorColor, setAuthorColor] = useState("#22C55E");
  const [authorAvatar, setAuthorAvatar] = useState("");
  const [content, setContent] = useState("");
  const [sendTime, setSendTime] = useState("");
  const [pinMsg, setPinMsg] = useState(false);
  const [replyTarget, setReplyTarget] = useState<AdminChatMessage | null>(null);
  const [mentionReply, setMentionReply] = useState(true);
  const [mediaKind, setMediaKind] = useState<RefChatMediaKind>("");
  const [mediaUrl, setMediaUrl] = useState("");
  const [mediaAlt, setMediaAlt] = useState("");
  const [stickerDrawerOpen, setStickerDrawerOpen] = useState(false);
  const [studioStickerQuery, setStudioStickerQuery] = useState("");
  const [studioStickers, setStudioStickers] = useState<RefChatStickerItem[]>([]);
  const [loadingStudioStickers, setLoadingStudioStickers] = useState(false);
  const [uploadingComposeMedia, setUploadingComposeMedia] = useState(false);
  const [sending, setSending] = useState(false);
  const [savingPersona, setSavingPersona] = useState(false);
  const composeFileRef = useRef<HTMLInputElement | null>(null);

  // GIF & Sticker Library
  const [catalogTab, setCatalogTab] = useState<"gif" | "sticker">("gif");
  const [catTitle, setCatTitle] = useState("");
  const [catCategory, setCatCategory] = useState("Community");
  const [catTags, setCatTags] = useState("");
  const [catUrl, setCatUrl] = useState("");
  const [uploadingCatalogMedia, setUploadingCatalogMedia] = useState(false);
  const [savingCatalog, setSavingCatalog] = useState(false);
  const catalogFileRef = useRef<HTMLInputElement | null>(null);

  // Wager Gate & Chat Settings
  const [minWagerDollars, setMinWagerDollars] = useState("0.01");
  const [locked, setLocked] = useState(false);
  const [autoSimEnabled, setAutoSimEnabled] = useState(false);
  const [autoSimIntervalSec, setAutoSimIntervalSec] = useState("90");
  const [gifProvider, setGifProvider] = useState<"auto" | "klipy" | "giphy" | "none">("auto");
  const [gifApiKeyInput, setGifApiKeyInput] = useState("");
  const [hasGifApiKey, setHasGifApiKey] = useState(false);
  const [envGifProvider, setEnvGifProvider] = useState<"" | "klipy" | "giphy">("");
  const [clearGifKeyRequested, setClearGifKeyRequested] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [clearingMode, setClearingMode] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApi<{
        messages?: AdminChatMessage[];
        personas?: AdminChatPersona[];
        leaderboardPlayers?: LeaderboardPlayerOption[];
        catalog?: AdminChatCatalogItem[];
        settings?: AdminChatSettings;
      }>("/api/admin/chat");
      setMessages(Array.isArray(res.messages) ? res.messages : []);
      setPersonas(Array.isArray(res.personas) ? res.personas : []);
      setLbPlayers(Array.isArray(res.leaderboardPlayers) ? res.leaderboardPlayers : []);
      setCatalog(Array.isArray(res.catalog) ? res.catalog : []);
      if (res.settings) {
        setMinWagerDollars((res.settings.minWageredCents / 100).toFixed(2));
        setLocked(Boolean(res.settings.locked));
        setAutoSimEnabled(Boolean(res.settings.autoSimEnabled));
        setAutoSimIntervalSec(String(res.settings.autoSimIntervalSec || 90));
        setGifProvider(res.settings.gifProvider || "auto");
        setHasGifApiKey(Boolean(res.settings.hasGifApiKey));
        setEnvGifProvider(res.settings.envGifProvider || "");
        setGifApiKeyInput("");
        setClearGifKeyRequested(false);
      }
    } catch (err) {
      notify(`Failed to load Ref Chat: ${errorCode(err)}`, "error");
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!stickerDrawerOpen) return;
    const ctrl = new AbortController();
    const timer = window.setTimeout(async () => {
      setLoadingStudioStickers(true);
      try {
        const params = new URLSearchParams({ category: "Trending" });
        if (studioStickerQuery.trim()) params.set("q", studioStickerQuery.trim());
        const res = await getJson<{ items?: RefChatStickerItem[] }>(
          `/api/chat/ref/stickers?${params.toString()}`,
          { signal: ctrl.signal },
        );
        if (!ctrl.signal.aborted) {
          setStudioStickers(Array.isArray(res.items) ? res.items : []);
        }
      } catch {
        if (!ctrl.signal.aborted) setStudioStickers([]);
      } finally {
        if (!ctrl.signal.aborted) setLoadingStudioStickers(false);
      }
    }, studioStickerQuery.trim() ? 220 : 0);
    return () => {
      window.clearTimeout(timer);
      ctrl.abort();
    };
  }, [stickerDrawerOpen, studioStickerQuery]);

  const applyPersona = (p: AdminChatPersona) => {
    setAuthorName(p.name);
    setAuthorBadge(p.badge || "");
    setAuthorColor(p.color || "#22C55E");
    setAuthorAvatar(p.raw_avatar_url || "");
  };

  const applyLeaderboardPlayer = (username: string) => {
    setAuthorName(username);
    setAuthorBadge("");
    setAuthorColor("#22C55E");
    setAuthorAvatar("");
  };

  const handleComposeFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploadingComposeMedia(true);
    try {
      const encoded = await encodeChatMediaFile(file);
      const res = await adminApi<{ ok?: boolean; url?: string }>("/api/admin/chat/media", {
        method: "POST",
        body: { dataUrl: encoded.dataUrl },
      });
      if (!res.url) throw new Error("Upload failed");
      setMediaUrl(res.url);
      setMediaKind(encoded.isGif ? "gif" : "image");
      setMediaAlt(encoded.name.slice(0, 60));
      setStickerDrawerOpen(false);
      notify("Media uploaded and attached", "success");
    } catch (err) {
      notify(`Upload failed: ${errorCode(err)}`, "error");
    } finally {
      setUploadingComposeMedia(false);
    }
  };

  const handleCatalogFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploadingCatalogMedia(true);
    try {
      const encoded = await encodeChatMediaFile(file);
      const res = await adminApi<{ ok?: boolean; url?: string }>("/api/admin/chat/media", {
        method: "POST",
        body: { dataUrl: encoded.dataUrl },
      });
      if (!res.url) throw new Error("Upload failed");
      setCatUrl(res.url);
      if (!catTitle.trim()) {
        setCatTitle(file.name.replace(/\.[^.]+$/, "").slice(0, 60));
      }
      notify("Uploaded media to catalog form", "success");
    } catch (err) {
      notify(`Upload failed: ${errorCode(err)}`, "error");
    } finally {
      setUploadingCatalogMedia(false);
    }
  };

  const handleAddCatalogItem = async (e: FormEvent) => {
    e.preventDefault();
    if (!catTitle.trim() || !catUrl.trim()) {
      notify("Title and media URL are required", "error");
      return;
    }
    setSavingCatalog(true);
    try {
      await adminApi("/api/admin/chat/catalog", {
        method: "POST",
        body: {
          kind: catalogTab,
          title: catTitle.trim(),
          category: catalogTab === "gif" ? catCategory : "Stickers",
          tags: catTags.trim(),
          url: catUrl.trim(),
        },
      });
      setCatTitle("");
      setCatTags("");
      setCatUrl("");
      await load();
      onChanged();
      notify(`Added custom ${catalogTab === "gif" ? "GIF" : "sticker"}`, "success");
    } catch (err) {
      notify(`Add failed: ${errorCode(err)}`, "error");
    } finally {
      setSavingCatalog(false);
    }
  };

  const handleDeleteCatalogItem = async (id: number) => {
    try {
      await adminApi(`/api/admin/chat/catalog/${id}`, { method: "DELETE" });
      await load();
      onChanged();
      notify("Removed catalog item", "info");
    } catch (err) {
      notify(`Delete failed: ${errorCode(err)}`, "error");
    }
  };

  const handleSend = async (e?: FormEvent) => {
    e?.preventDefault();
    const cleanUrl = mediaUrl.trim();
    const cleanContent = content.trim();
    if (!authorName.trim() || (!cleanContent && !cleanUrl)) {
      notify("Author name and either message text or media are required", "error");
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
          author_name: authorName.trim(),
          author_badge: authorBadge,
          author_color: authorColor.trim(),
          author_avatar: authorAvatar.trim(),
          content: cleanContent,
          pinned: pinMsg,
          ...(cleanUrl
            ? {
                media_url: cleanUrl,
                media_kind: mediaKind || (/\.gif(\?|$)/i.test(cleanUrl) ? "gif" : "image"),
                media_alt: mediaAlt.trim(),
              }
            : {}),
          ...(replyTarget
            ? {
                reply_to_id: replyTarget.id,
                mention_reply: mentionReply,
              }
            : {}),
          ...(createdAt !== undefined ? { created_at: createdAt } : {}),
        },
      });
      setContent("");
      setSendTime("");
      setPinMsg(false);
      setReplyTarget(null);
      setMentionReply(true);
      setMediaKind("");
      setMediaUrl("");
      setMediaAlt("");
      setStickerDrawerOpen(false);
      await load();
      onChanged();
      notify("Sent Ref Chat message", "success");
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
          name: authorName.trim(),
          badge: authorBadge,
          color: authorColor.trim(),
          avatar_url: authorAvatar.trim(),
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

  const handleClearReactions = async (id: number) => {
    try {
      await adminApi(`/api/admin/chat/messages/${id}/reactions`, {
        method: "POST",
        body: { clear: true },
      });
      setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, reactions: [] } : m)));
      onChanged();
      notify("Cleared reactions", "info");
    } catch (err) {
      notify(`Failed to clear reactions: ${errorCode(err)}`, "error");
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

  const handleSaveEdit = async (msg: AdminChatMessage) => {
    const clean = editingText.trim();
    if (!clean && !msg.media_url) {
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
        `/api/admin/chat/messages/${msg.id}`,
        { method: "PATCH", body: patchBody },
      );
      if (res.message) {
        const updated = res.message;
        setMessages((prev) =>
          prev
            .map((m) => (m.id === msg.id ? updated : m))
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
      if (replyTarget?.id === id) setReplyTarget(null);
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
      setReplyTarget(null);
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
      const body: Record<string, unknown> = {
        minWageredCents: Math.round(dollars * 100),
        locked,
        autoSimEnabled,
        autoSimIntervalSec: Math.max(15, Math.min(3600, Number(autoSimIntervalSec) || 90)),
        gifProvider,
      };
      if (clearGifKeyRequested) {
        body.gifApiKey = "";
      } else if (gifApiKeyInput.trim()) {
        body.gifApiKey = gifApiKeyInput.trim();
      }
      await adminApi("/api/admin/chat/settings", {
        method: "PUT",
        body,
      });
      await load();
      onChanged();
      notify("Ref Chat settings saved", "success");
    } catch (err) {
      notify(`Save failed: ${errorCode(err)}`, "error");
    } finally {
      setSavingSettings(false);
    }
  };

  const activeCatalogItems = useMemo(
    () => catalog.filter((c) => c.kind === catalogTab),
    [catalog, catalogTab],
  );

  const filteredMessages = useMemo(() => {
    return messages.filter((m) => {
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
            {canStudio ? "Ref Chat Studio" : "Ref Chat Moderation"}
          </h2>
          <p className="kadm-muted">
            {canStudio
              ? "Post as personas or leaderboard contenders, manage custom GIFs & stickers, moderate messages, and configure wager-gate rules."
              : "Edit, pin/unpin, and delete messages in the Ref Chat feed."}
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
        {/* Left: Composer + Library + Settings */}
        {canStudio && (
        <div className="kadm-stack">
          <form className="kadm-card kadm-panel" onSubmit={(e) => void handleSend(e)}>
            <div className="kadm-panel__head">
              <h3 className="kadm-panel__title">Send as Player / Persona</h3>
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

            {replyTarget && (
              <div className="kadm-chat-reply-banner">
                <div>
                  <strong>Replying to @{replyTarget.author_name}</strong>
                  <span className="kadm-muted" style={{ marginLeft: 8 }}>
                    {replyTarget.content || (replyTarget.media_kind ? `[${replyTarget.media_kind}]` : "")}
                  </span>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <button
                    type="button"
                    className={`kadm-btn kadm-btn--xs ${mentionReply ? "kadm-btn--primary" : "kadm-btn--secondary"}`}
                    onClick={() => setMentionReply((v) => !v)}
                  >
                    @ {mentionReply ? "ON" : "OFF"}
                  </button>
                  <button
                    type="button"
                    className="kadm-btn kadm-btn--ghost kadm-btn--xs"
                    onClick={() => setReplyTarget(null)}
                  >
                    Clear
                  </button>
                </div>
              </div>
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
                    value={/^#[0-9a-fA-F]{6}$/.test(authorColor) ? authorColor : "#22C55E"}
                    onChange={(e) => setAuthorColor(e.target.value)}
                    style={{ width: 42, height: 38, padding: 2, borderRadius: 8, border: "1px solid var(--field-line)", background: "var(--field-high)" }}
                  />
                  <input
                    type="text"
                    className="kadm-input"
                    placeholder="#22C55E"
                    value={authorColor}
                    onChange={(e) => setAuthorColor(e.target.value)}
                  />
                </div>
              </label>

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

              <label className="kadm-field kadm-field--full">
                <span className="kadm-field__label">Message</span>
                <textarea
                  className="kadm-textarea"
                  rows={3}
                  maxLength={320}
                  placeholder="Write message for Ref Chat… (@name to mention)"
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
                <span className="kadm-field__label">Media / Sticker Attachment (Optional)</span>
                <input
                  ref={composeFileRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  hidden
                  onChange={(e) => void handleComposeFileChange(e)}
                />
                <div className="kadm-chat-media-row">
                  <button
                    type="button"
                    className="kadm-btn kadm-btn--secondary kadm-btn--xs"
                    disabled={uploadingComposeMedia}
                    onClick={() => composeFileRef.current?.click()}
                  >
                    <IconUpload size={13} />
                    <span>{uploadingComposeMedia ? "Uploading…" : "Upload Image/GIF"}</span>
                  </button>
                  <button
                    type="button"
                    className={`kadm-btn kadm-btn--xs ${stickerDrawerOpen ? "kadm-btn--primary" : "kadm-btn--secondary"}`}
                    onClick={() => setStickerDrawerOpen((v) => !v)}
                  >
                    <span>Pick Sticker</span>
                  </button>
                  <input
                    type="text"
                    className="kadm-input kadm-input--compact"
                    placeholder="Or paste /img/... or https:// GIF/image URL"
                    value={mediaUrl}
                    onChange={(e) => {
                      const val = e.target.value;
                      setMediaUrl(val);
                      if (!val.trim()) {
                        setMediaKind("");
                        setMediaAlt("");
                      } else if (!mediaKind) {
                        setMediaKind(/\.gif(\?|$)/i.test(val) ? "gif" : "image");
                      }
                    }}
                  />
                  {mediaUrl && (
                    <button
                      type="button"
                      className="kadm-btn kadm-btn--ghost kadm-btn--xs"
                      onClick={() => {
                        setMediaUrl("");
                        setMediaKind("");
                        setMediaAlt("");
                      }}
                    >
                      Clear
                    </button>
                  )}
                </div>

                {mediaUrl && (
                  <div className="kadm-chat-media-preview">
                    <img src={mediaUrl} alt={mediaAlt || "Attachment"} />
                    <div>
                      <strong>{(mediaKind || "image").toUpperCase()}</strong>
                      <span>{mediaAlt || mediaUrl}</span>
                    </div>
                  </div>
                )}

                {stickerDrawerOpen && (
                  <div className="kadm-chat-sticker-tray-wrap">
                    <input
                      type="text"
                      className="kadm-input kadm-input--compact"
                      placeholder="Search internet stickers…"
                      value={studioStickerQuery}
                      onChange={(e) => setStudioStickerQuery(e.target.value)}
                    />
                    <div className="kadm-chat-sticker-tray">
                      {loadingStudioStickers ? (
                        <span className="kadm-muted">Loading stickers…</span>
                      ) : studioStickers.length === 0 ? (
                        <span className="kadm-muted">No stickers found</span>
                      ) : (
                        studioStickers.map((s) => (
                          <button
                            key={`${s.id}-${s.url}`}
                            type="button"
                            className="kadm-chat-sticker-btn"
                            title={s.title}
                            onClick={() => {
                              setMediaKind("sticker");
                              setMediaUrl(s.url);
                              setMediaAlt(s.title);
                              setStickerDrawerOpen(false);
                            }}
                          >
                            <img src={s.previewUrl || s.url} alt={s.title} loading="lazy" />
                            <span>{s.title}</span>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>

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
                  disabled={sending || (!content.trim() && !mediaUrl.trim())}
                >
                  <IconCheck size={14} />
                  <span>{sending ? "Sending…" : "Send Message"}</span>
                </button>
              </div>
            </div>
          </form>

          {/* GIF & Sticker Library */}
          <form className="kadm-card kadm-panel" onSubmit={(e) => void handleAddCatalogItem(e)}>
            <div className="kadm-panel__head">
              <h3 className="kadm-panel__title">GIF &amp; Sticker Library</h3>
              <div className="kadm-seg">
                {(
                  [
                    ["gif", "GIFs"],
                    ["sticker", "Stickers"],
                  ] as const
                ).map(([k, lbl]) => (
                  <button
                    key={k}
                    type="button"
                    className={`kadm-seg__btn${catalogTab === k ? " is-active" : ""}`}
                    onClick={() => setCatalogTab(k)}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>

            <input
              ref={catalogFileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              hidden
              onChange={(e) => void handleCatalogFileChange(e)}
            />

            <div className="kadm-form-grid">
              <label className="kadm-field">
                <span className="kadm-field__label">Title</span>
                <input
                  type="text"
                  className="kadm-input"
                  maxLength={60}
                  placeholder={catalogTab === "gif" ? "e.g. Max Win Dance" : "e.g. Hype Monkey"}
                  value={catTitle}
                  onChange={(e) => setCatTitle(e.target.value)}
                />
              </label>

              {catalogTab === "gif" ? (
                <label className="kadm-field">
                  <span className="kadm-field__label">Category</span>
                  <select
                    className="kadm-select"
                    value={catCategory}
                    onChange={(e) => setCatCategory(e.target.value)}
                  >
                    <option value="Community">Community</option>
                    <option value="Wins">Wins</option>
                    <option value="Hype">Hype</option>
                    <option value="Reactions">Reactions</option>
                    <option value="Raffles">Raffles</option>
                  </select>
                </label>
              ) : (
                <label className="kadm-field">
                  <span className="kadm-field__label">Tags (Optional)</span>
                  <input
                    type="text"
                    className="kadm-input"
                    maxLength={120}
                    placeholder="hype, gg, win"
                    value={catTags}
                    onChange={(e) => setCatTags(e.target.value)}
                  />
                </label>
              )}

              {catalogTab === "gif" && (
                <label className="kadm-field kadm-field--full">
                  <span className="kadm-field__label">Search Tags (Optional)</span>
                  <input
                    type="text"
                    className="kadm-input"
                    maxLength={120}
                    placeholder="jackpot celebration bonus"
                    value={catTags}
                    onChange={(e) => setCatTags(e.target.value)}
                  />
                </label>
              )}

              <div className="kadm-field kadm-field--full">
                <span className="kadm-field__label">Image / GIF File or URL</span>
                <div className="kadm-chat-media-row">
                  <button
                    type="button"
                    className="kadm-btn kadm-btn--secondary kadm-btn--xs"
                    disabled={uploadingCatalogMedia}
                    onClick={() => catalogFileRef.current?.click()}
                  >
                    <IconUpload size={13} />
                    <span>{uploadingCatalogMedia ? "Uploading…" : "Upload"}</span>
                  </button>
                  <input
                    type="text"
                    className="kadm-input kadm-input--compact"
                    placeholder="https://... or /api/chat/ref/media/..."
                    value={catUrl}
                    onChange={(e) => setCatUrl(e.target.value)}
                  />
                </div>
              </div>
            </div>

            <div className="kadm-form-foot" style={{ marginBottom: activeCatalogItems.length ? 12 : 0 }}>
              <button
                type="submit"
                className="kadm-btn kadm-btn--primary kadm-btn--sm"
                disabled={savingCatalog || !catTitle.trim() || !catUrl.trim()}
              >
                <IconPlus size={14} />
                <span>{savingCatalog ? "Adding…" : `Add ${catalogTab === "gif" ? "GIF" : "Sticker"}`}</span>
              </button>
            </div>

            {activeCatalogItems.length > 0 && (
              <div className="kadm-chat-catalog-grid">
                {activeCatalogItems.map((item) => (
                  <div key={item.id} className="kadm-chat-catalog-item">
                    <img src={item.preview_url || item.url} alt={item.title} loading="lazy" />
                    <div className="kadm-chat-catalog-item__info">
                      <strong>{item.title}</strong>
                      <span>{item.category}</span>
                    </div>
                    <button
                      type="button"
                      className="kadm-icon-btn"
                      title="Delete item"
                      onClick={() => void handleDeleteCatalogItem(item.id)}
                    >
                      <IconTrash size={13} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </form>

          <form className="kadm-card kadm-panel" onSubmit={(e) => void handleSaveSettings(e)}>
            <div className="kadm-panel__head">
              <h3 className="kadm-panel__title">Wager Gate &amp; Chat Settings</h3>
            </div>
            <div className="kadm-form-grid">
              <label className="kadm-field kadm-field--full">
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

              <label className="kadm-switch-row kadm-field--full">
                <div>
                  <strong>Read-Only Lock</strong>
                  <span className="kadm-field__hint">
                    Pause public player messages while keeping admins/streamers active.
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
                  <strong>Auto Chatter Simulation</strong>
                  <span className="kadm-field__hint">
                    Periodically post ambient messages from saved Ref Chat personas.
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

              <label className="kadm-field">
                <span className="kadm-field__label">GIF Search Provider</span>
                <select
                  className="kadm-select"
                  value={gifProvider}
                  onChange={(e) =>
                    setGifProvider(e.target.value as "auto" | "klipy" | "giphy" | "none")
                  }
                >
                  <option value="auto">Auto (Env / Key)</option>
                  <option value="klipy">KLIPY API</option>
                  <option value="giphy">GIPHY API</option>
                  <option value="none">Local Library Only</option>
                </select>
              </label>

              <div className="kadm-field">
                <span className="kadm-field__label">GIF API Key (Optional)</span>
                <div style={{ display: "flex", gap: 6 }}>
                  <input
                    type="password"
                    className="kadm-input"
                    autoComplete="off"
                    placeholder={
                      clearGifKeyRequested
                        ? "Key will be cleared on save"
                        : hasGifApiKey
                          ? "Saved (enter new key to replace)"
                          : "KLIPY or GIPHY API key…"
                    }
                    value={gifApiKeyInput}
                    onChange={(e) => {
                      setGifApiKeyInput(e.target.value);
                      if (clearGifKeyRequested) setClearGifKeyRequested(false);
                    }}
                  />
                  {hasGifApiKey && !clearGifKeyRequested && (
                    <button
                      type="button"
                      className="kadm-btn kadm-btn--secondary kadm-btn--xs"
                      onClick={() => {
                        setClearGifKeyRequested(true);
                        setGifApiKeyInput("");
                      }}
                    >
                      Clear
                    </button>
                  )}
                </div>
                <span className="kadm-field__hint">
                  {envGifProvider
                    ? `Env key detected for ${envGifProvider.toUpperCase()}.`
                    : "Built-in & custom GIFs always work without a key."}
                </span>
              </div>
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
                  const reactions = msg.reactions || [];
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
                        {(canModerate || canStudio) && (
                          <div className="kadm-row-actions">
                            {canStudio && (
                              <button
                                type="button"
                                className="kadm-btn kadm-btn--ghost kadm-btn--xs"
                                onClick={() => setReplyTarget(msg)}
                              >
                                Reply
                              </button>
                            )}
                            {canModerate && (
                              <>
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
                                {reactions.length > 0 && (
                                  <button
                                    type="button"
                                    className="kadm-btn kadm-btn--ghost kadm-btn--xs"
                                    onClick={() => void handleClearReactions(msg.id)}
                                  >
                                    Clear Reacts
                                  </button>
                                )}
                                <button
                                  type="button"
                                  className="kadm-icon-btn"
                                  title="Delete message"
                                  onClick={() => void handleDeleteMessage(msg.id)}
                                >
                                  <IconTrash size={13} />
                                </button>
                              </>
                            )}
                          </div>
                        )}
                      </div>

                      {msg.reply && (
                        <div className="kadm-chat-item__reply">
                          {msg.reply.deleted
                            ? "Replying to deleted message"
                            : `Replying to @${msg.reply.author_name}: ${msg.reply.preview || "Message"}`}
                        </div>
                      )}

                      {editingMsgId === msg.id ? (
                        <form
                          className="kadm-chat-edit"
                          onSubmit={(e) => {
                            e.preventDefault();
                            void handleSaveEdit(msg);
                          }}
                        >
                          <input
                            type="text"
                            className="kadm-input kadm-input--compact"
                            maxLength={320}
                            placeholder={msg.media_url ? "Optional caption…" : "Message text…"}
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
                                disabled={savingEdit || (!editingText.trim() && !msg.media_url)}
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
                        <>
                          {msg.content && (
                            <p className="kadm-chat-item__body">
                              {renderRefChatContent(msg.content)}
                            </p>
                          )}
                          {msg.media_url && (
                            <div className="kadm-chat-item__media">
                              <img
                                src={msg.media_url}
                                alt={msg.media_alt || "Attachment"}
                                className={
                                  msg.media_kind === "sticker"
                                    ? "kadm-chat-item__sticker"
                                    : "kadm-chat-item__img"
                                }
                              />
                              {msg.media_kind && (
                                <span className="kadm-badge kadm-badge--muted">
                                  {msg.media_kind.toUpperCase()}
                                </span>
                              )}
                            </div>
                          )}
                          {reactions.length > 0 && (
                            <div className="kadm-chat-item__reacts">
                              {reactions.map((r) => (
                                <span key={r.key} className="kadm-chat-item__react">
                                  <img src={r.url} alt="" width={14} height={14} />
                                  <span>{r.count}</span>
                                </span>
                              ))}
                            </div>
                          )}
                        </>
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

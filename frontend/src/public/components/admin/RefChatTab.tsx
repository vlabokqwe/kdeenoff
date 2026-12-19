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
  IconBolt,
  IconCheck,
  IconEdit,
  IconPlus,
  IconRefresh,
  IconTrash,
  IconUpload,
} from "./AdminIcons";
import { RefChatAiDirectorPanel } from "./RefChatAiDirectorPanel";
import { RefChatPersonasPanel } from "./RefChatPersonasPanel";
import {
  fmtDateTime,
  fmtShortDate,
  fromLocalISO,
  relTime,
  toLocalISO,
  type AdminAiSnapshot,
  type AdminChatCatalogItem,
  type AdminChatMessage,
  type AdminChatPersona,
  type AdminChatSettings,
  type AiCopilotSuggestion,
  type ToastKind,
  type VeniceAccountOverview,
  type VeniceModelOption,
  type VeniceRemoteKeyItem,
} from "./adminTypes";

interface RefChatTabProps {
  notify: (text: string, kind?: ToastKind) => void;
  onChanged: () => void;
}

interface LeaderboardPlayerOption {
  username: string;
  wagered_cents: number;
}

type FeedFilter = "all" | "real" | "ai" | "simulated";
type StudioSubTab = "director" | "compose" | "personas" | "config";

function isAiGeneratedMessage(msg: AdminChatMessage): boolean {
  return Boolean(msg.ai_source && msg.ai_source.startsWith("venice"));
}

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
  const [studioTab, setStudioTab] = useState<StudioSubTab>("director");
  const [ai, setAi] = useState<AdminAiSnapshot | null>(null);

  // Venice.ai Config & Logs state
  const [veniceKeyInput, setVeniceKeyInput] = useState("");
  const [clearVeniceKeyReq, setClearVeniceKeyReq] = useState(false);
  const [veniceAdminKeyInput, setVeniceAdminKeyInput] = useState("");
  const [clearVeniceAdminKeyReq, setClearVeniceAdminKeyReq] = useState(false);
  const [autoProvision, setAutoProvision] = useState(true);
  const [rotateDays, setRotateDays] = useState("30");
  const [revokeOldOnRotate, setRevokeOldOnRotate] = useState(true);
  const [keyLimitUsd, setKeyLimitUsd] = useState("0");
  const [keyLimitDiem, setKeyLimitDiem] = useState("0");
  const [mintingKey, setMintingKey] = useState(false);
  const [inspectingAccount, setInspectingAccount] = useState(false);
  const [revokingKeyId, setRevokingKeyId] = useState<string | null>(null);
  const [veniceAccount, setVeniceAccount] = useState<VeniceAccountOverview | null>(null);
  const [veniceRemoteKeys, setVeniceRemoteKeys] = useState<VeniceRemoteKeyItem[]>([]);
  const [veniceKeysOpen, setVeniceKeysOpen] = useState(false);
  const [veniceKeysHasAdmin, setVeniceKeysHasAdmin] = useState(false);
  const [veniceModel, setVeniceModel] = useState("venice-uncensored");
  const [veniceModels, setVeniceModels] = useState<VeniceModelOption[]>([]);
  const [loadingModels, setLoadingModels] = useState(false);
  const [aiMinInterval, setAiMinInterval] = useState("180");
  const [aiMaxInterval, setAiMaxInterval] = useState("720");
  const [aiReplyChance, setAiReplyChance] = useState("45");
  const [aiEmoteChance, setAiEmoteChance] = useState("25");
  const [aiMaxCallsHr, setAiMaxCallsHr] = useState("30");
  const [aiMaxMsgsDay, setAiMaxMsgsDay] = useState("250");
  const [savingAiConfig, setSavingAiConfig] = useState(false);
  const [showAiLogs, setShowAiLogs] = useState(false);

  // AI Co-Pilot state
  const [rewriteVariants, setRewriteVariants] = useState<string[]>([]);
  const [rewriting, setRewriting] = useState(false);
  const [copilotMsgId, setCopilotMsgId] = useState<number | null>(null);
  const [copilotLoadingId, setCopilotLoadingId] = useState<number | null>(null);
  const [copilotSuggestions, setCopilotSuggestions] = useState<AiCopilotSuggestion[]>([]);
  const [copilotSendingIdx, setCopilotSendingIdx] = useState<number | null>(null);
  const [reactWaveBusyId, setReactWaveBusyId] = useState<number | null>(null);

  // Inline message editing
  const [editingMsgId, setEditingMsgId] = useState<number | null>(null);
  const [editingText, setEditingText] = useState("");
  const [editingTime, setEditingTime] = useState("");
  const [editingOrigTimeIso, setEditingOrigTimeIso] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  // Compose as Player / Persona
  const [authorName, setAuthorName] = useState("jordy7");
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

  const syncVeniceFormFromSnapshot = useCallback((snap: AdminAiSnapshot) => {
    const s = snap.settings;
    setVeniceModel(s.model || "venice-uncensored");
    setAutoProvision(s.autoProvision !== false);
    setRotateDays(String(s.rotateDays ?? 30));
    setRevokeOldOnRotate(s.revokeOldOnRotate !== false);
    setKeyLimitUsd(String(s.keyLimitUsd ?? 0));
    setKeyLimitDiem(String(s.keyLimitDiem ?? 0));
    setAiMinInterval(String(s.minIntervalSec || 180));
    setAiMaxInterval(String(s.maxIntervalSec || 720));
    setAiReplyChance(String(s.replyChancePct ?? 45));
    setAiEmoteChance(String(s.emoteChancePct ?? 25));
    setAiMaxCallsHr(String(s.maxCallsPerHour || 30));
    setAiMaxMsgsDay(String(s.maxMsgsPerDay || 250));
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApi<{
        messages?: AdminChatMessage[];
        personas?: AdminChatPersona[];
        leaderboardPlayers?: LeaderboardPlayerOption[];
        catalog?: AdminChatCatalogItem[];
        settings?: AdminChatSettings;
        ai?: AdminAiSnapshot;
      }>("/api/admin/chat");
      setMessages(Array.isArray(res.messages) ? res.messages : []);
      setPersonas(Array.isArray(res.personas) ? res.personas : []);
      setLbPlayers(Array.isArray(res.leaderboardPlayers) ? res.leaderboardPlayers : []);
      setCatalog(Array.isArray(res.catalog) ? res.catalog : []);
      if (res.ai) {
        setAi(res.ai);
        syncVeniceFormFromSnapshot(res.ai);
      }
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
  }, [notify, syncVeniceFormFromSnapshot]);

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

  const handleLoadVeniceModels = async () => {
    setLoadingModels(true);
    try {
      const res = await adminApi<{
        ok?: boolean;
        models?: VeniceModelOption[];
        defaultUncensored?: string;
      }>("/api/admin/chat/ai/models", {
        method: "POST",
        body: veniceKeyInput.trim() ? { apiKey: veniceKeyInput.trim() } : {},
      });
      const list = Array.isArray(res.models) ? res.models : [];
      setVeniceModels(list);
      const uncensoredCount = list.filter((m) => m.uncensored).length;
      if (res.defaultUncensored && (!veniceModel || veniceModel === "venice-uncensored")) {
        setVeniceModel(res.defaultUncensored);
      }
      notify(`Connected! Loaded ${list.length} text models (${uncensoredCount} uncensored)`, "success");
    } catch (err) {
      notify(`Venice connection failed: ${errorCode(err)}`, "error");
    } finally {
      setLoadingModels(false);
    }
  };

  const handleInspectVeniceAccount = async () => {
    setInspectingAccount(true);
    try {
      const res = await adminApi<{
        ok?: boolean;
        account?: VeniceAccountOverview | null;
        keys?: VeniceRemoteKeyItem[];
        hasAdminAccess?: boolean;
        keysError?: string;
        balanceError?: string;
      }>("/api/admin/chat/ai/keys/inspect", {
        method: "POST",
        body: veniceAdminKeyInput.trim() ? { adminKey: veniceAdminKeyInput.trim() } : {},
      });
      setVeniceAccount(res.account || null);
      setVeniceRemoteKeys(Array.isArray(res.keys) ? res.keys : []);
      setVeniceKeysHasAdmin(Boolean(res.hasAdminAccess));
      setVeniceKeysOpen(true);
      if (res.keysError) {
        notify(`Loaded balances, key list warning: ${res.keysError}`, "info");
      } else {
        notify("Loaded live Venice balance & key fleet", "success");
      }
    } catch (err) {
      notify(`Venice inspect failed: ${errorCode(err)}`, "error");
    } finally {
      setInspectingAccount(false);
    }
  };

  const handleMintManagedKey = async () => {
    setMintingKey(true);
    try {
      const trimmedAdmin = veniceAdminKeyInput.trim();
      const res = await adminApi<{
        ok?: boolean;
        key?: { id: string; last6: string; expiresAt: number };
        ai?: AdminAiSnapshot;
      }>("/api/admin/chat/ai/keys/provision", {
        method: "POST",
        body: {
          ...(trimmedAdmin ? { adminKey: trimmedAdmin, saveAdminKey: true } : {}),
        },
      });
      if (res.ai) {
        setAi(res.ai);
        syncVeniceFormFromSnapshot(res.ai);
      }
      if (trimmedAdmin) {
        setVeniceAdminKeyInput("");
        setClearVeniceAdminKeyReq(false);
      }
      notify(`Minted dedicated INFERENCE key ...${res.key?.last6 || ""}`, "success");
      if (veniceKeysOpen) {
        void handleInspectVeniceAccount();
      }
    } catch (err) {
      notify(`Key mint failed: ${errorCode(err)}`, "error");
    } finally {
      setMintingKey(false);
    }
  };

  const handleRevokeRemoteKey = async (keyId: string) => {
    setRevokingKeyId(keyId);
    try {
      const res = await adminApi<{ ok?: boolean; ai?: AdminAiSnapshot }>(
        `/api/admin/chat/ai/keys/${encodeURIComponent(keyId)}`,
        { method: "DELETE" },
      );
      if (res.ai) {
        setAi(res.ai);
        syncVeniceFormFromSnapshot(res.ai);
      }
      setVeniceRemoteKeys((prev) => prev.filter((k) => k.id !== keyId));
      notify("Revoked remote Venice INFERENCE key", "info");
    } catch (err) {
      notify(`Revoke failed: ${errorCode(err)}`, "error");
    } finally {
      setRevokingKeyId(null);
    }
  };

  const handleSaveVeniceConfig = async (e: FormEvent) => {
    e.preventDefault();
    setSavingAiConfig(true);
    try {
      const body: Record<string, unknown> = {
        model: veniceModel.trim() || "venice-uncensored",
        autoProvision,
        rotateDays: Math.max(0, Math.min(365, Number(rotateDays) || 0)),
        revokeOldOnRotate,
        keyLimitUsd: Math.max(0, Number(keyLimitUsd) || 0),
        keyLimitDiem: Math.max(0, Number(keyLimitDiem) || 0),
        minIntervalSec: Math.max(20, Number(aiMinInterval) || 180),
        maxIntervalSec: Math.max(30, Number(aiMaxInterval) || 720),
        replyChancePct: Math.max(0, Math.min(100, Number(aiReplyChance) || 45)),
        emoteChancePct: Math.max(0, Math.min(100, Number(aiEmoteChance) || 25)),
        maxCallsPerHour: Math.max(1, Math.min(500, Number(aiMaxCallsHr) || 30)),
        maxMsgsPerDay: Math.max(1, Math.min(5000, Number(aiMaxMsgsDay) || 250)),
      };
      if (clearVeniceKeyReq) {
        body.veniceApiKey = "";
      } else if (veniceKeyInput.trim()) {
        body.veniceApiKey = veniceKeyInput.trim();
      }
      if (clearVeniceAdminKeyReq) {
        body.veniceAdminKey = "";
      } else if (veniceAdminKeyInput.trim()) {
        body.veniceAdminKey = veniceAdminKeyInput.trim();
      }
      const res = await adminApi<{ ok?: boolean; ai?: AdminAiSnapshot }>(
        "/api/admin/chat/ai/settings",
        { method: "PUT", body },
      );
      if (res.ai) {
        setAi(res.ai);
        syncVeniceFormFromSnapshot(res.ai);
      }
      setVeniceKeyInput("");
      setClearVeniceKeyReq(false);
      setVeniceAdminKeyInput("");
      setClearVeniceAdminKeyReq(false);
      notify("Venice.ai settings saved", "success");
    } catch (err) {
      notify(`Save failed: ${errorCode(err)}`, "error");
    } finally {
      setSavingAiConfig(false);
    }
  };

  const handleRewriteDraft = async () => {
    if (!content.trim()) {
      notify("Write a rough message first", "error");
      return;
    }
    setRewriting(true);
    try {
      const res = await adminApi<{ ok?: boolean; variants?: string[] }>(
        "/api/admin/chat/ai/copilot",
        {
          method: "POST",
          body: {
            mode: "rewrite",
            author_name: authorName.trim(),
            author_badge: authorBadge,
            draft: content.trim(),
          },
        },
      );
      setRewriteVariants(Array.isArray(res.variants) ? res.variants : []);
    } catch (err) {
      notify(`Rewrite failed: ${errorCode(err)}`, "error");
    } finally {
      setRewriting(false);
    }
  };

  const handleSuggestReplies = async (msgId: number) => {
    if (copilotMsgId === msgId && copilotSuggestions.length > 0) {
      setCopilotMsgId(null);
      setCopilotSuggestions([]);
      return;
    }
    setCopilotMsgId(msgId);
    setCopilotLoadingId(msgId);
    setCopilotSuggestions([]);
    try {
      const res = await adminApi<{ ok?: boolean; suggestions?: AiCopilotSuggestion[] }>(
        "/api/admin/chat/ai/copilot",
        { method: "POST", body: { mode: "suggest_replies", messageId: msgId } },
      );
      setCopilotSuggestions(Array.isArray(res.suggestions) ? res.suggestions : []);
    } catch (err) {
      setCopilotMsgId(null);
      notify(`AI Reply failed: ${errorCode(err)}`, "error");
    } finally {
      setCopilotLoadingId(null);
    }
  };

  const handleSendCopilotReply = async (
    targetMsg: AdminChatMessage,
    suggestion: AiCopilotSuggestion,
    idx: number,
  ) => {
    setCopilotSendingIdx(idx);
    try {
      await adminApi("/api/admin/chat/send", {
        method: "POST",
        body: {
          author_name: suggestion.author_name,
          author_badge: suggestion.author_badge,
          author_color: suggestion.author_color,
          author_avatar: suggestion.author_avatar,
          content: suggestion.content,
          reply_to_id: targetMsg.id,
          mention_reply: true,
          ai_source: "venice_copilot",
          ai_model: suggestion.ai_model,
          ...(suggestion.media_url
            ? {
                media_url: suggestion.media_url,
                media_kind: suggestion.media_kind || "sticker",
                media_alt: suggestion.media_alt || "",
              }
            : {}),
        },
      });
      setCopilotMsgId(null);
      setCopilotSuggestions([]);
      await load();
      onChanged();
      notify(`Posted AI reply as ${suggestion.author_name}`, "success");
    } catch (err) {
      notify(`Send failed: ${errorCode(err)}`, "error");
    } finally {
      setCopilotSendingIdx(null);
    }
  };

  const handleReactWave = async (msgId: number) => {
    setReactWaveBusyId(msgId);
    try {
      const res = await adminApi<{ ok?: boolean; reactions?: string[]; ai?: AdminAiSnapshot }>(
        "/api/admin/chat/ai/trigger",
        { method: "POST", body: { kind: "reaction_wave", messageId: msgId, count: 3 } },
      );
      if (res.ai) setAi(res.ai);
      await load();
      onChanged();
      notify(`Queued reaction wave (${(res.reactions || []).join(", ")})`, "success");
    } catch (err) {
      notify(`Reaction wave failed: ${errorCode(err)}`, "error");
    } finally {
      setReactWaveBusyId(null);
    }
  };

  const handleLoadMessagesQuiet = useCallback(async () => {
    try {
      const res = await adminApi<{ messages?: AdminChatMessage[] }>("/api/admin/chat");
      if (Array.isArray(res.messages)) {
        setMessages(res.messages);
        onChanged();
      }
    } catch {
      /* ignore quiet refresh failure */
    }
  }, [onChanged]);

  const activeCatalogItems = useMemo(
    () => catalog.filter((c) => c.kind === catalogTab),
    [catalog, catalogTab],
  );

  const filteredMessages = useMemo(() => {
    return messages.filter((m) => {
      if (filter === "real") return !m.is_simulated;
      if (filter === "ai") return Boolean(m.is_simulated) && isAiGeneratedMessage(m);
      if (filter === "simulated") return Boolean(m.is_simulated) && !isAiGeneratedMessage(m);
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
        {/* Left: AI Director / Composer / Personas / Venice & Gate */}
        {canStudio && (
        <div className="kadm-stack">
          <div className="kadm-seg" style={{ width: "100%" }}>
            {(
              [
                ["director", "AI Director"],
                ["compose", "Compose & Media"],
                ["personas", `Personas (${personas.length})`],
                ["config", "Venice & Gate"],
              ] as Array<[StudioSubTab, string]>
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                className={`kadm-seg__btn${studioTab === k ? " is-active" : ""}`}
                onClick={() => setStudioTab(k)}
              >
                {lbl}
              </button>
            ))}
          </div>

          {studioTab === "director" && (
            <RefChatAiDirectorPanel
              ai={ai}
              onAiUpdate={(next) => {
                setAi(next);
                syncVeniceFormFromSnapshot(next);
              }}
              onMessagesChanged={() => void handleLoadMessagesQuiet()}
              onOpenVeniceConfig={() => setStudioTab("config")}
              notify={notify}
            />
          )}

          {studioTab === "personas" && (
            <RefChatPersonasPanel
              personas={personas}
              archetypes={ai?.archetypes || []}
              apiKeyConfigured={Boolean(ai?.settings.apiKeyConfigured)}
              onReload={load}
              onAiUpdate={(next) => setAi(next)}
              onPickForComposer={(p) => {
                applyPersona(p);
                setStudioTab("compose");
              }}
              notify={notify}
            />
          )}

          {studioTab === "compose" && (
          <>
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
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                  <span className="kadm-field__label">Message</span>
                  <button
                    type="button"
                    className="kadm-btn kadm-btn--ghost kadm-btn--xs"
                    disabled={rewriting || !content.trim() || !ai?.settings.apiKeyConfigured}
                    onClick={() => void handleRewriteDraft()}
                  >
                    <IconBolt size={12} />
                    <span>{rewriting ? "Rewriting…" : "Rewrite as Persona"}</span>
                  </button>
                </div>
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
                {rewriteVariants.length > 0 && (
                  <div className="kadm-ai-suggestions">
                    {rewriteVariants.map((variant, i) => (
                      <button
                        key={i}
                        type="button"
                        className="kadm-ai-suggestion-btn"
                        onClick={() => {
                          setContent(variant);
                          setRewriteVariants([]);
                        }}
                      >
                        <span>{variant}</span>
                        <span className="kadm-badge kadm-badge--info">Use</span>
                      </button>
                    ))}
                  </div>
                )}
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
          </>
          )}

          {studioTab === "config" && (
          <>
          {/* Venice.ai Connection & Guardrails */}
          <form className="kadm-card kadm-panel" onSubmit={(e) => void handleSaveVeniceConfig(e)}>
            <div className="kadm-panel__head">
              <h3 className="kadm-panel__title">Venice.ai API &amp; Budget Guardrails</h3>
              <span
                className={`kadm-badge ${ai?.settings.apiKeyConfigured ? "kadm-badge--live" : "kadm-badge--warn"}`}
              >
                {ai?.settings.apiKeyConfigured ? "KEY READY" : "NO KEY"}
              </span>
            </div>

            <div className="kadm-form-grid">
              <div className="kadm-field kadm-field--full">
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                  <span className="kadm-field__label">Venice Admin API Key (Auto-Provisioning)</span>
                  <span
                    className={`kadm-badge ${ai?.settings.adminKeyConfigured ? "kadm-badge--info" : "kadm-badge--muted"}`}
                  >
                    {ai?.settings.adminKeyConfigured ? "ADMIN KEY SET" : "OPTIONAL"}
                  </span>
                </div>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  <input
                    type="password"
                    className="kadm-input"
                    style={{ flex: "1 1 200px" }}
                    autoComplete="off"
                    placeholder={
                      clearVeniceAdminKeyReq
                        ? "Admin key will be cleared on save"
                        : ai?.settings.hasVeniceAdminKey
                          ? "Saved in DB (enter new ADMIN key to replace)"
                          : ai?.settings.envVeniceAdminKeyDetected
                            ? "Using VENICE_ADMIN_API_KEY from .env"
                            : "Paste Venice ADMIN key to auto-mint INFERENCE keys…"
                    }
                    value={veniceAdminKeyInput}
                    onChange={(e) => {
                      setVeniceAdminKeyInput(e.target.value);
                      if (clearVeniceAdminKeyReq) setClearVeniceAdminKeyReq(false);
                    }}
                  />
                  <button
                    type="button"
                    className="kadm-btn kadm-btn--primary kadm-btn--xs"
                    disabled={mintingKey || (!ai?.settings.adminKeyConfigured && !veniceAdminKeyInput.trim())}
                    onClick={() => void handleMintManagedKey()}
                  >
                    <IconBolt size={12} />
                    <span>
                      {mintingKey
                        ? "Minting…"
                        : veniceAdminKeyInput.trim()
                          ? "Save & Mint Key"
                          : ai?.settings.managedKeyLast6
                            ? "Rotate Key Now"
                            : "Mint Key Now"}
                    </span>
                  </button>
                  <button
                    type="button"
                    className="kadm-btn kadm-btn--secondary kadm-btn--xs"
                    disabled={
                      inspectingAccount ||
                      (!ai?.settings.apiKeyConfigured && !veniceAdminKeyInput.trim() && !ai?.settings.adminKeyConfigured)
                    }
                    onClick={() => void handleInspectVeniceAccount()}
                  >
                    <IconRefresh size={12} />
                    <span>{inspectingAccount ? "Checking…" : "Balance & Keys"}</span>
                  </button>
                  {ai?.settings.hasVeniceAdminKey && !clearVeniceAdminKeyReq && (
                    <button
                      type="button"
                      className="kadm-btn kadm-btn--ghost kadm-btn--xs"
                      onClick={() => {
                        setClearVeniceAdminKeyReq(true);
                        setVeniceAdminKeyInput("");
                      }}
                    >
                      Clear
                    </button>
                  )}
                </div>
                <span className="kadm-field__hint">
                  Least-privilege flow: the app uses the ADMIN key only to mint, cap, rotate, and self-heal dedicated <code>INFERENCE</code> keys for chat completions.
                </span>
              </div>

              {ai?.settings.managedKeyLast6 && (
                <div className="kadm-field kadm-field--full">
                  <div className="kadm-ai-managed-key">
                    <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                      <span className="kadm-badge kadm-badge--live">MANAGED</span>
                      <strong>INFERENCE ••••••{ai.settings.managedKeyLast6}</strong>
                    </div>
                    <span className="kadm-subtext">
                      {ai.settings.managedKeyCreatedAt > 0
                        ? `Minted ${relTime(ai.settings.managedKeyCreatedAt)}`
                        : "Active managed key"}
                      {ai.settings.managedKeyExpiresAt > 0
                        ? ` · Expires ${fmtShortDate(ai.settings.managedKeyExpiresAt)}`
                        : " · No expiry"}
                      {ai.settings.keyLimitUsd > 0 ? ` · $${ai.settings.keyLimitUsd} cap` : ""}
                      {ai.settings.keyLimitDiem > 0 ? ` · ${ai.settings.keyLimitDiem} DIEM cap` : ""}
                    </span>
                  </div>
                </div>
              )}

              {(ai?.settings.adminKeyConfigured || veniceAdminKeyInput.trim()) && (
                <>
                  <label className="kadm-switch-row kadm-field--full">
                    <div>
                      <strong>Auto-Create &amp; Self-Heal Inference Keys</strong>
                      <span className="kadm-field__hint">
                        Automatically mint a fresh INFERENCE key when missing, expiring (&lt;24h), or returning 401/403.
                      </span>
                    </div>
                    <input
                      type="checkbox"
                      checked={autoProvision}
                      onChange={(e) => setAutoProvision(e.target.checked)}
                    />
                  </label>

                  <label className="kadm-switch-row kadm-field--full">
                    <div>
                      <strong>Revoke Old Managed Key on Rotate</strong>
                      <span className="kadm-field__hint">
                        Clean up the previous auto-minted key after the replacement key is saved.
                      </span>
                    </div>
                    <input
                      type="checkbox"
                      checked={revokeOldOnRotate}
                      onChange={(e) => setRevokeOldOnRotate(e.target.checked)}
                    />
                  </label>

                  <label className="kadm-field">
                    <span className="kadm-field__label">Auto-Rotate (Days, 0=Never)</span>
                    <input
                      type="number"
                      min={0}
                      max={365}
                      className="kadm-input kadm-input--num"
                      value={rotateDays}
                      onChange={(e) => setRotateDays(e.target.value)}
                    />
                  </label>

                  <label className="kadm-field">
                    <span className="kadm-field__label">Per-Key USD Cap (0=None)</span>
                    <input
                      type="number"
                      step="0.5"
                      min={0}
                      className="kadm-input kadm-input--num"
                      value={keyLimitUsd}
                      onChange={(e) => setKeyLimitUsd(e.target.value)}
                    />
                  </label>

                  <label className="kadm-field">
                    <span className="kadm-field__label">Per-Key DIEM Cap (0=None)</span>
                    <input
                      type="number"
                      step="0.1"
                      min={0}
                      className="kadm-input kadm-input--num"
                      value={keyLimitDiem}
                      onChange={(e) => setKeyLimitDiem(e.target.value)}
                    />
                  </label>
                </>
              )}

              {veniceKeysOpen && (
                <div className="kadm-field kadm-field--full">
                  <div className="kadm-ai-preview-box" style={{ marginTop: 0 }}>
                    <div className="kadm-ai-preview-head">
                      <strong>Venice Account &amp; Key Fleet</strong>
                      <button
                        type="button"
                        className="kadm-btn kadm-btn--ghost kadm-btn--xs"
                        onClick={() => setVeniceKeysOpen(false)}
                      >
                        Close
                      </button>
                    </div>

                    {veniceAccount && (
                      <div className="kadm-ai-metrics" style={{ marginBottom: veniceKeysHasAdmin ? 10 : 0 }}>
                        <div className="kadm-ai-metric">
                          <span>USD Balance</span>
                          <strong>
                            {veniceAccount.balances.usd !== null
                              ? `$${veniceAccount.balances.usd.toFixed(2)}`
                              : "—"}
                          </strong>
                        </div>
                        <div className="kadm-ai-metric">
                          <span>DIEM Balance</span>
                          <strong>
                            {veniceAccount.balances.diem !== null
                              ? veniceAccount.balances.diem.toFixed(3)
                              : "—"}
                          </strong>
                        </div>
                        <div className="kadm-ai-metric">
                          <span>Tier</span>
                          <strong>{veniceAccount.apiTier || "—"}</strong>
                        </div>
                        <div className="kadm-ai-metric">
                          <span>Access</span>
                          <strong>{veniceAccount.accessPermitted ? "OK" : "LIMITED"}</strong>
                        </div>
                      </div>
                    )}

                    {veniceKeysHasAdmin && (
                      <div className="kadm-ai-queue-list">
                        {veniceRemoteKeys.length === 0 ? (
                          <span className="kadm-muted">No remote keys returned.</span>
                        ) : (
                          veniceRemoteKeys.map((rk) => {
                            const isAdminKey = String(rk.apiKeyType).toUpperCase() === "ADMIN";
                            return (
                              <div
                                key={rk.id}
                                className={`kadm-ai-queue-item${rk.isManagedActive ? " is-scheduled" : ""}`}
                              >
                                <div className="kadm-ai-queue-meta">
                                  <span
                                    className={`kadm-badge ${isAdminKey ? "kadm-badge--warn" : "kadm-badge--info"}`}
                                  >
                                    {rk.apiKeyType}
                                  </span>
                                  {rk.isManagedActive && (
                                    <span className="kadm-badge kadm-badge--live">ACTIVE</span>
                                  )}
                                  <strong>{rk.description || "Unnamed key"}</strong>
                                  <span className="kadm-subtext">
                                    ••••{rk.lastSixChars || rk.id.slice(-6)}
                                  </span>
                                  {!isAdminKey && (
                                    <button
                                      type="button"
                                      className="kadm-btn kadm-btn--ghost kadm-btn--xs"
                                      style={{ marginLeft: "auto" }}
                                      disabled={revokingKeyId === rk.id}
                                      onClick={() => void handleRevokeRemoteKey(rk.id)}
                                    >
                                      <IconTrash size={11} />
                                      <span>{revokingKeyId === rk.id ? "…" : "Revoke"}</span>
                                    </button>
                                  )}
                                </div>
                                <div className="kadm-subtext" style={{ marginTop: 2 }}>
                                  {rk.expiresAt
                                    ? `Expires ${rk.expiresAt.slice(0, 10)}`
                                    : "No expiry"}
                                  {rk.consumptionLimits.usd !== null
                                    ? ` · Cap $${rk.consumptionLimits.usd}`
                                    : ""}
                                  {rk.consumptionLimits.diem !== null
                                    ? ` · Cap ${rk.consumptionLimits.diem} DIEM`
                                    : ""}
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}

              <div className="kadm-field kadm-field--full">
                <span className="kadm-field__label">Direct Inference API Key (Manual Override)</span>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  <input
                    type="password"
                    className="kadm-input"
                    style={{ flex: "1 1 200px" }}
                    autoComplete="off"
                    placeholder={
                      clearVeniceKeyReq
                        ? "Key will be cleared on save"
                        : ai?.settings.managedKeyLast6
                          ? `Managed key ••••••${ai.settings.managedKeyLast6} active (enter to override)`
                          : ai?.settings.hasVeniceApiKey
                            ? "Saved in DB (enter new key to replace)"
                            : ai?.settings.envVeniceKeyDetected
                              ? "Using VENICE_API_KEY from .env"
                              : "Or paste an INFERENCE-only Venice.ai API key…"
                    }
                    value={veniceKeyInput}
                    onChange={(e) => {
                      setVeniceKeyInput(e.target.value);
                      if (clearVeniceKeyReq) setClearVeniceKeyReq(false);
                    }}
                  />
                  <button
                    type="button"
                    className="kadm-btn kadm-btn--secondary kadm-btn--xs"
                    disabled={loadingModels}
                    onClick={() => void handleLoadVeniceModels()}
                  >
                    <IconRefresh size={12} />
                    <span>{loadingModels ? "Loading…" : "Test & Load Models"}</span>
                  </button>
                  {ai?.settings.hasVeniceApiKey && !clearVeniceKeyReq && (
                    <button
                      type="button"
                      className="kadm-btn kadm-btn--ghost kadm-btn--xs"
                      onClick={() => {
                        setClearVeniceKeyReq(true);
                        setVeniceKeyInput("");
                      }}
                    >
                      Clear
                    </button>
                  )}
                </div>
                <span className="kadm-field__hint">
                  Requests automatically send <code>include_venice_system_prompt: false</code> for authentic uncensored chat output.
                </span>
              </div>

              <label className="kadm-field kadm-field--full">
                <span className="kadm-field__label">Model ID</span>
                {veniceModels.length > 0 ? (
                  <select
                    className="kadm-select"
                    value={veniceModel}
                    onChange={(e) => setVeniceModel(e.target.value)}
                  >
                    {!veniceModels.some((m) => m.id === veniceModel) && (
                      <option value={veniceModel}>{veniceModel}</option>
                    )}
                    {veniceModels.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.uncensored ? "[UNCENSORED] " : ""}
                        {m.id}
                        {m.name && m.name !== m.id ? ` — ${m.name}` : ""}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    className="kadm-input"
                    value={veniceModel}
                    placeholder="venice-uncensored"
                    onChange={(e) => setVeniceModel(e.target.value)}
                  />
                )}
              </label>

              <label className="kadm-field">
                <span className="kadm-field__label">Min Scene Interval (s)</span>
                <input
                  type="number"
                  min={20}
                  max={7200}
                  className="kadm-input kadm-input--num"
                  value={aiMinInterval}
                  onChange={(e) => setAiMinInterval(e.target.value)}
                />
              </label>

              <label className="kadm-field">
                <span className="kadm-field__label">Max Scene Interval (s)</span>
                <input
                  type="number"
                  min={30}
                  max={14400}
                  className="kadm-input kadm-input--num"
                  value={aiMaxInterval}
                  onChange={(e) => setAiMaxInterval(e.target.value)}
                />
              </label>

              <label className="kadm-field">
                <span className="kadm-field__label">User Reply Chance (%)</span>
                <input
                  type="number"
                  min={0}
                  max={100}
                  className="kadm-input kadm-input--num"
                  value={aiReplyChance}
                  onChange={(e) => setAiReplyChance(e.target.value)}
                />
              </label>

              <label className="kadm-field">
                <span className="kadm-field__label">Emote / 7TV Chance (%)</span>
                <input
                  type="number"
                  min={0}
                  max={100}
                  className="kadm-input kadm-input--num"
                  value={aiEmoteChance}
                  onChange={(e) => setAiEmoteChance(e.target.value)}
                />
              </label>

              <label className="kadm-field">
                <span className="kadm-field__label">Max API Calls / Hour</span>
                <input
                  type="number"
                  min={1}
                  max={500}
                  className="kadm-input kadm-input--num"
                  value={aiMaxCallsHr}
                  onChange={(e) => setAiMaxCallsHr(e.target.value)}
                />
              </label>

              <label className="kadm-field">
                <span className="kadm-field__label">Max AI Msgs / Day</span>
                <input
                  type="number"
                  min={1}
                  max={5000}
                  className="kadm-input kadm-input--num"
                  value={aiMaxMsgsDay}
                  onChange={(e) => setAiMaxMsgsDay(e.target.value)}
                />
              </label>
            </div>

            <div className="kadm-form-foot" style={{ justifyContent: "space-between" }}>
              <button
                type="button"
                className="kadm-btn kadm-btn--ghost kadm-btn--xs"
                onClick={() => setShowAiLogs((v) => !v)}
              >
                {showAiLogs ? "Hide Call Logs" : `Show Call Logs (${ai?.logs.length ?? 0})`}
              </button>
              <button
                type="submit"
                className="kadm-btn kadm-btn--primary kadm-btn--sm"
                disabled={savingAiConfig}
              >
                <IconCheck size={14} />
                <span>{savingAiConfig ? "Saving…" : "Save Venice Config"}</span>
              </button>
            </div>

            {showAiLogs && (
              <div className="kadm-ai-logs-wrap">
                {!ai?.logs.length ? (
                  <p className="kadm-muted" style={{ margin: 0 }}>No Venice API calls recorded yet.</p>
                ) : (
                  <div className="kadm-ai-logs-list">
                    {ai.logs.map((log) => (
                      <div key={log.id} className="kadm-ai-log-row">
                        <span
                          className={`kadm-badge ${
                            log.status === "ok"
                              ? "kadm-badge--live"
                              : log.status === "error"
                                ? "kadm-badge--warn"
                                : "kadm-badge--muted"
                          }`}
                        >
                          {log.status.toUpperCase()}
                        </span>
                        <strong>{log.kind}</strong>
                        <span className="kadm-subtext">
                          {log.prompt_tokens + log.completion_tokens} tok
                        </span>
                        <span className="kadm-subtext" style={{ marginLeft: "auto" }}>
                          {relTime(log.created_at)}
                        </span>
                        <div className="kadm-ai-log-detail">
                          {log.error_text || log.summary || log.model}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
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
          </>
          )}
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
                ["ai", "AI"],
                ["simulated", "Manual / Seed"],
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
                          {msg.is_simulated && isAiGeneratedMessage(msg) ? (
                            <span
                              className="kadm-badge kadm-badge--info"
                              title={`Source: ${msg.ai_source}${msg.ai_model ? ` · Model: ${msg.ai_model}` : ""}`}
                            >
                              AI
                            </span>
                          ) : (
                            <span className="kadm-badge kadm-badge--muted">
                              {msg.is_simulated ? "SIM" : "USER"}
                            </span>
                          )}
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
                              <>
                                <button
                                  type="button"
                                  className="kadm-btn kadm-btn--ghost kadm-btn--xs"
                                  disabled={copilotLoadingId === msg.id || !ai?.settings.apiKeyConfigured}
                                  onClick={() => void handleSuggestReplies(msg.id)}
                                >
                                  <IconBolt size={11} />
                                  <span>{copilotLoadingId === msg.id ? "…" : "AI Reply"}</span>
                                </button>
                                <button
                                  type="button"
                                  className="kadm-btn kadm-btn--ghost kadm-btn--xs"
                                  disabled={reactWaveBusyId === msg.id}
                                  onClick={() => void handleReactWave(msg.id)}
                                >
                                  <span>{reactWaveBusyId === msg.id ? "…" : "React Wave"}</span>
                                </button>
                                <button
                                  type="button"
                                  className="kadm-btn kadm-btn--ghost kadm-btn--xs"
                                  onClick={() => {
                                    setReplyTarget(msg);
                                    setStudioTab("compose");
                                  }}
                                >
                                  Reply
                                </button>
                              </>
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
                          {copilotMsgId === msg.id && (
                            <div className="kadm-ai-suggestions" style={{ marginTop: 6 }}>
                              {copilotLoadingId === msg.id ? (
                                <span className="kadm-muted" style={{ fontSize: 12 }}>
                                  Generating reply ideas via Venice…
                                </span>
                              ) : (
                                copilotSuggestions.map((s, idx) => (
                                  <div key={idx} className="kadm-ai-copilot-card">
                                    <div style={{ minWidth: 0, flex: 1 }}>
                                      <strong style={s.author_color ? { color: s.author_color, fontSize: 12 } : { fontSize: 12 }}>
                                        {s.author_name}
                                      </strong>
                                      {s.emote_key && (
                                        <span className="kadm-badge kadm-badge--muted" style={{ marginLeft: 5 }}>
                                          +{s.emote_key}
                                        </span>
                                      )}
                                      <p style={{ margin: "2px 0 0", fontSize: 12.5 }}>{s.content}</p>
                                    </div>
                                    <div style={{ display: "flex", gap: 4, flex: "none" }}>
                                      <button
                                        type="button"
                                        className="kadm-btn kadm-btn--primary kadm-btn--xs"
                                        disabled={copilotSendingIdx === idx}
                                        onClick={() => void handleSendCopilotReply(msg, s, idx)}
                                      >
                                        {copilotSendingIdx === idx ? "…" : "Send"}
                                      </button>
                                      <button
                                        type="button"
                                        className="kadm-btn kadm-btn--ghost kadm-btn--xs"
                                        onClick={() => {
                                          setAuthorName(s.author_name);
                                          setAuthorBadge(s.author_badge || "");
                                          setAuthorColor(s.author_color || "#38BDF8");
                                          setContent(s.content);
                                          setReplyTarget(msg);
                                          if (s.media_url) {
                                            setMediaUrl(s.media_url);
                                            setMediaKind((s.media_kind as RefChatMediaKind) || "sticker");
                                            setMediaAlt(s.media_alt || "");
                                          }
                                          setCopilotMsgId(null);
                                          setStudioTab("compose");
                                        }}
                                      >
                                        Edit
                                      </button>
                                    </div>
                                  </div>
                                ))
                              )}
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

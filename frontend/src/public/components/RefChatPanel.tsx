import {
  Fragment,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type ClipboardEvent,
  type DragEvent,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { Link } from "react-router-dom";
import { adminApi, errorCode, getJson, postJson } from "../lib/api";
import { encodeChatMediaFile } from "../lib/chatCatalog";
import { kickColor, renderRefChatContent } from "../lib/chatFormat";
import { safeAvatar } from "../lib/format";
import {
  hasAdminPermission,
  type RefChatEligibility,
  type RefChatGifItem,
  type RefChatHistoryResponse,
  type RefChatMediaKind,
  type RefChatMentionUser,
  type RefChatMessage,
  type RefChatReaction,
  type RefChatResponse,
  type RefChatSettings,
} from "../lib/types";
import { useSession } from "../state/session";
import { useUi } from "../state/ui";
import {
  ChatMediaLightbox,
  CloseIcon,
  ExpressionPickerPopover,
  ImagePlusIcon,
  MentionAutocompletePopover,
  PlusCircleIcon,
  ReactionPickerPopover,
  ReactPlusIcon,
  ReplyIcon,
  SmileIcon,
  type ExpressionTab,
} from "./RefChatPickers";

const TIME_FMT = new Intl.DateTimeFormat("en-US", {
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

const DAY_FMT = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" });
const DAY_YEAR_FMT = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
});

/** Consecutive messages from one author inside this window share a header. */
const GROUP_WINDOW_MS = 5 * 60_000;

/** Day dividers carry the date, so each message shows only the clock time. */
function formatChatTime(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return "";
  return TIME_FMT.format(ms);
}

function chatDayKey(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

function formatChatDay(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return "";
  const d = new Date(ms);
  const now = new Date();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const key = chatDayKey(ms);
  if (key === chatDayKey(now.getTime())) return "Today";
  if (key === chatDayKey(yesterday.getTime())) return "Yesterday";
  return d.getFullYear() === now.getFullYear() ? DAY_FMT.format(d) : DAY_YEAR_FMT.format(d);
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

function buildMediaFallbackLabel(msg: {
  content?: string;
  media_kind?: RefChatMediaKind;
  media_alt?: string;
}): string {
  const clean = String(msg.content || "").trim();
  if (clean) return clean;
  if (msg.media_kind === "sticker") {
    return msg.media_alt ? `[Sticker: ${msg.media_alt}]` : "[Sticker]";
  }
  if (msg.media_kind === "gif") return "[GIF]";
  if (msg.media_kind === "image") return "[Image]";
  return "";
}

function formatReactionTooltip(r: RefChatReaction): string {
  if (!r.users || r.users.length === 0) return `${r.label} (${r.count})`;
  const suffix = r.count > r.users.length ? ` +${r.count - r.users.length} more` : "";
  return `${r.label} — reacted by ${r.users.join(", ")}${suffix}`;
}

export function RefChatIcon({ size = 16 }: { size?: number }) {
  return (
    <img
      className="rchat-mark"
      src="/img/icons/nav-ref-chat.webp"
      alt=""
      width={size}
      height={size}
      style={{ width: size, height: size }}
      decoding="async"
    />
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
  empty: "Enter a message or attach media first.",
  not_signed_in: "Sign in to post in Ref Chat.",
  no_partner_username: "Save your partner username in Account Settings first.",
  insufficient_wager: "Play under the channel code to unlock chat.",
  chat_locked: "Ref Chat is temporarily read-only.",
  muted: "Your account is muted in Ref Chat.",
  invalid_media: "Unsupported or invalid media URL.",
  media_too_large: "Image or GIF must be under 1.8 MB.",
  unsupported_type: "Choose a PNG, JPEG, WebP, or GIF image.",
  gif_too_large: "Animated GIF must be under 1.8 MB.",
  max_reactions: "Maximum reactions reached on this message.",
};

interface PendingAttachment {
  url: string;
  kind: "image" | "gif";
  alt: string;
}

interface RefChatPanelProps {
  active: boolean;
  chatOpen: boolean;
  onUnreadChange: (hasUnread: boolean) => void;
}

export function RefChatPanel({
  active,
  chatOpen,
  onUnreadChange,
}: RefChatPanelProps) {
  const { account, signedIn, accountRev } = useSession();
  const { dataRev, openAuthModal, openAdmin } = useUi();
  const canModerateChat = Boolean(
    signedIn &&
      (hasAdminPermission(account, "chat_moderate") ||
        hasAdminPermission(account, "chat_studio")),
  );

  const [messages, setMessages] = useState<RefChatMessage[]>([]);
  const [pinnedMessage, setPinnedMessage] = useState<RefChatMessage | null>(null);
  const [eligibility, setEligibility] = useState<RefChatEligibility | null>(null);
  const [settings, setSettings] = useState<RefChatSettings>({
    locked: false,
    minWageredCents: 1,
  });
  const [mentionables, setMentionables] = useState<RefChatMentionUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [hasOlder, setHasOlder] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);

  const [draft, setDraft] = useState("");
  const [cursorPos, setCursorPos] = useState(0);
  const [mentionIdx, setMentionIdx] = useState(0);
  const [sending, setSending] = useState(false);
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [sendError, setSendError] = useState("");

  const [replyTarget, setReplyTarget] = useState<RefChatMessage | null>(null);
  const [mentionReply, setMentionReply] = useState(true);
  const [pendingAttachment, setPendingAttachment] = useState<PendingAttachment | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerTab, setPickerTab] = useState<ExpressionTab>("gifs");
  const [reactPopoverMsgId, setReactPopoverMsgId] = useState<number | null>(null);
  const [lightboxMedia, setLightboxMedia] = useState<{ src: string; alt: string } | null>(null);
  const [jumpHighlightId, setJumpHighlightId] = useState<number | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);

  const [editingId, setEditingId] = useState<number | null>(null);
  const [editingDraft, setEditingDraft] = useState("");
  const [editingTimeDraft, setEditingTimeDraft] = useState("");
  const [editingOrigTimeIso, setEditingOrigTimeIso] = useState("");
  const [editError, setEditError] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  const panelRef = useRef<HTMLDivElement | null>(null);
  const logRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const jumpTimerRef = useRef<number>(0);
  const dragDepthRef = useRef(0);
  const pinnedScrollRef = useRef(true);
  const lastSeenIdRef = useRef(0);
  const activeRef = useRef(active);
  activeRef.current = active;
  const messagesRef = useRef<RefChatMessage[]>(messages);
  messagesRef.current = messages;
  const hasOlderRef = useRef(hasOlder);
  hasOlderRef.current = hasOlder;
  /** Set once the viewer scrolled back; polls then merge the latest window instead of replacing. */
  const historyLoadedRef = useRef(false);
  const loadingOlderRef = useRef(false);
  const scrollRestoreRef = useRef<{ height: number; top: number } | null>(null);

  const viewerName = eligibility?.viewerName || "";

  const knownMentionNames = useMemo(() => {
    const set = new Set<string>();
    for (const u of mentionables) {
      if (u.name) set.add(u.name);
    }
    for (const m of messages) {
      if (m.author_name) set.add(m.author_name);
    }
    return Array.from(set);
  }, [mentionables, messages]);

  const activeMentionQuery = useMemo(() => {
    const before = draft.slice(0, cursorPos);
    const m = /(?:^|\s)@([^\s@]{0,32})$/.exec(before);
    if (!m) return null;
    const atIndex = before.lastIndexOf("@");
    return {
      query: m[1],
      start: atIndex,
      end: cursorPos,
    };
  }, [draft, cursorPos]);

  const mentionCandidates = useMemo(() => {
    if (!activeMentionQuery) return [];
    const q = activeMentionQuery.query.toLowerCase();
    const viewerLower = viewerName.toLowerCase();
    const pool = mentionables.filter((u) => u.name.toLowerCase() !== viewerLower);
    if (!q) return pool.slice(0, 7);
    const prefix = pool.filter((u) => u.name.toLowerCase().startsWith(q));
    const substr = pool.filter(
      (u) => !u.name.toLowerCase().startsWith(q) && u.name.toLowerCase().includes(q),
    );
    return [...prefix, ...substr].slice(0, 7);
  }, [activeMentionQuery, mentionables, viewerName]);

  useEffect(() => {
    setMentionIdx(0);
  }, [activeMentionQuery?.query]);

  const stickToBottom = useCallback(() => {
    const log = logRef.current;
    if (!log || !pinnedScrollRef.current) return;
    log.scrollTop = log.scrollHeight;
  }, []);

  const loadChat = useCallback(
    async (signal?: AbortSignal) => {
      try {
        const res = await getJson<RefChatResponse>("/api/chat/ref", {
          cache: "no-store",
          signal,
        });
        if (signal?.aborted) return;
        const incoming = Array.isArray(res.messages) ? res.messages : [];
        if (!historyLoadedRef.current || incoming.length === 0) {
          setMessages(incoming);
          setHasOlder(Boolean(res.hasMore));
        } else {
          const first = incoming[0];
          setMessages((prev) => [
            ...prev.filter(
              (m) =>
                m.created_at < first.created_at ||
                (m.created_at === first.created_at && m.id < first.id),
            ),
            ...incoming,
          ]);
        }
        setPinnedMessage(res.pinnedMessage || null);
        setEligibility(res.eligibility || null);
        if (res.settings) setSettings(res.settings);
        if (Array.isArray(res.mentionables)) setMentionables(res.mentionables);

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
    if (!active) return;
    const newestId = messages.reduce((max, m) => (m.id > max ? m.id : max), 0);
    if (newestId > lastSeenIdRef.current) lastSeenIdRef.current = newestId;
    onUnreadChange(false);
  }, [active, messages, onUnreadChange]);

  useEffect(() => {
    if (!active) return;
    pinnedScrollRef.current = true;
    stickToBottom();
  }, [active, stickToBottom]);

  useLayoutEffect(() => {
    const restore = scrollRestoreRef.current;
    const log = logRef.current;
    if (!restore || !log) return;
    scrollRestoreRef.current = null;
    log.scrollTop = log.scrollHeight - restore.height + restore.top;
  }, [messages]);

  useEffect(() => {
    stickToBottom();
  }, [messages, stickToBottom]);

  const loadOlder = useCallback(async () => {
    if (loadingOlderRef.current || !hasOlderRef.current) return;
    const oldest = messagesRef.current[0];
    if (!oldest) return;
    loadingOlderRef.current = true;
    setLoadingOlder(true);
    try {
      const res = await getJson<RefChatHistoryResponse>(
        `/api/chat/ref?before=${encodeURIComponent(String(oldest.id))}`,
        { cache: "no-store" },
      );
      const older = Array.isArray(res.messages) ? res.messages : [];
      historyLoadedRef.current = true;
      setHasOlder(Boolean(res.hasMore));
      if (older.length > 0) {
        const log = logRef.current;
        scrollRestoreRef.current = log ? { height: log.scrollHeight, top: log.scrollTop } : null;
        setMessages((prev) => {
          const ids = new Set(prev.map((m) => m.id));
          return [...older.filter((m) => !ids.has(m.id)), ...prev];
        });
      }
    } catch {
      /* keep current history on transient error */
    } finally {
      loadingOlderRef.current = false;
      setLoadingOlder(false);
    }
  }, []);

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

  useEffect(() => {
    if (!pickerOpen && reactPopoverMsgId === null) return;
    const onDocDown = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (panelRef.current && !panelRef.current.contains(target)) {
        setPickerOpen(false);
        setReactPopoverMsgId(null);
      }
    };
    document.addEventListener("mousedown", onDocDown);
    return () => document.removeEventListener("mousedown", onDocDown);
  }, [pickerOpen, reactPopoverMsgId]);

  useEffect(() => {
    return () => {
      window.clearTimeout(jumpTimerRef.current);
    };
  }, []);

  const onScroll = () => {
    const log = logRef.current;
    if (!log) return;
    pinnedScrollRef.current = log.scrollHeight - log.scrollTop - log.clientHeight < 80;
    if (log.scrollTop < 120 && hasOlderRef.current && !loadingOlderRef.current) {
      void loadOlder();
    }
  };

  const focusComposer = useCallback(() => {
    window.requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
  }, []);

  const insertMentionAtCursor = useCallback(
    (name: string) => {
      if (activeMentionQuery) {
        const before = draft.slice(0, activeMentionQuery.start);
        const after = draft.slice(activeMentionQuery.end);
        const spacer = after.startsWith(" ") ? "" : " ";
        const nextText = `${before}@${name}${spacer}${after}`.slice(0, 320);
        const nextPos = Math.min(nextText.length, before.length + name.length + 2);
        setDraft(nextText);
        setCursorPos(nextPos);
        window.requestAnimationFrame(() => {
          if (inputRef.current) {
            inputRef.current.focus();
            inputRef.current.setSelectionRange(nextPos, nextPos);
          }
        });
        return;
      }

      const input = inputRef.current;
      const start = input?.selectionStart ?? draft.length;
      const end = input?.selectionEnd ?? draft.length;
      const before = draft.slice(0, start);
      const after = draft.slice(end);
      const lead = before && !/\s$/.test(before) ? " " : "";
      const trail = after.startsWith(" ") ? "" : " ";
      const nextText = `${before}${lead}@${name}${trail}${after}`.slice(0, 320);
      const nextPos = Math.min(nextText.length, before.length + lead.length + 1 + name.length + 1);
      setDraft(nextText);
      setCursorPos(nextPos);
      window.requestAnimationFrame(() => {
        if (inputRef.current) {
          inputRef.current.focus();
          inputRef.current.setSelectionRange(nextPos, nextPos);
        }
      });
    },
    [activeMentionQuery, draft],
  );

  const insertEmojiAtCursor = useCallback(
    (emoji: string) => {
      const input = inputRef.current;
      const start = input?.selectionStart ?? cursorPos ?? draft.length;
      const end = input?.selectionEnd ?? cursorPos ?? draft.length;
      const before = draft.slice(0, start);
      const after = draft.slice(end);
      const nextText = `${before}${emoji}${after}`.slice(0, 320);
      const nextPos = Math.min(nextText.length, before.length + emoji.length);
      setDraft(nextText);
      setCursorPos(nextPos);
      setSendError("");
      window.requestAnimationFrame(() => {
        if (inputRef.current) {
          inputRef.current.focus();
          inputRef.current.setSelectionRange(nextPos, nextPos);
        }
      });
    },
    [cursorPos, draft],
  );

  const sendMessagePayload = useCallback(
    async (payload: {
      content: string;
      media_url?: string;
      media_kind?: RefChatMediaKind;
      media_alt?: string;
      clearComposer?: boolean;
    }) => {
      if (sending) return;
      setSending(true);
      setSendError("");
      try {
        const res = await postJson<{ ok?: boolean; message?: RefChatMessage }>("/api/chat/ref", {
          content: payload.content,
          ...(payload.media_url
            ? {
                media_url: payload.media_url,
                media_kind: payload.media_kind,
                media_alt: payload.media_alt || "",
              }
            : {}),
          ...(replyTarget
            ? {
                reply_to_id: replyTarget.id,
                mention_reply: mentionReply,
              }
            : {}),
        });
        if (payload.clearComposer !== false) {
          setDraft("");
          setCursorPos(0);
          setPendingAttachment(null);
        }
        setReplyTarget(null);
        setMentionReply(true);
        setPickerOpen(false);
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
        if (
          code === "not_signed_in" ||
          code === "insufficient_wager" ||
          code === "chat_locked" ||
          code === "muted"
        ) {
          void loadChat();
        }
      } finally {
        setSending(false);
      }
    },
    [sending, replyTarget, mentionReply, loadChat],
  );

  const handleSend = async (event: FormEvent) => {
    event.preventDefault();
    const text = draft.trim();
    if ((!text && !pendingAttachment) || sending || uploadingMedia) return;
    setPickerOpen(false);
    await sendMessagePayload({
      content: text,
      media_url: pendingAttachment?.url,
      media_kind: pendingAttachment?.kind,
      media_alt: pendingAttachment?.alt,
      clearComposer: true,
    });
  };

  const handleUploadFile = useCallback(
    async (file: File) => {
      if (!eligibility?.canWrite || uploadingMedia) return;
      setUploadingMedia(true);
      setSendError("");
      try {
        const encoded = await encodeChatMediaFile(file);
        const res = await postJson<{ ok?: boolean; url?: string }>("/api/chat/ref/media", {
          dataUrl: encoded.dataUrl,
        });
        if (!res.url) throw new Error("invalid_media");
        setPendingAttachment({
          url: res.url,
          kind: encoded.isGif ? "gif" : "image",
          alt: encoded.name.slice(0, 60),
        });
        setPickerOpen(false);
        focusComposer();
      } catch (err) {
        const code = errorCode(err);
        setSendError(SEND_ERRORS[code] || "Could not upload image. Try a smaller PNG, JPG, WebP, or GIF.");
      } finally {
        setUploadingMedia(false);
      }
    },
    [eligibility?.canWrite, uploadingMedia, focusComposer],
  );

  const onFileInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (file) void handleUploadFile(file);
  };

  const onInputPaste = (e: ClipboardEvent<HTMLInputElement>) => {
    if (!eligibility?.canWrite) return;
    const files = e.clipboardData?.files;
    if (files && files.length > 0) {
      const imgFile = Array.from(files).find((f) => f.type.startsWith("image/"));
      if (imgFile) {
        e.preventDefault();
        void handleUploadFile(imgFile);
        return;
      }
    }
    const items = e.clipboardData?.items;
    if (items) {
      for (const item of Array.from(items)) {
        if (item.kind === "file" && item.type.startsWith("image/")) {
          const f = item.getAsFile();
          if (f) {
            e.preventDefault();
            void handleUploadFile(f);
            return;
          }
        }
      }
    }
  };

  const onPanelDragEnter = (e: DragEvent<HTMLDivElement>) => {
    if (!eligibility?.canWrite) return;
    if (!e.dataTransfer?.types?.includes("Files")) return;
    e.preventDefault();
    dragDepthRef.current += 1;
    setIsDraggingFile(true);
  };

  const onPanelDragOver = (e: DragEvent<HTMLDivElement>) => {
    if (!eligibility?.canWrite) return;
    if (!e.dataTransfer?.types?.includes("Files")) return;
    e.preventDefault();
  };

  const onPanelDragLeave = (e: DragEvent<HTMLDivElement>) => {
    if (!eligibility?.canWrite) return;
    e.preventDefault();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) setIsDraggingFile(false);
  };

  const onPanelDrop = (e: DragEvent<HTMLDivElement>) => {
    if (!eligibility?.canWrite) return;
    e.preventDefault();
    dragDepthRef.current = 0;
    setIsDraggingFile(false);
    const file = Array.from(e.dataTransfer?.files || []).find((f) =>
      f.type.startsWith("image/"),
    );
    if (file) void handleUploadFile(file);
  };

  const handleComposerKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (mentionCandidates.length > 0) {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setMentionIdx((prev) => (prev + 1) % mentionCandidates.length);
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        setMentionIdx((prev) => (prev - 1 + mentionCandidates.length) % mentionCandidates.length);
        return;
      }
      if (e.key === "Tab" || e.key === "Enter") {
        e.preventDefault();
        const picked = mentionCandidates[mentionIdx] || mentionCandidates[0];
        if (picked) insertMentionAtCursor(picked.name);
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        setCursorPos(0);
        return;
      }
    }

    if (e.key === "Escape") {
      if (pickerOpen) {
        e.preventDefault();
        setPickerOpen(false);
        return;
      }
      if (reactPopoverMsgId !== null) {
        e.preventDefault();
        setReactPopoverMsgId(null);
        return;
      }
      if (replyTarget) {
        e.preventDefault();
        setReplyTarget(null);
      }
    }
  };

  const handleToggleReaction = async (
    messageId: number,
    reaction: { key: string; label?: string; url?: string },
  ) => {
    if (!eligibility?.canWrite) return;
    setReactPopoverMsgId(null);
    try {
      const res = await postJson<{ ok?: boolean; reactions?: RefChatReaction[] }>(
        `/api/chat/ref/${messageId}/reactions`,
        {
          reaction: reaction.key,
          ...(reaction.label ? { label: reaction.label } : {}),
          ...(reaction.url ? { url: reaction.url } : {}),
        },
      );
      if (Array.isArray(res.reactions)) {
        setMessages((prev) =>
          prev.map((m) => (m.id === messageId ? { ...m, reactions: res.reactions } : m)),
        );
      }
    } catch (err) {
      const code = errorCode(err);
      if (code === "max_reactions") {
        setSendError(SEND_ERRORS.max_reactions);
      }
    }
  };

  const jumpToMessage = (targetId: number) => {
    const log = logRef.current;
    if (!log) return;
    const el = log.querySelector<HTMLElement>(`[data-rchat-id="${targetId}"]`);
    if (!el) return;
    pinnedScrollRef.current = false;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    setJumpHighlightId(targetId);
    window.clearTimeout(jumpTimerRef.current);
    jumpTimerRef.current = window.setTimeout(() => {
      setJumpHighlightId(null);
    }, 1800);
  };

  const handleDelete = async (id: number) => {
    try {
      await adminApi(`/api/chat/ref/${id}`, { method: "DELETE" });
      setMessages((prev) => prev.filter((m) => m.id !== id));
      if (pinnedMessage?.id === id) setPinnedMessage(null);
      if (replyTarget?.id === id) setReplyTarget(null);
      if (editingId === id) {
        setEditingId(null);
        setEditingDraft("");
      }
    } catch {
      /* ignore */
    }
  };

  const handleTogglePin = async (msg: RefChatMessage) => {
    const nextPinned = msg.pinned ? 0 : 1;
    try {
      const res = await adminApi<{ ok?: boolean; message?: RefChatMessage }>(
        `/api/chat/ref/${msg.id}`,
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

  const startEditingMessage = (msg: RefChatMessage) => {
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

  const handleSaveEdit = async (msg: RefChatMessage) => {
    const clean = editingDraft.trim();
    const hasMedia = Boolean(msg.media_url);
    if ((!clean && !hasMedia) || savingEdit) return;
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
      const res = await adminApi<{ ok?: boolean; message?: RefChatMessage }>(
        `/api/chat/ref/${msg.id}`,
        { method: "PATCH", body: patchBody },
      );
      const updated = res.message;
      if (updated) {
        setMessages((prev) =>
          prev
            .map((m) => (m.id === msg.id ? updated : m))
            .sort((a, b) => (a.created_at - b.created_at) || (a.id - b.id)),
        );
        if (pinnedMessage?.id === msg.id) setPinnedMessage(updated);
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
      ref={panelRef}
      className="rchat-panel"
      hidden={!active}
      aria-hidden={!active || undefined}
      role="tabpanel"
      id="ref-chat-panel"
      onDragEnter={onPanelDragEnter}
      onDragOver={onPanelDragOver}
      onDragLeave={onPanelDragLeave}
      onDrop={onPanelDrop}
    >
      {isDraggingFile && eligibility?.canWrite && (
        <div className="rchat-dropzone" aria-hidden="true">
          <div className="rchat-dropzone__box">
            <ImagePlusIcon />
            <span>Drop image or GIF to attach</span>
          </div>
        </div>
      )}

      <div className="rchat-subbar">
        <span className="rchat-subbar__left">
          <RefChatIcon size={15} />
          <span className="rchat-subbar__chan">Ref Chat</span>
          <span className="rchat-subbar__sep" aria-hidden="true">·</span>
          <span>{settings.locked ? "Read-only" : `Code ${promoCode}`}</span>
        </span>
        <span className="rchat-subbar__actions">
          {canModerateChat && (
            <button
              type="button"
              className="rchat-subbar__btn"
              tabIndex={chatOpen && active ? 0 : -1}
              onClick={() => openAdmin({ tab: "chat" })}
            >
              Studio
            </button>
          )}
        </span>
      </div>

      {pinnedMessage && (
        <button
          type="button"
          className="rchat-pinned"
          title={buildMediaFallbackLabel(pinnedMessage)}
          tabIndex={chatOpen && active ? 0 : -1}
          onClick={() => jumpToMessage(pinnedMessage.id)}
        >
          <span className="rchat-pinned__icon">
            <PinMiniIcon />
          </span>
          {pinnedMessage.media_url && (
            <img
              className="rchat-pinned__thumb"
              src={pinnedMessage.media_url}
              alt=""
              width={24}
              height={24}
            />
          )}
          <div className="rchat-pinned__body">
            <strong>{pinnedMessage.author_name}:</strong>{" "}
            <span>{buildMediaFallbackLabel(pinnedMessage)}</span>
          </div>
        </button>
      )}

      <div
        ref={logRef}
        className="kick-chat__log rchat-log"
        id="ref-chat-log"
        tabIndex={chatOpen && active ? 0 : -1}
        onScroll={onScroll}
      >
        {loading && messages.length === 0 ? (
          <p className="kick-chat__status">Loading Ref Chat…</p>
        ) : messages.length === 0 ? (
          <p className="kick-chat__status">No messages yet. Start the action in Ref Chat.</p>
        ) : (
          <>
          {loadingOlder && <p className="kick-chat__status">Loading older messages…</p>}
          {!hasOlder && historyLoadedRef.current && (
            <p className="kick-chat__status">This is the beginning of Ref Chat.</p>
          )}
          {messages.map((msg, index) => {
            const prevMsg = index > 0 ? messages[index - 1] : null;
            const showDay = !prevMsg || chatDayKey(prevMsg.created_at) !== chatDayKey(msg.created_at);
            const grouped = Boolean(
              prevMsg &&
                !showDay &&
                !msg.reply &&
                editingId !== msg.id &&
                prevMsg.author_name === msg.author_name &&
                msg.created_at - prevMsg.created_at < GROUP_WINDOW_MS,
            );
            const avatar = safeAvatar(msg.author_avatar);
            const color = kickColor(msg.author_color);
            const viewerLower = viewerName.trim().toLowerCase();
            const isMentioned = Boolean(
              viewerLower &&
                ((Array.isArray(msg.mentions) && msg.mentions.includes(viewerLower)) ||
                  msg.reply?.author_name.toLowerCase() === viewerLower),
            );
            const reactions = msg.reactions || [];
            const isReactOpen = reactPopoverMsgId === msg.id;

            return (
              <Fragment key={msg.id}>
              {showDay && (
                <div className="rchat-day" role="separator">
                  <span>{formatChatDay(msg.created_at)}</span>
                </div>
              )}
              <div
                data-rchat-id={msg.id}
                className={`kick-chat__msg rchat-msg${grouped ? " rchat-msg--grouped" : ""}${
                  isMentioned ? " rchat-msg--mentioned" : ""
                }${jumpHighlightId === msg.id ? " is-jump-target" : ""}`}
              >
                {msg.reply && (
                  <div className="rchat-reply-head">
                    <span className="rchat-reply-head__spine" aria-hidden="true" />
                    {msg.reply.deleted ? (
                      <span className="rchat-reply-head__deleted">Original message was deleted</span>
                    ) : (
                      <button
                        type="button"
                        className="rchat-reply-head__btn"
                        tabIndex={chatOpen && active ? 0 : -1}
                        onClick={() => jumpToMessage(msg.reply!.id)}
                      >
                        {safeAvatar(msg.reply.author_avatar) && (
                          <img
                            className="rchat-reply-head__av"
                            src={safeAvatar(msg.reply.author_avatar)}
                            alt=""
                            width={14}
                            height={14}
                          />
                        )}
                        <span
                          className="rchat-reply-head__author"
                          style={
                            kickColor(msg.reply.author_color)
                              ? { color: kickColor(msg.reply.author_color) }
                              : undefined
                          }
                        >
                          @{msg.reply.author_name}
                        </span>
                        <span className="rchat-reply-head__preview">
                          {msg.reply.preview || "Message"}
                        </span>
                      </button>
                    )}
                  </div>
                )}

                <div className="rchat-msg__body">
                  <div className="rchat-msg__gutter">
                    {grouped ? (
                      <time className="rchat-msg__hover-time" title={formatChatFullTime(msg.created_at)}>
                        {formatChatTime(msg.created_at)}
                      </time>
                    ) : avatar ? (
                      <img
                        className="rchat-msg__avatar"
                        src={avatar}
                        alt=""
                        width={32}
                        height={32}
                        loading="lazy"
                        decoding="async"
                      />
                    ) : (
                      <span
                        className="rchat-msg__avatar rchat-msg__avatar--empty"
                        style={color ? { color, background: `color-mix(in srgb, ${color} 22%, transparent)` } : undefined}
                        aria-hidden="true"
                      >
                        {msg.author_name.slice(0, 1).toUpperCase()}
                      </span>
                    )}
                  </div>
                  <div className="rchat-msg__main">
                  {!grouped && (
                  <div className="rchat-msg__head">
                    {msg.author_badge && (
                      <span className="rchat-badge rchat-badge--role">{msg.author_badge}</span>
                    )}
                    <button
                      type="button"
                      className="kick-chat__name rchat-name-btn"
                      style={color ? { color } : undefined}
                      tabIndex={chatOpen && active ? 0 : -1}
                      title={eligibility?.canWrite ? `Mention @${msg.author_name}` : msg.author_name}
                      onClick={() => {
                        if (eligibility?.canWrite) insertMentionAtCursor(msg.author_name);
                      }}
                    >
                      {msg.author_name}
                    </button>
                    {canModerateChat ? (
                      <button
                        type="button"
                        className="rchat-time rchat-time--editable"
                        title={`Edit timestamp (${formatChatFullTime(msg.created_at)})`}
                        onClick={() => startEditingMessage(msg)}
                      >
                        <time>{formatChatTime(msg.created_at)}</time>
                      </button>
                    ) : (
                      <time className="rchat-time" title={formatChatFullTime(msg.created_at)}>
                        {formatChatTime(msg.created_at)}
                      </time>
                    )}
                  </div>
                  )}

                    {editingId === msg.id ? (
                      <form
                        className="rchat-edit-form"
                        onSubmit={(e) => {
                          e.preventDefault();
                          void handleSaveEdit(msg);
                        }}
                      >
                        <input
                          type="text"
                          className="rchat-edit-form__input"
                          maxLength={320}
                          placeholder={msg.media_url ? "Optional caption…" : "Message text…"}
                          value={editingDraft}
                          disabled={savingEdit}
                          autoFocus
                          onChange={(e) => setEditingDraft(e.target.value)}
                        />
                        <div className="rchat-edit-form__row">
                          <input
                            type="datetime-local"
                            className="rchat-edit-form__time"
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
                            className="rchat-edit-form__btn"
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
                          <span className="rchat-edit-form__err" role="alert">
                            {editError}
                          </span>
                        )}
                        <div className="rchat-edit-form__actions">
                          <button
                            type="submit"
                            className="rchat-edit-form__btn rchat-edit-form__btn--save"
                            disabled={savingEdit || (!editingDraft.trim() && !msg.media_url)}
                          >
                            {savingEdit ? "Saving…" : "Save"}
                          </button>
                          <button
                            type="button"
                            className="rchat-edit-form__btn"
                            disabled={savingEdit}
                            onClick={cancelEditingMessage}
                          >
                            Cancel
                          </button>
                        </div>
                      </form>
                    ) : (
                      msg.content && (
                        <div className="rchat-msg__text">
                          {renderRefChatContent(msg.content, {
                            viewerName,
                            knownNames: knownMentionNames,
                            onMentionClick: eligibility?.canWrite ? insertMentionAtCursor : undefined,
                          })}
                        </div>
                      )
                    )}

                  {(eligibility?.canWrite || canModerateChat) && (
                  <div className="rchat-msg__actions">
                    {eligibility?.canWrite && (
                      <>
                        <button
                          type="button"
                          className={`rchat-act${isReactOpen ? " is-active" : ""}`}
                          aria-label={`React to message from ${msg.author_name}`}
                          title="Add reaction"
                          tabIndex={chatOpen && active ? 0 : -1}
                          onClick={() =>
                            setReactPopoverMsgId((prev) => (prev === msg.id ? null : msg.id))
                          }
                        >
                          <ReactPlusIcon />
                        </button>
                        <button
                          type="button"
                          className="rchat-act"
                          aria-label={`Reply to ${msg.author_name}`}
                          title="Reply"
                          tabIndex={chatOpen && active ? 0 : -1}
                          onClick={() => {
                            setReplyTarget(msg);
                            setMentionReply(true);
                            setPickerOpen(false);
                            setReactPopoverMsgId(null);
                            focusComposer();
                          }}
                        >
                          <ReplyIcon />
                        </button>
                      </>
                    )}

                    {canModerateChat && (
                      <>
                        <button
                          type="button"
                          className="rchat-act"
                          aria-label={`Edit message from ${msg.author_name}`}
                          title="Edit message & time"
                          onClick={() => startEditingMessage(msg)}
                        >
                          <EditMiniIcon />
                        </button>
                        <button
                          type="button"
                          className={`rchat-act${msg.pinned ? " is-pinned" : ""}`}
                          aria-label={`${msg.pinned ? "Unpin" : "Pin"} message from ${msg.author_name}`}
                          title={msg.pinned ? "Unpin message" : "Pin message"}
                          onClick={() => void handleTogglePin(msg)}
                        >
                          <PinMiniIcon />
                        </button>
                        <button
                          type="button"
                          className="rchat-del"
                          aria-label={`Delete message from ${msg.author_name}`}
                          title="Delete message"
                          onClick={() => void handleDelete(msg.id)}
                        >
                          <TrashMiniIcon />
                        </button>
                      </>
                    )}
                  </div>
                  )}

                {msg.media_url && msg.media_kind === "sticker" && (
                  <div className="rchat-sticker-wrap">
                    <img
                      className="rchat-sticker"
                      src={msg.media_url}
                      alt={msg.media_alt || "Sticker"}
                      title={msg.media_alt || "Sticker"}
                      width={112}
                      height={112}
                      loading="lazy"
                      decoding="async"
                    />
                  </div>
                )}

                {msg.media_url && (msg.media_kind === "image" || msg.media_kind === "gif") && (
                  <button
                    type="button"
                    className="rchat-media"
                    tabIndex={chatOpen && active ? 0 : -1}
                    aria-label={`Open ${msg.media_kind === "gif" ? "GIF" : "image"}`}
                    onClick={() =>
                      setLightboxMedia({
                        src: msg.media_url!,
                        alt: msg.media_alt || msg.content || "Chat media",
                      })
                    }
                  >
                    <img
                      src={msg.media_url}
                      alt={msg.media_alt || "Chat attachment"}
                      loading="lazy"
                      decoding="async"
                    />
                    {msg.media_kind === "gif" && (
                      <span className="rchat-media__badge">GIF</span>
                    )}
                  </button>
                )}

                {reactions.length > 0 && (
                  <div className="rchat-reactions">
                    {reactions.map((r) => (
                      <button
                        key={r.key}
                        type="button"
                        className={`rchat-react-pill${r.reacted ? " is-reacted" : ""}`}
                        disabled={!eligibility?.canWrite}
                        title={formatReactionTooltip(r)}
                        tabIndex={chatOpen && active ? 0 : -1}
                        onClick={() =>
                          void handleToggleReaction(msg.id, {
                            key: r.key,
                            label: r.label,
                            url: r.url,
                          })
                        }
                      >
                        <img src={r.url} alt="" width={16} height={16} loading="lazy" decoding="async" />
                        <span>{r.count}</span>
                      </button>
                    ))}
                    {eligibility?.canWrite && (
                      <button
                        type="button"
                        className="rchat-react-pill rchat-react-pill--add"
                        title="Add reaction"
                        aria-label="Add reaction"
                        tabIndex={chatOpen && active ? 0 : -1}
                        onClick={() =>
                          setReactPopoverMsgId((prev) => (prev === msg.id ? null : msg.id))
                        }
                      >
                        <ReactPlusIcon size={12} />
                      </button>
                    )}
                  </div>
                )}

                  </div>
                </div>

                {isReactOpen && (
                  <ReactionPickerPopover
                    onPickReaction={(reaction) => void handleToggleReaction(msg.id, reaction)}
                    onClose={() => setReactPopoverMsgId(null)}
                  />
                )}
              </div>
              </Fragment>
            );
          })}
          </>
        )}
      </div>

      <div className="rchat-foot">
        {eligibility?.canWrite ? (
          <div className="rchat-composer-wrap">
            {mentionCandidates.length > 0 && (
              <MentionAutocompletePopover
                candidates={mentionCandidates}
                activeIndex={mentionIdx}
                onHover={setMentionIdx}
                onSelect={(u) => insertMentionAtCursor(u.name)}
              />
            )}

            {pickerOpen && (
              <ExpressionPickerPopover
                initialTab={pickerTab}
                onTabChange={setPickerTab}
                onPickGif={(gif: RefChatGifItem) => {
                  void sendMessagePayload({
                    content: draft.trim(),
                    media_url: gif.url,
                    media_kind: "gif",
                    media_alt: gif.title,
                    clearComposer: true,
                  });
                }}
                onSendGifUrl={(url: string) => {
                  void sendMessagePayload({
                    content: draft.trim(),
                    media_url: url,
                    media_kind: "gif",
                    media_alt: "GIF",
                    clearComposer: true,
                  });
                }}
                onPickSticker={(sticker) => {
                  void sendMessagePayload({
                    content: "",
                    media_url: sticker.url,
                    media_kind: "sticker",
                    media_alt: sticker.title,
                    clearComposer: false,
                  });
                }}
                onPickEmoji={insertEmojiAtCursor}
                onClose={() => setPickerOpen(false)}
              />
            )}

            <form className="rchat-form" onSubmit={(e) => void handleSend(e)}>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                hidden
                onChange={onFileInputChange}
              />

              {sendError && (
                <p className="rchat-form__err" role="alert">
                  {sendError}
                </p>
              )}

              <div className="rchat-composer-box">
                {replyTarget && (
                  <div className="rchat-composer-banner">
                    <div className="rchat-composer-banner__copy">
                      <ReplyIcon size={12} />
                      <span>
                        Replying to <strong>@{replyTarget.author_name}</strong>
                      </span>
                    </div>
                    <div className="rchat-composer-banner__acts">
                      <button
                        type="button"
                        className={`rchat-mention-toggle${mentionReply ? " is-on" : ""}`}
                        tabIndex={chatOpen && active ? 0 : -1}
                        onClick={() => setMentionReply((v) => !v)}
                      >
                        @ {mentionReply ? "ON" : "OFF"}
                      </button>
                      <button
                        type="button"
                        className="rchat-composer-banner__close"
                        aria-label="Cancel reply"
                        tabIndex={chatOpen && active ? 0 : -1}
                        onClick={() => setReplyTarget(null)}
                      >
                        <CloseIcon size={12} />
                      </button>
                    </div>
                  </div>
                )}

                {pendingAttachment && (
                  <div className="rchat-attach-strip">
                    <img
                      className="rchat-attach-strip__thumb"
                      src={pendingAttachment.url}
                      alt={pendingAttachment.alt}
                    />
                    <div className="rchat-attach-strip__meta">
                      <span className="rchat-attach-strip__badge">
                        {pendingAttachment.kind === "gif" ? "GIF" : "IMAGE"}
                      </span>
                      <span className="rchat-attach-strip__name">
                        {pendingAttachment.alt || "Attachment ready"}
                      </span>
                    </div>
                    <button
                      type="submit"
                      className="rchat-attach-strip__send"
                      disabled={sending || uploadingMedia}
                      tabIndex={chatOpen && active ? 0 : -1}
                    >
                      Send
                    </button>
                    <button
                      type="button"
                      className="rchat-composer-banner__close"
                      aria-label="Remove attachment"
                      tabIndex={chatOpen && active ? 0 : -1}
                      onClick={() => setPendingAttachment(null)}
                    >
                      <CloseIcon size={12} />
                    </button>
                  </div>
                )}

                <div className="rchat-composer-bar">
                  <button
                    type="button"
                    className="rchat-bar-btn"
                    disabled={sending || uploadingMedia}
                    aria-label="Upload image"
                    title={uploadingMedia ? "Uploading…" : "Upload image"}
                    tabIndex={chatOpen && active ? 0 : -1}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <PlusCircleIcon />
                  </button>
                  <input
                    ref={inputRef}
                    type="text"
                    enterKeyHint="send"
                    className="rchat-bar-input"
                    placeholder={
                      uploadingMedia
                        ? "Uploading image…"
                        : pendingAttachment
                          ? "Add a caption or press Enter to send…"
                          : "Message Ref Chat…"
                    }
                    maxLength={320}
                    value={draft}
                    disabled={sending}
                    tabIndex={chatOpen && active ? 0 : -1}
                    onChange={(e) => {
                      setDraft(e.target.value);
                      setCursorPos(e.target.selectionStart ?? e.target.value.length);
                      if (sendError) setSendError("");
                    }}
                    onClick={(e) => {
                      setCursorPos(e.currentTarget.selectionStart ?? draft.length);
                    }}
                    onKeyUp={(e) => {
                      setCursorPos(e.currentTarget.selectionStart ?? draft.length);
                    }}
                    onKeyDown={handleComposerKeyDown}
                    onPaste={onInputPaste}
                  />
                  <button
                    type="button"
                    className={`rchat-bar-btn${pickerOpen ? " is-active" : ""}`}
                    aria-label="Emoji, GIFs, and stickers"
                    aria-expanded={pickerOpen}
                    title="Emoji, GIFs & Stickers"
                    tabIndex={chatOpen && active ? 0 : -1}
                    onClick={() => setPickerOpen((v) => !v)}
                  >
                    <SmileIcon />
                  </button>
                </div>
              </div>
            </form>
          </div>
        ) : (
          <div className="rchat-locked">
            <span className="rchat-locked__icon">
              <LockIcon />
            </span>
            <div className="rchat-locked__copy">
              {eligibility?.reason === "not_signed_in" ? (
                <>
                  <span>
                    Sign in &amp; play with code <strong>{promoCode}</strong> to chat.
                  </span>
                  <button
                    type="button"
                    className="rchat-locked__btn"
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
                    className="rchat-locked__btn"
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
                    className="rchat-locked__btn"
                    to="/bonuses/"
                    tabIndex={chatOpen && active ? 0 : -1}
                  >
                    Bonuses
                  </Link>
                </>
              ) : eligibility?.reason === "muted" ? (
                <span>Your account is muted in Ref Chat.</span>
              ) : (
                <span>Ref Chat is currently in read-only mode.</span>
              )}
            </div>
          </div>
        )}
      </div>

      {lightboxMedia && (
        <ChatMediaLightbox
          src={lightboxMedia.src}
          alt={lightboxMedia.alt}
          onClose={() => setLightboxMedia(null)}
        />
      )}
    </div>
  );
}

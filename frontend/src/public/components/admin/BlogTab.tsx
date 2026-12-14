import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { adminApi, errorCode } from "../../lib/api";
import {
  BlogRichText,
  DEFAULT_BLOG_REFERRALS,
  describeBlogTarget,
  extractInlineLinks,
  isSafeBlogTarget,
  normalizeBlogTargetInput,
  removeInlineLinkAt,
  replaceInlineLinkAt,
} from "../../lib/blogFormat";
import { useUi } from "../../state/ui";
import {
  IconArrowDown,
  IconArrowUp,
  IconBold,
  IconCheck,
  IconCopy,
  IconEdit,
  IconExternal,
  IconEye,
  IconEyeOff,
  IconHeading,
  IconHighlight,
  IconInfo,
  IconItalic,
  IconLink,
  IconList,
  IconPlus,
  IconQuote,
  IconRefresh,
  IconSliders,
  IconTrash,
  IconUnlink,
  IconUpload,
} from "./AdminIcons";
import {
  fmtShortDate,
  type AdminBlogItem,
  type AdminBoard,
  type AdminRaffle,
  type BlogCardTheme,
  type BlogPageSettings,
  type BlogReferralLinks,
  type ToastKind,
} from "./adminTypes";

interface BlogTabProps {
  notify: (text: string, kind?: ToastKind) => void;
  onChanged: () => void;
  onOpenPublicPath: (path: string) => void;
}

const ART_PRESETS: readonly {
  label: string;
  poster: string;
  video: string;
  theme: BlogCardTheme;
}[] = [
  { label: "EmpireDrop Race", poster: "/img/deco/blog/empiredrop-race.webp", video: "", theme: "indigo" },
  { label: "EmpireDrop Boxes", poster: "/img/deco/blog/empiredrop-boxes.webp", video: "", theme: "dark" },
  { label: "Raffle Drum", poster: "/img/deco/blog/raffle-draw.webp", video: "", theme: "indigo" },
  { label: "Raffle Tickets", poster: "/img/deco/blog/raffle-tickets.webp", video: "", theme: "sky" },
  { label: "Code KDEENOFF", poster: "/img/deco/blog/code-kdeenoff.webp", video: "", theme: "dark" },
  { label: "Promo Key", poster: "/img/deco/blog/code-neutral.webp", video: "", theme: "indigo" },
  { label: "Live Race", poster: "/img/deco/dash-live.webp", video: "/img/deco/dash-live.mp4", theme: "sky" },
  { label: "Raffle Burst", poster: "/img/deco/raffle-burst.webp", video: "/img/deco/raffle-burst.mp4", theme: "indigo" },
  { label: "Bonus Burst", poster: "/img/deco/bonus-burst.webp", video: "/img/deco/bonus-burst.mp4", theme: "coral" },
  { label: "Prize Scene", poster: "/img/deco/raffle-prize-scene.webp", video: "/img/deco/raffle-prize-scene.mp4", theme: "indigo" },
  { label: "Raffle A", poster: "/img/deco/cards/raffle-a.webp", video: "/img/deco/cards/raffle-a.mp4", theme: "indigo" },
  { label: "Raffle B", poster: "/img/deco/cards/raffle-b.webp", video: "/img/deco/cards/raffle-b.mp4", theme: "dark" },
  { label: "Raffle C", poster: "/img/deco/cards/raffle-c.webp", video: "/img/deco/cards/raffle-c.mp4", theme: "sky" },
  { label: "Raffle D", poster: "/img/deco/cards/raffle-d.webp", video: "/img/deco/cards/raffle-d.mp4", theme: "amber" },
  { label: "Boards A", poster: "/img/deco/cards/boards-a.webp", video: "/img/deco/cards/boards-a.mp4", theme: "sky" },
  { label: "Boards B", poster: "/img/deco/cards/boards-b.webp", video: "/img/deco/cards/boards-b.mp4", theme: "indigo" },
  { label: "Boards C", poster: "/img/deco/cards/boards-c.webp", video: "/img/deco/cards/boards-c.mp4", theme: "moss" },
  { label: "Boards D", poster: "/img/deco/cards/boards-d.webp", video: "/img/deco/cards/boards-d.mp4", theme: "dark" },
  { label: "Bonus A", poster: "/img/deco/cards/bonus-a.webp", video: "/img/deco/cards/bonus-a.mp4", theme: "coral" },
  { label: "Bonus B", poster: "/img/deco/cards/bonus-b.webp", video: "/img/deco/cards/bonus-b.mp4", theme: "amber" },
  { label: "Bonus C", poster: "/img/deco/cards/bonus-c.webp", video: "/img/deco/cards/bonus-c.mp4", theme: "amber" },
  { label: "Bonus D", poster: "/img/deco/cards/bonus-d.webp", video: "/img/deco/cards/bonus-d.mp4", theme: "moss" },
];

const THEMES: readonly { id: BlogCardTheme; label: string }[] = [
  { id: "indigo", label: "Indigo" },
  { id: "sky", label: "Sky" },
  { id: "coral", label: "Coral" },
  { id: "moss", label: "Moss" },
  { id: "amber", label: "Amber" },
  { id: "dark", label: "Dark" },
];

const SITE_PAGE_DESTINATIONS: readonly { label: string; url: string }[] = [
  { label: "Leaderboards", url: "/leaderboards/" },
  { label: "Raffles", url: "/raffles/" },
  { label: "Bonuses", url: "/bonuses/" },
  { label: "Account", url: "/account/" },
  { label: "Home", url: "/" },
];

const DEFAULT_PAGE_SETTINGS: BlogPageSettings = {
  title: "Channel",
  accent: "blog",
  subtitle: "",
  columns: 3,
};

async function encodeImageFileToDataUrl(file: File): Promise<string> {
  if (file.type === "image/gif" && file.size <= 350 * 1024) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ""));
      reader.onerror = () => reject(new Error("read_failed"));
      reader.readAsDataURL(file);
    });
  }
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("invalid_image"));
      el.src = objectUrl;
    });
    const maxDim = 800;
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const width = Math.max(1, Math.round((img.naturalWidth || maxDim) * scale));
    const height = Math.max(1, Math.round((img.naturalHeight || maxDim) * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("canvas_unavailable");
    ctx.drawImage(img, 0, 0, width, height);
    let dataUrl = canvas.toDataURL("image/webp", 0.86);
    if (!dataUrl.startsWith("data:image/webp")) {
      dataUrl = canvas.toDataURL("image/jpeg", 0.86);
    }
    return dataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function BlogTab({ notify, onChanged, onOpenPublicPath }: BlogTabProps) {
  const { adminBlogFocus, clearAdminBlogFocus } = useUi();

  const [items, setItems] = useState<AdminBlogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  // Page header & grid settings
  const [headerOpen, setHeaderOpen] = useState(false);
  const [pageTitle, setPageTitle] = useState(DEFAULT_PAGE_SETTINGS.title);
  const [pageAccent, setPageAccent] = useState(DEFAULT_PAGE_SETTINGS.accent);
  const [pageSubtitle, setPageSubtitle] = useState(DEFAULT_PAGE_SETTINGS.subtitle);
  const [pageColumns, setPageColumns] = useState<1 | 2 | 3>(DEFAULT_PAGE_SETTINGS.columns);
  const [savingSettings, setSavingSettings] = useState(false);

  // Dynamic link picker sources
  const [boards, setBoards] = useState<AdminBoard[]>([]);
  const [raffles, setRaffles] = useState<AdminRaffle[]>([]);
  const [referrals, setReferrals] = useState<BlogReferralLinks>(DEFAULT_BLOG_REFERRALS);
  const promoCode = referrals.promoCode || "KDEENOFF";

  // Card editor state
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [cardTheme, setCardTheme] = useState<BlogCardTheme>("indigo");
  const [mediaPoster, setMediaPoster] = useState("/img/deco/raffle-burst.webp");
  const [mediaVideo, setMediaVideo] = useState("/img/deco/raffle-burst.mp4");
  const [footnote, setFootnote] = useState("");
  const [ctaLabel, setCtaLabel] = useState("");
  const [ctaUrl, setCtaUrl] = useState("");
  const [sortOrder, setSortOrder] = useState("0");
  const [pinned, setPinned] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadingMedia, setUploadingMedia] = useState(false);

  // Inline word link / button builder
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [linkBuilderOpen, setLinkBuilderOpen] = useState(false);
  const [linkLabel, setLinkLabel] = useState("");
  const [linkTarget, setLinkTarget] = useState("/leaderboards/");
  const [linkAsCta, setLinkAsCta] = useState(false);
  const [linkRange, setLinkRange] = useState<{ start: number; end: number } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApi<{
        blog?: AdminBlogItem[];
        settings?: Partial<BlogPageSettings>;
        referrals?: Partial<BlogReferralLinks>;
      }>("/api/admin/blog");
      setItems(Array.isArray(res.blog) ? res.blog : []);
      if (res.referrals && typeof res.referrals === "object") {
        setReferrals({ ...DEFAULT_BLOG_REFERRALS, ...res.referrals });
      }
      if (res.settings && typeof res.settings === "object") {
        const cols = Number(res.settings.columns);
        setPageTitle(
          typeof res.settings.title === "string"
            ? res.settings.title
            : DEFAULT_PAGE_SETTINGS.title,
        );
        setPageAccent(
          typeof res.settings.accent === "string"
            ? res.settings.accent
            : DEFAULT_PAGE_SETTINGS.accent,
        );
        setPageSubtitle(
          typeof res.settings.subtitle === "string"
            ? res.settings.subtitle
            : DEFAULT_PAGE_SETTINGS.subtitle,
        );
        setPageColumns(cols === 1 || cols === 2 || cols === 3 ? cols : 3);
      }
    } catch (err) {
      notify(`Failed to load blog: ${errorCode(err)}`, "error");
    } finally {
      setLoading(false);
    }
  }, [notify]);

  const loadLinkDestinations = useCallback(async () => {
    try {
      const [bRes, rRes, sRes] = await Promise.all([
        adminApi<{ boards?: AdminBoard[] }>("/api/admin/leaderboards").catch(() => ({ boards: [] })),
        adminApi<{ raffles?: AdminRaffle[] }>("/api/admin/raffles").catch(() => ({ raffles: [] })),
        adminApi<{ settings?: Record<string, string> }>("/api/admin/site").catch(() => ({
          settings: {} as Record<string, string>,
        })),
      ]);
      setBoards(
        Array.isArray(bRes.boards)
          ? bRes.boards.filter((b) => !b.hidden && !b.archived).slice(0, 6)
          : [],
      );
      setRaffles(
        Array.isArray(rRes.raffles)
          ? rRes.raffles.filter((r) => !r.hidden).slice(0, 6)
          : [],
      );
      const code = String(sRes.settings?.promo_code || "").trim();
      const partnerName = String(sRes.settings?.partner_name || "").trim();
      const partnerUrl = String(sRes.settings?.partner_signup_url || "").trim();
      const empiredropUrl = String(sRes.settings?.empiredrop_signup_url || "").trim();
      const kickUrl = String(sRes.settings?.kick_url || "").trim();
      const telegramUrl = String(sRes.settings?.telegram_url || "").trim();
      setReferrals((prev) => ({
        promoCode: code || prev.promoCode,
        partnerName: partnerName || prev.partnerName,
        partnerUrl: /^https?:\/\//i.test(partnerUrl) ? partnerUrl : prev.partnerUrl,
        empiredropUrl: /^https?:\/\//i.test(empiredropUrl) ? empiredropUrl : prev.empiredropUrl,
        kickUrl: /^https?:\/\//i.test(kickUrl) ? kickUrl : prev.kickUrl,
        telegramUrl: /^https?:\/\//i.test(telegramUrl) ? telegramUrl : prev.telegramUrl,
      }));
    } catch {
      /* optional destination suggestions */
    }
  }, []);

  useEffect(() => {
    void load();
    void loadLinkDestinations();
  }, [load, loadLinkDestinations]);

  const startCreate = useCallback(() => {
    setEditingId(null);
    setTitle("");
    setCardTheme("indigo");
    setMediaPoster("/img/deco/raffle-burst.webp");
    setMediaVideo("/img/deco/raffle-burst.mp4");
    setFootnote("");
    setCtaLabel("");
    setCtaUrl("");
    setSortOrder(String(items.length));
    setPinned(false);
    setHidden(false);
    setLinkBuilderOpen(false);
    setEditorOpen(true);
  }, [items.length]);

  const startEdit = useCallback((item: AdminBlogItem) => {
    setEditingId(item.id);
    setTitle(item.title);
    setCardTheme(item.card_theme || "indigo");
    setMediaPoster(item.media_poster || "/img/deco/raffle-burst.webp");
    setMediaVideo(item.media_video || "");
    setFootnote(item.footnote || "");
    setCtaLabel(item.cta_label || "");
    setCtaUrl(item.cta_url || "");
    setSortOrder(String(item.sort_order ?? 0));
    setPinned(Boolean(item.pinned));
    setHidden(Boolean(item.hidden));
    setLinkBuilderOpen(false);
    setEditorOpen(true);
  }, []);

  // React to deep-link focus requests from the public /blog/ page quick admin buttons
  useEffect(() => {
    if (!adminBlogFocus) return;
    if (adminBlogFocus.mode === "create") {
      startCreate();
      clearAdminBlogFocus();
      return;
    }
    if (adminBlogFocus.mode === "header") {
      setHeaderOpen(true);
      clearAdminBlogFocus();
      return;
    }
    if (adminBlogFocus.mode === "edit" && !loading) {
      const target = items.find((c) => c.id === adminBlogFocus.id);
      if (target) startEdit(target);
      clearAdminBlogFocus();
    }
  }, [adminBlogFocus, clearAdminBlogFocus, items, loading, startCreate, startEdit]);

  const inlineLinks = useMemo(() => extractInlineLinks(footnote), [footnote]);

  const actionDestinations = useMemo(
    () => [
      { label: "Open Gamble Chat", url: "action:chat" },
      { label: "Open Sign In", url: "action:login" },
      { label: "Open Register", url: "action:register" },
      { label: "Open Menu", url: "action:menu" },
      { label: `Copy ${promoCode}`, url: `action:copy:${promoCode}` },
    ],
    [promoCode],
  );

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      await adminApi("/api/admin/blog/settings", {
        method: "PUT",
        body: {
          title: pageTitle.trim(),
          accent: pageAccent.trim(),
          subtitle: pageSubtitle.trim(),
          columns: pageColumns,
        },
      });
      notify("Blog page header & layout saved", "success");
      onChanged();
    } catch (err) {
      notify(`Failed to save page settings: ${errorCode(err)}`, "error");
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    const normalizedCtaUrl = normalizeBlogTargetInput(ctaUrl);
    if (normalizedCtaUrl && !isSafeBlogTarget(normalizedCtaUrl)) {
      notify("Card link must start with /, https://, http://, action:, or ref:", "error");
      return;
    }
    setSaving(true);
    try {
      const payload = {
        title: title.trim(),
        badge: "",
        card_theme: cardTheme,
        media_poster: mediaPoster.trim(),
        media_video: mediaVideo.trim(),
        footnote: footnote.trim(),
        cta_label: ctaLabel.trim(),
        cta_url: normalizedCtaUrl,
        sort_order: Number(sortOrder) || 0,
        pinned,
        hidden,
      };
      if (editingId != null) {
        await adminApi(`/api/admin/blog/${editingId}`, {
          method: "PUT",
          body: payload,
        });
        notify("Updated blog card", "success");
      } else {
        await adminApi("/api/admin/blog", {
          method: "POST",
          body: payload,
        });
        notify("Published blog card", "success");
      }
      setEditorOpen(false);
      await load();
      onChanged();
    } catch (err) {
      notify(`Save failed: ${errorCode(err)}`, "error");
    } finally {
      setSaving(false);
    }
  };

  const handleDuplicate = async (item: AdminBlogItem) => {
    setBusyId(item.id);
    try {
      await adminApi("/api/admin/blog", {
        method: "POST",
        body: {
          title: item.title ? `${item.title} (Copy)` : "",
          badge: "",
          card_theme: item.card_theme,
          media_poster: item.media_poster,
          media_video: item.media_video,
          footnote: item.footnote,
          cta_label: item.cta_label,
          cta_url: item.cta_url,
          sort_order: items.length,
          pinned: false,
          hidden: true,
        },
      });
      notify("Duplicated card as hidden draft", "success");
      await load();
      onChanged();
    } catch (err) {
      notify(`Duplicate failed: ${errorCode(err)}`, "error");
    } finally {
      setBusyId(null);
    }
  };

  const handleMove = async (index: number, delta: -1 | 1) => {
    const targetIdx = index + delta;
    if (targetIdx < 0 || targetIdx >= items.length) return;
    const next = [...items];
    const [moved] = next.splice(index, 1);
    next.splice(targetIdx, 0, moved);
    setBusyId(moved.id);
    setItems(next);
    try {
      await adminApi("/api/admin/blog/reorder", {
        method: "POST",
        body: { ids: next.map((c) => c.id) },
      });
      await load();
      onChanged();
    } catch (err) {
      notify(`Reorder failed: ${errorCode(err)}`, "error");
      await load();
    } finally {
      setBusyId(null);
    }
  };

  const toggleFlag = async (item: AdminBlogItem, field: "pinned" | "hidden") => {
    setBusyId(item.id);
    try {
      await adminApi(`/api/admin/blog/${item.id}`, {
        method: "PATCH",
        body: { [field]: item[field] ? 0 : 1 },
      });
      await load();
      onChanged();
    } catch (err) {
      notify(`Update failed: ${errorCode(err)}`, "error");
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (id: number) => {
    setBusyId(id);
    try {
      await adminApi(`/api/admin/blog/${id}`, { method: "DELETE" });
      setConfirmDeleteId(null);
      if (editingId === id) setEditorOpen(false);
      await load();
      onChanged();
      notify("Deleted blog card", "success");
    } catch (err) {
      notify(`Delete failed: ${errorCode(err)}`, "error");
    } finally {
      setBusyId(null);
    }
  };

  const handleMediaUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploadingMedia(true);
    try {
      const dataUrl = await encodeImageFileToDataUrl(file);
      const res = await adminApi<{ url: string }>("/api/admin/blog/media", {
        method: "POST",
        body: { dataUrl },
      });
      if (res.url) {
        setMediaPoster(res.url);
        setMediaVideo("");
        notify("Uploaded custom card image", "success");
      }
    } catch (err) {
      notify(`Upload failed: ${errorCode(err) || "invalid image"}`, "error");
    } finally {
      setUploadingMedia(false);
    }
  };

  const openLinkBuilderFromSelection = () => {
    const ta = textareaRef.current;
    const start = ta ? ta.selectionStart : footnote.length;
    const end = ta ? ta.selectionEnd : footnote.length;
    const rawSelected = footnote.slice(start, end).replace(/[\[\]\r\n]/g, "").trim();
    const isCta = rawSelected.startsWith("!");
    const selected = isCta ? rawSelected.slice(1).trim() : rawSelected;
    setLinkRange({ start, end });
    setLinkLabel(selected || "highlighted word");
    setLinkAsCta(isCta);
    setLinkBuilderOpen((prev) => !prev || Boolean(selected));
  };

  const insertTokenAtRange = useCallback(
    (token: string, rangeOverride?: { start: number; end: number } | null) => {
      const ta = textareaRef.current;
      const start = rangeOverride ? rangeOverride.start : ta ? ta.selectionStart : footnote.length;
      const end = rangeOverride ? rangeOverride.end : ta ? ta.selectionEnd : footnote.length;
      const safeStart = Math.max(0, Math.min(start, footnote.length));
      const safeEnd = Math.max(safeStart, Math.min(end, footnote.length));
      const prefixSpace =
        safeStart > 0 && !/[\s(\n]/.test(footnote[safeStart - 1]) && safeStart === safeEnd ? " " : "";
      const next = `${footnote.slice(0, safeStart)}${prefixSpace}${token}${footnote.slice(safeEnd)}`;
      setFootnote(next);
      requestAnimationFrame(() => {
        if (ta) {
          const pos = safeStart + prefixSpace.length + token.length;
          ta.focus();
          ta.setSelectionRange(pos, pos);
        }
      });
    },
    [footnote],
  );

  const insertHighlightedLink = () => {
    const cleanLabel = linkLabel
      .replace(/[\[\]\r\n]/g, "")
      .trim()
      .replace(/^!/, "")
      .replace(/^btn:/i, "")
      .trim();
    const cleanTarget = normalizeBlogTargetInput(linkTarget);
    if (!cleanLabel) {
      notify("Enter the word or phrase to highlight", "error");
      return;
    }
    if (!isSafeBlogTarget(cleanTarget)) {
      notify("Destination must start with /, https://, http://, action:, or ref:", "error");
      return;
    }
    const token = `[${linkAsCta ? "!" : ""}${cleanLabel}](${cleanTarget})`;
    insertTokenAtRange(token, linkRange);
    setLinkBuilderOpen(false);
    setLinkRange(null);
  };

  const wrapSelectionInline = (marker: string, fallbackText: string) => {
    const ta = textareaRef.current;
    const start = ta ? ta.selectionStart : footnote.length;
    const end = ta ? ta.selectionEnd : footnote.length;
    const selected = footnote.slice(start, end).replace(/[\r\n]/g, " ").trim() || fallbackText;
    const token = `${marker}${selected}${marker}`;
    const next = `${footnote.slice(0, start)}${token}${footnote.slice(end)}`;
    setFootnote(next);
    requestAnimationFrame(() => {
      if (ta) {
        ta.focus();
        ta.setSelectionRange(start + marker.length, start + marker.length + selected.length);
      }
    });
  };

  const applyLinePrefix = (prefix: string, fallbackText: string) => {
    const ta = textareaRef.current;
    const start = ta ? ta.selectionStart : footnote.length;
    const end = ta ? ta.selectionEnd : footnote.length;
    if (start === end) {
      const needLeadingNewline = start > 0 && footnote[start - 1] !== "\n";
      const snippet = `${needLeadingNewline ? "\n" : ""}${prefix}${fallbackText}`;
      const next = `${footnote.slice(0, start)}${snippet}${footnote.slice(end)}`;
      setFootnote(next);
      requestAnimationFrame(() => {
        if (ta) {
          const textStart = start + (needLeadingNewline ? 1 : 0) + prefix.length;
          ta.focus();
          ta.setSelectionRange(textStart, textStart + fallbackText.length);
        }
      });
      return;
    }
    const lineStart = footnote.lastIndexOf("\n", Math.max(0, start - 1)) + 1;
    const rawLineEnd = footnote.indexOf("\n", end);
    const lineEnd = rawLineEnd === -1 ? footnote.length : rawLineEnd;
    const block = footnote.slice(lineStart, lineEnd);
    const formatted = block
      .split("\n")
      .map((line) => (line.trim() ? `${prefix}${line.replace(/^(?:#{1,3}\s+|[-*•]\s+|>\s+)/, "")}` : line))
      .join("\n");
    const next = `${footnote.slice(0, lineStart)}${formatted}${footnote.slice(lineEnd)}`;
    setFootnote(next);
    requestAnimationFrame(() => {
      if (ta) {
        ta.focus();
        ta.setSelectionRange(lineStart, lineStart + formatted.length);
      }
    });
  };

  const insertDividerBlock = () => {
    const ta = textareaRef.current;
    const pos = ta ? ta.selectionStart : footnote.length;
    const before = footnote.slice(0, pos);
    const after = footnote.slice(ta ? ta.selectionEnd : pos);
    const lead = before.length === 0 ? "" : before.endsWith("\n\n") ? "" : before.endsWith("\n") ? "\n" : "\n\n";
    const trail = after.startsWith("\n\n") ? "" : after.startsWith("\n") ? "\n" : "\n\n";
    const block = `${lead}---${trail}`;
    setFootnote(`${before}${block}${after}`);
    requestAnimationFrame(() => {
      if (ta) {
        const nextPos = before.length + block.length;
        ta.focus();
        ta.setSelectionRange(nextPos, nextPos);
      }
    });
  };

  const insertQuickEmpireDropLink = () => {
    const ta = textareaRef.current;
    const start = ta ? ta.selectionStart : footnote.length;
    const end = ta ? ta.selectionEnd : footnote.length;
    const selected = footnote.slice(start, end).replace(/[\[\]\r\n]/g, "").trim() || "EmpireDrop";
    insertTokenAtRange(`[${selected}](${referrals.empiredropUrl})`, { start, end });
  };

  const insertQuickPromoToken = () => {
    const ta = textareaRef.current;
    const start = ta ? ta.selectionStart : footnote.length;
    const end = ta ? ta.selectionEnd : footnote.length;
    const selected = footnote.slice(start, end).replace(/[\[\]\r\n]/g, "").trim() || promoCode;
    insertTokenAtRange(`[${selected}](action:copy:${promoCode})`, { start, end });
  };

  const pickReferralPreset = (targetUrl: string, suggestedLabel: string) => {
    setLinkTarget(targetUrl);
    if (!linkLabel.trim() || linkLabel.trim() === "highlighted word") {
      setLinkLabel(suggestedLabel);
    }
  };

  return (
    <div className="kadm-stack">
      <div className="kadm-toolbar">
        <div>
          <h2 className="kadm-section-title">Channel Blog Studio</h2>
          <p className="kadm-muted">
            Customize artwork cards, borderless text with highlighted word links/buttons, and page layout.
          </p>
        </div>
        <div className="kadm-toolbar__actions">
          <button
            type="button"
            className={`kadm-btn kadm-btn--sm ${headerOpen ? "kadm-btn--primary" : "kadm-btn--secondary"}`}
            onClick={() => setHeaderOpen((v) => !v)}
          >
            <IconSliders size={14} />
            <span>Page Header &amp; Layout</span>
          </button>
          <button
            type="button"
            className="kadm-btn kadm-btn--ghost kadm-btn--sm"
            onClick={() => onOpenPublicPath("/blog/")}
          >
            <IconExternal size={14} />
            <span>Open /blog/</span>
          </button>
          <button
            type="button"
            className="kadm-btn kadm-btn--secondary kadm-btn--sm"
            onClick={() => void load()}
          >
            <IconRefresh size={14} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            className="kadm-btn kadm-btn--primary kadm-btn--sm"
            onClick={startCreate}
          >
            <IconPlus size={15} />
            <span>New Card</span>
          </button>
        </div>
      </div>

      {headerOpen && (
        <form className="kadm-card kadm-panel" onSubmit={(e) => void handleSaveSettings(e)}>
          <div className="kadm-panel__head">
            <div>
              <h3 className="kadm-panel__title">Page Header &amp; Grid Layout</h3>
              <p className="kadm-panel__sub">
                Leave Subtitle empty to keep the top of /blog/ completely clean.
              </p>
            </div>
            <button
              type="button"
              className="kadm-btn kadm-btn--ghost kadm-btn--xs"
              onClick={() => setHeaderOpen(false)}
            >
              Close
            </button>
          </div>

          <div className="kadm-form-grid">
            <label className="kadm-field">
              <span className="kadm-field__label">Heading Prefix</span>
              <div style={{ display: "flex", gap: 6 }}>
                <input
                  type="text"
                  className="kadm-input"
                  placeholder="Channel"
                  maxLength={80}
                  value={pageTitle}
                  onChange={(e) => setPageTitle(e.target.value)}
                />
                {pageTitle && (
                  <button
                    type="button"
                    className="kadm-btn kadm-btn--ghost kadm-btn--xs"
                    onClick={() => setPageTitle("")}
                  >
                    Clear
                  </button>
                )}
              </div>
            </label>

            <label className="kadm-field">
              <span className="kadm-field__label">Heading Accent Word</span>
              <div style={{ display: "flex", gap: 6 }}>
                <input
                  type="text"
                  className="kadm-input"
                  placeholder="blog"
                  maxLength={80}
                  value={pageAccent}
                  onChange={(e) => setPageAccent(e.target.value)}
                />
                {pageAccent && (
                  <button
                    type="button"
                    className="kadm-btn kadm-btn--ghost kadm-btn--xs"
                    onClick={() => setPageAccent("")}
                  >
                    Clear
                  </button>
                )}
              </div>
            </label>

            <label className="kadm-field kadm-field--full">
              <span className="kadm-field__label">Optional Subtitle</span>
              <div style={{ display: "flex", gap: 6 }}>
                <input
                  type="text"
                  className="kadm-input"
                  placeholder="Optional subtitle (leave empty to hide)"
                  maxLength={240}
                  value={pageSubtitle}
                  onChange={(e) => setPageSubtitle(e.target.value)}
                />
                {pageSubtitle && (
                  <button
                    type="button"
                    className="kadm-btn kadm-btn--ghost kadm-btn--xs"
                    onClick={() => setPageSubtitle("")}
                  >
                    Clear
                  </button>
                )}
              </div>
            </label>

            <div className="kadm-field">
              <span className="kadm-field__label">Desktop Columns</span>
              <div className="kadm-seg" role="group" aria-label="Grid columns">
                {([3, 2, 1] as const).map((cols) => (
                  <button
                    key={cols}
                    type="button"
                    className={`kadm-seg__btn${pageColumns === cols ? " is-active" : ""}`}
                    onClick={() => setPageColumns(cols)}
                  >
                    {cols} {cols === 1 ? "Column" : "Columns"}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="kadm-form-foot">
            <button
              type="submit"
              className="kadm-btn kadm-btn--primary kadm-btn--sm"
              disabled={savingSettings}
            >
              <IconCheck size={15} />
              <span>{savingSettings ? "Saving…" : "Save Page Settings"}</span>
            </button>
          </div>
        </form>
      )}

      {editorOpen && (
        <form className="kadm-card kadm-panel" onSubmit={(e) => void handleSave(e)}>
          <div className="kadm-panel__head">
            <h3 className="kadm-panel__title">
              {editingId != null ? `Edit Blog Card #${editingId}` : "Create Blog Card"}
            </h3>
            <button
              type="button"
              className="kadm-btn kadm-btn--ghost kadm-btn--xs"
              onClick={() => setEditorOpen(false)}
            >
              Cancel
            </button>
          </div>

          <div className="kadm-blog-editor-grid">
            <div className="kadm-form-grid">
              <label className="kadm-field kadm-field--full">
                <span className="kadm-field__label">Card Headline (Optional — leave empty for pure artwork)</span>
                <div style={{ display: "flex", gap: 6 }}>
                  <input
                    type="text"
                    className="kadm-input"
                    placeholder="Weekly Race & Raffle Schedule (or leave empty)"
                    maxLength={140}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                  />
                  {title && (
                    <button
                      type="button"
                      className="kadm-btn kadm-btn--ghost kadm-btn--xs"
                      onClick={() => setTitle("")}
                    >
                      Clear
                    </button>
                  )}
                </div>
              </label>

              <div className="kadm-field kadm-field--full">
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 8,
                    flexWrap: "wrap",
                  }}
                >
                  <span className="kadm-field__label">Artwork Gallery &amp; Custom Upload</span>
                  <div>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/webp,image/png,image/jpeg,image/gif"
                      hidden
                      onChange={(e) => void handleMediaUpload(e)}
                    />
                    <button
                      type="button"
                      className="kadm-btn kadm-btn--secondary kadm-btn--xs"
                      disabled={uploadingMedia}
                      onClick={() => fileInputRef.current?.click()}
                    >
                      <IconUpload size={13} />
                      <span>{uploadingMedia ? "Uploading…" : "Upload Custom Image"}</span>
                    </button>
                  </div>
                </div>
                <div className="kadm-blog-art-grid">
                  {ART_PRESETS.map((p) => {
                    const active = mediaPoster === p.poster;
                    return (
                      <button
                        key={p.label}
                        type="button"
                        className={`kadm-blog-art-tile${active ? " is-active" : ""}`}
                        onClick={() => {
                          setMediaPoster(p.poster);
                          setMediaVideo(p.video);
                          setCardTheme(p.theme);
                        }}
                      >
                        <img src={p.poster} alt="" loading="lazy" />
                        <span>{p.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="kadm-field">
                <span className="kadm-field__label">Poster Image Path / URL</span>
                <input
                  type="text"
                  className="kadm-input"
                  value={mediaPoster}
                  onChange={(e) => setMediaPoster(e.target.value)}
                />
              </label>

              <label className="kadm-field">
                <span className="kadm-field__label">Hover Video Path (Optional)</span>
                <div style={{ display: "flex", gap: 6 }}>
                  <input
                    type="text"
                    className="kadm-input"
                    value={mediaVideo}
                    onChange={(e) => setMediaVideo(e.target.value)}
                  />
                  {mediaVideo && (
                    <button
                      type="button"
                      className="kadm-btn kadm-btn--ghost kadm-btn--xs"
                      onClick={() => setMediaVideo("")}
                    >
                      Clear
                    </button>
                  )}
                </div>
              </label>

              <label className="kadm-field">
                <span className="kadm-field__label">Card Theme</span>
                <select
                  className="kadm-select"
                  value={cardTheme}
                  onChange={(e) => setCardTheme(e.target.value as BlogCardTheme)}
                >
                  {THEMES.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="kadm-field">
                <span className="kadm-field__label">Card Image Click Destination (Optional)</span>
                <input
                  type="text"
                  className="kadm-input"
                  placeholder="None, /leaderboards/, action:chat, https://..."
                  maxLength={300}
                  value={ctaUrl}
                  onChange={(e) => setCtaUrl(e.target.value)}
                />
                <div className="kadm-preset-row" style={{ marginTop: 4 }}>
                  <button
                    type="button"
                    className={`kadm-btn kadm-btn--xs ${!ctaUrl ? "kadm-btn--primary" : "kadm-btn--ghost"}`}
                    onClick={() => setCtaUrl("")}
                  >
                    None
                  </button>
                  {SITE_PAGE_DESTINATIONS.slice(0, 4).map((d) => (
                    <button
                      key={d.url}
                      type="button"
                      className={`kadm-btn kadm-btn--xs ${ctaUrl === d.url ? "kadm-btn--primary" : "kadm-btn--secondary"}`}
                      onClick={() => setCtaUrl(d.url)}
                    >
                      {d.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    className={`kadm-btn kadm-btn--xs ${ctaUrl === "action:chat" ? "kadm-btn--primary" : "kadm-btn--secondary"}`}
                    onClick={() => setCtaUrl("action:chat")}
                  >
                    Open Gamble Chat
                  </button>
                </div>
              </label>

              {ctaLabel && (
                <div className="kadm-field kadm-field--full">
                  <span className="kadm-field__label">Legacy Inline Fallback Label</span>
                  <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                    <input
                      type="text"
                      className="kadm-input"
                      maxLength={48}
                      value={ctaLabel}
                      onChange={(e) => setCtaLabel(e.target.value)}
                    />
                    <button
                      type="button"
                      className="kadm-btn kadm-btn--ghost kadm-btn--xs"
                      onClick={() => setCtaLabel("")}
                    >
                      Clear
                    </button>
                  </div>
                  <span className="kadm-field__hint">
                    Used only if the text below has no [highlighted word](target) links.
                  </span>
                </div>
              )}

              <div className="kadm-field kadm-field--full">
                <span className="kadm-field__label">
                  Borderless Rich Text Below Card (format text &amp; turn any word into a referral link or button)
                </span>

                <div className="kadm-blog-toolbar">
                  <button
                    type="button"
                    className={`kadm-btn kadm-btn--xs ${linkBuilderOpen ? "kadm-btn--primary" : "kadm-btn--secondary"}`}
                    onClick={openLinkBuilderFromSelection}
                  >
                    <IconLink size={13} />
                    <span>Link / Button</span>
                  </button>
                  <button
                    type="button"
                    className="kadm-btn kadm-btn--secondary kadm-btn--xs"
                    onClick={insertQuickEmpireDropLink}
                    title={`Insert clickable EmpireDrop referral link (${referrals.empiredropUrl})`}
                  >
                    <IconExternal size={13} />
                    <span>EmpireDrop Link</span>
                  </button>
                  <button
                    type="button"
                    className="kadm-btn kadm-btn--secondary kadm-btn--xs"
                    onClick={insertQuickPromoToken}
                  >
                    <IconCopy size={13} />
                    <span>Copy {promoCode}</span>
                  </button>
                  <span className="kadm-blog-toolbar__sep" aria-hidden="true" />
                  <button
                    type="button"
                    className="kadm-btn kadm-btn--ghost kadm-btn--xs"
                    onClick={() => applyLinePrefix("### ", "Section Heading")}
                    title="Heading (### Title)"
                  >
                    <IconHeading size={13} />
                    <span>Heading</span>
                  </button>
                  <button
                    type="button"
                    className="kadm-btn kadm-btn--ghost kadm-btn--xs"
                    onClick={() => wrapSelectionInline("**", "bold text")}
                    title="Bold (**text**)"
                  >
                    <IconBold size={13} />
                    <span>Bold</span>
                  </button>
                  <button
                    type="button"
                    className="kadm-btn kadm-btn--ghost kadm-btn--xs"
                    onClick={() => wrapSelectionInline("*", "italic text")}
                    title="Italic (*text*)"
                  >
                    <IconItalic size={13} />
                    <span>Italic</span>
                  </button>
                  <button
                    type="button"
                    className="kadm-btn kadm-btn--ghost kadm-btn--xs"
                    onClick={() => wrapSelectionInline("==", "highlighted phrase")}
                    title="Accent Highlight (==text==)"
                  >
                    <IconHighlight size={13} />
                    <span>Highlight</span>
                  </button>
                  <button
                    type="button"
                    className="kadm-btn kadm-btn--ghost kadm-btn--xs"
                    onClick={() => applyLinePrefix("- ", "Bullet item")}
                    title="Bullet list (- item)"
                  >
                    <IconList size={13} />
                    <span>List</span>
                  </button>
                  <button
                    type="button"
                    className="kadm-btn kadm-btn--ghost kadm-btn--xs"
                    onClick={() => applyLinePrefix("> ", "Important callout note")}
                    title="Callout quote (> text)"
                  >
                    <IconQuote size={13} />
                    <span>Callout</span>
                  </button>
                  <button
                    type="button"
                    className="kadm-btn kadm-btn--ghost kadm-btn--xs"
                    onClick={insertDividerBlock}
                    title="Insert horizontal divider (---)"
                  >
                    <span>Divider</span>
                  </button>
                </div>

                {linkBuilderOpen && (
                  <div className="kadm-blog-link-builder">
                    <div className="kadm-form-grid">
                      <label className="kadm-field">
                        <span className="kadm-field__label">Button / Word Text</span>
                        <input
                          type="text"
                          className="kadm-input kadm-input--compact"
                          placeholder="EmpireDrop"
                          maxLength={120}
                          value={linkLabel}
                          onChange={(e) => setLinkLabel(e.target.value)}
                        />
                      </label>
                      <label className="kadm-field">
                        <span className="kadm-field__label">Target URL, Referral, or Site Action</span>
                        <input
                          type="text"
                          className="kadm-input kadm-input--compact"
                          placeholder="https://empiredrop.com/c/KDEENOFF or ref:empiredrop or /leaderboards/"
                          maxLength={300}
                          value={linkTarget}
                          onChange={(e) => setLinkTarget(e.target.value)}
                          onBlur={() => setLinkTarget((prev) => normalizeBlogTargetInput(prev))}
                        />
                      </label>
                    </div>

                    <div className="kadm-blog-link-groups">
                      <div className="kadm-blog-link-group">
                        <span className="kadm-blog-link-group__label">Button Style</span>
                        <button
                          type="button"
                          className={`kadm-btn kadm-btn--xs ${!linkAsCta ? "kadm-btn--primary" : "kadm-btn--secondary"}`}
                          onClick={() => setLinkAsCta(false)}
                        >
                          Inline Word ([word](url))
                        </button>
                        <button
                          type="button"
                          className={`kadm-btn kadm-btn--xs ${linkAsCta ? "kadm-btn--primary" : "kadm-btn--secondary"}`}
                          onClick={() => setLinkAsCta(true)}
                        >
                          Filled CTA Button ([!word](url))
                        </button>
                      </div>

                      <div className="kadm-blog-link-group">
                        <span className="kadm-blog-link-group__label">Referrals &amp; Social</span>
                        <button
                          type="button"
                          className={`kadm-btn kadm-btn--xs ${linkTarget === referrals.empiredropUrl ? "kadm-btn--primary" : "kadm-btn--secondary"}`}
                          onClick={() => pickReferralPreset(referrals.empiredropUrl, "EmpireDrop")}
                        >
                          EmpireDrop Referral
                        </button>
                        <button
                          type="button"
                          className={`kadm-btn kadm-btn--xs ${linkTarget === referrals.partnerUrl ? "kadm-btn--primary" : "kadm-btn--secondary"}`}
                          onClick={() => pickReferralPreset(referrals.partnerUrl, referrals.partnerName)}
                        >
                          {referrals.partnerName} Referral
                        </button>
                        <button
                          type="button"
                          className={`kadm-btn kadm-btn--xs ${linkTarget === "ref:empiredrop" ? "kadm-btn--primary" : "kadm-btn--secondary"}`}
                          onClick={() => pickReferralPreset("ref:empiredrop", "EmpireDrop")}
                        >
                          EmpireDrop (Auto-Sync)
                        </button>
                        <button
                          type="button"
                          className={`kadm-btn kadm-btn--xs ${linkTarget === referrals.kickUrl ? "kadm-btn--primary" : "kadm-btn--secondary"}`}
                          onClick={() => pickReferralPreset(referrals.kickUrl, "Kick")}
                        >
                          Kick Stream
                        </button>
                        <button
                          type="button"
                          className={`kadm-btn kadm-btn--xs ${linkTarget === referrals.telegramUrl ? "kadm-btn--primary" : "kadm-btn--secondary"}`}
                          onClick={() => pickReferralPreset(referrals.telegramUrl, "Telegram")}
                        >
                          Telegram
                        </button>
                      </div>

                      <div className="kadm-blog-link-group">
                        <span className="kadm-blog-link-group__label">Pages</span>
                        {SITE_PAGE_DESTINATIONS.map((d) => (
                          <button
                            key={d.url}
                            type="button"
                            className={`kadm-btn kadm-btn--xs ${linkTarget === d.url ? "kadm-btn--primary" : "kadm-btn--secondary"}`}
                            onClick={() => setLinkTarget(d.url)}
                          >
                            {d.label}
                          </button>
                        ))}
                      </div>

                      {boards.length > 0 && (
                        <div className="kadm-blog-link-group">
                          <span className="kadm-blog-link-group__label">Leaderboards</span>
                          {boards.map((b) => {
                            const url = `/leaderboards/${b.slug}/`;
                            return (
                              <button
                                key={b.slug}
                                type="button"
                                className={`kadm-btn kadm-btn--xs ${linkTarget === url ? "kadm-btn--primary" : "kadm-btn--secondary"}`}
                                onClick={() => setLinkTarget(url)}
                              >
                                {b.title || b.slug}
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {raffles.length > 0 && (
                        <div className="kadm-blog-link-group">
                          <span className="kadm-blog-link-group__label">Raffles</span>
                          {raffles.map((r) => {
                            const url = `/raffles/${r.id}/`;
                            return (
                              <button
                                key={r.id}
                                type="button"
                                className={`kadm-btn kadm-btn--xs ${linkTarget === url ? "kadm-btn--primary" : "kadm-btn--secondary"}`}
                                onClick={() => setLinkTarget(url)}
                              >
                                {r.title}
                              </button>
                            );
                          })}
                        </div>
                      )}

                      <div className="kadm-blog-link-group">
                        <span className="kadm-blog-link-group__label">Actions</span>
                        {actionDestinations.map((d) => (
                          <button
                            key={d.url}
                            type="button"
                            className={`kadm-btn kadm-btn--xs ${linkTarget === d.url ? "kadm-btn--primary" : "kadm-btn--secondary"}`}
                            onClick={() => setLinkTarget(d.url)}
                          >
                            {d.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
                      <button
                        type="button"
                        className="kadm-btn kadm-btn--ghost kadm-btn--xs"
                        onClick={() => setLinkBuilderOpen(false)}
                      >
                        Close
                      </button>
                      <button
                        type="button"
                        className="kadm-btn kadm-btn--primary kadm-btn--xs"
                        onClick={insertHighlightedLink}
                      >
                        <IconCheck size={13} />
                        <span>Apply Link / Button</span>
                      </button>
                    </div>
                  </div>
                )}

                <textarea
                  ref={textareaRef}
                  className="kadm-textarea"
                  rows={6}
                  maxLength={4000}
                  placeholder="Write formatted card text. Example: Open cases on [EmpireDrop](https://empiredrop.com/c/KDEENOFF) with code [KDEENOFF](action:copy:KDEENOFF)."
                  value={footnote}
                  onChange={(e) => setFootnote(e.target.value)}
                />

                {inlineLinks.length > 0 && (
                  <div className="kadm-blog-links-list">
                    <span className="kadm-mini-label">
                      Active Links &amp; Buttons ({inlineLinks.length})
                    </span>
                    {inlineLinks.map((seg) => (
                      <div key={`${seg.index}-${seg.start}`} className="kadm-blog-link-row">
                        <input
                          type="text"
                          className="kadm-input kadm-input--compact"
                          aria-label="Button label"
                          value={seg.label}
                          onChange={(e) =>
                            setFootnote((prev) =>
                              replaceInlineLinkAt(prev, seg, e.target.value, seg.target),
                            )
                          }
                        />
                        <input
                          type="text"
                          className="kadm-input kadm-input--compact"
                          aria-label="Link target"
                          title={describeBlogTarget(seg.target, referrals)}
                          value={seg.target}
                          onChange={(e) =>
                            setFootnote((prev) =>
                              replaceInlineLinkAt(prev, seg, seg.label, e.target.value),
                            )
                          }
                          onBlur={(e) => {
                            const normalized = normalizeBlogTargetInput(e.target.value);
                            if (normalized !== e.target.value) {
                              setFootnote((prev) =>
                                replaceInlineLinkAt(prev, seg, seg.label, normalized),
                              );
                            }
                          }}
                        />
                        <button
                          type="button"
                          className={`kadm-btn kadm-btn--xs ${seg.cta ? "kadm-btn--primary" : "kadm-btn--secondary"}`}
                          title={seg.cta ? "Filled CTA Button — click to switch to inline word" : "Inline Word — click to switch to filled CTA button"}
                          onClick={() =>
                            setFootnote((prev) =>
                              replaceInlineLinkAt(prev, seg, seg.label, seg.target, !seg.cta),
                            )
                          }
                        >
                          {seg.cta ? "Button" : "Word"}
                        </button>
                        <button
                          type="button"
                          className="kadm-icon-btn"
                          title="Remove link (keep plain word)"
                          onClick={() =>
                            setFootnote((prev) => removeInlineLinkAt(prev, seg))
                          }
                        >
                          <IconUnlink size={13} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <aside className="kadm-blog-guide" aria-label="Button and formatting syntax guide">
                  <div className="kadm-blog-guide__head">
                    <IconInfo size={14} />
                    <strong>How to Write Buttons &amp; Format Card Text</strong>
                  </div>
                  <div className="kadm-blog-guide__grid">
                    <div className="kadm-blog-guide__item">
                      <div className="kadm-blog-guide__meta">
                        <span className="kadm-blog-guide__title">Referral Link on a Word</span>
                        <span className="kadm-blog-guide__desc">
                          Turns any word into a clickable external link (or use <code>ref:empiredrop</code> to auto-sync with Site Settings).
                        </span>
                      </div>
                      <div className="kadm-blog-guide__sample">
                        <code className="kadm-code">{`[EmpireDrop](${referrals.empiredropUrl})`}</code>
                        <button
                          type="button"
                          className="kadm-btn kadm-btn--ghost kadm-btn--xs"
                          onClick={() => insertTokenAtRange(`[EmpireDrop](${referrals.empiredropUrl})`)}
                        >
                          Insert
                        </button>
                      </div>
                    </div>

                    <div className="kadm-blog-guide__item">
                      <div className="kadm-blog-guide__meta">
                        <span className="kadm-blog-guide__title">Filled CTA Link Button</span>
                        <span className="kadm-blog-guide__desc">
                          Prefix with <code>!</code> after <code>[</code> to render a solid accent button instead of an inline word pill.
                        </span>
                      </div>
                      <div className="kadm-blog-guide__sample">
                        <code className="kadm-code">[!Play on EmpireDrop](ref:empiredrop)</code>
                        <button
                          type="button"
                          className="kadm-btn kadm-btn--ghost kadm-btn--xs"
                          onClick={() => insertTokenAtRange("[!Play on EmpireDrop](ref:empiredrop)")}
                        >
                          Insert
                        </button>
                      </div>
                    </div>

                    <div className="kadm-blog-guide__item">
                      <div className="kadm-blog-guide__meta">
                        <span className="kadm-blog-guide__title">Promo Copy Button</span>
                        <span className="kadm-blog-guide__desc">
                          Copies your promo code to clipboard on click.
                        </span>
                      </div>
                      <div className="kadm-blog-guide__sample">
                        <code className="kadm-code">{`[${promoCode}](action:copy:${promoCode})`}</code>
                        <button
                          type="button"
                          className="kadm-btn kadm-btn--ghost kadm-btn--xs"
                          onClick={() => insertTokenAtRange(`[${promoCode}](action:copy:${promoCode})`)}
                        >
                          Insert
                        </button>
                      </div>
                    </div>

                    <div className="kadm-blog-guide__item">
                      <div className="kadm-blog-guide__meta">
                        <span className="kadm-blog-guide__title">Site Pages &amp; Actions</span>
                        <span className="kadm-blog-guide__desc">
                          Link to <code>/leaderboards/</code>, <code>/raffles/</code>, <code>/bonuses/</code>, <code>action:chat</code>, or <code>action:login</code>.
                        </span>
                      </div>
                      <div className="kadm-blog-guide__sample">
                        <code className="kadm-code">[Gamble Chat](action:chat)</code>
                        <button
                          type="button"
                          className="kadm-btn kadm-btn--ghost kadm-btn--xs"
                          onClick={() => insertTokenAtRange("[Gamble Chat](action:chat)")}
                        >
                          Insert
                        </button>
                      </div>
                    </div>

                    <div className="kadm-blog-guide__item kadm-blog-guide__item--wide">
                      <div className="kadm-blog-guide__meta">
                        <span className="kadm-blog-guide__title">Rich Text Styling</span>
                        <span className="kadm-blog-guide__desc">
                          Use an empty line between paragraphs. Mix headings, accents, tags, lists, callouts, and dividers:
                        </span>
                      </div>
                      <div className="kadm-blog-guide__tokens">
                        <code className="kadm-code">### Heading</code>
                        <code className="kadm-code">**bold**</code>
                        <code className="kadm-code">*italic*</code>
                        <code className="kadm-code">==highlight==</code>
                        <code className="kadm-code">`TAG`</code>
                        <code className="kadm-code">- Bullet item</code>
                        <code className="kadm-code">1. Step item</code>
                        <code className="kadm-code">&gt; Callout note</code>
                        <code className="kadm-code">---</code>
                      </div>
                    </div>
                  </div>
                </aside>
              </div>

              <label className="kadm-field">
                <span className="kadm-field__label">Sort Order</span>
                <input
                  type="number"
                  className="kadm-input kadm-input--num"
                  value={sortOrder}
                  onChange={(e) => setSortOrder(e.target.value)}
                />
              </label>

              <div className="kadm-field" style={{ alignContent: "end" }}>
                <div style={{ display: "flex", gap: 16, flexWrap: "wrap", paddingBottom: 8 }}>
                  <label className="kadm-switch-label">
                    <input
                      type="checkbox"
                      checked={pinned}
                      onChange={(e) => setPinned(e.target.checked)}
                    />
                    <span>Pinned First</span>
                  </label>
                  <label className="kadm-switch-label">
                    <input
                      type="checkbox"
                      checked={hidden}
                      onChange={(e) => setHidden(e.target.checked)}
                    />
                    <span>Hidden</span>
                  </label>
                </div>
              </div>
            </div>

            <div className="kadm-blog-preview">
              <span className="kadm-mini-label">Live Card Preview</span>
              <div className="blog-entry">
                <div className="blog-card" data-card-theme={cardTheme}>
                  <div className="blog-card__media">
                    <img
                      className="blog-card__img"
                      src={mediaPoster || "/img/deco/raffle-burst.webp"}
                      alt=""
                    />
                    {title.trim() && (
                      <>
                        <div className="blog-card__veil" />
                        <div className="blog-card__foot">
                          <div className="blog-card__title">{title.trim()}</div>
                        </div>
                      </>
                    )}
                  </div>
                </div>
                {(footnote.trim() || (ctaUrl.trim() && isSafeBlogTarget(ctaUrl))) && (
                  <div className="blog-note">
                    <div className="blog-note__rich">
                      <BlogRichText
                        text={footnote}
                        fallbackCtaLabel={ctaLabel}
                        fallbackCtaUrl={ctaUrl}
                        referrals={referrals}
                        preview
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="kadm-form-foot">
            <button
              type="button"
              className="kadm-btn kadm-btn--ghost kadm-btn--sm"
              onClick={() => setEditorOpen(false)}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="kadm-btn kadm-btn--primary kadm-btn--sm"
              disabled={saving}
            >
              <IconCheck size={15} />
              <span>{saving ? "Saving…" : editingId != null ? "Save Changes" : "Publish Card"}</span>
            </button>
          </div>
        </form>
      )}

      <div className="kadm-card kadm-table-card">
        <div className="kadm-table-wrap">
          <table className="kadm-table">
            <thead>
              <tr>
                <th>Card</th>
                <th>Links</th>
                <th>Status</th>
                <th>Order</th>
                <th>Updated</th>
                <th style={{ textAlign: "right" }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading && items.length === 0 ? (
                <tr>
                  <td colSpan={6} className="kadm-table__empty">
                    Loading channel blog…
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={6} className="kadm-table__empty">
                    No blog cards yet. Click &ldquo;New Card&rdquo; to create one.
                  </td>
                </tr>
              ) : (
                items.map((item, idx) => {
                  const busy = busyId === item.id;
                  const linkCount = extractInlineLinks(item.footnote).length;
                  return (
                    <tr key={item.id}>
                      <td>
                        <div className="kadm-user-cell">
                          <img
                            src={item.media_poster}
                            alt=""
                            width={46}
                            height={42}
                            style={{ borderRadius: 8, objectFit: "cover", flex: "none" }}
                          />
                          <div>
                            <strong>{item.title || "(Artwork-only card)"}</strong>
                            <div className="kadm-subtext">
                              {item.footnote
                                ? `${item.footnote.slice(0, 82)}${item.footnote.length > 82 ? "…" : ""}`
                                : "No text"}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="kadm-nowrap">
                        <span className="kadm-badge kadm-badge--info">
                          {linkCount} inline
                        </span>
                      </td>
                      <td className="kadm-nowrap">
                        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                          {item.pinned ? (
                            <span className="kadm-badge kadm-badge--warn">Pinned</span>
                          ) : null}
                          <span
                            className={`kadm-badge kadm-badge--${item.hidden ? "muted" : "live"}`}
                          >
                            {item.hidden ? "Hidden" : "Visible"}
                          </span>
                        </div>
                      </td>
                      <td className="kadm-nowrap">
                        <div style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                          <button
                            type="button"
                            className="kadm-icon-btn"
                            title="Move up"
                            disabled={busy || idx === 0}
                            onClick={() => void handleMove(idx, -1)}
                          >
                            <IconArrowUp size={13} />
                          </button>
                          <button
                            type="button"
                            className="kadm-icon-btn"
                            title="Move down"
                            disabled={busy || idx === items.length - 1}
                            onClick={() => void handleMove(idx, 1)}
                          >
                            <IconArrowDown size={13} />
                          </button>
                        </div>
                      </td>
                      <td className="kadm-nowrap">{fmtShortDate(item.updated_at || item.published_at)}</td>
                      <td style={{ textAlign: "right" }}>
                        <div className="kadm-row-actions" style={{ justifyContent: "flex-end" }}>
                          <button
                            type="button"
                            className="kadm-btn kadm-btn--ghost kadm-btn--xs"
                            disabled={busy}
                            onClick={() => void toggleFlag(item, "pinned")}
                          >
                            {item.pinned ? "Unpin" : "Pin"}
                          </button>
                          <button
                            type="button"
                            className="kadm-icon-btn"
                            title={item.hidden ? "Show on /blog/" : "Hide from /blog/"}
                            disabled={busy}
                            onClick={() => void toggleFlag(item, "hidden")}
                          >
                            {item.hidden ? <IconEyeOff size={14} /> : <IconEye size={14} />}
                          </button>
                          <button
                            type="button"
                            className="kadm-icon-btn"
                            title="Duplicate card"
                            disabled={busy}
                            onClick={() => void handleDuplicate(item)}
                          >
                            <IconCopy size={14} />
                          </button>
                          <button
                            type="button"
                            className="kadm-icon-btn"
                            title="Edit card"
                            disabled={busy}
                            onClick={() => startEdit(item)}
                          >
                            <IconEdit size={14} />
                          </button>
                          {confirmDeleteId === item.id ? (
                            <>
                              <button
                                type="button"
                                className="kadm-btn kadm-btn--danger kadm-btn--xs"
                                disabled={busy}
                                onClick={() => void handleDelete(item.id)}
                              >
                                Confirm
                              </button>
                              <button
                                type="button"
                                className="kadm-btn kadm-btn--ghost kadm-btn--xs"
                                onClick={() => setConfirmDeleteId(null)}
                              >
                                Cancel
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              className="kadm-icon-btn"
                              title="Delete card"
                              disabled={busy}
                              onClick={() => setConfirmDeleteId(item.id)}
                            >
                              <IconTrash size={14} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

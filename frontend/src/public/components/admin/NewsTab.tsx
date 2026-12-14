import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { adminApi, errorCode } from "../../lib/api";
import {
  describeNewsTarget,
  extractInlineLinks,
  isSafeNewsTarget,
  NewsRichText,
  removeInlineLinkAt,
  replaceInlineLinkAt,
} from "../../lib/newsFormat";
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
  IconLink,
  IconPlus,
  IconRefresh,
  IconSliders,
  IconTrash,
  IconUnlink,
  IconUpload,
} from "./AdminIcons";
import {
  fmtShortDate,
  type AdminBoard,
  type AdminNewsItem,
  type AdminRaffle,
  type NewsCardTheme,
  type NewsPageSettings,
  type ToastKind,
} from "./adminTypes";

interface NewsTabProps {
  notify: (text: string, kind?: ToastKind) => void;
  onChanged: () => void;
  onOpenPublicPath: (path: string) => void;
}

const ART_PRESETS: readonly {
  label: string;
  poster: string;
  video: string;
  theme: NewsCardTheme;
}[] = [
  { label: "EmpireDrop Race", poster: "/img/deco/news/empiredrop-race.webp", video: "", theme: "indigo" },
  { label: "EmpireDrop Boxes", poster: "/img/deco/news/empiredrop-boxes.webp", video: "", theme: "dark" },
  { label: "Raffle Drum", poster: "/img/deco/news/raffle-draw.webp", video: "", theme: "indigo" },
  { label: "Raffle Tickets", poster: "/img/deco/news/raffle-tickets.webp", video: "", theme: "sky" },
  { label: "Code KDEENOFF", poster: "/img/deco/news/code-kdeenoff.webp", video: "", theme: "dark" },
  { label: "Promo Key", poster: "/img/deco/news/code-neutral.webp", video: "", theme: "indigo" },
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

const THEMES: readonly { id: NewsCardTheme; label: string }[] = [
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

const DEFAULT_PAGE_SETTINGS: NewsPageSettings = {
  title: "Channel",
  accent: "news",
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

export function NewsTab({ notify, onChanged, onOpenPublicPath }: NewsTabProps) {
  const { adminNewsFocus, clearAdminNewsFocus } = useUi();

  const [items, setItems] = useState<AdminNewsItem[]>([]);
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
  const [promoCode, setPromoCode] = useState("KDEENOFF");

  // Card editor state
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [cardTheme, setCardTheme] = useState<NewsCardTheme>("indigo");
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
  const [linkRange, setLinkRange] = useState<{ start: number; end: number } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApi<{
        news?: AdminNewsItem[];
        settings?: Partial<NewsPageSettings>;
      }>("/api/admin/news");
      setItems(Array.isArray(res.news) ? res.news : []);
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
      notify(`Failed to load news: ${errorCode(err)}`, "error");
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
      if (code) setPromoCode(code);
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

  const startEdit = useCallback((item: AdminNewsItem) => {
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

  // React to deep-link focus requests from the public /news/ page quick admin buttons
  useEffect(() => {
    if (!adminNewsFocus) return;
    if (adminNewsFocus.mode === "create") {
      startCreate();
      clearAdminNewsFocus();
      return;
    }
    if (adminNewsFocus.mode === "header") {
      setHeaderOpen(true);
      clearAdminNewsFocus();
      return;
    }
    if (adminNewsFocus.mode === "edit" && !loading) {
      const target = items.find((c) => c.id === adminNewsFocus.id);
      if (target) startEdit(target);
      clearAdminNewsFocus();
    }
  }, [adminNewsFocus, clearAdminNewsFocus, items, loading, startCreate, startEdit]);

  const inlineLinks = useMemo(() => extractInlineLinks(footnote), [footnote]);

  const actionDestinations = useMemo(
    () => [
      { label: "Open Chat", url: "action:chat" },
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
      await adminApi("/api/admin/news/settings", {
        method: "PUT",
        body: {
          title: pageTitle.trim(),
          accent: pageAccent.trim(),
          subtitle: pageSubtitle.trim(),
          columns: pageColumns,
        },
      });
      notify("News page header & layout saved", "success");
      onChanged();
    } catch (err) {
      notify(`Failed to save page settings: ${errorCode(err)}`, "error");
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (ctaUrl.trim() && !isSafeNewsTarget(ctaUrl)) {
      notify("Card link must start with /, https://, http://, or action:", "error");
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
        cta_url: ctaUrl.trim(),
        sort_order: Number(sortOrder) || 0,
        pinned,
        hidden,
      };
      if (editingId != null) {
        await adminApi(`/api/admin/news/${editingId}`, {
          method: "PUT",
          body: payload,
        });
        notify("Updated news card", "success");
      } else {
        await adminApi("/api/admin/news", {
          method: "POST",
          body: payload,
        });
        notify("Published news card", "success");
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

  const handleDuplicate = async (item: AdminNewsItem) => {
    setBusyId(item.id);
    try {
      await adminApi("/api/admin/news", {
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
      await adminApi("/api/admin/news/reorder", {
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

  const toggleFlag = async (item: AdminNewsItem, field: "pinned" | "hidden") => {
    setBusyId(item.id);
    try {
      await adminApi(`/api/admin/news/${item.id}`, {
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
      await adminApi(`/api/admin/news/${id}`, { method: "DELETE" });
      setConfirmDeleteId(null);
      if (editingId === id) setEditorOpen(false);
      await load();
      onChanged();
      notify("Deleted news card", "success");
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
      const res = await adminApi<{ url: string }>("/api/admin/news/media", {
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
    const selected = footnote.slice(start, end).replace(/[\[\]\r\n]/g, "").trim();
    setLinkRange({ start, end });
    setLinkLabel(selected || "highlighted word");
    setLinkBuilderOpen((prev) => !prev || Boolean(selected));
  };

  const insertHighlightedLink = () => {
    const cleanLabel = linkLabel.replace(/[\[\]\r\n]/g, "").trim();
    const cleanTarget = linkTarget.trim();
    if (!cleanLabel) {
      notify("Enter the word or phrase to highlight", "error");
      return;
    }
    if (!isSafeNewsTarget(cleanTarget)) {
      notify("Destination must start with /, https://, http://, or action:", "error");
      return;
    }
    const token = `[${cleanLabel}](${cleanTarget})`;
    const ta = textareaRef.current;
    const start = linkRange ? linkRange.start : ta ? ta.selectionStart : footnote.length;
    const end = linkRange ? linkRange.end : ta ? ta.selectionEnd : footnote.length;
    const safeStart = Math.max(0, Math.min(start, footnote.length));
    const safeEnd = Math.max(safeStart, Math.min(end, footnote.length));
    const prefixSpace =
      safeStart > 0 && !/[\s(]/.test(footnote[safeStart - 1]) && safeStart === safeEnd ? " " : "";
    const next = `${footnote.slice(0, safeStart)}${prefixSpace}${token}${footnote.slice(safeEnd)}`;
    setFootnote(next);
    setLinkBuilderOpen(false);
    setLinkRange(null);
    requestAnimationFrame(() => {
      if (ta) {
        const pos = safeStart + prefixSpace.length + token.length;
        ta.focus();
        ta.setSelectionRange(pos, pos);
      }
    });
  };

  const wrapSelectionBold = () => {
    const ta = textareaRef.current;
    const start = ta ? ta.selectionStart : footnote.length;
    const end = ta ? ta.selectionEnd : footnote.length;
    const selected = footnote.slice(start, end).replace(/\*/g, "").trim() || "bold text";
    const token = `**${selected}**`;
    const next = `${footnote.slice(0, start)}${token}${footnote.slice(end)}`;
    setFootnote(next);
    requestAnimationFrame(() => {
      if (ta) {
        ta.focus();
        ta.setSelectionRange(start + 2, start + 2 + selected.length);
      }
    });
  };

  const insertQuickPromoToken = () => {
    const ta = textareaRef.current;
    const start = ta ? ta.selectionStart : footnote.length;
    const end = ta ? ta.selectionEnd : footnote.length;
    const token = `[${promoCode}](action:copy:${promoCode})`;
    const prefix = start > 0 && !/\s/.test(footnote[start - 1]) ? " " : "";
    const next = `${footnote.slice(0, start)}${prefix}${token}${footnote.slice(end)}`;
    setFootnote(next);
  };

  return (
    <div className="kadm-stack">
      <div className="kadm-toolbar">
        <div>
          <h2 className="kadm-section-title">Channel News Studio</h2>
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
            onClick={() => onOpenPublicPath("/news/")}
          >
            <IconExternal size={14} />
            <span>Open /news/</span>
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
                Leave Subtitle empty to keep the top of /news/ completely clean.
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
                  placeholder="news"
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
              {editingId != null ? `Edit News Card #${editingId}` : "Create News Card"}
            </h3>
            <button
              type="button"
              className="kadm-btn kadm-btn--ghost kadm-btn--xs"
              onClick={() => setEditorOpen(false)}
            >
              Cancel
            </button>
          </div>

          <div className="kadm-news-editor-grid">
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
                <div className="kadm-news-art-grid">
                  {ART_PRESETS.map((p) => {
                    const active = mediaPoster === p.poster;
                    return (
                      <button
                        key={p.label}
                        type="button"
                        className={`kadm-news-art-tile${active ? " is-active" : ""}`}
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
                  onChange={(e) => setCardTheme(e.target.value as NewsCardTheme)}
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
                    Open Chat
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
                  Borderless Text Below Card (select words to turn them into highlighted links or buttons)
                </span>

                <div className="kadm-news-toolbar">
                  <button
                    type="button"
                    className={`kadm-btn kadm-btn--xs ${linkBuilderOpen ? "kadm-btn--primary" : "kadm-btn--secondary"}`}
                    onClick={openLinkBuilderFromSelection}
                  >
                    <IconLink size={13} />
                    <span>Highlight Word as Link / Button</span>
                  </button>
                  <button
                    type="button"
                    className="kadm-btn kadm-btn--secondary kadm-btn--xs"
                    onClick={wrapSelectionBold}
                  >
                    <IconBold size={13} />
                    <span>Bold</span>
                  </button>
                  <button
                    type="button"
                    className="kadm-btn kadm-btn--ghost kadm-btn--xs"
                    onClick={insertQuickPromoToken}
                  >
                    <IconCopy size={13} />
                    <span>Insert {promoCode} Copy Word</span>
                  </button>
                </div>

                {linkBuilderOpen && (
                  <div className="kadm-news-link-builder">
                    <div className="kadm-form-grid">
                      <label className="kadm-field">
                        <span className="kadm-field__label">Highlighted Word / Phrase</span>
                        <input
                          type="text"
                          className="kadm-input kadm-input--compact"
                          placeholder="wager races"
                          maxLength={120}
                          value={linkLabel}
                          onChange={(e) => setLinkLabel(e.target.value)}
                        />
                      </label>
                      <label className="kadm-field">
                        <span className="kadm-field__label">Target URL or Site Action</span>
                        <input
                          type="text"
                          className="kadm-input kadm-input--compact"
                          placeholder="/leaderboards/ or action:chat or https://..."
                          maxLength={300}
                          value={linkTarget}
                          onChange={(e) => setLinkTarget(e.target.value)}
                        />
                      </label>
                    </div>

                    <div className="kadm-news-link-groups">
                      <div className="kadm-news-link-group">
                        <span className="kadm-news-link-group__label">Pages</span>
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
                        <div className="kadm-news-link-group">
                          <span className="kadm-news-link-group__label">Leaderboards</span>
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
                        <div className="kadm-news-link-group">
                          <span className="kadm-news-link-group__label">Raffles</span>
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

                      <div className="kadm-news-link-group">
                        <span className="kadm-news-link-group__label">Buttons</span>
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
                        <span>Apply Highlighted Link</span>
                      </button>
                    </div>
                  </div>
                )}

                <textarea
                  ref={textareaRef}
                  className="kadm-textarea"
                  rows={5}
                  maxLength={4000}
                  placeholder="Write announcement text. Select any word and click Highlight Word as Link / Button, or write [word](/leaderboards/)."
                  value={footnote}
                  onChange={(e) => setFootnote(e.target.value)}
                />

                {inlineLinks.length > 0 && (
                  <div className="kadm-news-links-list">
                    <span className="kadm-mini-label">
                      Active Highlighted Words ({inlineLinks.length})
                    </span>
                    {inlineLinks.map((seg) => (
                      <div key={`${seg.index}-${seg.start}`} className="kadm-news-link-row">
                        <input
                          type="text"
                          className="kadm-input kadm-input--compact"
                          aria-label="Highlighted word"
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
                          title={describeNewsTarget(seg.target)}
                          value={seg.target}
                          onChange={(e) =>
                            setFootnote((prev) =>
                              replaceInlineLinkAt(prev, seg, seg.label, e.target.value),
                            )
                          }
                        />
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

            <div className="kadm-news-preview">
              <span className="kadm-mini-label">Live Card Preview</span>
              <div className="news-entry">
                <div className="news-card" data-card-theme={cardTheme}>
                  <div className="news-card__media">
                    <img
                      className="news-card__img"
                      src={mediaPoster || "/img/deco/raffle-burst.webp"}
                      alt=""
                    />
                    {title.trim() && (
                      <>
                        <div className="news-card__veil" />
                        <div className="news-card__foot">
                          <div className="news-card__title">{title.trim()}</div>
                        </div>
                      </>
                    )}
                  </div>
                </div>
                {(footnote.trim() || (ctaUrl.trim() && isSafeNewsTarget(ctaUrl))) && (
                  <div className="news-note">
                    <p className="news-note__text">
                      <NewsRichText
                        text={footnote}
                        fallbackCtaLabel={ctaLabel}
                        fallbackCtaUrl={ctaUrl}
                        preview
                      />
                    </p>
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
                    Loading channel news…
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={6} className="kadm-table__empty">
                    No news cards yet. Click &ldquo;New Card&rdquo; to create one.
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
                            title={item.hidden ? "Show on /news/" : "Hide from /news/"}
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

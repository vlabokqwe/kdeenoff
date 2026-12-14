import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { adminApi, errorCode } from "../../lib/api";
import {
  BlogRichText,
  DEFAULT_BLOG_REFERRALS,
  describeBlogTarget,
  extractInlineLinks,
  extractPlainTextFromBlog,
  isSafeBlogTarget,
  normalizeBlogTargetInput,
  removeInlineLinkAt,
  replaceInlineLinkAt,
  type BlogCtaVariant,
} from "../../lib/blogFormat";
import { formatBlogDate } from "../../pages/BlogPage";
import { useUi } from "../../state/ui";
import {
  IconArrowDown,
  IconArrowUp,
  IconCheck,
  IconCopy,
  IconEdit,
  IconExternal,
  IconEye,
  IconEyeOff,
  IconImage,
  IconInfo,
  IconMoon,
  IconPlus,
  IconRefresh,
  IconSliders,
  IconSun,
  IconTrash,
  IconUnlink,
  IconUpload,
} from "./AdminIcons";
import { BlogRichEditor } from "./BlogRichEditor";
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
  { label: "Halloween Event", poster: "/img/deco/blog/halloween-bg.webp", video: "", theme: "dark" },
  { label: "500 Casino Partner", poster: "/img/deco/blog/partner-500.webp", video: "", theme: "coral" },
  { label: "500 Casino Badges", poster: "/img/deco/blog/partner-500-cards.webp", video: "", theme: "dark" },
  { label: "500 Casino Studio", poster: "/img/deco/blog/partner-500-studio.webp", video: "", theme: "coral" },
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

const THEMES: readonly { id: BlogCardTheme; label: string; swatch: string }[] = [
  { id: "indigo", label: "Indigo", swatch: "#5b4dff" },
  { id: "sky", label: "Sky", swatch: "#0c78ad" },
  { id: "coral", label: "Coral", swatch: "#c93a1c" },
  { id: "moss", label: "Moss", swatch: "#516828" },
  { id: "amber", label: "Amber", swatch: "#d99608" },
  { id: "dark", label: "Dark", swatch: "#141923" },
];

const SITE_PAGE_DESTINATIONS: readonly { label: string; url: string }[] = [
  { label: "Leaderboards", url: "/leaderboards/" },
  { label: "Raffles", url: "/raffles/" },
  { label: "Bonuses", url: "/bonuses/" },
  { label: "Account", url: "/account/" },
  { label: "Home", url: "/" },
];

const DEFAULT_PAGE_SETTINGS: BlogPageSettings = {
  title: "Blog",
  accent: "",
  subtitle: "",
  columns: 3,
};

function toDateInputValue(ms?: number | null): string {
  const d = ms && Number.isFinite(ms) && ms > 0 ? new Date(ms) : new Date();
  if (Number.isNaN(d.getTime())) return "";
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function fromDateInputValue(val: string): number | undefined {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(val.trim());
  if (!m) return undefined;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0, 0);
  const ms = d.getTime();
  return Number.isFinite(ms) && ms > 0 ? ms : undefined;
}

const CTA_VARIANT_OPTIONS: readonly { id: BlogCtaVariant; label: string }[] = [
  { id: "inline", label: "Word" },
  { id: "cta", label: "Accent CTA" },
  { id: "amber", label: "Gold CTA" },
  { id: "outline", label: "Outline" },
];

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
  const [studioExpanded, setStudioExpanded] = useState(false);
  const [mediaPanelOpen, setMediaPanelOpen] = useState(false);
  const [linksPanelOpen, setLinksPanelOpen] = useState(true);
  const [tipsPanelOpen, setTipsPanelOpen] = useState(false);
  const [previewTheme, setPreviewTheme] = useState<"dark" | "light">(() =>
    typeof document !== "undefined" && document.documentElement.getAttribute("data-theme") === "light"
      ? "light"
      : "dark",
  );

  const [title, setTitle] = useState("");
  const [cardTheme, setCardTheme] = useState<BlogCardTheme>("indigo");
  const [mediaPoster, setMediaPoster] = useState("/img/deco/raffle-burst.webp");
  const [mediaVideo, setMediaVideo] = useState("/img/deco/raffle-burst.mp4");
  const [footnote, setFootnote] = useState("");
  const [ctaLabel, setCtaLabel] = useState("");
  const [ctaUrl, setCtaUrl] = useState("");
  const [sortOrder, setSortOrder] = useState("0");
  const [publishedDate, setPublishedDate] = useState(() => toDateInputValue(Date.now()));
  const [pinned, setPinned] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadingMedia, setUploadingMedia] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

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
    setPublishedDate(toDateInputValue(Date.now()));
    setPinned(false);
    setHidden(false);
    setMediaPanelOpen(true);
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
    setPublishedDate(toDateInputValue(item.published_at || item.created_at || Date.now()));
    setPinned(Boolean(item.pinned));
    setHidden(Boolean(item.hidden));
    setMediaPanelOpen(false);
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

  const uploadBlogImageFile = useCallback(
    async (file: File): Promise<string | null> => {
      try {
        const dataUrl = await encodeImageFileToDataUrl(file);
        const res = await adminApi<{ url: string }>("/api/admin/blog/media", {
          method: "POST",
          body: { dataUrl },
        });
        return res.url || null;
      } catch (err) {
        notify(`Upload failed: ${errorCode(err) || "invalid image"}`, "error");
        return null;
      }
    },
    [notify],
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
      const publishedAtMs = fromDateInputValue(publishedDate);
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
        ...(publishedAtMs ? { published_at: publishedAtMs } : {}),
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
      const url = await uploadBlogImageFile(file);
      if (url) {
        setMediaPoster(url);
        setMediaVideo("");
        notify("Uploaded custom card image", "success");
      }
    } finally {
      setUploadingMedia(false);
    }
  };

  return (
    <div className="kadm-stack">
      <div className="kadm-toolbar">
        <div>
          <h2 className="kadm-section-title">Channel Blog Studio</h2>
          <p className="kadm-muted">
            Rich Word-style typography, custom colors, artwork cards, and interactive CTA buttons.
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
                  placeholder="Blog"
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
                  placeholder="Optional accent"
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
          {/* Studio Header Bar */}
          <div className="kadm-blog-studio-head">
            <div className="kadm-blog-studio-head__left">
              <h3 className="kadm-panel__title">
                {editingId != null ? `Edit Blog Card #${editingId}` : "Create Blog Card"}
              </h3>
              <div className="kadm-blog-studio-head__flags">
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
                  <span>Hidden (Draft)</span>
                </label>
              </div>
            </div>
            <div className="kadm-blog-studio-head__actions">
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
          </div>

          {/* Compact Card Artwork & Headline Setup Strip */}
          <div className="kadm-blog-media-strip">
            <img
              className="kadm-blog-media-strip__thumb"
              src={mediaPoster || "/img/deco/raffle-burst.webp"}
              alt=""
            />
            <div className="kadm-blog-media-strip__headline">
              <span className="kadm-mini-label">Card Headline (Optional)</span>
              <div style={{ display: "flex", gap: 6 }}>
                <input
                  type="text"
                  className="kadm-input kadm-input--compact"
                  placeholder="Card headline shown in blog box (or leave empty)"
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
            </div>

            <div className="kadm-blog-media-strip__themes">
              <span className="kadm-mini-label">Card Theme</span>
              <div className="kadm-theme-pills">
                {THEMES.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    className={`kadm-theme-pill${cardTheme === t.id ? " is-active" : ""}`}
                    onClick={() => setCardTheme(t.id)}
                  >
                    <span className="kadm-theme-pill__dot" style={{ backgroundColor: t.swatch }} />
                    <span>{t.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="kadm-blog-media-strip__btns">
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
                <span>{uploadingMedia ? "Uploading…" : "Upload Art"}</span>
              </button>
              <button
                type="button"
                className={`kadm-btn kadm-btn--xs ${mediaPanelOpen ? "kadm-btn--primary" : "kadm-btn--secondary"}`}
                onClick={() => setMediaPanelOpen((v) => !v)}
              >
                <IconImage size={13} />
                <span>{mediaPanelOpen ? "Hide Media Setup" : "Artwork & Media"}</span>
              </button>
            </div>
          </div>

          {/* Collapsible Artwork Gallery & Advanced Card Settings */}
          {mediaPanelOpen && (
            <div className="kadm-blog-media-drawer">
              <div className="kadm-field kadm-field--full">
                <span className="kadm-field__label">Artwork Presets</span>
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

              <div className="kadm-form-grid">
                <label className="kadm-field">
                  <span className="kadm-field__label">Poster Image Path / URL</span>
                  <input
                    type="text"
                    className="kadm-input kadm-input--compact"
                    value={mediaPoster}
                    onChange={(e) => setMediaPoster(e.target.value)}
                  />
                </label>

                <label className="kadm-field">
                  <span className="kadm-field__label">Hover Video Path (Optional)</span>
                  <div style={{ display: "flex", gap: 6 }}>
                    <input
                      type="text"
                      className="kadm-input kadm-input--compact"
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
                  <span className="kadm-field__label">Card Image Click Destination (Optional)</span>
                  <input
                    type="text"
                    className="kadm-input kadm-input--compact"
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
                      Open Ref Chat
                    </button>
                  </div>
                </label>

                <label className="kadm-field">
                  <span className="kadm-field__label">Sort Order</span>
                  <input
                    type="number"
                    className="kadm-input kadm-input--compact kadm-input--num"
                    value={sortOrder}
                    onChange={(e) => setSortOrder(e.target.value)}
                  />
                </label>

                <label className="kadm-field">
                  <span className="kadm-field__label">Published Date</span>
                  <input
                    type="date"
                    className="kadm-input kadm-input--compact"
                    value={publishedDate}
                    onChange={(e) => setPublishedDate(e.target.value)}
                  />
                </label>

                {ctaLabel && (
                  <div className="kadm-field kadm-field--full">
                    <span className="kadm-field__label">Legacy Inline Fallback Label</span>
                    <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                      <input
                        type="text"
                        className="kadm-input kadm-input--compact"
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
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Main Rich Text Editor + Live Card Preview */}
          <div className={`kadm-blog-editor-grid${studioExpanded ? " is-expanded" : ""}`}>
            <div className="kadm-stack-sm">
              <BlogRichEditor
                value={footnote}
                onChange={setFootnote}
                referrals={referrals}
                promoCode={promoCode}
                boards={boards}
                raffles={raffles}
                expanded={studioExpanded}
                onToggleExpanded={() => setStudioExpanded((v) => !v)}
                onUploadInlineImage={uploadBlogImageFile}
                notify={notify}
              />

              {/* Active Inline Links & Buttons Manager */}
              {inlineLinks.length > 0 && (
                <div className="kadm-blog-links-list">
                  <div className="kadm-blog-links-list__head">
                    <span className="kadm-mini-label">
                      Active Links &amp; Buttons ({inlineLinks.length})
                    </span>
                    <button
                      type="button"
                      className="kadm-btn kadm-btn--ghost kadm-btn--xs"
                      onClick={() => setLinksPanelOpen((v) => !v)}
                    >
                      {linksPanelOpen ? "Hide" : "Show"}
                    </button>
                  </div>
                  {linksPanelOpen &&
                    inlineLinks.map((seg) => (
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
                        <div className="kadm-blog-link-row__btns">
                          <select
                            className="kadm-word-select"
                            aria-label="Button style"
                            value={seg.ctaVariant || (seg.cta ? "cta" : "inline")}
                            onChange={(e) =>
                              setFootnote((prev) =>
                                replaceInlineLinkAt(
                                  prev,
                                  seg,
                                  seg.label,
                                  seg.target,
                                  e.target.value as BlogCtaVariant,
                                ),
                              )
                            }
                          >
                            {CTA_VARIANT_OPTIONS.map((v) => (
                              <option key={v.id} value={v.id}>
                                {v.label}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            className="kadm-icon-btn"
                            title="Remove link (keep formatted text)"
                            onClick={() =>
                              setFootnote((prev) => removeInlineLinkAt(prev, seg))
                            }
                          >
                            <IconUnlink size={13} />
                          </button>
                        </div>
                      </div>
                    ))}
                </div>
              )}

              {/* Compact Collapsible Quick Tips */}
              <div className="kadm-blog-tips-bar">
                <button
                  type="button"
                  className="kadm-btn kadm-btn--ghost kadm-btn--xs"
                  onClick={() => setTipsPanelOpen((v) => !v)}
                >
                  <IconInfo size={13} />
                  <span>{tipsPanelOpen ? "Hide Editor Tips" : "Quick Tips & Shortcuts"}</span>
                </button>
                {tipsPanelOpen && (
                  <div className="kadm-blog-tips-body">
                    <span>
                      Select any words to apply custom text color, highlight background, font size (`10px`–`64px`), numeric boldness (`400`–`900`), alignment, or convert words into referral links and CTA buttons.
                    </span>
                    <span>
                      Paste directly from Word or Docs — colors, sizes, lists, and bold weights are preserved automatically. Use <code>ref:empiredrop</code> or <code>action:copy:{promoCode}</code> for auto-synced referral links and promo copy buttons.
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Live Card Preview with Light/Dark Theme Switcher */}
            <div className="kadm-blog-preview" data-preview-theme={previewTheme}>
              <div className="kadm-blog-preview__head">
                <span className="kadm-mini-label">Live Card Preview</span>
                <div className="kadm-seg kadm-seg--compact" role="group" aria-label="Preview theme">
                  <button
                    type="button"
                    className={`kadm-seg__btn${previewTheme === "dark" ? " is-active" : ""}`}
                    onClick={() => setPreviewTheme("dark")}
                  >
                    <IconMoon size={12} />
                    <span>Dark</span>
                  </button>
                  <button
                    type="button"
                    className={`kadm-seg__btn${previewTheme === "light" ? " is-active" : ""}`}
                    onClick={() => setPreviewTheme("light")}
                  >
                    <IconSun size={12} />
                    <span>Light</span>
                  </button>
                </div>
              </div>
              <div className="blog-entry">
                <div className="blog-card-stage">
                  <div className="blog-card" data-card-theme={cardTheme}>
                    <div className="blog-card__media">
                      <img
                        className="blog-card__img"
                        src={mediaPoster || "/img/deco/raffle-burst.webp"}
                        alt=""
                      />
                    </div>
                  </div>
                </div>
                {(title.trim() || footnote.trim() || (ctaUrl.trim() && isSafeBlogTarget(ctaUrl))) && (() => {
                  const previewDate = formatBlogDate(fromDateInputValue(publishedDate) || Date.now());
                  return (
                    <div className="blog-note">
                      {previewDate && (
                        <time className="blog-note__date" dateTime={previewDate.iso}>
                          {previewDate.label}
                        </time>
                      )}
                      {title.trim() && <h2 className="blog-note__title">{title.trim()}</h2>}
                      {(footnote.trim() || (ctaUrl.trim() && isSafeBlogTarget(ctaUrl))) && (
                        <div className="blog-note__rich">
                          <BlogRichText
                            text={footnote}
                            fallbackCtaLabel={ctaLabel}
                            fallbackCtaUrl={ctaUrl}
                            referrals={referrals}
                            preview
                          />
                        </div>
                      )}
                    </div>
                  );
                })()}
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
                  const plainSummary = extractPlainTextFromBlog(item.footnote);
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
                              {plainSummary
                                ? `${plainSummary.slice(0, 88)}${plainSummary.length > 88 ? "…" : ""}`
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

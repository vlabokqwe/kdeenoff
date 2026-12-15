import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import EmojiPicker, { EmojiStyle, Theme } from "emoji-picker-react";
import { getJson } from "../lib/api";
import {
  DISCORD_QUICK_REACTIONS,
  GIF_CATEGORIES,
  loadFavoriteGifs,
  loadFavoriteStickers,
  STICKER_CATEGORIES,
  toggleFavoriteGif,
  toggleFavoriteSticker,
  type GifCategoryTab,
  type StickerCategoryTab,
} from "../lib/chatCatalog";
import { safeAvatar } from "../lib/format";
import type {
  RefChatGifItem,
  RefChatMentionUser,
  RefChatStickerItem,
} from "../lib/types";

export function PlusCircleIcon() {
  return (
    <svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx={12} cy={12} r={9.5} />
      <line x1={12} y1={8} x2={12} y2={16} />
      <line x1={8} y1={12} x2={16} y2={12} />
    </svg>
  );
}

export function SmileIcon() {
  return (
    <svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx={12} cy={12} r={9.5} />
      <path d="M9 10h.01M15 10h.01" strokeWidth={2.6} />
      <path d="M8.5 14.3c.9 1.3 2.1 1.9 3.5 1.9s2.6-.6 3.5-1.9" />
    </svg>
  );
}

export function SearchMiniIcon() {
  return (
    <svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx={11} cy={11} r={7} />
      <line x1={20} y1={20} x2={16.65} y2={16.65} />
    </svg>
  );
}

export function ImagePlusIcon() {
  return (
    <svg width={17} height={17} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.1} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x={3} y={4} width={18} height={16} rx={3} />
      <circle cx={8.5} cy={9.5} r={1.5} />
      <path d="m21 15-4.5-4.5a1.5 1.5 0 0 0-2.1 0L7 18" />
    </svg>
  );
}

export function ReplyIcon({ size = 13 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polyline points="9 14 4 9 9 4" />
      <path d="M20 20v-7a4 4 0 0 0-4-4H4" />
    </svg>
  );
}

export function ReactPlusIcon({ size = 13 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.1} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx={12} cy={12} r={9} />
      <path d="M9 10h.01M15 10h.01" strokeWidth={2.6} />
      <path d="M8.8 14.2c.9 1.2 2 1.8 3.2 1.8s2.3-.6 3.2-1.8" />
    </svg>
  );
}

export function StarIcon({ filled = false }: { filled?: boolean }) {
  return (
    <svg width={12} height={12} viewBox="0 0 24 24" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth={2.1} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
    </svg>
  );
}

export function CloseIcon({ size = 12 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <line x1={18} y1={6} x2={6} y2={18} />
      <line x1={6} y1={6} x2={18} y2={18} />
    </svg>
  );
}

/* ───────────── Mention Autocomplete ───────────── */

interface MentionAutocompleteProps {
  candidates: readonly RefChatMentionUser[];
  activeIndex: number;
  onHover: (idx: number) => void;
  onSelect: (user: RefChatMentionUser) => void;
}

export function MentionAutocompletePopover({
  candidates,
  activeIndex,
  onHover,
  onSelect,
}: MentionAutocompleteProps) {
  if (candidates.length === 0) return null;
  return (
    <div className="rchat-popover rchat-popover--mentions" role="listbox" aria-label="Mention user">
      <div className="rchat-popover__head">
        <span>Mention member</span>
        <span className="rchat-popover__hint">Tab or Enter</span>
      </div>
      <div className="rchat-mention-list">
        {candidates.map((u, idx) => {
          const av = safeAvatar(u.avatar);
          return (
            <button
              key={u.name}
              type="button"
              role="option"
              aria-selected={idx === activeIndex}
              className={`rchat-mention-opt${idx === activeIndex ? " is-active" : ""}`}
              onMouseEnter={() => onHover(idx)}
              onMouseDown={(e) => {
                e.preventDefault();
                onSelect(u);
              }}
            >
              {av && <img className="rchat-mention-opt__av" src={av} alt="" width={20} height={20} />}
              {u.badge && <span className="rchat-badge rchat-badge--role">{u.badge}</span>}
              <span
                className="rchat-mention-opt__name"
                style={u.color ? { color: u.color } : undefined}
              >
                @{u.name}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* ───────────── Unified Expression Picker (GIFs + Stickers + Emoji) ───────────── */

export type ExpressionTab = "gifs" | "stickers" | "emoji";

interface CategoryChipsProps<T extends string> {
  items: readonly T[];
  active: T;
  onSelect: (item: T) => void;
  ariaLabel: string;
}

function CategoryChips<T extends string>({
  items,
  active,
  onSelect,
  ariaLabel,
}: CategoryChipsProps<T>) {
  const rowRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const row = rowRef.current;
    if (!row) return;

    const syncFade = () => {
      const canLeft = row.scrollLeft > 2;
      const canRight = row.scrollLeft + row.clientWidth < row.scrollWidth - 2;
      row.classList.toggle("can-scroll-left", canLeft);
      row.classList.toggle("can-scroll-right", canRight);
    };

    const onWheel = (e: WheelEvent) => {
      if (row.scrollWidth <= row.clientWidth) return;
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
        row.scrollLeft += e.deltaY;
        e.preventDefault();
      }
    };

    syncFade();
    row.addEventListener("scroll", syncFade, { passive: true });
    row.addEventListener("wheel", onWheel, { passive: false });
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(syncFade) : null;
    ro?.observe(row);

    return () => {
      row.removeEventListener("scroll", syncFade);
      row.removeEventListener("wheel", onWheel);
      ro?.disconnect();
    };
  }, [items]);

  useEffect(() => {
    const row = rowRef.current;
    if (!row) return;
    const activeEl = row.querySelector<HTMLElement>(".is-active");
    activeEl?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [active]);

  return (
    <div ref={rowRef} className="rchat-popover__tabs" role="tablist" aria-label={ariaLabel}>
      {items.map((cat) => {
        const isFav = cat === "Favorites";
        const isActive = active === cat;
        return (
          <button
            key={cat}
            type="button"
            role="tab"
            aria-selected={isActive}
            className={`rchat-popover__tab${isFav ? " rchat-popover__tab--icon" : ""}${isActive ? " is-active" : ""}`}
            onClick={() => onSelect(cat)}
          >
            {isFav && <StarIcon filled={isActive} />}
            <span>{cat}</span>
          </button>
        );
      })}
    </div>
  );
}

interface ExpressionPickerProps {
  initialTab?: ExpressionTab;
  onTabChange?: (tab: ExpressionTab) => void;
  onPickGif: (gif: RefChatGifItem) => void;
  onSendGifUrl: (url: string) => void;
  onPickSticker: (sticker: { title: string; url: string }) => void;
  onPickEmoji: (emoji: string) => void;
  onClose: () => void;
}

function useIsDarkTheme(): boolean {
  const [isDark, setIsDark] = useState(() =>
    typeof document !== "undefined"
      ? document.documentElement.dataset.theme === "dark"
      : true,
  );

  useEffect(() => {
    if (typeof document === "undefined") return;
    const root = document.documentElement;
    const sync = () => setIsDark(root.dataset.theme === "dark");
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(root, { attributes: true, attributeFilter: ["data-theme"] });
    return () => observer.disconnect();
  }, []);

  return isDark;
}

export function ExpressionPickerPopover({
  initialTab = "gifs",
  onTabChange,
  onPickGif,
  onSendGifUrl,
  onPickSticker,
  onPickEmoji,
  onClose,
}: ExpressionPickerProps) {
  const [tab, setTab] = useState<ExpressionTab>(initialTab);
  const isDark = useIsDarkTheme();

  // GIFs state
  const [gifQuery, setGifQuery] = useState("");
  const [gifCategory, setGifCategory] = useState<GifCategoryTab>("Trending");
  const [gifPage, setGifPage] = useState(1);
  const [gifItems, setGifItems] = useState<RefChatGifItem[]>([]);
  const [gifHasMore, setGifHasMore] = useState(false);
  const [gifLoading, setGifLoading] = useState(true);
  const [gifLoadingMore, setGifLoadingMore] = useState(false);
  const [gifFavorites, setGifFavorites] = useState<RefChatGifItem[]>(() => loadFavoriteGifs());
  const gifSearchRef = useRef<HTMLInputElement | null>(null);

  // Stickers state
  const [stickerQuery, setStickerQuery] = useState("");
  const [stickerCategory, setStickerCategory] = useState<StickerCategoryTab>("All");
  const [stickerPage, setStickerPage] = useState(1);
  const [stickerItems, setStickerItems] = useState<RefChatStickerItem[]>([]);
  const [stickerHasMore, setStickerHasMore] = useState(false);
  const [stickerLoading, setStickerLoading] = useState(true);
  const [stickerLoadingMore, setStickerLoadingMore] = useState(false);
  const [stickerFavorites, setStickerFavorites] = useState<RefChatStickerItem[]>(() =>
    loadFavoriteStickers(),
  );
  const stickerSearchRef = useRef<HTMLInputElement | null>(null);

  const selectTab = (next: ExpressionTab) => {
    setTab(next);
    onTabChange?.(next);
  };

  useEffect(() => {
    if (tab === "gifs") gifSearchRef.current?.focus();
    else if (tab === "stickers") stickerSearchRef.current?.focus();
  }, [tab]);

  useEffect(() => {
    setGifPage(1);
  }, [gifQuery, gifCategory]);

  useEffect(() => {
    setStickerPage(1);
  }, [stickerQuery, stickerCategory]);

  const trimmedGifQuery = gifQuery.trim();
  const isDirectGifUrl = /^https:\/\//i.test(trimmedGifQuery);

  useEffect(() => {
    if (tab !== "gifs") return;
    if (gifCategory === "Favorites" || isDirectGifUrl) {
      setGifLoading(false);
      setGifLoadingMore(false);
      setGifHasMore(false);
      return;
    }
    const ctrl = new AbortController();
    const delay = gifPage === 1 && trimmedGifQuery ? 240 : 0;
    const timer = window.setTimeout(async () => {
      if (gifPage === 1) setGifLoading(true);
      else setGifLoadingMore(true);
      try {
        const params = new URLSearchParams();
        if (trimmedGifQuery) params.set("q", trimmedGifQuery);
        if (gifCategory && gifCategory !== "Trending") params.set("category", gifCategory);
        if (gifPage > 1) params.set("page", String(gifPage));
        const res = await getJson<{ items?: RefChatGifItem[]; hasMore?: boolean }>(
          `/api/chat/ref/gifs?${params.toString()}`,
          { signal: ctrl.signal },
        );
        if (ctrl.signal.aborted) return;
        const incoming = Array.isArray(res.items) ? res.items : [];
        setGifItems((prev) => {
          if (gifPage === 1) return incoming;
          const seen = new Set(prev.map((g) => g.url));
          return [...prev, ...incoming.filter((g) => !seen.has(g.url))];
        });
        setGifHasMore(Boolean(res.hasMore));
      } catch {
        if (!ctrl.signal.aborted && gifPage === 1) setGifItems([]);
      } finally {
        if (!ctrl.signal.aborted) {
          setGifLoading(false);
          setGifLoadingMore(false);
        }
      }
    }, delay);

    return () => {
      window.clearTimeout(timer);
      ctrl.abort();
    };
  }, [tab, trimmedGifQuery, isDirectGifUrl, gifCategory, gifPage]);

  useEffect(() => {
    if (tab !== "stickers") return;
    if (stickerCategory === "Favorites") {
      setStickerLoading(false);
      setStickerLoadingMore(false);
      setStickerHasMore(false);
      return;
    }
    const ctrl = new AbortController();
    const trimmed = stickerQuery.trim();
    const delay = stickerPage === 1 && trimmed ? 200 : 0;
    const timer = window.setTimeout(async () => {
      if (stickerPage === 1) setStickerLoading(true);
      else setStickerLoadingMore(true);
      try {
        const params = new URLSearchParams();
        if (trimmed) params.set("q", trimmed);
        params.set("category", stickerCategory);
        if (stickerPage > 1) params.set("page", String(stickerPage));
        const res = await getJson<{ items?: RefChatStickerItem[]; hasMore?: boolean }>(
          `/api/chat/ref/stickers?${params.toString()}`,
          { signal: ctrl.signal },
        );
        if (ctrl.signal.aborted) return;
        const incoming = Array.isArray(res.items) ? res.items : [];
        setStickerItems((prev) => {
          if (stickerPage === 1) return incoming;
          const seen = new Set(prev.map((s) => s.url));
          return [...prev, ...incoming.filter((s) => !seen.has(s.url))];
        });
        setStickerHasMore(Boolean(res.hasMore));
      } catch {
        if (!ctrl.signal.aborted && stickerPage === 1) setStickerItems([]);
      } finally {
        if (!ctrl.signal.aborted) {
          setStickerLoading(false);
          setStickerLoadingMore(false);
        }
      }
    }, delay);

    return () => {
      window.clearTimeout(timer);
      ctrl.abort();
    };
  }, [tab, stickerQuery, stickerCategory, stickerPage]);

  const displayedGifs = useMemo(() => {
    if (gifCategory !== "Favorites") return gifItems;
    const q = trimmedGifQuery.toLowerCase();
    if (!q) return gifFavorites;
    return gifFavorites.filter((g) =>
      `${g.title} ${g.tags} ${g.category}`.toLowerCase().includes(q),
    );
  }, [gifCategory, gifFavorites, gifItems, trimmedGifQuery]);

  const displayedStickers = useMemo(() => {
    if (stickerCategory !== "Favorites") return stickerItems;
    const q = stickerQuery.trim().toLowerCase();
    if (!q) return stickerFavorites;
    return stickerFavorites.filter((s) =>
      `${s.title} ${s.tags}`.toLowerCase().includes(q),
    );
  }, [stickerCategory, stickerFavorites, stickerItems, stickerQuery]);

  const favGifUrls = useMemo(() => new Set(gifFavorites.map((f) => f.url)), [gifFavorites]);
  const favStickerUrls = useMemo(
    () => new Set(stickerFavorites.map((f) => f.url)),
    [stickerFavorites],
  );

  return (
    <div
      className="rchat-popover rchat-popover--expression"
      role="dialog"
      aria-label="Emoji, GIFs, and Stickers"
    >
      <div className="rchat-exp-head">
        <div className="rchat-exp-modes" role="tablist" aria-label="Expression type">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "gifs"}
            className={`rchat-exp-mode${tab === "gifs" ? " is-active" : ""}`}
            onClick={() => selectTab("gifs")}
          >
            GIFs
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "stickers"}
            className={`rchat-exp-mode${tab === "stickers" ? " is-active" : ""}`}
            onClick={() => selectTab("stickers")}
          >
            Stickers
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "emoji"}
            className={`rchat-exp-mode${tab === "emoji" ? " is-active" : ""}`}
            onClick={() => selectTab("emoji")}
          >
            Emoji
          </button>
        </div>
        <button
          type="button"
          className="rchat-popover__close"
          aria-label="Close expression picker"
          onClick={onClose}
        >
          <CloseIcon size={14} />
        </button>
      </div>

      {tab === "gifs" && (
        <>
          <div className="rchat-popover__search">
            <div className="rchat-search-box">
              <SearchMiniIcon />
              <input
                ref={gifSearchRef}
                type="text"
                className="rchat-search-box__input"
                placeholder="Search GIFs or paste https:// GIF link…"
                value={gifQuery}
                onChange={(e) => setGifQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && isDirectGifUrl) {
                    e.preventDefault();
                    onSendGifUrl(trimmedGifQuery);
                  }
                }}
              />
              {isDirectGifUrl && (
                <button
                  type="button"
                  className="rchat-search-box__send"
                  onClick={() => onSendGifUrl(trimmedGifQuery)}
                >
                  Send link
                </button>
              )}
            </div>
          </div>

          <CategoryChips
            items={GIF_CATEGORIES}
            active={gifCategory}
            onSelect={setGifCategory}
            ariaLabel="GIF categories"
          />

          <div className="rchat-popover__body">
            {isDirectGifUrl ? (
              <p className="rchat-popover__empty">
                Press Enter or click &ldquo;Send link&rdquo; to post this GIF URL.
              </p>
            ) : gifLoading ? (
              <p className="rchat-popover__empty">Searching GIFs…</p>
            ) : displayedGifs.length === 0 ? (
              <p className="rchat-popover__empty">
                {gifCategory === "Favorites"
                  ? "Star any GIF to pin it to Favorites."
                  : "No GIFs found. Try another keyword."}
              </p>
            ) : (
              <>
                <div className="rchat-gif-grid">
                  {displayedGifs.map((gif) => {
                    const starred = favGifUrls.has(gif.url);
                    return (
                      <div key={`${gif.id}-${gif.url}`} className="rchat-gif-card">
                        <button
                          type="button"
                          className="rchat-gif-card__pick"
                          title={gif.title}
                          onClick={() => onPickGif(gif)}
                        >
                          <img
                            src={gif.previewUrl || gif.url}
                            alt={gif.title}
                            loading="lazy"
                            decoding="async"
                          />
                          <span className="rchat-gif-card__label">{gif.title}</span>
                        </button>
                        <button
                          type="button"
                          className={`rchat-gif-card__fav${starred ? " is-fav" : ""}`}
                          aria-label={
                            starred
                              ? `Remove ${gif.title} from favorites`
                              : `Save ${gif.title} to favorites`
                          }
                          title={starred ? "Remove favorite" : "Favorite"}
                          onClick={(e) => {
                            e.stopPropagation();
                            setGifFavorites(toggleFavoriteGif(gif));
                          }}
                        >
                          <StarIcon filled={starred} />
                        </button>
                      </div>
                    );
                  })}
                </div>
                {gifHasMore && gifCategory !== "Favorites" && (
                  <button
                    type="button"
                    className="rchat-popover__more"
                    disabled={gifLoadingMore}
                    onClick={() => setGifPage((p) => p + 1)}
                  >
                    {gifLoadingMore ? "Loading…" : "Load more GIFs"}
                  </button>
                )}
              </>
            )}
          </div>
        </>
      )}

      {tab === "stickers" && (
        <>
          <div className="rchat-popover__search">
            <div className="rchat-search-box">
              <SearchMiniIcon />
              <input
                ref={stickerSearchRef}
                type="text"
                className="rchat-search-box__input"
                placeholder="Search stickers…"
                value={stickerQuery}
                onChange={(e) => setStickerQuery(e.target.value)}
              />
            </div>
          </div>

          <CategoryChips
            items={STICKER_CATEGORIES}
            active={stickerCategory}
            onSelect={setStickerCategory}
            ariaLabel="Sticker packs"
          />

          <div className="rchat-popover__body">
            {stickerLoading ? (
              <p className="rchat-popover__empty">Loading sticker packs…</p>
            ) : displayedStickers.length === 0 ? (
              <p className="rchat-popover__empty">
                {stickerCategory === "Favorites"
                  ? "Star any sticker to pin it to Favorites."
                  : "No stickers match your search."}
              </p>
            ) : (
              <>
                <div className="rchat-sticker-grid">
                  {displayedStickers.map((s) => {
                    const starred = favStickerUrls.has(s.url);
                    return (
                      <div key={`${s.id}-${s.url}`} className="rchat-sticker-card-wrap">
                        <button
                          type="button"
                          className="rchat-sticker-card"
                          title={s.title}
                          aria-label={s.title}
                          onClick={() => onPickSticker({ title: s.title, url: s.url })}
                        >
                          <img
                            src={s.previewUrl || s.url}
                            alt={s.title}
                            loading="lazy"
                            decoding="async"
                          />
                        </button>
                        <button
                          type="button"
                          className={`rchat-gif-card__fav${starred ? " is-fav" : ""}`}
                          aria-label={
                            starred
                              ? `Remove ${s.title} from favorites`
                              : `Save ${s.title} to favorites`
                          }
                          title={starred ? "Remove favorite" : "Favorite"}
                          onClick={(e) => {
                            e.stopPropagation();
                            setStickerFavorites(toggleFavoriteSticker(s));
                          }}
                        >
                          <StarIcon filled={starred} />
                        </button>
                      </div>
                    );
                  })}
                </div>
                {stickerHasMore && stickerCategory !== "Favorites" && (
                  <button
                    type="button"
                    className="rchat-popover__more"
                    disabled={stickerLoadingMore}
                    onClick={() => setStickerPage((p) => p + 1)}
                  >
                    {stickerLoadingMore ? "Loading…" : "Load more stickers"}
                  </button>
                )}
              </>
            )}
          </div>
        </>
      )}

      {tab === "emoji" && (
        <div className="rchat-exp-emoji">
          <EmojiPicker
            emojiStyle={EmojiStyle.NATIVE}
            theme={isDark ? Theme.DARK : Theme.LIGHT}
            width="100%"
            height="100%"
            lazyLoadEmojis
            skinTonesDisabled={false}
            searchPlaceHolder="Search emoji…"
            previewConfig={{ showPreview: false }}
            onEmojiClick={(emojiData) => onPickEmoji(emojiData.emoji)}
          />
        </div>
      )}
    </div>
  );
}

/* ───────────── Reaction Picker ───────────── */

interface ReactionPickerProps {
  onPickReaction: (reaction: { key: string; label: string; url: string }) => void;
  onClose: () => void;
}

export function ReactionPickerPopover({
  onPickReaction,
  onClose,
}: ReactionPickerProps) {
  const [query, setQuery] = useState("");
  const [internetEmotes, setInternetEmotes] = useState<RefChatStickerItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const ctrl = new AbortController();
    const timer = window.setTimeout(async () => {
      setLoading(true);
      try {
        const params = new URLSearchParams();
        if (query.trim()) params.set("q", query.trim());
        params.set("category", "Memes");
        const res = await getJson<{ items?: RefChatStickerItem[] }>(
          `/api/chat/ref/stickers?${params.toString()}`,
          { signal: ctrl.signal },
        );
        if (!ctrl.signal.aborted) {
          setInternetEmotes(Array.isArray(res.items) ? res.items.slice(0, 24) : []);
        }
      } catch {
        if (!ctrl.signal.aborted) setInternetEmotes([]);
      } finally {
        if (!ctrl.signal.aborted) setLoading(false);
      }
    }, query.trim() ? 220 : 0);

    return () => {
      window.clearTimeout(timer);
      ctrl.abort();
    };
  }, [query]);

  return (
    <div className="rchat-react-popover" role="dialog" aria-label="Add reaction">
      <div className="rchat-react-popover__head">
        <span>Reactions</span>
        <button type="button" className="rchat-popover__close" aria-label="Close reactions" onClick={onClose}>
          <CloseIcon size={11} />
        </button>
      </div>
      <div className="rchat-react-popover__grid">
        {DISCORD_QUICK_REACTIONS.map((opt) => (
          <button
            key={opt.key}
            type="button"
            className="rchat-react-popover__btn"
            title={opt.label}
            aria-label={`React with ${opt.label}`}
            onClick={() => onPickReaction(opt)}
          >
            <img src={opt.url} alt="" width={20} height={20} loading="lazy" decoding="async" />
          </button>
        ))}
      </div>

      <div className="rchat-react-popover__divider" />
      <input
        type="text"
        className="rchat-react-popover__search"
        placeholder="Search internet emotes…"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <div className="rchat-react-popover__emotes">
        {loading ? (
          <span className="rchat-react-popover__status">Loading emotes…</span>
        ) : internetEmotes.length === 0 ? (
          <span className="rchat-react-popover__status">No emotes found</span>
        ) : (
          internetEmotes.map((em) => {
            const safeKey = em.id.replace(/[^A-Za-z0-9:_-]/g, "_").slice(0, 60);
            return (
              <button
                key={em.id}
                type="button"
                className="rchat-react-popover__btn"
                title={em.title}
                aria-label={`React with ${em.title}`}
                onClick={() =>
                  onPickReaction({
                    key: safeKey,
                    label: em.title,
                    url: em.previewUrl || em.url,
                  })
                }
              >
                <img
                  src={em.previewUrl || em.url}
                  alt=""
                  width={22}
                  height={22}
                  loading="lazy"
                  decoding="async"
                />
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}

/* ───────────── Media Lightbox ───────────── */

interface ChatMediaLightboxProps {
  src: string;
  alt: string;
  onClose: () => void;
}

export function ChatMediaLightbox({ src, alt, onClose }: ChatMediaLightboxProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  if (typeof document === "undefined") return null;

  return createPortal(
    <div
      className="rchat-lightbox"
      role="dialog"
      aria-modal="true"
      aria-label={alt || "Chat image preview"}
      onClick={onClose}
    >
      <button
        type="button"
        className="rchat-lightbox__close"
        aria-label="Close image preview"
        onClick={onClose}
      >
        <CloseIcon size={18} />
      </button>
      <img
        className="rchat-lightbox__img"
        src={src}
        alt={alt || "Chat attachment"}
        onClick={(e) => e.stopPropagation()}
      />
    </div>,
    document.body,
  );
}

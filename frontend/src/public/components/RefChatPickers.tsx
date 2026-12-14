import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { getJson } from "../lib/api";
import {
  BUILTIN_REACTIONS,
  BUILTIN_STICKERS,
  GIF_CATEGORIES,
  loadFavoriteGifs,
  toggleFavoriteGif,
  type GifCategoryTab,
} from "../lib/chatCatalog";
import { safeAvatar } from "../lib/format";
import type {
  RefChatCatalogItem,
  RefChatGifItem,
  RefChatMentionUser,
} from "../lib/types";

export function GifBadgeIcon() {
  return (
    <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x={2.5} y={4.5} width={19} height={15} rx={3.5} />
      <path d="M9.5 9.5H7.2a1.2 1.2 0 0 0-1.2 1.2v2.6a1.2 1.2 0 0 0 1.2 1.2h1.6a.7.7 0 0 0 .7-.7v-1.4H8.2" />
      <line x1={12.5} y1={9.5} x2={12.5} y2={14.5} />
      <path d="M15.5 14.5v-5h2.8M15.5 12h2.1" />
    </svg>
  );
}

export function StickerIcon() {
  return (
    <svg width={17} height={17} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M15.5 3H6a3 3 0 0 0-3 3v12a3 3 0 0 0 3 3h12a3 3 0 0 0 3-3V8.5L15.5 3Z" />
      <path d="M15 3v4a2 2 0 0 0 2 2h4" />
      <circle cx={9.5} cy={11} r={0.8} fill="currentColor" />
      <circle cx={14.5} cy={11} r={0.8} fill="currentColor" />
      <path d="M9.5 15c.8.9 1.6 1.3 2.5 1.3s1.7-.4 2.5-1.3" />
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

/* ───────────── GIF Picker ───────────── */

interface GifPickerProps {
  onPickGif: (gif: RefChatGifItem) => void;
  onSendUrl: (url: string) => void;
  onClose: () => void;
}

export function GifPickerPopover({ onPickGif, onSendUrl, onClose }: GifPickerProps) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<GifCategoryTab>("Trending");
  const [items, setItems] = useState<RefChatGifItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [favorites, setFavorites] = useState<RefChatGifItem[]>(() => loadFavoriteGifs());
  const [urlInput, setUrlInput] = useState("");
  const [urlError, setUrlError] = useState("");
  const searchRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    searchRef.current?.focus();
  }, []);

  useEffect(() => {
    if (category === "Favorites") {
      setLoading(false);
      return;
    }
    const ctrl = new AbortController();
    const timer = window.setTimeout(async () => {
      setLoading(true);
      try {
        const params = new URLSearchParams();
        if (query.trim()) params.set("q", query.trim());
        if (category && category !== "Trending") params.set("category", category);
        const res = await getJson<{ items?: RefChatGifItem[] }>(
          `/api/chat/ref/gifs?${params.toString()}`,
          { signal: ctrl.signal },
        );
        if (!ctrl.signal.aborted) {
          setItems(Array.isArray(res.items) ? res.items : []);
        }
      } catch {
        if (!ctrl.signal.aborted) setItems([]);
      } finally {
        if (!ctrl.signal.aborted) setLoading(false);
      }
    }, query.trim() ? 220 : 0);

    return () => {
      window.clearTimeout(timer);
      ctrl.abort();
    };
  }, [query, category]);

  const displayedItems = useMemo(() => {
    if (category !== "Favorites") return items;
    const q = query.trim().toLowerCase();
    if (!q) return favorites;
    return favorites.filter((g) =>
      `${g.title} ${g.tags} ${g.category}`.toLowerCase().includes(q),
    );
  }, [category, favorites, items, query]);

  const favUrls = useMemo(() => new Set(favorites.map((f) => f.url)), [favorites]);

  const handleSubmitUrl = () => {
    const clean = urlInput.trim();
    if (!clean) return;
    if (!/^https:\/\//i.test(clean)) {
      setUrlError("Enter an https:// GIF or image URL");
      return;
    }
    setUrlError("");
    onSendUrl(clean);
  };

  return (
    <div className="rchat-popover rchat-popover--gifs" role="dialog" aria-label="GIF picker">
      <div className="rchat-popover__head">
        <span className="rchat-popover__title">GIFs</span>
        <button type="button" className="rchat-popover__close" aria-label="Close GIF menu" onClick={onClose}>
          <CloseIcon size={13} />
        </button>
      </div>

      <div className="rchat-popover__search">
        <input
          ref={searchRef}
          type="text"
          className="rchat-popover__input"
          placeholder="Search GIFs…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      <div className="rchat-popover__tabs" role="tablist" aria-label="GIF categories">
        {GIF_CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            role="tab"
            aria-selected={category === cat}
            className={`rchat-popover__tab${category === cat ? " is-active" : ""}`}
            onClick={() => setCategory(cat)}
          >
            {cat}
          </button>
        ))}
      </div>

      <div className="rchat-popover__body">
        {loading ? (
          <p className="rchat-popover__empty">Loading GIFs…</p>
        ) : displayedItems.length === 0 ? (
          <p className="rchat-popover__empty">
            {category === "Favorites"
              ? "Star any GIF to pin it to Favorites."
              : "No GIFs match your search."}
          </p>
        ) : (
          <div className="rchat-gif-grid">
            {displayedItems.map((gif) => {
              const starred = favUrls.has(gif.url);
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
                    aria-label={starred ? `Remove ${gif.title} from favorites` : `Save ${gif.title} to favorites`}
                    title={starred ? "Remove favorite" : "Favorite"}
                    onClick={(e) => {
                      e.stopPropagation();
                      setFavorites(toggleFavoriteGif(gif));
                    }}
                  >
                    <StarIcon filled={starred} />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="rchat-popover__url">
        <div className="rchat-popover__url-row">
          <input
            type="url"
            className="rchat-popover__input"
            placeholder="Paste https:// GIF link…"
            value={urlInput}
            onChange={(e) => {
              setUrlInput(e.target.value);
              if (urlError) setUrlError("");
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                handleSubmitUrl();
              }
            }}
          />
          <button
            type="button"
            className="rchat-popover__url-btn"
            disabled={!urlInput.trim()}
            onClick={handleSubmitUrl}
          >
            Send
          </button>
        </div>
        {urlError && <p className="rchat-popover__err">{urlError}</p>}
      </div>
    </div>
  );
}

/* ───────────── Sticker Picker ───────────── */

interface StickerPickerProps {
  customStickers: readonly RefChatCatalogItem[];
  onPickSticker: (sticker: { title: string; url: string }) => void;
  onClose: () => void;
}

export function StickerPickerPopover({
  customStickers,
  onPickSticker,
  onClose,
}: StickerPickerProps) {
  const [query, setQuery] = useState("");
  const searchRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    searchRef.current?.focus();
  }, []);

  const allStickers = useMemo(() => {
    const custom = customStickers.map((s) => ({
      key: `custom-${s.id}`,
      title: s.title,
      tags: s.tags,
      url: s.url,
      previewUrl: s.preview_url || s.url,
    }));
    const builtin = BUILTIN_STICKERS.map((s) => ({
      key: `builtin-${s.id}`,
      title: s.title,
      tags: s.title,
      url: s.url,
      previewUrl: s.url,
    }));
    return [...custom, ...builtin];
  }, [customStickers]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allStickers;
    return allStickers.filter((s) =>
      `${s.title} ${s.tags}`.toLowerCase().includes(q),
    );
  }, [allStickers, query]);

  return (
    <div className="rchat-popover rchat-popover--stickers" role="dialog" aria-label="Sticker picker">
      <div className="rchat-popover__head">
        <span className="rchat-popover__title">Stickers</span>
        <button type="button" className="rchat-popover__close" aria-label="Close sticker menu" onClick={onClose}>
          <CloseIcon size={13} />
        </button>
      </div>

      <div className="rchat-popover__search">
        <input
          ref={searchRef}
          type="text"
          className="rchat-popover__input"
          placeholder="Search stickers…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      <div className="rchat-popover__body">
        {filtered.length === 0 ? (
          <p className="rchat-popover__empty">No stickers match your search.</p>
        ) : (
          <div className="rchat-sticker-grid">
            {filtered.map((s) => (
              <button
                key={s.key}
                type="button"
                className="rchat-sticker-card"
                title={s.title}
                onClick={() => onPickSticker({ title: s.title, url: s.url })}
              >
                <img src={s.previewUrl} alt={s.title} loading="lazy" decoding="async" />
                <span>{s.title}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/* ───────────── Reaction Picker ───────────── */

interface ReactionPickerProps {
  customStickers: readonly RefChatCatalogItem[];
  onPickReaction: (reactionKey: string) => void;
  onClose: () => void;
}

export function ReactionPickerPopover({
  customStickers,
  onPickReaction,
  onClose,
}: ReactionPickerProps) {
  const options = useMemo(() => {
    const base = BUILTIN_REACTIONS.map((r) => ({
      key: r.key,
      label: r.label,
      url: r.url,
    }));
    const custom = customStickers.slice(0, 12).map((s) => ({
      key: `custom:${s.id}`,
      label: s.title,
      url: s.preview_url || s.url,
    }));
    return [...base, ...custom];
  }, [customStickers]);

  return (
    <div className="rchat-react-popover" role="dialog" aria-label="Add reaction">
      <div className="rchat-react-popover__head">
        <span>React</span>
        <button type="button" className="rchat-popover__close" aria-label="Close reactions" onClick={onClose}>
          <CloseIcon size={11} />
        </button>
      </div>
      <div className="rchat-react-popover__grid">
        {options.map((opt) => (
          <button
            key={opt.key}
            type="button"
            className="rchat-react-popover__btn"
            title={opt.label}
            aria-label={`React with ${opt.label}`}
            onClick={() => onPickReaction(opt.key)}
          >
            <img src={opt.url} alt="" width={20} height={20} loading="lazy" decoding="async" />
          </button>
        ))}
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

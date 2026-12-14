import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Link } from "react-router-dom";
import {
  IconArrowLeft,
  IconArrowRight,
  IconEdit,
  IconEyeOff,
  IconPlus,
  IconSliders,
} from "../components/admin/AdminIcons";
import { copyText } from "../hooks/useCopy";
import { useImgReady, usePosterReady } from "../hooks/useMediaReady";
import { usePageMeta } from "../hooks/usePageMeta";
import { useNextFrameReveal } from "../hooks/useReveal";
import { adminApi, getJson } from "../lib/api";
import {
  BlogRichText,
  DEFAULT_BLOG_REFERRALS,
  isInternalBlogUrl,
  isSafeBlogTarget,
  parseBlogAction,
  resolveBlogReferralTarget,
} from "../lib/blogFormat";
import { reduceMotion } from "../lib/format";
import {
  hasAdminPermission,
  type BlogItem,
  type BlogPageSettings,
  type BlogReferralLinks,
} from "../lib/types";
import { useSession } from "../state/session";
import { useUi } from "../state/ui";

const DEFAULT_SETTINGS: BlogPageSettings = {
  title: "Blog",
  accent: "",
  subtitle: "",
  columns: 3,
};

const BLOG_DATE_FMT = new Intl.DateTimeFormat("en-US", {
  month: "long",
  day: "numeric",
  year: "numeric",
});

export function formatBlogDate(ms?: number | null): { label: string; iso: string } | null {
  const n = Number(ms);
  if (!Number.isFinite(n) || n <= 0) return null;
  const d = new Date(n);
  if (Number.isNaN(d.getTime())) return null;
  return {
    label: BLOG_DATE_FMT.format(d),
    iso: d.toISOString().slice(0, 10),
  };
}

function BlogCardMedia({ item }: { item: BlogItem }) {
  const boxRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const posterImg = useImgReady(item.media_poster);
  const posterReady = usePosterReady(item.media_poster);
  const hasVideo = Boolean(item.media_video && !reduceMotion);

  useEffect(() => {
    const box = boxRef.current;
    const video = videoRef.current;
    if (!box || !video || !hasVideo) return;

    const card = box.closest<HTMLElement>(".blog-card");
    if (!card) return;

    video.loop = false;
    video.muted = true;
    let dir = 0;
    let gen = 0;
    let scrubRaf = 0;
    let onSeeked: (() => void) | null = null;

    const clearSeek = () => {
      if (!onSeeked) return;
      video.removeEventListener("seeked", onSeeked);
      onSeeked = null;
    };

    const live = (on: boolean) => {
      card.classList.toggle("is-live", on);
    };

    const ready = (): Promise<void> => {
      if (video.readyState >= 1) return Promise.resolve();
      video.preload = "auto";
      return new Promise((resolve) => {
        video.addEventListener("loadeddata", () => resolve(), { once: true });
        video.load();
      });
    };

    const halt = () => {
      dir = 0;
      gen += 1;
      cancelAnimationFrame(scrubRaf);
      clearSeek();
      video.pause();
      try {
        video.playbackRate = 1;
        video.currentTime = 0;
      } catch {
        /* ignore */
      }
      live(false);
    };

    const scrubBack = (id: number) => {
      cancelAnimationFrame(scrubRaf);
      clearSeek();
      video.pause();
      live(true);
      const frameMs = 1000 / 24;
      let cursor = video.currentTime;
      let last = performance.now();
      let acc = frameMs;

      const step = (now: number) => {
        if (id !== gen || dir !== -1) return;
        acc += now - last;
        last = now;
        if (acc < frameMs) {
          scrubRaf = requestAnimationFrame(step);
          return;
        }
        const frames = Math.min(2, Math.floor(acc / frameMs));
        acc -= frames * frameMs;
        cursor -= frames / 24;
        if (cursor <= 0.03) {
          halt();
          return;
        }
        const finish = () => {
          if (onSeeked !== finish) return;
          clearSeek();
          if (id !== gen || dir !== -1) return;
          scrubRaf = requestAnimationFrame(step);
        };
        onSeeked = finish;
        video.addEventListener("seeked", finish);
        try {
          video.currentTime = cursor;
        } catch {
          halt();
          return;
        }
        if (!video.seeking) finish();
      };
      scrubRaf = requestAnimationFrame(step);
    };

    const playForward = () => {
      const id = ++gen;
      dir = 1;
      cancelAnimationFrame(scrubRaf);
      clearSeek();
      ready()
        .then(() => {
          if (id !== gen) return;
          const dur = video.duration;
          if (Number.isFinite(dur) && video.currentTime >= dur - 0.05) {
            try {
              video.currentTime = 0;
            } catch {
              /* ignore */
            }
          }
          video.playbackRate = 1;
          return video.play();
        })
        .then(() => {
          if (id === gen && dir === 1) live(true);
        })
        .catch(() => {
          if (id === gen) live(false);
        });
    };

    const playBackward = () => {
      const id = ++gen;
      dir = -1;
      cancelAnimationFrame(scrubRaf);
      clearSeek();
      ready()
        .then(() => {
          if (id !== gen) return;
          if (video.currentTime <= 0.04) {
            halt();
            return;
          }
          scrubBack(id);
        })
        .catch(() => {
          if (id === gen) halt();
        });
    };

    const onEnded = () => {
      if (dir > 0) playBackward();
      else if (dir < 0) halt();
    };

    const onFocus = () => {
      if (!card.matches(":hover")) playForward();
    };

    video.addEventListener("ended", onEnded);
    card.addEventListener("pointerenter", playForward);
    card.addEventListener("focus", onFocus);

    return () => {
      cancelAnimationFrame(scrubRaf);
      clearSeek();
      video.removeEventListener("ended", onEnded);
      card.removeEventListener("pointerenter", playForward);
      card.removeEventListener("focus", onFocus);
    };
  }, [hasVideo, item.media_video]);

  return (
    <div ref={boxRef} className="blog-card__media">
      {!posterReady && <i className="skel-overlay skel-overlay--dark" aria-hidden="true" />}
      <img
        ref={posterImg.ref}
        className={`blog-card__img${!posterImg.ready ? " is-media-pending" : ""}`}
        src={item.media_poster}
        alt={item.title || ""}
        width={1280}
        height={720}
        loading="lazy"
        onLoad={posterImg.onLoad}
        onError={posterImg.onError}
      />
      {hasVideo && (
        <video
          ref={videoRef}
          muted
          playsInline
          preload="none"
          aria-hidden="true"
          poster={item.media_poster}
          src={item.media_video}
        />
      )}
    </div>
  );
}

function BlogCardTarget({
  item,
  referrals,
  className,
  themeAttr,
  children,
}: {
  item: BlogItem;
  referrals: BlogReferralLinks;
  className: string;
  themeAttr?: BlogItem["card_theme"];
  children: ReactNode;
}) {
  const { setChat, setChatMode, setDrawer, openAuthModal } = useUi();
  const rawUrl = item.cta_url.trim();
  const resolvedRef = resolveBlogReferralTarget(rawUrl, referrals);
  const url = resolvedRef || rawUrl;
  const action = parseBlogAction(url);
  if (action) {
    const runAction = () => {
      if (action.kind === "chat") {
        setChatMode("ref");
        setChat(true);
      }
      else if (action.kind === "login") openAuthModal("login");
      else if (action.kind === "register") openAuthModal("register");
      else if (action.kind === "menu") setDrawer(true);
      else if (action.kind === "copy") void copyText(action.code);
    };
    return (
      <button
        type="button"
        className={`${className}${themeAttr ? " blog-card--action" : ""}`}
        data-card-theme={themeAttr}
        onClick={runAction}
      >
        {children}
      </button>
    );
  }
  if (isInternalBlogUrl(url)) {
    return (
      <Link className={className} data-card-theme={themeAttr} to={url}>
        {children}
      </Link>
    );
  }
  return (
    <a
      className={className}
      data-card-theme={themeAttr}
      href={url}
      target="_blank"
      rel="noopener noreferrer"
    >
      {children}
    </a>
  );
}

function BlogCardWrapper({
  item,
  referrals,
  children,
}: {
  item: BlogItem;
  referrals: BlogReferralLinks;
  children: ReactNode;
}) {
  const rawUrl = item.cta_url.trim();
  const baseClass = "blog-card";
  if (!rawUrl || !isSafeBlogTarget(rawUrl)) {
    return (
      <div className={baseClass} data-card-theme={item.card_theme}>
        {children}
      </div>
    );
  }
  return (
    <BlogCardTarget
      item={item}
      referrals={referrals}
      className={baseClass}
      themeAttr={item.card_theme}
    >
      {children}
    </BlogCardTarget>
  );
}

export function BlogPage() {
  usePageMeta({ title: "Blog", pageClass: "site--blog" });

  const { account } = useSession();
  const { dataRev, bumpDataRev, openAdmin } = useUi();
  const [items, setItems] = useState<BlogItem[] | null>(null);
  const [settings, setSettings] = useState<BlogPageSettings>(DEFAULT_SETTINGS);
  const [referrals, setReferrals] = useState<BlogReferralLinks>(DEFAULT_BLOG_REFERRALS);
  const [error, setError] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);
  const revealed = useNextFrameReveal(items ? items.length : 0);

  useEffect(() => {
    const ctrl = new AbortController();
    setError(false);
    getJson<{
      blog?: BlogItem[];
      settings?: Partial<BlogPageSettings>;
      referrals?: Partial<BlogReferralLinks>;
    }>("/api/blog", {
      signal: ctrl.signal,
    })
      .then((res) => {
        if (ctrl.signal.aborted) return;
        setItems(Array.isArray(res.blog) ? res.blog : []);
        if (res.referrals && typeof res.referrals === "object") {
          setReferrals({ ...DEFAULT_BLOG_REFERRALS, ...res.referrals });
        }
        if (res.settings && typeof res.settings === "object") {
          const cols = Number(res.settings.columns);
          setSettings({
            title: typeof res.settings.title === "string" ? res.settings.title : DEFAULT_SETTINGS.title,
            accent:
              typeof res.settings.accent === "string" ? res.settings.accent : DEFAULT_SETTINGS.accent,
            subtitle:
              typeof res.settings.subtitle === "string"
                ? res.settings.subtitle
                : DEFAULT_SETTINGS.subtitle,
            columns: cols === 1 || cols === 2 || cols === 3 ? cols : 3,
          });
        }
      })
      .catch(() => {
        if (!ctrl.signal.aborted) {
          setError(true);
          setItems([]);
        }
      });
    return () => ctrl.abort();
  }, [dataRev]);

  const handleQuickMove = async (index: number, delta: -1 | 1) => {
    if (!items) return;
    const targetIndex = index + delta;
    if (targetIndex < 0 || targetIndex >= items.length) return;
    const next = [...items];
    const [moved] = next.splice(index, 1);
    next.splice(targetIndex, 0, moved);
    setBusyId(moved.id);
    setItems(next);
    try {
      await adminApi("/api/admin/blog/reorder", {
        method: "POST",
        body: { ids: next.map((c) => c.id) },
      });
      bumpDataRev();
    } catch {
      bumpDataRev();
    } finally {
      setBusyId(null);
    }
  };

  const handleQuickHide = async (item: BlogItem) => {
    setBusyId(item.id);
    try {
      await adminApi(`/api/admin/blog/${item.id}`, {
        method: "PATCH",
        body: { hidden: 1 },
      });
      bumpDataRev();
    } finally {
      setBusyId(null);
    }
  };

  const hasHeading = Boolean(settings.title.trim() || settings.accent.trim());
  const hasSubtitle = Boolean(settings.subtitle.trim());
  const isAdmin = hasAdminPermission(account, "blog");

  return (
    <section className="blog-section" aria-labelledby={hasHeading ? "blog-title" : undefined}>
      <div className="container">
        {(hasHeading || hasSubtitle || isAdmin) && (
          <header className="blog-head">
            <div className="blog-head__copy">
              {hasHeading && (
                <h1 className="blog-head__title" id="blog-title">
                  <img
                    className="blog-head__icon"
                    src="/img/icons/nav-chat.webp"
                    alt=""
                    width={18}
                    height={18}
                  />
                  <span className="blog-head__text">
                    {settings.title}
                    {settings.title && settings.accent ? " " : ""}
                    {settings.accent && <span className="blog-head__accent">{settings.accent}</span>}
                  </span>
                </h1>
              )}
              {hasSubtitle && <p className="blog-head__lead">{settings.subtitle}</p>}
            </div>
            {isAdmin && (
              <div className="blog-head__actions">
                <button
                  type="button"
                  className="blog-head__manage blog-head__manage--primary"
                  onClick={() => openAdmin({ tab: "blog", blogFocus: { mode: "create" } })}
                >
                  <IconPlus size={14} />
                  <span>New Card</span>
                </button>
                <button
                  type="button"
                  className="blog-head__manage"
                  onClick={() => openAdmin({ tab: "blog", blogFocus: { mode: "header" } })}
                >
                  <IconSliders size={14} />
                  <span>Page Header</span>
                </button>
                <button
                  type="button"
                  className="blog-head__manage"
                  onClick={() => openAdmin({ tab: "blog" })}
                >
                  <span>Blog Studio</span>
                </button>
              </div>
            )}
          </header>
        )}

        {items === null ? (
          <div className="blog-grid" data-cols={settings.columns} aria-label="Loading blog">
            {[0, 1, 2].map((i) => (
              <div key={i} className="blog-entry" aria-hidden="true">
                <div className="blog-card-stage">
                  <div className="blog-card blog-card--skeleton skel" />
                </div>
                <div className="blog-note blog-note--skeleton">
                  <span className="blog-note__skel-line blog-note__skel-line--date skel" />
                  <span className="blog-note__skel-line blog-note__skel-line--title skel" />
                  <span className="blog-note__skel-line skel" />
                  <span className="blog-note__skel-line blog-note__skel-line--short skel" />
                </div>
              </div>
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="blog-empty">
            <p>
              {error
                ? "Could not load channel blog right now. Please try again shortly."
                : "No blog posts yet. Check back soon."}
            </p>
          </div>
        ) : (
          <div
            className={`blog-grid${revealed ? " is-revealed" : ""}`}
            data-cols={settings.columns}
          >
            {items.map((item, idx) => {
              const hasTitle = Boolean(item.title.trim());
              const hasFootnote = Boolean(item.footnote.trim());
              const hasCardTarget = Boolean(item.cta_url.trim() && isSafeBlogTarget(item.cta_url));
              const hasLegacyCta = hasCardTarget;
              const dateInfo = formatBlogDate(item.published_at || item.created_at);
              const showBody = hasTitle || hasFootnote || hasLegacyCta;
              const busy = busyId === item.id;
              return (
                <article
                  key={item.id}
                  className="blog-entry"
                  style={{ "--reveal-i": idx } as CSSProperties}
                >
                  <div className="blog-card-stage">
                    <BlogCardWrapper item={item} referrals={referrals}>
                      <BlogCardMedia item={item} />
                    </BlogCardWrapper>

                    {isAdmin && (
                      <div className="blog-card-tools" aria-label="Admin quick actions">
                        <button
                          type="button"
                          className="blog-card-tool"
                          title="Move card left"
                          disabled={busy || idx === 0}
                          onClick={() => void handleQuickMove(idx, -1)}
                        >
                          <IconArrowLeft size={13} />
                        </button>
                        <button
                          type="button"
                          className="blog-card-tool"
                          title="Move card right"
                          disabled={busy || idx === items.length - 1}
                          onClick={() => void handleQuickMove(idx, 1)}
                        >
                          <IconArrowRight size={13} />
                        </button>
                        <button
                          type="button"
                          className="blog-card-tool blog-card-tool--label"
                          title="Edit card in Blog Studio"
                          disabled={busy}
                          onClick={() =>
                            openAdmin({ tab: "blog", blogFocus: { mode: "edit", id: item.id } })
                          }
                        >
                          <IconEdit size={13} />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          className="blog-card-tool"
                          title="Hide card from /blog/"
                          disabled={busy}
                          onClick={() => void handleQuickHide(item)}
                        >
                          <IconEyeOff size={13} />
                        </button>
                      </div>
                    )}
                  </div>

                  {showBody && (
                    <div className="blog-note">
                      {dateInfo && (
                        <time className="blog-note__date" dateTime={dateInfo.iso}>
                          {dateInfo.label}
                        </time>
                      )}
                      {hasTitle && (
                        <h2 className="blog-note__title">
                          {hasCardTarget ? (
                            <BlogCardTarget
                              item={item}
                              referrals={referrals}
                              className="blog-note__title-link"
                            >
                              {item.title}
                            </BlogCardTarget>
                          ) : (
                            item.title
                          )}
                        </h2>
                      )}
                      {(hasFootnote || hasLegacyCta) && (
                        <div className="blog-note__rich">
                          <BlogRichText
                            text={item.footnote}
                            fallbackCtaLabel={item.cta_label}
                            fallbackCtaUrl={item.cta_url}
                            referrals={referrals}
                          />
                        </div>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}

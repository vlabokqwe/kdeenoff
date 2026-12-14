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
import { reduceMotion } from "../lib/format";
import {
  isInternalNewsUrl,
  isSafeNewsTarget,
  NewsRichText,
  parseNewsAction,
} from "../lib/newsFormat";
import { hasAdminPermission, type NewsItem, type NewsPageSettings } from "../lib/types";
import { useSession } from "../state/session";
import { useUi } from "../state/ui";

const DEFAULT_SETTINGS: NewsPageSettings = {
  title: "Channel",
  accent: "news",
  subtitle: "",
  columns: 3,
};

function NewsCardMedia({ item }: { item: NewsItem }) {
  const boxRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const posterImg = useImgReady(item.media_poster);
  const posterReady = usePosterReady(item.media_poster);
  const hasVideo = Boolean(item.media_video && !reduceMotion);
  const hasTitle = Boolean(item.title.trim());

  useEffect(() => {
    const box = boxRef.current;
    const video = videoRef.current;
    if (!box || !video || !hasVideo) return;

    const card = box.closest<HTMLElement>(".news-card");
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
    <div ref={boxRef} className="news-card__media">
      {!posterReady && <i className="skel-overlay skel-overlay--dark" aria-hidden="true" />}
      <img
        ref={posterImg.ref}
        className={`news-card__img${!posterImg.ready ? " is-media-pending" : ""}`}
        src={item.media_poster}
        alt=""
        width={640}
        height={584}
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
      {hasTitle && (
        <>
          <div className="news-card__veil" aria-hidden="true" />
          <div className="news-card__foot">
            <h2 className="news-card__title">{item.title}</h2>
          </div>
        </>
      )}
    </div>
  );
}

function NewsCardWrapper({
  item,
  children,
}: {
  item: NewsItem;
  children: ReactNode;
}) {
  const { setChat, setDrawer, openAuthModal } = useUi();
  const url = item.cta_url.trim();
  const baseClass = "news-card";
  if (!url || !isSafeNewsTarget(url)) {
    return (
      <div className={baseClass} data-card-theme={item.card_theme}>
        {children}
      </div>
    );
  }
  const action = parseNewsAction(url);
  if (action) {
    const runAction = () => {
      if (action.kind === "chat") setChat(true);
      else if (action.kind === "login") openAuthModal("login");
      else if (action.kind === "register") openAuthModal("register");
      else if (action.kind === "menu") setDrawer(true);
      else if (action.kind === "copy") void copyText(action.code);
    };
    return (
      <button
        type="button"
        className={`${baseClass} news-card--action`}
        data-card-theme={item.card_theme}
        onClick={runAction}
      >
        {children}
      </button>
    );
  }
  if (isInternalNewsUrl(url)) {
    return (
      <Link className={baseClass} data-card-theme={item.card_theme} to={url}>
        {children}
      </Link>
    );
  }
  return (
    <a
      className={baseClass}
      data-card-theme={item.card_theme}
      href={url}
      target="_blank"
      rel="noopener noreferrer"
    >
      {children}
    </a>
  );
}

export function NewsPage() {
  usePageMeta({ title: "News", pageClass: "site--news" });

  const { account } = useSession();
  const { dataRev, bumpDataRev, openAdmin } = useUi();
  const [items, setItems] = useState<NewsItem[] | null>(null);
  const [settings, setSettings] = useState<NewsPageSettings>(DEFAULT_SETTINGS);
  const [error, setError] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);
  const revealed = useNextFrameReveal(items ? items.length : 0);

  useEffect(() => {
    const ctrl = new AbortController();
    setError(false);
    getJson<{ news?: NewsItem[]; settings?: Partial<NewsPageSettings> }>("/api/news", {
      signal: ctrl.signal,
    })
      .then((res) => {
        if (ctrl.signal.aborted) return;
        setItems(Array.isArray(res.news) ? res.news : []);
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
      await adminApi("/api/admin/news/reorder", {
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

  const handleQuickHide = async (item: NewsItem) => {
    setBusyId(item.id);
    try {
      await adminApi(`/api/admin/news/${item.id}`, {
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
  const isAdmin = hasAdminPermission(account, "news");

  return (
    <section className="news-section" aria-labelledby={hasHeading ? "news-title" : undefined}>
      <div className="container">
        {(hasHeading || hasSubtitle || isAdmin) && (
          <header className="section-head news-head">
            <div className="news-head__copy">
              {hasHeading && (
                <h1 className="title" id="news-title">
                  {settings.title}
                  {settings.title && settings.accent ? " " : ""}
                  {settings.accent && <span className="accent">{settings.accent}</span>}
                </h1>
              )}
              {hasSubtitle && <p className="lead">{settings.subtitle}</p>}
            </div>
            {isAdmin && (
              <div className="news-head__actions">
                <button
                  type="button"
                  className="news-head__manage news-head__manage--primary"
                  onClick={() => openAdmin({ tab: "news", newsFocus: { mode: "create" } })}
                >
                  <IconPlus size={14} />
                  <span>New Card</span>
                </button>
                <button
                  type="button"
                  className="news-head__manage"
                  onClick={() => openAdmin({ tab: "news", newsFocus: { mode: "header" } })}
                >
                  <IconSliders size={14} />
                  <span>Page Header</span>
                </button>
                <button
                  type="button"
                  className="news-head__manage"
                  onClick={() => openAdmin({ tab: "news" })}
                >
                  <span>News Studio</span>
                </button>
              </div>
            )}
          </header>
        )}

        {items === null ? (
          <div className="news-grid" data-cols={settings.columns} aria-label="Loading news">
            {[0, 1, 2].map((i) => (
              <div key={i} className="news-entry" aria-hidden="true">
                <div className="news-card news-card--skeleton skel" />
                <div className="news-note news-note--skeleton">
                  <span className="news-note__skel-line skel" />
                  <span className="news-note__skel-line news-note__skel-line--short skel" />
                </div>
              </div>
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="news-empty">
            <p>
              {error
                ? "Could not load channel news right now. Please try again shortly."
                : "No channel announcements yet. Check back soon."}
            </p>
          </div>
        ) : (
          <div
            className={`news-grid${revealed ? " is-revealed" : ""}`}
            data-cols={settings.columns}
          >
            {items.map((item, idx) => {
              const hasFootnote = Boolean(item.footnote.trim());
              const hasLegacyCta = Boolean(item.cta_url.trim() && isSafeNewsTarget(item.cta_url));
              const busy = busyId === item.id;
              return (
                <article
                  key={item.id}
                  className="news-entry"
                  style={{ "--reveal-i": idx } as CSSProperties}
                >
                  <div className="news-card-stage">
                    <NewsCardWrapper item={item}>
                      <NewsCardMedia item={item} />
                    </NewsCardWrapper>

                    {isAdmin && (
                      <div className="news-card-tools" aria-label="Admin quick actions">
                        <button
                          type="button"
                          className="news-card-tool"
                          title="Move card left"
                          disabled={busy || idx === 0}
                          onClick={() => void handleQuickMove(idx, -1)}
                        >
                          <IconArrowLeft size={13} />
                        </button>
                        <button
                          type="button"
                          className="news-card-tool"
                          title="Move card right"
                          disabled={busy || idx === items.length - 1}
                          onClick={() => void handleQuickMove(idx, 1)}
                        >
                          <IconArrowRight size={13} />
                        </button>
                        <button
                          type="button"
                          className="news-card-tool news-card-tool--label"
                          title="Edit card in News Studio"
                          disabled={busy}
                          onClick={() =>
                            openAdmin({ tab: "news", newsFocus: { mode: "edit", id: item.id } })
                          }
                        >
                          <IconEdit size={13} />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          className="news-card-tool"
                          title="Hide card from /news/"
                          disabled={busy}
                          onClick={() => void handleQuickHide(item)}
                        >
                          <IconEyeOff size={13} />
                        </button>
                      </div>
                    )}
                  </div>

                  {(hasFootnote || hasLegacyCta) && (
                    <div className="news-note">
                      <p className="news-note__text">
                        <NewsRichText
                          text={item.footnote}
                          fallbackCtaLabel={item.cta_label}
                          fallbackCtaUrl={item.cta_url}
                        />
                      </p>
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

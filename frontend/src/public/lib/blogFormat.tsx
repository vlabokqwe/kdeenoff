import {
  Fragment,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { Link } from "react-router-dom";
import { site } from "../../shared/site";
import { copyText } from "../hooks/useCopy";
import { useUi } from "../state/ui";
import {
  ctaVariantClass,
  extractLinksFromRichHtml,
  extractPlainTextFromBlog,
  isInternalBlogUrl,
  isRichHtmlBlog,
  isSafeBlogImageSrc,
  isSafeBlogTarget,
  legacyMarkdownToRichHtml,
  normalizeBlogTargetInput,
  parseBlogAction,
  REF_TARGET_RE,
  removeLinkInRichHtml,
  replaceLinkInRichHtml,
  sanitizeBlogHtml,
  styleAttrToReactCss,
  type BlogAction,
  type BlogCalloutTone,
  type BlogCtaVariant,
} from "./blogRichHtml";
import type { BlogReferralLinks } from "./types";

export {
  extractPlainTextFromBlog,
  isInternalBlogUrl,
  isSafeBlogTarget,
  normalizeBlogTargetInput,
  parseBlogAction,
  REF_TARGET_RE,
  type BlogAction,
  type BlogCalloutTone,
  type BlogCtaVariant,
};

const INLINE_LINK_RE = /\[([^\]\n]{1,120})\]\(([^)\s]{1,300})\)/g;

const DEFAULT_EMPIREDROP_URL =
  site.partners.find((p) => p.id === "empiredrop")?.url || "https://empiredrop.com/c/KDEENOFF";
const DEFAULT_PARTNER_NAME = site.partners[0]?.name || "500 Casino";

export const DEFAULT_BLOG_REFERRALS: BlogReferralLinks = {
  promoCode: site.promoCode,
  partnerName: DEFAULT_PARTNER_NAME,
  partnerUrl: site.referralUrl,
  empiredropUrl: DEFAULT_EMPIREDROP_URL,
  kickUrl: site.kickUrl,
  telegramUrl: site.telegramUrl,
};

export interface InlineLinkSegment {
  index: number;
  start: number;
  end: number;
  label: string;
  target: string;
  cta: boolean;
  ctaVariant?: BlogCtaVariant;
}

function parseLinkLabel(rawLabel: string): { label: string; cta: boolean; ctaVariant: BlogCtaVariant } {
  if (rawLabel.startsWith("!")) {
    const clean = rawLabel.slice(1).trim();
    return { label: clean || rawLabel, cta: Boolean(clean), ctaVariant: clean ? "cta" : "inline" };
  }
  if (/^btn:/i.test(rawLabel)) {
    const clean = rawLabel.slice(4).trim();
    return { label: clean || rawLabel, cta: Boolean(clean), ctaVariant: clean ? "cta" : "inline" };
  }
  return { label: rawLabel, cta: false, ctaVariant: "inline" };
}

export function resolveBlogReferralTarget(
  raw: string,
  referrals?: Partial<BlogReferralLinks>,
): string | null {
  const m = REF_TARGET_RE.exec(raw.trim());
  if (!m) return null;
  const key = m[1].toLowerCase();
  const merged = { ...DEFAULT_BLOG_REFERRALS, ...referrals };
  if (key === "empiredrop") return merged.empiredropUrl || DEFAULT_BLOG_REFERRALS.empiredropUrl;
  if (key === "partner" || key === "500" || key === "stake") {
    return merged.partnerUrl || DEFAULT_BLOG_REFERRALS.partnerUrl;
  }
  if (key === "kick") return merged.kickUrl || DEFAULT_BLOG_REFERRALS.kickUrl;
  if (key === "telegram") return merged.telegramUrl || DEFAULT_BLOG_REFERRALS.telegramUrl;
  return null;
}

export function describeBlogTarget(raw: string, referrals?: Partial<BlogReferralLinks>): string {
  const s = raw.trim();
  const refMatch = REF_TARGET_RE.exec(s);
  if (refMatch) {
    const key = refMatch[1].toLowerCase();
    const resolved = resolveBlogReferralTarget(s, referrals);
    if (key === "empiredrop") return `Referral: EmpireDrop (${resolved})`;
    if (key === "kick") return `Social: Kick (${resolved})`;
    if (key === "telegram") return `Social: Telegram (${resolved})`;
    return `Referral: ${referrals?.partnerName || DEFAULT_PARTNER_NAME} (${resolved})`;
  }
  const action = parseBlogAction(s);
  if (action) {
    if (action.kind === "chat") return "Button: Open Ref Chat";
    if (action.kind === "login") return "Button: Sign In";
    if (action.kind === "register") return "Button: Register";
    if (action.kind === "menu") return "Button: Open Menu";
    if (action.kind === "copy") return `Button: Copy ${action.code}`;
  }
  if (isInternalBlogUrl(s)) return `Page: ${s}`;
  if (/^https?:\/\//i.test(s)) return `External: ${s}`;
  return s;
}

export function extractInlineLinks(text: string): InlineLinkSegment[] {
  const source = String(text || "");
  if (isRichHtmlBlog(source)) {
    return extractLinksFromRichHtml(source);
  }
  const list: InlineLinkSegment[] = [];
  INLINE_LINK_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  let idx = 0;
  while ((m = INLINE_LINK_RE.exec(source))) {
    const { label, cta, ctaVariant } = parseLinkLabel(m[1]);
    const target = m[2];
    if (!isSafeBlogTarget(target)) continue;
    list.push({
      index: idx++,
      start: m.index,
      end: m.index + m[0].length,
      label,
      target,
      cta,
      ctaVariant,
    });
  }
  return list;
}

export function replaceInlineLinkAt(
  text: string,
  seg: InlineLinkSegment,
  nextLabel: string,
  nextTarget: string,
  nextCtaOrVariant?: boolean | BlogCtaVariant,
): string {
  if (isRichHtmlBlog(text)) {
    const variant: BlogCtaVariant | undefined =
      typeof nextCtaOrVariant === "string"
        ? nextCtaOrVariant
        : typeof nextCtaOrVariant === "boolean"
          ? nextCtaOrVariant
            ? "cta"
            : "inline"
          : seg.ctaVariant;
    return replaceLinkInRichHtml(text, seg.index, nextLabel, nextTarget, variant);
  }
  const cleaned = nextLabel.replace(/[\[\]\r\n]/g, "").trim();
  const display = cleaned.replace(/^!/, "").replace(/^btn:/i, "").trim() || seg.label;
  const useCta =
    typeof nextCtaOrVariant === "string"
      ? nextCtaOrVariant !== "inline"
      : nextCtaOrVariant !== undefined
        ? nextCtaOrVariant
        : seg.cta;
  const finalLabel = useCta ? `!${display}` : display;
  const cleanTarget = nextTarget.trim() || seg.target;
  return `${text.slice(0, seg.start)}[${finalLabel}](${cleanTarget})${text.slice(seg.end)}`;
}

export function removeInlineLinkAt(text: string, seg: InlineLinkSegment): string {
  if (isRichHtmlBlog(text)) {
    return removeLinkInRichHtml(text, seg.index);
  }
  return `${text.slice(0, seg.start)}${seg.label}${text.slice(seg.end)}`;
}

function ExternalMicroIcon() {
  return (
    <svg
      className="blog-inline-link__icon"
      width={11}
      height={11}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M7 17 17 7" />
      <path d="M8 7h9v9" />
    </svg>
  );
}

function CopyMicroIcon({ copied }: { copied: boolean }) {
  if (copied) {
    return (
      <svg
        className="blog-inline-link__icon"
        width={11}
        height={11}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2.7}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        focusable="false"
      >
        <polyline points="20 6 9 17 4 12" />
      </svg>
    );
  }
  return (
    <svg
      className="blog-inline-link__icon"
      width={11}
      height={11}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.3}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <rect x={9} y={9} width={13} height={13} rx={2} ry={2} />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </svg>
  );
}

function ActionInlineButton({
  label,
  action,
  ctaVariant,
  customStyle,
  children,
}: {
  label: string;
  action: BlogAction;
  ctaVariant: BlogCtaVariant;
  customStyle?: CSSProperties;
  children?: ReactNode;
}) {
  const { setChat, setChatMode, setDrawer, openAuthModal } = useUi();
  const [copied, setCopied] = useState(false);
  const timer = useRef(0);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const handleClick = () => {
    if (action.kind === "chat") {
      setChatMode("ref");
      setChat(true);
      return;
    }
    if (action.kind === "login") {
      openAuthModal("login");
      return;
    }
    if (action.kind === "register") {
      openAuthModal("register");
      return;
    }
    if (action.kind === "menu") {
      setDrawer(true);
      return;
    }
    if (action.kind === "copy") {
      void copyText(action.code);
      setCopied(true);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setCopied(false), 1600);
    }
  };

  const cls = [
    ctaVariantClass(ctaVariant),
    "blog-inline-link--btn",
    action.kind === "copy" ? "blog-inline-link--copy" : "",
    copied ? "is-copied" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <button
      type="button"
      className={cls}
      style={customStyle}
      onClick={handleClick}
      title={action.kind === "copy" ? `Copy ${action.code}` : describeBlogTarget(`action:${action.kind}`)}
    >
      <span>{copied && action.kind === "copy" ? `${label} (copied)` : children ?? label}</span>
      {action.kind === "copy" && <CopyMicroIcon copied={copied} />}
    </button>
  );
}

function renderInlineTarget(
  key: string,
  rawLabel: string,
  rawTarget: string,
  preview: boolean,
  referrals?: Partial<BlogReferralLinks>,
  options?: {
    variant?: BlogCtaVariant;
    customStyle?: CSSProperties;
    children?: ReactNode;
  },
): ReactNode {
  const parsed = parseLinkLabel(rawLabel);
  const label = parsed.label;
  const ctaVariant: BlogCtaVariant = options?.variant || parsed.ctaVariant;
  const customStyle = options?.customStyle;
  const content = options?.children ?? label;

  const resolvedRef = resolveBlogReferralTarget(rawTarget, referrals);
  const target = resolvedRef || rawTarget.trim();
  const isExternal = !isInternalBlogUrl(target) && !parseBlogAction(target);
  const baseClass = [
    ctaVariantClass(ctaVariant),
    isExternal ? "blog-inline-link--ext" : "",
  ]
    .filter(Boolean)
    .join(" ");

  if (preview) {
    const action = parseBlogAction(target);
    return (
      <span
        key={key}
        className={`${baseClass}${action?.kind === "copy" ? " blog-inline-link--copy" : ""}`}
        style={customStyle}
        title={describeBlogTarget(rawTarget, referrals)}
      >
        <span>{content}</span>
        {isExternal && <ExternalMicroIcon />}
        {action?.kind === "copy" && <CopyMicroIcon copied={false} />}
      </span>
    );
  }

  const action = parseBlogAction(target);
  if (action) {
    return (
      <ActionInlineButton
        key={key}
        label={label}
        action={action}
        ctaVariant={ctaVariant}
        customStyle={customStyle}
      >
        {content}
      </ActionInlineButton>
    );
  }
  if (isInternalBlogUrl(target)) {
    return (
      <Link key={key} className={baseClass} style={customStyle} to={target}>
        <span>{content}</span>
      </Link>
    );
  }
  return (
    <a
      key={key}
      className={baseClass}
      style={customStyle}
      href={target}
      target="_blank"
      rel="noopener noreferrer"
    >
      <span>{content}</span>
      <ExternalMicroIcon />
    </a>
  );
}

function renderDomNode(
  node: Node,
  key: string,
  preview: boolean,
  referrals: Partial<BlogReferralLinks> | undefined,
  onLinkFound: () => void,
): ReactNode {
  if (node.nodeType === Node.TEXT_NODE) {
    return node.textContent || "";
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return null;

  const el = node as HTMLElement;
  const tag = el.tagName.toLowerCase();
  const style = styleAttrToReactCss(el.getAttribute("style") || "");
  const hasStyle = Object.keys(style).length > 0;

  if (tag === "br") return <br key={key} />;

  if (tag === "hr") {
    const hrKind = el.getAttribute("data-hr") || undefined;
    return <hr key={key} className="blog-rich-hr" data-hr={hrKind} />;
  }

  if (tag === "img") {
    const src = (el.getAttribute("src") || "").trim();
    if (!isSafeBlogImageSrc(src)) return null;
    const alt = el.getAttribute("alt") || "";
    const w = el.getAttribute("data-width") || "100";
    const align = el.getAttribute("data-align") || "center";
    return (
      <img
        key={key}
        className="blog-rich-img"
        src={src}
        alt={alt}
        data-width={w}
        data-align={align}
        loading="lazy"
      />
    );
  }

  const renderChildren = () =>
    Array.from(el.childNodes).map((child, idx) =>
      renderDomNode(child, `${key}-${idx}`, preview, referrals, onLinkFound),
    );

  if (tag === "a") {
    const target = normalizeBlogTargetInput(
      el.getAttribute("data-blog-target") || el.getAttribute("href") || "",
    );
    const rawLabel = (el.textContent || "").trim();
    if (!isSafeBlogTarget(target)) {
      return <Fragment key={key}>{renderChildren()}</Fragment>;
    }
    onLinkFound();
    const rawVariant = (el.getAttribute("data-blog-cta") || "").trim().toLowerCase();
    const variant: BlogCtaVariant =
      rawVariant === "cta" || rawVariant === "amber" || rawVariant === "outline"
        ? rawVariant
        : "inline";
    return renderInlineTarget(key, rawLabel, target, preview, referrals, {
      variant,
      customStyle: hasStyle ? style : undefined,
      children: renderChildren(),
    });
  }

  if (tag === "p") {
    const lead = el.getAttribute("data-lead") === "1" ? "1" : undefined;
    const small = el.getAttribute("data-small") === "1" ? "1" : undefined;
    return (
      <p
        key={key}
        className="blog-note__text"
        data-lead={lead}
        data-small={small}
        style={hasStyle ? style : undefined}
      >
        {renderChildren()}
      </p>
    );
  }

  if (tag === "h1") {
    return (
      <h1 key={key} className="blog-rich-h1" style={hasStyle ? style : undefined}>
        {renderChildren()}
      </h1>
    );
  }
  if (tag === "h2") {
    return (
      <h2 key={key} className="blog-rich-h2" style={hasStyle ? style : undefined}>
        {renderChildren()}
      </h2>
    );
  }
  if (tag === "h3") {
    return (
      <h3 key={key} className="blog-rich-heading" style={hasStyle ? style : undefined}>
        {renderChildren()}
      </h3>
    );
  }
  if (tag === "h4") {
    return (
      <h4 key={key} className="blog-rich-h4" style={hasStyle ? style : undefined}>
        {renderChildren()}
      </h4>
    );
  }
  if (tag === "blockquote") {
    const tone = el.getAttribute("data-tone") || undefined;
    return (
      <blockquote
        key={key}
        className="blog-rich-quote"
        data-tone={tone}
        style={hasStyle ? style : undefined}
      >
        {renderChildren()}
      </blockquote>
    );
  }
  if (tag === "ul") {
    return (
      <ul key={key} className="blog-rich-list" style={hasStyle ? style : undefined}>
        {renderChildren()}
      </ul>
    );
  }
  if (tag === "ol") {
    return (
      <ol key={key} className="blog-rich-olist" style={hasStyle ? style : undefined}>
        {renderChildren()}
      </ol>
    );
  }
  if (tag === "li") {
    return (
      <li key={key} style={hasStyle ? style : undefined}>
        {renderChildren()}
      </li>
    );
  }
  if (tag === "strong") {
    return (
      <strong key={key} className="blog-inline-strong" style={hasStyle ? style : undefined}>
        {renderChildren()}
      </strong>
    );
  }
  if (tag === "em") {
    return (
      <em key={key} className="blog-inline-em" style={hasStyle ? style : undefined}>
        {renderChildren()}
      </em>
    );
  }
  if (tag === "u") {
    return (
      <u key={key} className="blog-inline-u" style={hasStyle ? style : undefined}>
        {renderChildren()}
      </u>
    );
  }
  if (tag === "s") {
    return (
      <s key={key} className="blog-inline-s" style={hasStyle ? style : undefined}>
        {renderChildren()}
      </s>
    );
  }
  if (tag === "mark") {
    return (
      <mark key={key} className="blog-inline-mark" style={hasStyle ? style : undefined}>
        {renderChildren()}
      </mark>
    );
  }
  if (tag === "code") {
    return (
      <code key={key} className="blog-inline-code" style={hasStyle ? style : undefined}>
        {renderChildren()}
      </code>
    );
  }
  if (tag === "span") {
    return (
      <span
        key={key}
        className={style.backgroundColor ? "blog-inline-bg" : undefined}
        style={hasStyle ? style : undefined}
      >
        {renderChildren()}
      </span>
    );
  }

  return <Fragment key={key}>{renderChildren()}</Fragment>;
}

export function BlogRichText({
  text,
  fallbackCtaLabel = "",
  fallbackCtaUrl = "",
  referrals,
  preview = false,
}: {
  text: string;
  fallbackCtaLabel?: string;
  fallbackCtaUrl?: string;
  referrals?: Partial<BlogReferralLinks>;
  preview?: boolean;
}) {
  const source = String(text || "");
  const fallbackUrl = fallbackCtaUrl.trim();
  const fallbackLabel = fallbackCtaLabel.trim();

  const sanitizedHtml = useMemo(() => {
    if (!source.trim()) return "";
    return isRichHtmlBlog(source) ? sanitizeBlogHtml(source) : legacyMarkdownToRichHtml(source);
  }, [source]);

  // Legacy compatibility: if a card has cta_url and plain single-paragraph text without markup,
  // highlight matching label words inline.
  if (
    fallbackUrl &&
    isSafeBlogTarget(fallbackUrl) &&
    fallbackLabel &&
    !isRichHtmlBlog(source) &&
    !source.includes("\n")
  ) {
    const hasMarkup =
      INLINE_LINK_RE.test(source) || /\*\*[^*\n]+\*\*|==[^=\n]+==|`[^`\n]+`|\*[^*\n]+\*/.test(source);
    INLINE_LINK_RE.lastIndex = 0;
    if (!hasMarkup) {
      const lower = source.toLowerCase();
      const needle = fallbackLabel.toLowerCase();
      const hit = lower.indexOf(needle);
      if (hit !== -1) {
        const before = source.slice(0, hit);
        const exact = source.slice(hit, hit + fallbackLabel.length);
        const after = source.slice(hit + fallbackLabel.length);
        return (
          <p className="blog-note__text">
            {before}
            {renderInlineTarget("fb-match", exact, fallbackUrl, preview, referrals)}
            {after}
          </p>
        );
      }
    }
  }

  let hasInlineLinks = false;
  const markLink = () => {
    hasInlineLinks = true;
  };

  let renderedBlocks: ReactNode[] = [];
  if (sanitizedHtml && typeof DOMParser !== "undefined") {
    const doc = new DOMParser().parseFromString(sanitizedHtml, "text/html");
    renderedBlocks = Array.from(doc.body.childNodes).map((node, idx) =>
      renderDomNode(node, `blk-${idx}`, preview, referrals, markLink),
    );
  }

  if (!hasInlineLinks && fallbackUrl && isSafeBlogTarget(fallbackUrl)) {
    if (!sanitizedHtml) {
      const label = fallbackLabel || "Learn more";
      return (
        <p className="blog-note__text">
          {renderInlineTarget("fb-only", label, fallbackUrl, preview, referrals)}
        </p>
      );
    }
    if (fallbackLabel) {
      return (
        <>
          {renderedBlocks}
          <p className="blog-note__text">
            {renderInlineTarget("fb-tail", fallbackLabel, fallbackUrl, preview, referrals)}
          </p>
        </>
      );
    }
  }

  return <>{renderedBlocks}</>;
}

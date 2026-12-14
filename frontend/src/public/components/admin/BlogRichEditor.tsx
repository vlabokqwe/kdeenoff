import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type ClipboardEvent,
  type KeyboardEvent,
} from "react";
import { describeBlogTarget } from "../../lib/blogFormat";
import {
  BLOG_COLOR_SHADE_GRID,
  BLOG_FONT_FAMILIES,
  BLOG_FONT_SIZES,
  BLOG_FONT_WEIGHTS,
  BLOG_HIGHLIGHT_PRESETS,
  BLOG_TEXT_COLOR_PRESETS,
  blogContentToEditableHtml,
  extractLinksFromRichHtml,
  extractPlainTextFromBlog,
  isRichHtmlBlog,
  isSafeBlogTarget,
  legacyMarkdownToRichHtml,
  normalizeBlogTargetInput,
  sanitizeBlogHtml,
  sanitizeCssColor,
  type BlogCalloutTone,
  type BlogCtaVariant,
  type BlogFontFamilyId,
  type BlogHrStyle,
} from "../../lib/blogRichHtml";
import {
  IconAlignCenter,
  IconAlignJustify,
  IconAlignLeft,
  IconAlignRight,
  IconBold,
  IconCheck,
  IconCode,
  IconCopy,
  IconDivider,
  IconEraser,
  IconExternal,
  IconImage,
  IconItalic,
  IconLink,
  IconList,
  IconListOrdered,
  IconMaximize,
  IconMinimize,
  IconQuote,
  IconRedo,
  IconStrike,
  IconTextColor,
  IconUnderline,
  IconUndo,
  IconUnlink,
} from "./AdminIcons";
import type { AdminBoard, AdminRaffle, BlogReferralLinks, ToastKind } from "./adminTypes";
import {
  applyInlineStylePatch,
  clearSelectionFormatting,
  ensureParagraphStructure,
  getActiveAnchor,
  insertDividerAfterSelection,
  insertInlineImageBlock,
  insertOrUpdateLinkAtRange,
  inspectSelectionFormat,
  placeCaretAtEnd,
  setBlocksAlignment,
  setBlocksLineHeight,
  setBlockStyleKind,
  setCalloutToneOnSelection,
  toggleSemanticTag,
  transformTextCase,
  unwrapAnchorElement,
  type BlogBlockKind,
  type BlogTextAlign,
  type SelectionFormatState,
} from "./blogDomCommands";

const SITE_PAGE_DESTINATIONS: readonly { label: string; url: string }[] = [
  { label: "Leaderboards", url: "/leaderboards/" },
  { label: "Raffles", url: "/raffles/" },
  { label: "Bonuses", url: "/bonuses/" },
  { label: "Account", url: "/account/" },
  { label: "Home", url: "/" },
];

const SIZE_STEPS = [10, 11, 12, 13, 14, 15, 16, 18, 20, 22, 24, 28, 32, 36, 42, 48, 56, 64] as const;
const RECENT_COLORS_KEY = "kdeenoff-blog-recent-colors";

const CALLOUT_TONES: readonly { id: BlogCalloutTone; label: string; color: string }[] = [
  { id: "indigo", label: "Indigo", color: "#5b4dff" },
  { id: "sky", label: "Sky", color: "#2eb6ff" },
  { id: "aqua", label: "Aqua", color: "#12b5a6" },
  { id: "amber", label: "Amber", color: "#f6af16" },
  { id: "coral", label: "Coral", color: "#ff5d3a" },
];

function readRecentColors(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_COLORS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((c): c is string => typeof c === "string" && Boolean(sanitizeCssColor(c))).slice(0, 8);
  } catch {
    return [];
  }
}

function saveRecentColor(color: string): string[] {
  const clean = sanitizeCssColor(color);
  if (!clean) return readRecentColors();
  const next = [clean, ...readRecentColors().filter((c) => c.toLowerCase() !== clean.toLowerCase())].slice(0, 8);
  try {
    localStorage.setItem(RECENT_COLORS_KEY, JSON.stringify(next));
  } catch {
    /* ignore */
  }
  return next;
}

function toHexInputFallback(color: string, fallback = "#5b4dff"): string {
  const s = color.trim();
  if (/^#[0-9a-f]{6}$/i.test(s)) return s;
  if (/^#[0-9a-f]{3}$/i.test(s)) {
    return `#${s[1]}${s[1]}${s[2]}${s[2]}${s[3]}${s[3]}`;
  }
  const rgb = /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})/i.exec(s);
  if (rgb) {
    const hex = (n: string) => Math.max(0, Math.min(255, Number(n))).toString(16).padStart(2, "0");
    return `#${hex(rgb[1])}${hex(rgb[2])}${hex(rgb[3])}`;
  }
  return fallback;
}

export interface BlogRichEditorProps {
  value: string;
  onChange: (nextHtml: string) => void;
  referrals: BlogReferralLinks;
  promoCode: string;
  boards: AdminBoard[];
  raffles: AdminRaffle[];
  expanded: boolean;
  onToggleExpanded: () => void;
  onUploadInlineImage: (file: File) => Promise<string | null>;
  notify: (text: string, kind?: ToastKind) => void;
}

type OpenPopover = "textColor" | "highlight" | "caseMenu" | "dividerMenu" | null;

export function BlogRichEditor({
  value,
  onChange,
  referrals,
  promoCode,
  boards,
  raffles,
  expanded,
  onToggleExpanded,
  onUploadInlineImage,
  notify,
}: BlogRichEditorProps) {
  const editorRef = useRef<HTMLDivElement | null>(null);
  const inlineImgInputRef = useRef<HTMLInputElement | null>(null);
  const popoverRootRef = useRef<HTMLDivElement | null>(null);

  const lastEmittedRef = useRef<string>(value);
  const savedRangeRef = useRef<Range | null>(null);
  const isComposingRef = useRef(false);
  const historyTimerRef = useRef<number>(0);

  const historyRef = useRef<{ stack: string[]; idx: number }>({ stack: [value], idx: 0 });
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);

  const [viewMode, setViewMode] = useState<"visual" | "source">("visual");
  const [openPopover, setOpenPopover] = useState<OpenPopover>(null);
  const [recentColors, setRecentColors] = useState<string[]>(readRecentColors);
  const [customTextHex, setCustomTextHex] = useState("#5b4dff");
  const [customHighlightHex, setCustomHighlightHex] = useState("#f6af16");
  const [uploadingInlineImg, setUploadingInlineImg] = useState(false);
  const [selectedImgEl, setSelectedImgEl] = useState<HTMLImageElement | null>(null);
  const [isEmptyCanvas, setIsEmptyCanvas] = useState(() => !extractPlainTextFromBlog(value) && !/<(?:hr|img)\b/i.test(value));

  const [fmt, setFmt] = useState<SelectionFormatState>({
    blockKind: "p",
    calloutTone: "indigo",
    fontFamily: "default",
    fontSizePx: 15,
    fontWeight: "500",
    bold: false,
    italic: false,
    underline: false,
    strike: false,
    code: false,
    textColor: "",
    highlightColor: "",
    textAlign: "left",
    lineHeight: "",
    activeLink: null,
  });

  // Link & CTA Builder panel state
  const [linkBuilderOpen, setLinkBuilderOpen] = useState(false);
  const [linkLabel, setLinkLabel] = useState("");
  const [linkTarget, setLinkTarget] = useState("/leaderboards/");
  const [linkVariant, setLinkVariant] = useState<BlogCtaVariant>("inline");
  const [editingAnchorEl, setEditingAnchorEl] = useState<HTMLAnchorElement | null>(null);

  const syncHistoryFlags = useCallback(() => {
    const h = historyRef.current;
    setCanUndo(h.idx > 0);
    setCanRedo(h.idx >= 0 && h.idx < h.stack.length - 1);
  }, []);

  const pushHistoryImmediate = useCallback(
    (snapshot: string) => {
      window.clearTimeout(historyTimerRef.current);
      const h = historyRef.current;
      if (h.stack[h.idx] === snapshot) return;
      const sliced = h.stack.slice(0, h.idx + 1);
      sliced.push(snapshot);
      if (sliced.length > 80) sliced.shift();
      historyRef.current = { stack: sliced, idx: sliced.length - 1 };
      syncHistoryFlags();
    },
    [syncHistoryFlags],
  );

  const pushHistoryDebounced = useCallback(
    (snapshot: string) => {
      window.clearTimeout(historyTimerRef.current);
      historyTimerRef.current = window.setTimeout(() => {
        pushHistoryImmediate(snapshot);
      }, 360);
    },
    [pushHistoryImmediate],
  );

  useEffect(() => () => window.clearTimeout(historyTimerRef.current), []);

  // Sync external value changes (initial open, card switch, source edit, Active Links panel edits)
  useEffect(() => {
    if (viewMode !== "visual") return;
    const el = editorRef.current;
    if (!el) return;
    if (value !== lastEmittedRef.current || !el.innerHTML.trim()) {
      const editable = blogContentToEditableHtml(value);
      el.innerHTML = editable;
      lastEmittedRef.current = value;
      setIsEmptyCanvas(!extractPlainTextFromBlog(value) && !/<(?:hr|img)\b/i.test(value));
      setSelectedImgEl(null);
      if (historyRef.current.stack[historyRef.current.idx] !== value) {
        historyRef.current = { stack: [value], idx: 0 };
        syncHistoryFlags();
      }
    }
  }, [value, viewMode, syncHistoryFlags]);

  // Track selection inside editor & inspect active styles
  useEffect(() => {
    const onSelectionChange = () => {
      if (viewMode !== "visual") return;
      const root = editorRef.current;
      if (!root) return;
      const sel = window.getSelection();
      if (!sel || sel.rangeCount === 0) return;
      const r = sel.getRangeAt(0);
      if (!root.contains(r.startContainer) || !root.contains(r.endContainer)) return;
      savedRangeRef.current = r.cloneRange();
      const nextFmt = inspectSelectionFormat(root, r);
      setFmt(nextFmt);
      if (nextFmt.textColor) setCustomTextHex(toHexInputFallback(nextFmt.textColor));
      if (nextFmt.highlightColor) setCustomHighlightHex(toHexInputFallback(nextFmt.highlightColor, "#f6af16"));
    };
    document.addEventListener("selectionchange", onSelectionChange);
    return () => document.removeEventListener("selectionchange", onSelectionChange);
  }, [viewMode]);

  // Dismiss popovers on outside mousedown
  useEffect(() => {
    if (!openPopover) return;
    const onDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && popoverRootRef.current?.contains(target)) return;
      if (target && target.closest(".kadm-word-popover")) return;
      setOpenPopover(null);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [openPopover]);

  const emitFromDom = useCallback(
    (debouncedHistory: boolean) => {
      const root = editorRef.current;
      if (!root) return;
      const clean = sanitizeBlogHtml(root.innerHTML);
      lastEmittedRef.current = clean;
      setIsEmptyCanvas(!clean);
      onChange(clean);
      if (debouncedHistory) pushHistoryDebounced(clean);
      else pushHistoryImmediate(clean);
    },
    [onChange, pushHistoryDebounced, pushHistoryImmediate],
  );

  const restoreSelection = useCallback((): Range | null => {
    const root = editorRef.current;
    if (!root) return null;
    root.focus();
    ensureParagraphStructure(root);
    const sel = window.getSelection();
    if (savedRangeRef.current && root.contains(savedRangeRef.current.startContainer)) {
      const r = savedRangeRef.current.cloneRange();
      if (sel) {
        sel.removeAllRanges();
        sel.addRange(r);
      }
      return r;
    }
    return placeCaretAtEnd(root);
  }, []);

  const runDomCommand = useCallback(
    (fn: (root: HTMLElement, range: Range) => Range | void) => {
      if (viewMode !== "visual") {
        setViewMode("visual");
        return;
      }
      const root = editorRef.current;
      if (!root) return;
      const range = restoreSelection();
      if (!range) return;
      const nextRange = fn(root, range) || range;
      if (nextRange && root.contains(nextRange.startContainer)) {
        savedRangeRef.current = nextRange.cloneRange();
        setFmt(inspectSelectionFormat(root, nextRange));
      }
      emitFromDom(false);
    },
    [emitFromDom, restoreSelection, viewMode],
  );

  const handleUndo = useCallback(() => {
    const h = historyRef.current;
    if (h.idx <= 0) return;
    const nextIdx = h.idx - 1;
    const snap = h.stack[nextIdx];
    historyRef.current = { ...h, idx: nextIdx };
    syncHistoryFlags();
    lastEmittedRef.current = snap;
    if (editorRef.current && viewMode === "visual") {
      editorRef.current.innerHTML = blogContentToEditableHtml(snap);
      const r = placeCaretAtEnd(editorRef.current);
      savedRangeRef.current = r.cloneRange();
      setFmt(inspectSelectionFormat(editorRef.current, r));
    }
    setIsEmptyCanvas(!snap);
    onChange(snap);
  }, [onChange, syncHistoryFlags, viewMode]);

  const handleRedo = useCallback(() => {
    const h = historyRef.current;
    if (h.idx >= h.stack.length - 1) return;
    const nextIdx = h.idx + 1;
    const snap = h.stack[nextIdx];
    historyRef.current = { ...h, idx: nextIdx };
    syncHistoryFlags();
    lastEmittedRef.current = snap;
    if (editorRef.current && viewMode === "visual") {
      editorRef.current.innerHTML = blogContentToEditableHtml(snap);
      const r = placeCaretAtEnd(editorRef.current);
      savedRangeRef.current = r.cloneRange();
      setFmt(inspectSelectionFormat(editorRef.current, r));
    }
    setIsEmptyCanvas(!snap);
    onChange(snap);
  }, [onChange, syncHistoryFlags, viewMode]);

  const stepFontSize = useCallback(
    (delta: -1 | 1) => {
      const current = fmt.fontSizePx || 15;
      let nextSize: number = current;
      if (delta > 0) {
        nextSize = SIZE_STEPS.find((s) => s > current) ?? Math.min(64, current + 2);
      } else {
        const rev = [...SIZE_STEPS].reverse();
        nextSize = rev.find((s) => s < current) ?? Math.max(10, current - 2);
      }
      runDomCommand((root, range) => applyInlineStylePatch(root, range, { fontSize: `${nextSize}px` }));
    },
    [fmt.fontSizePx, runDomCommand],
  );

  const applyTextColor = useCallback(
    (color: string | null) => {
      if (color) {
        setRecentColors(saveRecentColor(color));
        setCustomTextHex(toHexInputFallback(color));
      }
      runDomCommand((root, range) => applyInlineStylePatch(root, range, { color }));
      setOpenPopover(null);
    },
    [runDomCommand],
  );

  const applyHighlightColor = useCallback(
    (color: string | null) => {
      if (color) setCustomHighlightHex(toHexInputFallback(color, "#f6af16"));
      runDomCommand((root, range) => applyInlineStylePatch(root, range, { backgroundColor: color }));
      setOpenPopover(null);
    },
    [runDomCommand],
  );

  const openLinkBuilder = useCallback(() => {
    const root = editorRef.current;
    const range = savedRangeRef.current;
    const anchor = root ? getActiveAnchor(range, root) : null;
    if (anchor) {
      const rawV = (anchor.getAttribute("data-blog-cta") || "inline").toLowerCase();
      const variant: BlogCtaVariant =
        rawV === "cta" || rawV === "amber" || rawV === "outline" ? rawV : "inline";
      setEditingAnchorEl(anchor);
      setLinkLabel((anchor.textContent || "").replace(/\u200B/g, "").trim());
      setLinkTarget(
        normalizeBlogTargetInput(
          anchor.getAttribute("data-blog-target") || anchor.getAttribute("href") || "/leaderboards/",
        ),
      );
      setLinkVariant(variant);
      setLinkBuilderOpen(true);
      return;
    }
    setEditingAnchorEl(null);
    const selected = range ? range.toString().replace(/\u200B/g, "").replace(/[\r\n]/g, " ").trim() : "";
    setLinkLabel(selected || "highlighted word");
    setLinkVariant("inline");
    setLinkBuilderOpen((prev) => !prev || Boolean(selected));
  }, []);

  const applyLinkBuilder = () => {
    const cleanLabel = linkLabel.replace(/[\r\n]/g, " ").trim();
    const cleanTarget = normalizeBlogTargetInput(linkTarget);
    if (!cleanLabel) {
      notify("Enter the word or button text", "error");
      return;
    }
    if (!isSafeBlogTarget(cleanTarget)) {
      notify("Destination must start with /, https://, http://, action:, or ref:", "error");
      return;
    }
    runDomCommand((root, range) =>
      insertOrUpdateLinkAtRange(root, range, cleanLabel, cleanTarget, linkVariant, editingAnchorEl),
    );
    setLinkBuilderOpen(false);
    setEditingAnchorEl(null);
  };

  const insertQuickEmpireDrop = () => {
    runDomCommand((root, range) => {
      const selected = range.toString().replace(/\u200B/g, "").trim() || "EmpireDrop";
      return insertOrUpdateLinkAtRange(root, range, selected, referrals.empiredropUrl, "inline");
    });
  };

  const insertQuickPromoButton = () => {
    runDomCommand((root, range) => {
      const selected = range.toString().replace(/\u200B/g, "").trim() || promoCode;
      return insertOrUpdateLinkAtRange(
        root,
        range,
        selected,
        `action:copy:${promoCode}`,
        "inline",
      );
    });
  };

  const handleListToggle = (listTag: "ul" | "ol") => {
    if (viewMode !== "visual") return;
    const root = editorRef.current;
    if (!root) return;
    restoreSelection();
    document.execCommand(listTag === "ul" ? "insertUnorderedList" : "insertOrderedList");
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && root.contains(sel.getRangeAt(0).startContainer)) {
      const r = sel.getRangeAt(0).cloneRange();
      savedRangeRef.current = r;
      setFmt(inspectSelectionFormat(root, r));
    }
    emitFromDom(false);
  };

  const handleInlineImageFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploadingInlineImg(true);
    try {
      const url = await onUploadInlineImage(file);
      if (url) {
        runDomCommand((root, range) => insertInlineImageBlock(root, range, url, file.name.replace(/\.[^.]+$/, "")));
        notify("Inserted inline image", "success");
      }
    } finally {
      setUploadingInlineImg(false);
    }
  };

  const updateSelectedImageAttr = (attr: "data-width" | "data-align", val: string) => {
    if (!selectedImgEl || !editorRef.current?.contains(selectedImgEl)) return;
    selectedImgEl.setAttribute(attr, val);
    emitFromDom(false);
  };

  const removeSelectedImage = () => {
    if (!selectedImgEl || !editorRef.current?.contains(selectedImgEl)) return;
    const parent = selectedImgEl.parentElement;
    selectedImgEl.remove();
    if (parent && parent.tagName.toLowerCase() === "p" && !parent.textContent?.trim() && parent.children.length === 0) {
      parent.remove();
    }
    setSelectedImgEl(null);
    emitFromDom(false);
  };

  const handlePaste = (e: ClipboardEvent<HTMLDivElement>) => {
    const html = e.clipboardData.getData("text/html");
    const plain = e.clipboardData.getData("text/plain");
    if (!html && !plain) return;
    e.preventDefault();

    let cleanHtml = "";
    if (html) {
      cleanHtml = sanitizeBlogHtml(html, { fromClipboard: true });
    } else if (plain) {
      cleanHtml = isRichHtmlBlog(plain)
        ? sanitizeBlogHtml(plain, { fromClipboard: true })
        : legacyMarkdownToRichHtml(plain);
    }
    if (!cleanHtml) return;

    const doc = new DOMParser().parseFromString(cleanHtml, "text/html");
    // If single <p> pasted inside an existing text block, paste its inner inline nodes so it merges inline
    if (doc.body.children.length === 1 && doc.body.firstElementChild?.tagName.toLowerCase() === "p") {
      cleanHtml = doc.body.firstElementChild.innerHTML;
    }

    document.execCommand("insertHTML", false, cleanHtml);
    emitFromDom(false);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const mod = e.ctrlKey || e.metaKey;
    if (!mod) return;
    const key = e.key.toLowerCase();
    if (key === "b") {
      e.preventDefault();
      runDomCommand((root, range) => toggleSemanticTag(root, range, "strong"));
    } else if (key === "i") {
      e.preventDefault();
      runDomCommand((root, range) => toggleSemanticTag(root, range, "em"));
    } else if (key === "u") {
      e.preventDefault();
      runDomCommand((root, range) => toggleSemanticTag(root, range, "u"));
    } else if (key === "k") {
      e.preventDefault();
      openLinkBuilder();
    } else if (key === "z" && !e.shiftKey) {
      e.preventDefault();
      handleUndo();
    } else if (key === "y" || (key === "z" && e.shiftKey)) {
      e.preventDefault();
      handleRedo();
    } else if (e.shiftKey && (e.key === ">" || e.key === ".")) {
      e.preventDefault();
      stepFontSize(1);
    } else if (e.shiftKey && (e.key === "<" || e.key === ",")) {
      e.preventDefault();
      stepFontSize(-1);
    } else if (e.shiftKey && key === "x") {
      e.preventDefault();
      runDomCommand((root, range) => toggleSemanticTag(root, range, "s"));
    }
  };

  const actionDestinations = useMemo(
    () => [
      { label: "Open Ref Chat", url: "action:chat" },
      { label: "Open Sign In", url: "action:login" },
      { label: "Open Register", url: "action:register" },
      { label: "Open Menu", url: "action:menu" },
      { label: `Copy ${promoCode}`, url: `action:copy:${promoCode}` },
    ],
    [promoCode],
  );

  const stats = useMemo(() => {
    const plain = extractPlainTextFromBlog(value);
    const words = plain ? plain.split(/\s+/).filter(Boolean).length : 0;
    const links = extractLinksFromRichHtml(value).length;
    return { chars: plain.length, words, links };
  }, [value]);

  const pickReferralPreset = (targetUrl: string, suggestedLabel: string) => {
    setLinkTarget(targetUrl);
    if (!linkLabel.trim() || linkLabel.trim() === "highlighted word") {
      setLinkLabel(suggestedLabel);
    }
  };

  const sizeOptions = useMemo(() => {
    const set = new Set<number>(BLOG_FONT_SIZES);
    set.add(fmt.fontSizePx);
    return Array.from(set).sort((a, b) => a - b);
  }, [fmt.fontSizePx]);

  return (
    <div className={`kadm-word-shell${expanded ? " is-expanded" : ""}`}>
      {/* Word-Style Ribbon */}
      <div className="kadm-word-ribbon" ref={popoverRootRef}>
        {/* Row 1: History, Typography, Size, Weight, Inline Formatting, Colors */}
        <div className="kadm-word-ribbon__row">
          <div className="kadm-word-group" role="group" aria-label="History">
            <button
              type="button"
              className="kadm-word-btn"
              title="Undo (Ctrl+Z)"
              disabled={!canUndo || viewMode !== "visual"}
              onMouseDown={(e) => e.preventDefault()}
              onClick={handleUndo}
            >
              <IconUndo size={14} />
            </button>
            <button
              type="button"
              className="kadm-word-btn"
              title="Redo (Ctrl+Y)"
              disabled={!canRedo || viewMode !== "visual"}
              onMouseDown={(e) => e.preventDefault()}
              onClick={handleRedo}
            >
              <IconRedo size={14} />
            </button>
          </div>

          <span className="kadm-word-sep" aria-hidden="true" />

          <div className="kadm-word-group" role="group" aria-label="Paragraph style and font">
            <select
              className="kadm-word-select kadm-word-select--block"
              aria-label="Block style"
              title="Block style"
              disabled={viewMode !== "visual"}
              value={fmt.blockKind === "ul" || fmt.blockKind === "ol" ? "p" : fmt.blockKind}
              onChange={(e) => {
                const next = e.target.value as Exclude<BlogBlockKind, "ul" | "ol">;
                runDomCommand((root, range) => setBlockStyleKind(root, range, next, fmt.calloutTone));
              }}
            >
              <option value="p">Normal Text</option>
              <option value="lead">Lead Intro</option>
              <option value="h1">Heading 1</option>
              <option value="h2">Heading 2</option>
              <option value="h3">Heading 3</option>
              <option value="h4">Section Label</option>
              <option value="small">Small Caption</option>
              <option value="blockquote">Callout Quote</option>
            </select>

            <select
              className="kadm-word-select kadm-word-select--font"
              aria-label="Font family"
              title="Font family"
              disabled={viewMode !== "visual"}
              value={fmt.fontFamily}
              onChange={(e) => {
                const id = e.target.value as BlogFontFamilyId;
                const found = BLOG_FONT_FAMILIES.find((f) => f.id === id);
                runDomCommand((root, range) =>
                  applyInlineStylePatch(root, range, { fontFamily: found?.css || null }),
                );
              }}
            >
              {BLOG_FONT_FAMILIES.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.label}
                </option>
              ))}
            </select>
          </div>

          <div className="kadm-word-group" role="group" aria-label="Font size and weight">
            <button
              type="button"
              className="kadm-word-btn kadm-word-btn--text"
              title="Decrease font size (Ctrl+Shift+<)"
              disabled={viewMode !== "visual"}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => stepFontSize(-1)}
            >
              A-
            </button>
            <select
              className="kadm-word-select kadm-word-select--size"
              aria-label="Font size in pixels"
              title="Font size"
              disabled={viewMode !== "visual"}
              value={String(fmt.fontSizePx)}
              onChange={(e) => {
                const px = Math.max(10, Math.min(64, Number(e.target.value) || 15));
                runDomCommand((root, range) =>
                  applyInlineStylePatch(root, range, { fontSize: px === 15 ? null : `${px}px` }),
                );
              }}
            >
              {sizeOptions.map((sz) => (
                <option key={sz} value={String(sz)}>
                  {sz}px
                </option>
              ))}
            </select>
            <button
              type="button"
              className="kadm-word-btn kadm-word-btn--text"
              title="Increase font size (Ctrl+Shift+>)"
              disabled={viewMode !== "visual"}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => stepFontSize(1)}
            >
              A+
            </button>

            <select
              className="kadm-word-select kadm-word-select--weight"
              aria-label="Font weight"
              title="Font boldness / weight (400-900)"
              disabled={viewMode !== "visual"}
              value={fmt.fontWeight}
              onChange={(e) => {
                const w = e.target.value;
                runDomCommand((root, range) =>
                  applyInlineStylePatch(root, range, { fontWeight: w }),
                );
              }}
            >
              {BLOG_FONT_WEIGHTS.map((w) => (
                <option key={w.value} value={w.value}>
                  {w.label}
                </option>
              ))}
            </select>
          </div>

          <span className="kadm-word-sep" aria-hidden="true" />

          <div className="kadm-word-group" role="group" aria-label="Text formatting">
            <button
              type="button"
              className={`kadm-word-btn${fmt.bold ? " is-active" : ""}`}
              title="Bold (Ctrl+B)"
              disabled={viewMode !== "visual"}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => runDomCommand((root, range) => toggleSemanticTag(root, range, "strong"))}
            >
              <IconBold size={14} />
            </button>
            <button
              type="button"
              className={`kadm-word-btn${fmt.italic ? " is-active" : ""}`}
              title="Italic (Ctrl+I)"
              disabled={viewMode !== "visual"}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => runDomCommand((root, range) => toggleSemanticTag(root, range, "em"))}
            >
              <IconItalic size={14} />
            </button>
            <button
              type="button"
              className={`kadm-word-btn${fmt.underline ? " is-active" : ""}`}
              title="Underline (Ctrl+U)"
              disabled={viewMode !== "visual"}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => runDomCommand((root, range) => toggleSemanticTag(root, range, "u"))}
            >
              <IconUnderline size={14} />
            </button>
            <button
              type="button"
              className={`kadm-word-btn${fmt.strike ? " is-active" : ""}`}
              title="Strikethrough (Ctrl+Shift+X)"
              disabled={viewMode !== "visual"}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => runDomCommand((root, range) => toggleSemanticTag(root, range, "s"))}
            >
              <IconStrike size={14} />
            </button>
            <button
              type="button"
              className={`kadm-word-btn${fmt.code ? " is-active" : ""}`}
              title="Inline code / badge tag"
              disabled={viewMode !== "visual"}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => runDomCommand((root, range) => toggleSemanticTag(root, range, "code"))}
            >
              <IconCode size={14} />
            </button>
          </div>

          <span className="kadm-word-sep" aria-hidden="true" />

          {/* Text Color & Highlight Color Popovers */}
          <div className="kadm-word-group" role="group" aria-label="Colors and case">
            <div className="kadm-word-popover-wrap">
              <button
                type="button"
                className={`kadm-word-btn kadm-word-btn--color${openPopover === "textColor" ? " is-active" : ""}`}
                title="Text color"
                disabled={viewMode !== "visual"}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => setOpenPopover((p) => (p === "textColor" ? null : "textColor"))}
              >
                <IconTextColor size={14} />
                <span
                  className="kadm-word-color-bar"
                  style={{ background: fmt.textColor || "var(--ink-blue)" }}
                />
              </button>

              {openPopover === "textColor" && (
                <div className="kadm-word-popover" role="dialog" aria-label="Text color palette">
                  <div className="kadm-word-popover__head">
                    <span>Text Color</span>
                    <button
                      type="button"
                      className="kadm-btn kadm-btn--ghost kadm-btn--xs"
                      onClick={() => applyTextColor(null)}
                    >
                      Auto (Theme)
                    </button>
                  </div>

                  <div className="kadm-color-row">
                    {BLOG_TEXT_COLOR_PRESETS.map((p) => (
                      <button
                        key={p.color}
                        type="button"
                        className={`kadm-color-swatch${fmt.textColor.toLowerCase() === p.color ? " is-active" : ""}`}
                        style={{ backgroundColor: p.color }}
                        title={`${p.label} (${p.color})`}
                        onClick={() => applyTextColor(p.color)}
                      />
                    ))}
                  </div>

                  <div className="kadm-color-grid">
                    {BLOG_COLOR_SHADE_GRID.map((row, rIdx) => (
                      <div key={rIdx} className="kadm-color-grid__row">
                        {row.map((hex) => (
                          <button
                            key={hex}
                            type="button"
                            className={`kadm-color-swatch${fmt.textColor.toLowerCase() === hex ? " is-active" : ""}`}
                            style={{ backgroundColor: hex }}
                            title={hex}
                            onClick={() => applyTextColor(hex)}
                          />
                        ))}
                      </div>
                    ))}
                  </div>

                  {recentColors.length > 0 && (
                    <div className="kadm-word-popover__section">
                      <span className="kadm-mini-label">Recent</span>
                      <div className="kadm-color-row">
                        {recentColors.map((c) => (
                          <button
                            key={c}
                            type="button"
                            className="kadm-color-swatch"
                            style={{ backgroundColor: c }}
                            title={c}
                            onClick={() => applyTextColor(c)}
                          />
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="kadm-word-custom-color">
                    <input
                      type="color"
                      aria-label="Custom text color picker"
                      value={toHexInputFallback(customTextHex)}
                      onChange={(e) => setCustomTextHex(e.target.value)}
                    />
                    <input
                      type="text"
                      className="kadm-input kadm-input--compact"
                      aria-label="Hex color code"
                      value={customTextHex}
                      maxLength={24}
                      onChange={(e) => setCustomTextHex(e.target.value)}
                    />
                    <button
                      type="button"
                      className="kadm-btn kadm-btn--primary kadm-btn--xs"
                      onClick={() => {
                        const clean = sanitizeCssColor(customTextHex);
                        if (!clean) {
                          notify("Enter a valid hex or rgb color", "error");
                          return;
                        }
                        applyTextColor(clean);
                      }}
                    >
                      Apply
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="kadm-word-popover-wrap">
              <button
                type="button"
                className={`kadm-word-btn kadm-word-btn--color${openPopover === "highlight" ? " is-active" : ""}`}
                title="Highlight / background color"
                disabled={viewMode !== "visual"}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => setOpenPopover((p) => (p === "highlight" ? null : "highlight"))}
              >
                <span className="kadm-word-hl-glyph">ab</span>
                <span
                  className="kadm-word-color-bar"
                  style={{ background: fmt.highlightColor || "rgba(246, 175, 22, 0.6)" }}
                />
              </button>

              {openPopover === "highlight" && (
                <div className="kadm-word-popover" role="dialog" aria-label="Text highlight palette">
                  <div className="kadm-word-popover__head">
                    <span>Highlight Color</span>
                    <button
                      type="button"
                      className="kadm-btn kadm-btn--ghost kadm-btn--xs"
                      onClick={() => applyHighlightColor(null)}
                    >
                      No Highlight
                    </button>
                  </div>

                  <div className="kadm-color-row">
                    {BLOG_HIGHLIGHT_PRESETS.map((p) => (
                      <button
                        key={p.label}
                        type="button"
                        className="kadm-color-swatch kadm-color-swatch--lg"
                        style={{ backgroundColor: p.color }}
                        title={p.label}
                        onClick={() => applyHighlightColor(p.color)}
                      />
                    ))}
                  </div>

                  <div className="kadm-word-custom-color">
                    <input
                      type="color"
                      aria-label="Custom highlight color"
                      value={toHexInputFallback(customHighlightHex, "#f6af16")}
                      onChange={(e) => setCustomHighlightHex(e.target.value)}
                    />
                    <input
                      type="text"
                      className="kadm-input kadm-input--compact"
                      aria-label="Highlight hex color"
                      value={customHighlightHex}
                      maxLength={32}
                      onChange={(e) => setCustomHighlightHex(e.target.value)}
                    />
                    <button
                      type="button"
                      className="kadm-btn kadm-btn--primary kadm-btn--xs"
                      onClick={() => {
                        const clean = sanitizeCssColor(customHighlightHex);
                        if (!clean) {
                          notify("Enter a valid hex or rgb color", "error");
                          return;
                        }
                        applyHighlightColor(clean);
                      }}
                    >
                      Apply
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="kadm-word-popover-wrap">
              <button
                type="button"
                className={`kadm-word-btn kadm-word-btn--text${openPopover === "caseMenu" ? " is-active" : ""}`}
                title="Change text case"
                disabled={viewMode !== "visual"}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => setOpenPopover((p) => (p === "caseMenu" ? null : "caseMenu"))}
              >
                Aa
              </button>
              {openPopover === "caseMenu" && (
                <div className="kadm-word-popover kadm-word-popover--menu">
                  <button
                    type="button"
                    className="kadm-word-menu-item"
                    onClick={() => {
                      runDomCommand((root, range) => transformTextCase(root, range, "upper"));
                      setOpenPopover(null);
                    }}
                  >
                    UPPERCASE
                  </button>
                  <button
                    type="button"
                    className="kadm-word-menu-item"
                    onClick={() => {
                      runDomCommand((root, range) => transformTextCase(root, range, "lower"));
                      setOpenPopover(null);
                    }}
                  >
                    lowercase
                  </button>
                  <button
                    type="button"
                    className="kadm-word-menu-item"
                    onClick={() => {
                      runDomCommand((root, range) => transformTextCase(root, range, "title"));
                      setOpenPopover(null);
                    }}
                  >
                    Title Case
                  </button>
                </div>
              )}
            </div>

            <button
              type="button"
              className="kadm-word-btn"
              title="Clear all inline formatting on selection"
              disabled={viewMode !== "visual"}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => runDomCommand((root, range) => clearSelectionFormatting(root, range))}
            >
              <IconEraser size={14} />
            </button>
          </div>
        </div>

        {/* Row 2: Paragraph Alignment, Line Spacing, Lists, Blocks, Links/CTAs, View Mode */}
        <div className="kadm-word-ribbon__row">
          <div className="kadm-word-group" role="group" aria-label="Text alignment">
            {(
              [
                { id: "left", label: "Align Left", Icon: IconAlignLeft },
                { id: "center", label: "Align Center", Icon: IconAlignCenter },
                { id: "right", label: "Align Right", Icon: IconAlignRight },
                { id: "justify", label: "Justify", Icon: IconAlignJustify },
              ] as const
            ).map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                className={`kadm-word-btn${fmt.textAlign === id ? " is-active" : ""}`}
                title={label}
                disabled={viewMode !== "visual"}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() =>
                  runDomCommand((root, range) => {
                    setBlocksAlignment(root, range, id as BlogTextAlign);
                  })
                }
              >
                <Icon size={14} />
              </button>
            ))}

            <select
              className="kadm-word-select kadm-word-select--lh"
              aria-label="Line spacing"
              title="Line spacing"
              disabled={viewMode !== "visual"}
              value={fmt.lineHeight || "1.62"}
              onChange={(e) => {
                const lh = e.target.value;
                runDomCommand((root, range) => {
                  setBlocksLineHeight(root, range, lh);
                });
              }}
            >
              <option value="1.35">1.35x Compact</option>
              <option value="1.62">1.62x Normal</option>
              <option value="1.85">1.85x Relaxed</option>
              <option value="2.1">2.10x Loose</option>
            </select>
          </div>

          <span className="kadm-word-sep" aria-hidden="true" />

          <div className="kadm-word-group" role="group" aria-label="Lists, callouts, and blocks">
            <button
              type="button"
              className={`kadm-word-btn${fmt.blockKind === "ul" ? " is-active" : ""}`}
              title="Bullet list"
              disabled={viewMode !== "visual"}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => handleListToggle("ul")}
            >
              <IconList size={14} />
            </button>
            <button
              type="button"
              className={`kadm-word-btn${fmt.blockKind === "ol" ? " is-active" : ""}`}
              title="Numbered list"
              disabled={viewMode !== "visual"}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => handleListToggle("ol")}
            >
              <IconListOrdered size={14} />
            </button>
            <button
              type="button"
              className={`kadm-word-btn${fmt.blockKind === "blockquote" ? " is-active" : ""}`}
              title="Callout quote block"
              disabled={viewMode !== "visual"}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() =>
                runDomCommand((root, range) =>
                  setBlockStyleKind(
                    root,
                    range,
                    fmt.blockKind === "blockquote" ? "p" : "blockquote",
                    fmt.calloutTone,
                  ),
                )
              }
            >
              <IconQuote size={14} />
            </button>

            {fmt.blockKind === "blockquote" && (
              <div className="kadm-word-tone-dots" title="Callout tone">
                {CALLOUT_TONES.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    className={`kadm-tone-dot${fmt.calloutTone === t.id ? " is-active" : ""}`}
                    style={{ backgroundColor: t.color }}
                    title={`Callout tone: ${t.label}`}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() =>
                      runDomCommand((root, range) => setCalloutToneOnSelection(root, range, t.id))
                    }
                  />
                ))}
              </div>
            )}

            <div className="kadm-word-popover-wrap">
              <button
                type="button"
                className={`kadm-word-btn${openPopover === "dividerMenu" ? " is-active" : ""}`}
                title="Insert divider line"
                disabled={viewMode !== "visual"}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => setOpenPopover((p) => (p === "dividerMenu" ? null : "dividerMenu"))}
              >
                <IconDivider size={14} />
              </button>
              {openPopover === "dividerMenu" && (
                <div className="kadm-word-popover kadm-word-popover--menu">
                  {(
                    [
                      { id: "line", label: "Solid Divider" },
                      { id: "dashed", label: "Dashed Divider" },
                      { id: "accent", label: "Accent Divider" },
                    ] as const
                  ).map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      className="kadm-word-menu-item"
                      onClick={() => {
                        runDomCommand((root, range) => insertDividerAfterSelection(root, range, d.id as BlogHrStyle));
                        setOpenPopover(null);
                      }}
                    >
                      {d.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <input
              ref={inlineImgInputRef}
              type="file"
              accept="image/webp,image/png,image/jpeg,image/gif"
              hidden
              onChange={(e) => void handleInlineImageFile(e)}
            />
            <button
              type="button"
              className="kadm-word-btn"
              title="Insert inline image"
              disabled={uploadingInlineImg || viewMode !== "visual"}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => inlineImgInputRef.current?.click()}
            >
              <IconImage size={14} />
            </button>
          </div>

          <span className="kadm-word-sep" aria-hidden="true" />

          {/* KDeenOff Links & Smart Actions */}
          <div className="kadm-word-group" role="group" aria-label="Links and actions">
            <button
              type="button"
              className={`kadm-btn kadm-btn--xs ${linkBuilderOpen || fmt.activeLink ? "kadm-btn--primary" : "kadm-btn--secondary"}`}
              title="Insert or edit Link / CTA Button (Ctrl+K)"
              disabled={viewMode !== "visual"}
              onMouseDown={(e) => e.preventDefault()}
              onClick={openLinkBuilder}
            >
              <IconLink size={13} />
              <span>Link / CTA</span>
            </button>
            <button
              type="button"
              className="kadm-btn kadm-btn--secondary kadm-btn--xs"
              title={`Insert EmpireDrop link (${referrals.empiredropUrl})`}
              disabled={viewMode !== "visual"}
              onMouseDown={(e) => e.preventDefault()}
              onClick={insertQuickEmpireDrop}
            >
              <IconExternal size={13} />
              <span>EmpireDrop</span>
            </button>
            <button
              type="button"
              className="kadm-btn kadm-btn--secondary kadm-btn--xs"
              title={`Insert copy button for ${promoCode}`}
              disabled={viewMode !== "visual"}
              onMouseDown={(e) => e.preventDefault()}
              onClick={insertQuickPromoButton}
            >
              <IconCopy size={13} />
              <span>Copy {promoCode}</span>
            </button>
          </div>

          {/* Right side: View mode & Expand */}
          <div className="kadm-word-group kadm-word-group--right">
            <div className="kadm-seg kadm-seg--compact" role="group" aria-label="Editor view mode">
              <button
                type="button"
                className={`kadm-seg__btn${viewMode === "visual" ? " is-active" : ""}`}
                onClick={() => setViewMode("visual")}
              >
                Visual
              </button>
              <button
                type="button"
                className={`kadm-seg__btn${viewMode === "source" ? " is-active" : ""}`}
                onClick={() => setViewMode("source")}
              >
                HTML
              </button>
            </div>
            <button
              type="button"
              className="kadm-word-btn"
              title={expanded ? "Compact workspace" : "Expand editor workspace"}
              onClick={onToggleExpanded}
            >
              {expanded ? <IconMinimize size={14} /> : <IconMaximize size={14} />}
            </button>
          </div>
        </div>
      </div>

      {/* Contextual Link Inspector when caret is inside a link and full builder is closed */}
      {viewMode === "visual" && fmt.activeLink && !linkBuilderOpen && (
        <div className="kadm-word-ctxbar">
          <span className="kadm-word-ctxbar__tag">
            <IconLink size={12} />
            <span>{describeBlogTarget(fmt.activeLink.target, referrals)}</span>
          </span>
          <div className="kadm-word-ctxbar__actions">
            {(
              [
                { id: "inline", label: "Word" },
                { id: "cta", label: "Accent CTA" },
                { id: "amber", label: "Gold CTA" },
                { id: "outline", label: "Outline" },
              ] as const
            ).map((v) => (
              <button
                key={v.id}
                type="button"
                className={`kadm-btn kadm-btn--xs ${fmt.activeLink?.variant === v.id ? "kadm-btn--primary" : "kadm-btn--secondary"}`}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() =>
                  runDomCommand((root, range) => {
                    const a = getActiveAnchor(range, root);
                    if (!a || !fmt.activeLink) return range;
                    return insertOrUpdateLinkAtRange(
                      root,
                      range,
                      fmt.activeLink.label,
                      fmt.activeLink.target,
                      v.id,
                      a,
                    );
                  })
                }
              >
                {v.label}
              </button>
            ))}
            <button
              type="button"
              className="kadm-btn kadm-btn--secondary kadm-btn--xs"
              onMouseDown={(e) => e.preventDefault()}
              onClick={openLinkBuilder}
            >
              Edit URL
            </button>
            <button
              type="button"
              className="kadm-icon-btn"
              title="Remove link (keep text)"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() =>
                runDomCommand((root, range) => {
                  const a = getActiveAnchor(range, root);
                  return a ? unwrapAnchorElement(a, root) : range;
                })
              }
            >
              <IconUnlink size={13} />
            </button>
          </div>
        </div>
      )}

      {/* Contextual Inline Image Inspector when an inline image is clicked */}
      {viewMode === "visual" && selectedImgEl && (
        <div className="kadm-word-ctxbar">
          <span className="kadm-word-ctxbar__tag">
            <IconImage size={12} />
            <span>Inline Image</span>
          </span>
          <div className="kadm-word-ctxbar__actions">
            {(["25", "50", "75", "100"] as const).map((w) => (
              <button
                key={w}
                type="button"
                className={`kadm-btn kadm-btn--xs ${(selectedImgEl.getAttribute("data-width") || "100") === w ? "kadm-btn--primary" : "kadm-btn--secondary"}`}
                onClick={() => updateSelectedImageAttr("data-width", w)}
              >
                {w}%
              </button>
            ))}
            <span className="kadm-word-sep" aria-hidden="true" />
            {(["left", "center", "right"] as const).map((al) => (
              <button
                key={al}
                type="button"
                className={`kadm-btn kadm-btn--xs ${(selectedImgEl.getAttribute("data-align") || "center") === al ? "kadm-btn--primary" : "kadm-btn--secondary"}`}
                onClick={() => updateSelectedImageAttr("data-align", al)}
              >
                {al.charAt(0).toUpperCase() + al.slice(1)}
              </button>
            ))}
            <button
              type="button"
              className="kadm-btn kadm-btn--danger kadm-btn--xs"
              onClick={removeSelectedImage}
            >
              Remove
            </button>
          </div>
        </div>
      )}

      {/* Integrated Link & CTA Builder */}
      {linkBuilderOpen && viewMode === "visual" && (
        <div className="kadm-blog-link-builder kadm-blog-link-builder--inside">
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
              {(
                [
                  { id: "inline", label: "Inline Word Pill" },
                  { id: "cta", label: "Filled Accent CTA" },
                  { id: "amber", label: "Gold CTA Button" },
                  { id: "outline", label: "Outline Button" },
                ] as const
              ).map((v) => (
                <button
                  key={v.id}
                  type="button"
                  className={`kadm-btn kadm-btn--xs ${linkVariant === v.id ? "kadm-btn--primary" : "kadm-btn--secondary"}`}
                  onClick={() => setLinkVariant(v.id)}
                >
                  {v.label}
                </button>
              ))}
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
              onClick={() => {
                setLinkBuilderOpen(false);
                setEditingAnchorEl(null);
              }}
            >
              Close
            </button>
            <button
              type="button"
              className="kadm-btn kadm-btn--primary kadm-btn--xs"
              onClick={applyLinkBuilder}
            >
              <IconCheck size={13} />
              <span>{editingAnchorEl ? "Update Link / CTA" : "Apply Link / CTA"}</span>
            </button>
          </div>
        </div>
      )}

      {/* Document Canvas or Raw HTML Source */}
      {viewMode === "visual" ? (
        <div
          ref={editorRef}
          className={`kadm-word-canvas blog-note__rich${expanded ? " is-expanded" : ""}`}
          contentEditable
          suppressContentEditableWarning
          role="textbox"
          aria-multiline="true"
          aria-label="Blog card rich text editor"
          data-empty={isEmptyCanvas ? "1" : "0"}
          data-placeholder="Start writing your post… Select any text to change color, size, weight, alignment, or turn words into referral links and CTA buttons."
          onFocus={() => {
            try {
              document.execCommand("defaultParagraphSeparator", false, "p");
            } catch {
              /* ignore */
            }
          }}
          onCompositionStart={() => {
            isComposingRef.current = true;
          }}
          onCompositionEnd={() => {
            isComposingRef.current = false;
            emitFromDom(true);
          }}
          onInput={() => {
            if (isComposingRef.current) return;
            emitFromDom(true);
          }}
          onPaste={handlePaste}
          onKeyDown={handleKeyDown}
          onClick={(e) => {
            const target = e.target as HTMLElement | null;
            if (target && target.tagName.toLowerCase() === "img") {
              setSelectedImgEl(target as HTMLImageElement);
            } else {
              setSelectedImgEl(null);
            }
            if (target && target.closest("a")) {
              e.preventDefault();
            }
          }}
          onBlur={() => {
            emitFromDom(false);
          }}
        />
      ) : (
        <textarea
          className="kadm-textarea kadm-word-source"
          rows={expanded ? 16 : 10}
          maxLength={48_000}
          aria-label="HTML source code"
          value={value}
          onChange={(e) => {
            const next = e.target.value;
            lastEmittedRef.current = next;
            onChange(next);
          }}
          onBlur={(e) => {
            const raw = e.target.value;
            const clean = isRichHtmlBlog(raw) ? sanitizeBlogHtml(raw) : raw.trim();
            if (clean !== raw) {
              lastEmittedRef.current = clean;
              onChange(clean);
            }
            pushHistoryImmediate(clean);
          }}
        />
      )}

      {/* Footer Status Bar */}
      <div className="kadm-word-statusbar">
        <span>
          {stats.words} {stats.words === 1 ? "word" : "words"} · {stats.chars} chars · {stats.links}{" "}
          {stats.links === 1 ? "link" : "links"}
        </span>
        <span className="kadm-word-statusbar__hints">
          Ctrl+B Bold · Ctrl+U Underline · Ctrl+K Link/CTA · Ctrl+Z Undo
        </span>
      </div>
    </div>
  );
}

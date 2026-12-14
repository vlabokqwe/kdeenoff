import {
  ctaVariantClass,
  matchBlogFontFamilyId,
  normalizeBlogTargetInput,
  sanitizeCssColor,
  sanitizeFontSizePx,
  sanitizeFontWeight,
  type BlogCalloutTone,
  type BlogCtaVariant,
  type BlogFontFamilyId,
  type BlogHrStyle,
} from "../../lib/blogRichHtml";

export type BlogBlockKind = "p" | "lead" | "small" | "h1" | "h2" | "h3" | "h4" | "blockquote" | "ul" | "ol";
export type BlogTextAlign = "left" | "center" | "right" | "justify";

export interface ActiveLinkInfo {
  label: string;
  target: string;
  variant: BlogCtaVariant;
}

export interface SelectionFormatState {
  blockKind: BlogBlockKind;
  calloutTone: BlogCalloutTone;
  fontFamily: BlogFontFamilyId;
  fontSizePx: number;
  fontWeight: string;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strike: boolean;
  code: boolean;
  textColor: string;
  highlightColor: string;
  textAlign: BlogTextAlign;
  lineHeight: string;
  activeLink: ActiveLinkInfo | null;
}

const BLOCK_TAGS = new Set(["p", "div", "h1", "h2", "h3", "h4", "blockquote", "li", "ul", "ol", "hr"]);
const TEXT_BLOCK_SELECTOR = "p, h1, h2, h3, h4, blockquote, li";
const INLINE_WRAPPER_TAGS = new Set([
  "span",
  "strong",
  "b",
  "em",
  "i",
  "u",
  "s",
  "del",
  "strike",
  "mark",
  "code",
]);

function isInsideRoot(node: Node | null, root: HTMLElement): boolean {
  return Boolean(node && (node === root || root.contains(node)));
}

export function getClosestElement(node: Node | null, root: HTMLElement): HTMLElement | null {
  let cur: Node | null = node;
  while (cur && cur !== root) {
    if (cur.nodeType === Node.ELEMENT_NODE) return cur as HTMLElement;
    cur = cur.parentNode;
  }
  return root;
}

export function getActiveAnchor(range: Range | null, root: HTMLElement): HTMLAnchorElement | null {
  if (!range) return null;
  const el = getClosestElement(range.startContainer, root);
  if (!el) return null;
  const anchor = el.closest("a");
  return anchor && root.contains(anchor) ? anchor : null;
}

export function ensureParagraphStructure(root: HTMLElement): void {
  if (root.childNodes.length === 0) {
    root.innerHTML = "<p><br></p>";
    return;
  }
  // Wrap any stray top-level text/inline nodes into <p>
  const children = Array.from(root.childNodes);
  let inlineRun: Node[] = [];
  const flushRun = () => {
    if (inlineRun.length === 0) return;
    const hasMeaningful = inlineRun.some(
      (n) => (n.nodeType === Node.TEXT_NODE && Boolean(n.textContent?.trim())) || n.nodeType === Node.ELEMENT_NODE,
    );
    if (hasMeaningful) {
      const p = document.createElement("p");
      root.insertBefore(p, inlineRun[0]);
      for (const n of inlineRun) p.appendChild(n);
    } else {
      for (const n of inlineRun) root.removeChild(n);
    }
    inlineRun = [];
  };
  for (const child of children) {
    if (child.nodeType === Node.ELEMENT_NODE && BLOCK_TAGS.has((child as HTMLElement).tagName.toLowerCase())) {
      flushRun();
    } else {
      inlineRun.push(child);
    }
  }
  flushRun();
}

export function placeCaretAtEnd(el: HTMLElement): Range {
  const range = document.createRange();
  range.selectNodeContents(el);
  range.collapse(false);
  const sel = window.getSelection();
  if (sel) {
    sel.removeAllRanges();
    sel.addRange(range);
  }
  return range;
}

function splitTextEndpoints(range: Range): void {
  let startNode = range.startContainer;
  let startOff = range.startOffset;
  let endNode = range.endContainer;
  let endOff = range.endOffset;

  if (startNode.nodeType === Node.TEXT_NODE) {
    const t = startNode as Text;
    if (startOff > 0 && startOff < t.length) {
      const right = t.splitText(startOff);
      if (endNode === t) {
        endNode = right;
        endOff = Math.max(0, endOff - startOff);
      }
      startNode = right;
      startOff = 0;
    }
  }

  if (endNode.nodeType === Node.TEXT_NODE) {
    const t = endNode as Text;
    if (endOff > 0 && endOff < t.length) {
      t.splitText(endOff);
    }
  }

  range.setStart(startNode, startOff);
  range.setEnd(endNode, endOff);
}

function isSplittableInline(el: HTMLElement | null, root: HTMLElement): el is HTMLElement {
  if (!el || el === root) return false;
  const tag = el.tagName.toLowerCase();
  if (tag === "a" || BLOCK_TAGS.has(tag)) return false;
  return INLINE_WRAPPER_TAGS.has(tag);
}

function splitInlineAncestorsAtBoundary(
  boundaryNode: Node,
  side: "before" | "after",
  root: HTMLElement,
): void {
  let cur: Node = boundaryNode;
  while (isSplittableInline(cur.parentElement, root)) {
    const parent = cur.parentElement!;
    if (side === "before") {
      if (cur.previousSibling) {
        const clone = parent.cloneNode(false) as HTMLElement;
        let move: Node | null = cur;
        while (move) {
          const next: Node | null = move.nextSibling;
          clone.appendChild(move);
          move = next;
        }
        parent.parentNode?.insertBefore(clone, parent.nextSibling);
        cur = clone;
      } else {
        cur = parent;
      }
    } else {
      if (cur.nextSibling) {
        const clone = parent.cloneNode(false) as HTMLElement;
        let move: Node | null = cur.nextSibling;
        while (move) {
          const next: Node | null = move.nextSibling;
          clone.appendChild(move);
          move = next;
        }
        parent.parentNode?.insertBefore(clone, parent.nextSibling);
      }
      cur = parent;
    }
  }
}

function collectSelectedTextNodes(range: Range, root: HTMLElement): Text[] {
  const nodes: Text[] = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let cur: Node | null;
  while ((cur = walker.nextNode())) {
    const t = cur as Text;
    if (t.length === 0) continue;
    try {
      if (range.comparePoint(t, 0) === 0 && range.comparePoint(t, t.length) === 0) {
        nodes.push(t);
      }
    } catch {
      /* ignore cross-root edge */
    }
  }
  return nodes;
}

function findInlineAncestorsWithinBlock(
  node: Node,
  root: HTMLElement,
): HTMLElement[] {
  const list: HTMLElement[] = [];
  let cur = node.parentElement;
  while (cur && cur !== root) {
    const tag = cur.tagName.toLowerCase();
    if (BLOCK_TAGS.has(tag) || tag === "a") break;
    if (INLINE_WRAPPER_TAGS.has(tag)) list.push(cur);
    cur = cur.parentElement;
  }
  return list;
}

function unwrapElement(el: HTMLElement): void {
  const parent = el.parentNode;
  if (!parent) return;
  while (el.firstChild) {
    parent.insertBefore(el.firstChild, el);
  }
  parent.removeChild(el);
}

function replaceElementTag(el: HTMLElement, nextTag: string): HTMLElement {
  const next = document.createElement(nextTag);
  for (const attr of Array.from(el.attributes)) {
    next.setAttribute(attr.name, attr.value);
  }
  while (el.firstChild) {
    next.appendChild(el.firstChild);
  }
  el.parentNode?.replaceChild(next, el);
  return next;
}

function cleanupInlineTree(container: HTMLElement): void {
  // Remove empty <span> tags
  for (const span of Array.from(container.querySelectorAll("span"))) {
    if (!span.getAttribute("style")?.trim() && !span.getAttribute("class")) {
      unwrapElement(span);
    }
  }
  // Merge adjacent identical inline tags
  const mergePass = (parent: Element) => {
    let cur = parent.firstElementChild;
    while (cur && cur.nextElementSibling) {
      const next = cur.nextElementSibling;
      const t1 = cur.tagName.toLowerCase();
      const t2 = next.tagName.toLowerCase();
      if (
        t1 === t2 &&
        INLINE_WRAPPER_TAGS.has(t1) &&
        cur.getAttribute("style") === next.getAttribute("style") &&
        cur.getAttribute("class") === next.getAttribute("class")
      ) {
        while (next.firstChild) cur.appendChild(next.firstChild);
        next.remove();
        continue;
      }
      cur = next;
    }
    for (const child of Array.from(parent.children)) {
      if (INLINE_WRAPPER_TAGS.has(child.tagName.toLowerCase()) || child.tagName.toLowerCase() === "a") {
        mergePass(child);
      }
    }
  };
  mergePass(container);
  container.normalize();
}

function reselectTextNodes(nodes: Text[], root: HTMLElement): Range | null {
  const valid = nodes.filter((t) => root.contains(t) && t.length > 0);
  if (valid.length === 0) return null;
  const nextRange = document.createRange();
  nextRange.setStart(valid[0], 0);
  const last = valid[valid.length - 1];
  nextRange.setEnd(last, last.length);
  const sel = window.getSelection();
  if (sel) {
    sel.removeAllRanges();
    sel.addRange(nextRange);
  }
  return nextRange;
}

export interface InlineStylePatch {
  color?: string | null;
  backgroundColor?: string | null;
  fontSize?: string | null;
  fontWeight?: string | null;
  fontFamily?: string | null;
}

function applyPatchToStyle(el: HTMLElement, patch: InlineStylePatch): void {
  if (patch.color !== undefined) {
    if (patch.color) el.style.color = patch.color;
    else el.style.removeProperty("color");
  }
  if (patch.backgroundColor !== undefined) {
    if (patch.backgroundColor) el.style.backgroundColor = patch.backgroundColor;
    else el.style.removeProperty("background-color");
  }
  if (patch.fontSize !== undefined) {
    if (patch.fontSize) el.style.fontSize = patch.fontSize;
    else el.style.removeProperty("font-size");
  }
  if (patch.fontWeight !== undefined) {
    if (patch.fontWeight) el.style.fontWeight = patch.fontWeight;
    else el.style.removeProperty("font-weight");
  }
  if (patch.fontFamily !== undefined) {
    if (patch.fontFamily) el.style.fontFamily = patch.fontFamily;
    else el.style.removeProperty("font-family");
  }
}

export function applyInlineStylePatch(
  root: HTMLElement,
  range: Range,
  patch: InlineStylePatch,
): Range {
  if (!isInsideRoot(range.startContainer, root)) {
    return placeCaretAtEnd(root);
  }

  // Collapsed caret: insert a zero-width styled span so next typed characters inherit the style
  if (range.collapsed) {
    const caretEl = getClosestElement(range.startContainer, root);
    const parentSpan =
      caretEl && caretEl.tagName.toLowerCase() === "span" && caretEl.textContent === "\u200B"
        ? caretEl
        : null;
    if (parentSpan) {
      applyPatchToStyle(parentSpan, patch);
      const r = document.createRange();
      r.selectNodeContents(parentSpan);
      r.collapse(false);
      const sel = window.getSelection();
      if (sel) {
        sel.removeAllRanges();
        sel.addRange(r);
      }
      return r;
    }
    const span = document.createElement("span");
    applyPatchToStyle(span, patch);
    span.textContent = "\u200B";
    range.insertNode(span);
    const nextRange = document.createRange();
    if (span.firstChild) {
      nextRange.setStart(span.firstChild, 1);
      nextRange.collapse(true);
    } else {
      nextRange.selectNodeContents(span);
      nextRange.collapse(false);
    }
    const sel = window.getSelection();
    if (sel) {
      sel.removeAllRanges();
      sel.addRange(nextRange);
    }
    return nextRange;
  }

  splitTextEndpoints(range);
  const initialNodes = collectSelectedTextNodes(range, root);
  if (initialNodes.length === 0) return range;

  splitInlineAncestorsAtBoundary(initialNodes[0], "before", root);
  splitInlineAncestorsAtBoundary(initialNodes[initialNodes.length - 1], "after", root);

  const touchedBlocks = new Set<HTMLElement>();

  for (const t of initialNodes) {
    const block = t.parentElement?.closest(TEXT_BLOCK_SELECTOR) as HTMLElement | null;
    if (block && root.contains(block)) touchedBlocks.add(block);

    // If changing fontWeight explicitly, normalize any <strong>/<b> ancestors on this split run
    if (patch.fontWeight !== undefined) {
      for (const anc of findInlineAncestorsWithinBlock(t, root)) {
        const tag = anc.tagName.toLowerCase();
        if (tag === "strong" || tag === "b") {
          if (anc.getAttribute("style")) replaceElementTag(anc, "span");
          else unwrapElement(anc);
        }
      }
    }

    // If changing or clearing backgroundColor, unwrap <mark> on this split run
    if (patch.backgroundColor !== undefined) {
      for (const anc of findInlineAncestorsWithinBlock(t, root)) {
        if (anc.tagName.toLowerCase() === "mark") {
          if (anc.getAttribute("style")) replaceElementTag(anc, "span");
          else unwrapElement(anc);
        }
      }
    }

    const ancestors = findInlineAncestorsWithinBlock(t, root);
    const existingSpan = ancestors.find((el) => el.tagName.toLowerCase() === "span");
    if (existingSpan) {
      applyPatchToStyle(existingSpan, patch);
      for (const other of ancestors) {
        if (other !== existingSpan && other.tagName.toLowerCase() === "span") {
          applyPatchToStyle(other, {
            color: patch.color !== undefined ? null : undefined,
            backgroundColor: patch.backgroundColor !== undefined ? null : undefined,
            fontSize: patch.fontSize !== undefined ? null : undefined,
            fontWeight: patch.fontWeight !== undefined ? null : undefined,
            fontFamily: patch.fontFamily !== undefined ? null : undefined,
          });
        }
      }
    } else {
      const hasAnyValue = Object.values(patch).some((v) => Boolean(v));
      if (hasAnyValue && t.parentNode) {
        const span = document.createElement("span");
        applyPatchToStyle(span, patch);
        t.parentNode.insertBefore(span, t);
        span.appendChild(t);
      }
    }
  }

  for (const block of touchedBlocks) {
    cleanupInlineTree(block);
  }
  return reselectTextNodes(initialNodes, root) || range;
}

export function toggleSemanticTag(
  root: HTMLElement,
  range: Range,
  tag: "strong" | "em" | "u" | "s" | "code",
): Range {
  if (!isInsideRoot(range.startContainer, root)) {
    return placeCaretAtEnd(root);
  }

  if (range.collapsed) {
    const el = getClosestElement(range.startContainer, root);
    const existing = el?.closest(tag === "strong" ? "strong, b" : tag === "em" ? "em, i" : tag);
    if (existing && root.contains(existing)) {
      // Exit inline tag by inserting a space/caret after if at end
      const after = document.createTextNode("\u200B");
      existing.parentNode?.insertBefore(after, existing.nextSibling);
      const r = document.createRange();
      r.setStart(after, 1);
      r.collapse(true);
      const sel = window.getSelection();
      if (sel) {
        sel.removeAllRanges();
        sel.addRange(r);
      }
      return r;
    }
    const wrapper = document.createElement(tag);
    wrapper.textContent = "\u200B";
    range.insertNode(wrapper);
    const r = document.createRange();
    if (wrapper.firstChild) {
      r.setStart(wrapper.firstChild, 1);
      r.collapse(true);
    }
    const sel = window.getSelection();
    if (sel) {
      sel.removeAllRanges();
      sel.addRange(r);
    }
    return r;
  }

  splitTextEndpoints(range);
  const initialNodes = collectSelectedTextNodes(range, root);
  if (initialNodes.length === 0) return range;

  splitInlineAncestorsAtBoundary(initialNodes[0], "before", root);
  splitInlineAncestorsAtBoundary(initialNodes[initialNodes.length - 1], "after", root);

  const matchSelector =
    tag === "strong"
      ? (el: HTMLElement) => {
          const tn = el.tagName.toLowerCase();
          if (tn === "strong" || tn === "b") return true;
          const fw = Number(el.style.fontWeight);
          return Number.isFinite(fw) && fw >= 700;
        }
      : tag === "em"
        ? (el: HTMLElement) => el.tagName.toLowerCase() === "em" || el.tagName.toLowerCase() === "i"
        : (el: HTMLElement) => el.tagName.toLowerCase() === tag;

  const allActive = initialNodes.every((t) =>
    findInlineAncestorsWithinBlock(t, root).some(matchSelector),
  );

  const touchedBlocks = new Set<HTMLElement>();
  for (const t of initialNodes) {
    const block = t.parentElement?.closest(TEXT_BLOCK_SELECTOR) as HTMLElement | null;
    if (block && root.contains(block)) touchedBlocks.add(block);
    const ancestors = findInlineAncestorsWithinBlock(t, root);

    if (allActive) {
      for (const anc of ancestors) {
        if (matchSelector(anc)) {
          if (tag === "strong" && anc.tagName.toLowerCase() === "span") {
            anc.style.removeProperty("font-weight");
          } else if (anc.getAttribute("style")) {
            replaceElementTag(anc, "span");
          } else {
            unwrapElement(anc);
          }
        }
      }
    } else if (!ancestors.some(matchSelector)) {
      const wrapper = document.createElement(tag);
      t.parentNode?.insertBefore(wrapper, t);
      wrapper.appendChild(t);
    }
  }

  for (const block of touchedBlocks) {
    cleanupInlineTree(block);
  }
  return reselectTextNodes(initialNodes, root) || range;
}

export function clearSelectionFormatting(root: HTMLElement, range: Range): Range {
  if (!isInsideRoot(range.startContainer, root)) return range;
  if (range.collapsed) {
    const block = getClosestElement(range.startContainer, root)?.closest(TEXT_BLOCK_SELECTOR) as HTMLElement | null;
    if (block && root.contains(block)) {
      block.removeAttribute("style");
      block.removeAttribute("data-lead");
      block.removeAttribute("data-small");
    }
    return range;
  }

  splitTextEndpoints(range);
  const initialNodes = collectSelectedTextNodes(range, root);
  if (initialNodes.length === 0) return range;

  splitInlineAncestorsAtBoundary(initialNodes[0], "before", root);
  splitInlineAncestorsAtBoundary(initialNodes[initialNodes.length - 1], "after", root);

  const touchedBlocks = new Set<HTMLElement>();
  for (const t of initialNodes) {
    const block = t.parentElement?.closest(TEXT_BLOCK_SELECTOR) as HTMLElement | null;
    if (block && root.contains(block)) touchedBlocks.add(block);
    for (const anc of findInlineAncestorsWithinBlock(t, root)) {
      unwrapElement(anc);
    }
    const anchor = t.parentElement?.closest("a");
    if (anchor && root.contains(anchor)) {
      anchor.removeAttribute("style");
    }
  }
  for (const block of touchedBlocks) {
    cleanupInlineTree(block);
  }
  return reselectTextNodes(initialNodes, root) || range;
}

export function transformTextCase(
  root: HTMLElement,
  range: Range,
  mode: "upper" | "lower" | "title",
): Range {
  if (range.collapsed || !isInsideRoot(range.startContainer, root)) return range;
  splitTextEndpoints(range);
  const nodes = collectSelectedTextNodes(range, root);
  for (const t of nodes) {
    const raw = t.textContent || "";
    if (mode === "upper") t.textContent = raw.toUpperCase();
    else if (mode === "lower") t.textContent = raw.toLowerCase();
    else {
      t.textContent = raw.replace(/\S+/g, (w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase());
    }
  }
  return reselectTextNodes(nodes, root) || range;
}

export function getSelectedBlocks(root: HTMLElement, range: Range): HTMLElement[] {
  ensureParagraphStructure(root);
  const blocks: HTMLElement[] = [];
  const all = Array.from(root.querySelectorAll(TEXT_BLOCK_SELECTOR)) as HTMLElement[];
  for (const b of all) {
    try {
      if (range.intersectsNode(b)) blocks.push(b);
    } catch {
      /* ignore */
    }
  }
  if (blocks.length === 0) {
    const closest = getClosestElement(range.startContainer, root)?.closest(
      TEXT_BLOCK_SELECTOR,
    ) as HTMLElement | null;
    if (closest && root.contains(closest)) blocks.push(closest);
    else if (root.firstElementChild) blocks.push(root.firstElementChild as HTMLElement);
  }
  return blocks;
}

export function setBlockStyleKind(
  root: HTMLElement,
  range: Range,
  kind: Exclude<BlogBlockKind, "ul" | "ol">,
  tone: BlogCalloutTone = "indigo",
): Range {
  const blocks = getSelectedBlocks(root, range);
  const nextTag = kind === "lead" || kind === "small" ? "p" : kind;
  let lastCreated: HTMLElement | null = null;

  for (const blk of blocks) {
    // If block is <li>, unwrap list item out of list or convert parent list item cleanly
    if (blk.tagName.toLowerCase() === "li") {
      const list = blk.parentElement;
      const converted = document.createElement(nextTag);
      if (kind === "lead") converted.setAttribute("data-lead", "1");
      if (kind === "small") converted.setAttribute("data-small", "1");
      if (kind === "blockquote") converted.setAttribute("data-tone", tone);
      while (blk.firstChild) converted.appendChild(blk.firstChild);
      if (list && (list.tagName.toLowerCase() === "ul" || list.tagName.toLowerCase() === "ol")) {
        list.parentNode?.insertBefore(converted, list.nextSibling);
        blk.remove();
        if (list.children.length === 0) list.remove();
      }
      lastCreated = converted;
      continue;
    }

    const next = replaceElementTag(blk, nextTag);
    next.removeAttribute("data-lead");
    next.removeAttribute("data-small");
    next.removeAttribute("data-tone");
    if (kind === "lead") next.setAttribute("data-lead", "1");
    else if (kind === "small") next.setAttribute("data-small", "1");
    else if (kind === "blockquote") next.setAttribute("data-tone", tone);
    lastCreated = next;
  }

  if (lastCreated) {
    const r = document.createRange();
    r.selectNodeContents(lastCreated);
    if (range.collapsed) r.collapse(false);
    const sel = window.getSelection();
    if (sel) {
      sel.removeAllRanges();
      sel.addRange(r);
    }
    return r;
  }
  return range;
}

export function setCalloutToneOnSelection(
  root: HTMLElement,
  range: Range,
  tone: BlogCalloutTone,
): Range {
  const blocks = getSelectedBlocks(root, range);
  let changed = false;
  for (const b of blocks) {
    if (b.tagName.toLowerCase() === "blockquote") {
      b.setAttribute("data-tone", tone);
      changed = true;
    }
  }
  if (!changed) {
    return setBlockStyleKind(root, range, "blockquote", tone);
  }
  return range;
}

export function setBlocksAlignment(
  root: HTMLElement,
  range: Range,
  align: BlogTextAlign,
): void {
  for (const blk of getSelectedBlocks(root, range)) {
    if (align === "left") blk.style.removeProperty("text-align");
    else blk.style.textAlign = align;
  }
}

export function setBlocksLineHeight(
  root: HTMLElement,
  range: Range,
  lh: string,
): void {
  for (const blk of getSelectedBlocks(root, range)) {
    if (!lh || lh === "1.62") blk.style.removeProperty("line-height");
    else blk.style.lineHeight = lh;
  }
}

export function insertDividerAfterSelection(
  root: HTMLElement,
  range: Range,
  hrStyle: BlogHrStyle,
): Range {
  const blocks = getSelectedBlocks(root, range);
  const anchorBlock = blocks[blocks.length - 1];
  const hr = document.createElement("hr");
  if (hrStyle !== "line") hr.setAttribute("data-hr", hrStyle);

  const nextP = document.createElement("p");
  nextP.innerHTML = "<br>";

  if (anchorBlock && anchorBlock.parentNode) {
    const parent = anchorBlock.closest("ul, ol") || anchorBlock;
    parent.parentNode?.insertBefore(hr, parent.nextSibling);
    parent.parentNode?.insertBefore(nextP, hr.nextSibling);
  } else {
    root.appendChild(hr);
    root.appendChild(nextP);
  }

  const r = document.createRange();
  r.setStart(nextP, 0);
  r.collapse(true);
  const sel = window.getSelection();
  if (sel) {
    sel.removeAllRanges();
    sel.addRange(r);
  }
  return r;
}

export function insertInlineImageBlock(
  root: HTMLElement,
  range: Range,
  src: string,
  alt = "",
): Range {
  const blocks = getSelectedBlocks(root, range);
  const anchorBlock = blocks[blocks.length - 1];
  const pImg = document.createElement("p");
  const img = document.createElement("img");
  img.src = src;
  img.alt = alt.slice(0, 140);
  img.className = "blog-rich-img";
  img.setAttribute("data-width", "100");
  img.setAttribute("data-align", "center");
  pImg.appendChild(img);

  const nextP = document.createElement("p");
  nextP.innerHTML = "<br>";

  if (anchorBlock && anchorBlock.parentNode) {
    const parent = anchorBlock.closest("ul, ol") || anchorBlock;
    parent.parentNode?.insertBefore(pImg, parent.nextSibling);
    parent.parentNode?.insertBefore(nextP, pImg.nextSibling);
  } else {
    root.appendChild(pImg);
    root.appendChild(nextP);
  }

  const r = document.createRange();
  r.setStart(nextP, 0);
  r.collapse(true);
  const sel = window.getSelection();
  if (sel) {
    sel.removeAllRanges();
    sel.addRange(r);
  }
  return r;
}

export function insertOrUpdateLinkAtRange(
  root: HTMLElement,
  range: Range,
  label: string,
  target: string,
  variant: BlogCtaVariant,
  existingAnchor?: HTMLAnchorElement | null,
): Range {
  const cleanTarget = normalizeBlogTargetInput(target);
  const cleanLabel = label.replace(/[\r\n]/g, " ").trim();

  if (existingAnchor && root.contains(existingAnchor)) {
    existingAnchor.setAttribute("href", cleanTarget);
    existingAnchor.setAttribute("data-blog-target", cleanTarget);
    if (variant === "inline") existingAnchor.removeAttribute("data-blog-cta");
    else existingAnchor.setAttribute("data-blog-cta", variant);
    existingAnchor.setAttribute("class", ctaVariantClass(variant));
    const currentText = (existingAnchor.textContent || "").replace(/\u200B/g, "").trim();
    if (cleanLabel && cleanLabel !== currentText) {
      existingAnchor.textContent = cleanLabel;
    }
    const r = document.createRange();
    r.selectNodeContents(existingAnchor);
    const sel = window.getSelection();
    if (sel) {
      sel.removeAllRanges();
      sel.addRange(r);
    }
    return r;
  }

  const a = document.createElement("a");
  a.setAttribute("href", cleanTarget);
  a.setAttribute("data-blog-target", cleanTarget);
  if (variant !== "inline") a.setAttribute("data-blog-cta", variant);
  a.setAttribute("class", ctaVariantClass(variant));

  if (!range.collapsed) {
    const selectedText = range.toString().replace(/\u200B/g, "").trim();
    if (selectedText && selectedText === cleanLabel) {
      const frag = range.extractContents();
      // Remove nested anchors inside extracted fragment
      for (const nestedA of Array.from(frag.querySelectorAll("a"))) {
        unwrapElement(nestedA);
      }
      a.appendChild(frag);
    } else {
      range.deleteContents();
      a.textContent = cleanLabel || "Link";
    }
    range.insertNode(a);
    const r = document.createRange();
    r.setStartAfter(a);
    r.collapse(true);
    const sel = window.getSelection();
    if (sel) {
      sel.removeAllRanges();
      sel.addRange(r);
    }
    return r;
  }

  a.textContent = cleanLabel || "Link";
  range.insertNode(a);
  const space = document.createTextNode(" ");
  a.parentNode?.insertBefore(space, a.nextSibling);
  const r = document.createRange();
  r.setStart(space, 1);
  r.collapse(true);
  const sel = window.getSelection();
  if (sel) {
    sel.removeAllRanges();
    sel.addRange(r);
  }
  return r;
}

export function unwrapAnchorElement(anchor: HTMLAnchorElement, root: HTMLElement): Range {
  const parent = anchor.parentNode;
  if (!parent || !root.contains(anchor)) return placeCaretAtEnd(root);
  const firstChild = anchor.firstChild;
  const lastChild = anchor.lastChild;
  unwrapElement(anchor);
  const r = document.createRange();
  if (firstChild && lastChild) {
    r.setStartBefore(firstChild);
    r.setEndAfter(lastChild);
  } else {
    r.selectNodeContents(root);
    r.collapse(false);
  }
  const sel = window.getSelection();
  if (sel) {
    sel.removeAllRanges();
    sel.addRange(r);
  }
  return r;
}

export function inspectSelectionFormat(
  root: HTMLElement,
  range: Range | null,
): SelectionFormatState {
  const defaults: SelectionFormatState = {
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
  };

  if (!range || !isInsideRoot(range.startContainer, root)) return defaults;

  const anchorEl = getClosestElement(range.startContainer, root);
  if (!anchorEl) return defaults;

  // Block inspection
  const blk = anchorEl.closest(TEXT_BLOCK_SELECTOR) as HTMLElement | null;
  if (blk && root.contains(blk)) {
    const tag = blk.tagName.toLowerCase();
    if (tag === "h1" || tag === "h2" || tag === "h3" || tag === "h4") {
      defaults.blockKind = tag;
    } else if (tag === "blockquote") {
      defaults.blockKind = "blockquote";
      const t = (blk.getAttribute("data-tone") || "indigo") as BlogCalloutTone;
      defaults.calloutTone = t;
    } else if (tag === "li") {
      const parentList = blk.parentElement?.tagName.toLowerCase();
      defaults.blockKind = parentList === "ol" ? "ol" : "ul";
    } else if (tag === "p") {
      if (blk.getAttribute("data-lead") === "1") defaults.blockKind = "lead";
      else if (blk.getAttribute("data-small") === "1") defaults.blockKind = "small";
      else defaults.blockKind = "p";
    }
    const ta = (blk.style.textAlign || "").toLowerCase();
    if (ta === "center" || ta === "right" || ta === "justify") {
      defaults.textAlign = ta;
    }
    if (blk.style.lineHeight) {
      defaults.lineHeight = blk.style.lineHeight;
    }
  }

  // Inline ancestors inspection
  let cur: HTMLElement | null = anchorEl;
  let foundWeight = "";
  let foundSize = "";
  let foundFamily = "";
  let foundColor = "";
  let foundBg = "";

  while (cur && cur !== root) {
    const tag = cur.tagName.toLowerCase();
    if (tag === "strong" || tag === "b") {
      if (!foundWeight) foundWeight = "800";
    } else if (tag === "em" || tag === "i") {
      defaults.italic = true;
    } else if (tag === "u") {
      defaults.underline = true;
    } else if (tag === "s" || tag === "del" || tag === "strike") {
      defaults.strike = true;
    } else if (tag === "code") {
      defaults.code = true;
    } else if (tag === "mark") {
      if (!foundBg) foundBg = "rgba(246, 175, 22, 0.28)";
    }

    if (!foundColor && cur.style.color) {
      foundColor = sanitizeCssColor(cur.style.color) || cur.style.color;
    }
    if (!foundBg && cur.style.backgroundColor) {
      foundBg = sanitizeCssColor(cur.style.backgroundColor) || cur.style.backgroundColor;
    }
    if (!foundSize && cur.style.fontSize) {
      foundSize = sanitizeFontSizePx(cur.style.fontSize) || cur.style.fontSize;
    }
    if (!foundWeight && cur.style.fontWeight) {
      foundWeight = sanitizeFontWeight(cur.style.fontWeight) || "";
    }
    if (!foundFamily && cur.style.fontFamily) {
      foundFamily = cur.style.fontFamily;
    }
    if (cur.style.fontStyle === "italic") {
      defaults.italic = true;
    }
    cur = cur.parentElement;
  }

  if (foundColor) defaults.textColor = foundColor;
  if (foundBg) defaults.highlightColor = foundBg;
  if (foundFamily) defaults.fontFamily = matchBlogFontFamilyId(foundFamily);

  const computed = window.getComputedStyle(anchorEl);
  if (foundSize) {
    defaults.fontSizePx = parseInt(foundSize, 10) || 15;
  } else {
    const compPx = Math.round(parseFloat(computed.fontSize) || 15);
    defaults.fontSizePx = Math.max(10, Math.min(64, compPx));
  }

  if (foundWeight) {
    defaults.fontWeight = foundWeight;
  } else {
    const compW = Math.round((Number(computed.fontWeight) || 500) / 100) * 100;
    defaults.fontWeight = String(Math.max(400, Math.min(900, compW)));
  }
  defaults.bold = Number(defaults.fontWeight) >= 700;

  const linkEl = getActiveAnchor(range, root);
  if (linkEl) {
    const rawV = (linkEl.getAttribute("data-blog-cta") || "inline").toLowerCase();
    const variant: BlogCtaVariant =
      rawV === "cta" || rawV === "amber" || rawV === "outline" ? rawV : "inline";
    defaults.activeLink = {
      label: (linkEl.textContent || "").replace(/\u200B/g, "").trim(),
      target: normalizeBlogTargetInput(
        linkEl.getAttribute("data-blog-target") || linkEl.getAttribute("href") || "",
      ),
      variant,
    };
  }

  return defaults;
}

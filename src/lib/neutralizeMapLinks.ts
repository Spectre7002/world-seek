/**
 * Strips navigational attributes from Google Maps / Street View anchor tags
 * inside `container` and watches for Google re-adding or updating them on
 * panorama / viewport changes.
 *
 * Keeps the attribution graphics intact while preventing clicks, middle-clicks,
 * keyboard activation, hover URL previews, and DevTools inspection of `href`
 * coordinates.
 */
function stripAnchor(anchor: HTMLAnchorElement): void {
  if (anchor.hasAttribute("href")) anchor.removeAttribute("href");
  if (anchor.hasAttribute("target")) anchor.removeAttribute("target");
  if (anchor.hasAttribute("rel")) anchor.removeAttribute("rel");
  if (anchor.hasAttribute("ping")) anchor.removeAttribute("ping");
  if (anchor.hasAttribute("title")) anchor.removeAttribute("title");
  if (anchor.hasAttribute("aria-label")) anchor.removeAttribute("aria-label");
  if (anchor.getAttribute("tabindex") !== "-1") {
    anchor.setAttribute("tabindex", "-1");
  }
  if (anchor.getAttribute("aria-disabled") !== "true") {
    anchor.setAttribute("aria-disabled", "true");
  }
  if (anchor.draggable) {
    anchor.draggable = false;
  }
  if (anchor.style.pointerEvents !== "none") {
    anchor.style.pointerEvents = "none";
  }
  if (anchor.style.cursor !== "default") {
    anchor.style.cursor = "default";
  }
}

function scrubTree(root: ParentNode): void {
  const anchors = root.querySelectorAll("a");
  for (let i = 0; i < anchors.length; i++) {
    stripAnchor(anchors[i]);
  }
}

export function observeNeutralizeMapLinks(container: HTMLElement | null): () => void {
  if (!container || typeof MutationObserver === "undefined") {
    return () => {};
  }

  scrubTree(container);

  const observer = new MutationObserver((mutations) => {
    for (let i = 0; i < mutations.length; i++) {
      const m = mutations[i];
      if (m.type === "attributes" && m.target instanceof HTMLAnchorElement) {
        stripAnchor(m.target);
        continue;
      }
      if (m.type === "childList") {
        for (let j = 0; j < m.addedNodes.length; j++) {
          const node = m.addedNodes[j];
          if (node instanceof HTMLAnchorElement) {
            stripAnchor(node);
          } else if (node instanceof HTMLElement) {
            scrubTree(node);
          }
        }
      }
    }
  });

  observer.observe(container, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["href", "target", "rel", "ping", "title", "aria-label", "tabindex"],
  });

  return () => observer.disconnect();
}

export function blockLinkEvent(event: {
  preventDefault: () => void;
  stopPropagation: () => void;
}): void {
  event.preventDefault();
  event.stopPropagation();
}

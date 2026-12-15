// docs-media.js plays the docs' videos (docs-media plan, section 8). `pnpm media publish` copies it
// to the root of the docs repo, and Mintlify runs it on every page once the page is interactive.
//
// Each video is in the page twice, once for each theme, and CSS hides the one that the theme does
// not show. The videos have preload="none" and no autoplay, so the browser downloads no video until
// this script asks for it:
// - A loop that the theme shows downloads and plays, muted. The browser plays a video by itself only
//   when it is muted, and React does not always write the `muted` attribute, so the script sets the
//   property. When the reader prefers reduced motion, the loop does not play by itself: it gets a
//   play button, and loads only its metadata.
// - A loop that plays by itself opens large over the page when the reader clicks it, or presses
//   Enter or Space on it, as the docs enlarge an image. The large copy is a modal <dialog> that plays
//   muted in a loop. A click, the close button, Escape, a theme change or a move to another page
//   closes it, and the focus goes back to the loop that the theme shows. A loop with a play button
//   keeps the browser's own full-screen button instead.
// - A walkthrough that the theme shows loads its metadata, so its length shows.
// - A video that the theme hides is paused. A download already under way can still finish.
// It runs when the page loads, on Mintlify's mintlify:navigate event, when the theme changes (a class
// on <html>) and when the reduced-motion setting changes. A page with no such video is left alone.
(() => {
  // A second copy of the script on the same page leaves the work to the first.
  if ("docsMediaStarted" in window) {
    return;
  }
  Object.defineProperty(window, "docsMediaStarted", { value: true });

  const html = document.documentElement;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  // The loops this script started, as opposed to those the reader started with a play button.
  const started = new WeakSet();
  /** @type {(() => void) | null} Closes the large copy while one is open. */
  let closeLarge = null;
  let dark = html.classList.contains("dark");

  /** @param {Element | null} element */
  function isShownLoop(element) {
    return element instanceof HTMLVideoElement && element.getAttribute("data-docs-media") === "loop" && element.isConnected && getComputedStyle(element).display !== "none";
  }

  /**
   * Makes a loop open large on a click, or a plain video again. React does not write these
   * attributes, so it leaves them alone.
   * @param {HTMLVideoElement} video
   * @param {boolean} on
   */
  function enlargeable(video, on) {
    if (on) {
      video.setAttribute("data-docs-media-enlarge", "");
      video.tabIndex = 0;
      video.setAttribute("aria-label", "Enlarge the video");
      video.style.cursor = "zoom-in";
      // The <Frame> around the video clips anything outside it, so the focus ring goes inside.
      video.style.outlineOffset = "-4px";
    } else if (video.hasAttribute("data-docs-media-enlarge")) {
      video.removeAttribute("data-docs-media-enlarge");
      video.removeAttribute("tabindex");
      video.removeAttribute("aria-label");
      video.style.cursor = "";
      video.style.outlineOffset = "";
    }
  }

  /** @param {HTMLVideoElement} video */
  function showLoop(video) {
    video.muted = true;
    video.controls = reducedMotion.matches;
    enlargeable(video, !video.controls);
    if (reducedMotion.matches) {
      if (video.preload === "none") {
        video.preload = "metadata";
      }
      if (started.has(video)) {
        started.delete(video);
        video.pause();
      }
      return;
    }
    video.preload = "auto";
    if (video.paused && closeLarge === null) {
      started.add(video);
      // The browser can refuse to play by itself (a power-saving mode, or a setting that blocks
      // video): the reader then gets a play button.
      video.play().catch(() => {
        started.delete(video);
        video.controls = true;
        enlargeable(video, false);
      });
    }
  }

  function update() {
    for (const video of document.querySelectorAll("video")) {
      const kind = video.getAttribute("data-docs-media");
      if (kind === null) {
        continue;
      }
      if (getComputedStyle(video).display === "none") {
        started.delete(video);
        enlargeable(video, false);
        if (!video.paused) {
          video.pause();
        }
      } else if (kind === "loop") {
        showLoop(video);
      } else {
        enlargeable(video, false);
        if (video.preload === "none") {
          video.preload = "metadata";
        }
      }
    }
  }

  /**
   * Opens a large copy of a loop in a modal dialog, in the colors of the theme, with the focus on
   * its close button. The loop in the page pauses until the copy closes.
   * @param {HTMLVideoElement} video
   */
  function enlarge(video) {
    if (closeLarge !== null) {
      return;
    }
    const layer = document.createElement("dialog");
    layer.setAttribute("aria-label", "The video, enlarged");
    layer.setAttribute("data-docs-media-large", "");
    layer.style.cssText = [
      "position: fixed",
      "inset: 0",
      "width: 100%",
      "height: 100%",
      "max-width: none",
      "max-height: none",
      "margin: 0",
      "border: 0",
      "display: flex",
      "align-items: center",
      "justify-content: center",
      "padding: 64px 16px 16px",
      "box-sizing: border-box",
      "cursor: zoom-out",
      `background: ${dark ? "rgba(13, 13, 13, 0.92)" : "rgba(255, 255, 255, 0.92)"}`,
    ].join("; ");
    const large = document.createElement("video");
    large.muted = true;
    large.loop = true;
    large.playsInline = true;
    large.preload = "auto";
    large.poster = video.poster;
    large.src = video.currentSrc || video.src;
    // As wide as the window allows, and short enough for the padding of the dialog.
    large.style.cssText = "display: block; width: min(100%, 1920px, calc((100vh - 80px) * 16 / 9)); aspect-ratio: 16 / 9; border-radius: 8px; box-shadow: 0 8px 32px rgba(0, 0, 0, 0.25)";
    const close = document.createElement("button");
    close.type = "button";
    close.setAttribute("aria-label", "Close");
    close.textContent = "×";
    close.style.cssText = [
      "position: absolute",
      "top: 12px",
      "right: 12px",
      "width: 40px",
      "height: 40px",
      "border-radius: 50%",
      `border: 1px solid ${dark ? "rgba(255, 255, 255, 0.2)" : "rgba(0, 0, 0, 0.15)"}`,
      `background: ${dark ? "#1f1f1f" : "#ffffff"}`,
      `color: ${dark ? "#ffffff" : "#111111"}`,
      "font: 24px/1 sans-serif",
      "cursor: pointer",
    ].join("; ");
    layer.append(large, close);

    const overflow = html.style.overflow;
    /** @param {KeyboardEvent} event */
    const keys = (event) => {
      if (event.repeat) {
        // A held key that opened the copy does not press its close button.
        event.preventDefault();
      } else if (event.key === "Tab") {
        // The focus stays in the dialog: on the close button, and on the player when it has controls.
        event.preventDefault();
        (large.controls && document.activeElement === close ? large : close).focus();
      }
    };
    const shut = () => {
      if (closeLarge !== shut) {
        return;
      }
      closeLarge = null;
      document.removeEventListener("keydown", keys, true);
      if (layer.open) {
        layer.close();
      }
      layer.remove();
      html.style.overflow = overflow;
      update();
      // The loop that opened the copy, or the other theme's loop next to it when the theme changed.
      const back = [video, video.previousElementSibling, video.nextElementSibling].find(isShownLoop);
      if (back instanceof HTMLElement) {
        back.focus({ preventScroll: true });
      }
    };
    closeLarge = shut;
    // Escape closes the dialog by itself.
    layer.addEventListener("close", shut);
    // A click on a large copy that shows its own play button is for the player.
    layer.addEventListener("click", (event) => {
      if (event.target !== large || !large.controls) {
        shut();
      }
    });
    document.addEventListener("keydown", keys, true);
    html.style.overflow = "hidden";
    started.delete(video);
    video.pause();
    document.body.append(layer);
    layer.showModal();
    close.focus({ preventScroll: true });
    large.play().catch(() => {
      large.controls = true;
    });
  }

  /**
   * The loop that an event targets, when that loop opens large.
   * @param {Event} event
   * @returns {HTMLVideoElement | null}
   */
  function enlargeableTarget(event) {
    const target = event.target;
    return target instanceof HTMLVideoElement && target.hasAttribute("data-docs-media-enlarge") ? target : null;
  }

  document.addEventListener("click", (event) => {
    const video = enlargeableTarget(event);
    if (video !== null) {
      enlarge(video);
    }
  });
  document.addEventListener("keydown", (event) => {
    const video = enlargeableTarget(event);
    if (video !== null && !event.repeat && (event.key === "Enter" || event.key === " ")) {
      event.preventDefault();
      enlarge(video);
    }
  });
  window.addEventListener("mintlify:navigate", () => {
    closeLarge?.();
    update();
  });
  new MutationObserver(() => {
    const now = html.classList.contains("dark");
    if (now !== dark) {
      dark = now;
      closeLarge?.();
    }
    update();
  }).observe(html, { attributes: true, attributeFilter: ["class"] });
  reducedMotion.addEventListener("change", update);
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", update);
  } else {
    update();
  }
})();

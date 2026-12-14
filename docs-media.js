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

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  // The loops this script started, as opposed to those the reader started with a play button.
  const started = new WeakSet();

  /** @param {HTMLVideoElement} video */
  function showLoop(video) {
    video.muted = true;
    video.controls = reducedMotion.matches;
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
    if (video.paused) {
      started.add(video);
      // The browser can refuse to play by itself (a power-saving mode, or a setting that blocks
      // video): the reader then gets a play button.
      video.play().catch(() => {
        started.delete(video);
        video.controls = true;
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
        if (!video.paused) {
          video.pause();
        }
      } else if (kind === "loop") {
        showLoop(video);
      } else if (video.preload === "none") {
        video.preload = "metadata";
      }
    }
  }

  window.addEventListener("mintlify:navigate", update);
  new MutationObserver(update).observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  reducedMotion.addEventListener("change", update);
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", update);
  } else {
    update();
  }
})();

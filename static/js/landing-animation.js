// Hero animation of the landing page. Ported from the landing animation of the blog series "Information, geometry and
// neural codes" (InfoGeometryBlog: site/assets/infogeo/widgets/landing-animation.js; sources and provenance in its
// figures/landing_animation/README.md). Changes: sprite paths (static/img/landing/), the alt text, and the CSS classes
// read this page's colour variables (static/css/landing.css, section "hero animation").
// Scene 1: stimulus space, a grid with the frog at the centre and a circle of steps of equal size.
// Scene 2: a schematic smooth warp, phi_s(p) = p + s w(p) (M - I) p with w(p) = exp(-|p|^2 / (2 b^2)) and M
//   symmetric (tilt 25 degrees, stretches 1.9 and 0.8), turns the grid and the circle; the circle becomes an ellipse
//   whose axes lie along the eigenvectors of M. make_frames.py checks that the warp has no folds.
// Scene 3: the image moves along the long axis and then along the short axis. The frames are computed:
//   clip(x + 8 d v, -1, 1), v = eigenvector 2 or 4 of the multi-scale metric of the paper's Inception model of V1,
//   d = sin of the phase (sprite fig/landing/frames.png, row 0 long axis, row 1 short axis, 33 levels of d).
//   Before each axis moves, its tile shows the eigenvector in red and blue over the faint frog, as in the talk
//   (overlay.png, built by make_frames.py with the talk's convention), then the overlay fades out.
// Variant "video" (data-variant="video" on the figure, or ?variant=video in the page URL): 16:9 layout, larger text and
//   tiles and the line "primary visual cortex (V1)". Tile labels everywhere: "eigenvector 1" (long axis) and "eigenvector 2"
//   (short axis), the display order of the talk and of the paper's Figure 3E (eigenvalue ranks 2 and 4).
// prefers-reduced-motion: the last state is drawn still, with both images at d = +1; Play starts the loop anyway.
(() => {
  "use strict";

  const SVG_NS = "http://www.w3.org/2000/svg";
  const TILT = 25 * Math.PI / 180;
  const STRETCH = [1.9, 0.8];
  const BUMP = 0.5;
  const CIRCLE_R = 0.24;
  const LEVELS = 33;
  const TILE_PX = 64;
  const THUMB = 0.22; // width of the thumbnail in plane units (the plane spans -1 to 1)
  const LOOP_S = 19;
  const NARROW = window.matchMedia("(max-width: 640px)");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const scriptSrc = document.currentScript ? document.currentScript.src : location.href;
  const SPRITE = new URL("../img/landing/frames.png", scriptSrc).href;
  const OVERLAY = new URL("../img/landing/overlay.png", scriptSrc).href;
  const BACK_C = 0.45; // frog contrast under the overlay (talk: frog_overlay_v27.py)
  const TILE_BG = "#F6F5F8"; // backdrop of the overlay tiles in the talk

  const E_LONG = [Math.cos(TILT), Math.sin(TILT)];
  const E_SHORT = [Math.sin(TILT), -Math.cos(TILT)]; // pointing down and to the right, as in the talk
  const AXES = [E_LONG, E_SHORT];
  // M - I in the plane basis
  const K = (() => {
    const [c, s] = E_LONG;
    const a = STRETCH[0] - 1, b = STRETCH[1] - 1;
    return [[a * c * c + b * s * s, (a - b) * c * s], [(a - b) * c * s, a * s * s + b * c * c]];
  })();

  function warp(p, s) {
    const w = s * Math.exp(-(p[0] * p[0] + p[1] * p[1]) / (2 * BUMP * BUMP));
    return [p[0] + w * (K[0][0] * p[0] + K[0][1] * p[1]), p[1] + w * (K[1][0] * p[0] + K[1][1] * p[1])];
  }

  const clamp01 = (v) => Math.min(1, Math.max(0, v));
  const smooth = (v) => { const u = clamp01(v); return u * u * (3 - 2 * u); };
  const ramp = (t, a, b) => smooth((t - a) / (b - a));

  // Timeline (s). warp: 0 -> 1; slide: plane to the left; show: tiles and axes; axis k active; overlay weight per tile.
  // Per axis: overlay held 1.2 s, crossfade 0.6 s (overlay out, frog contrast 0.45 -> 1), one sine cycle of 3.2 s.
  const AXIS_T = [
    { overlayIn: null, overlayOut: 7.4, move: 8.0, end: 11.2 },
    { overlayIn: 11.2, overlayOut: 12.8, move: 13.4, end: 16.6 },
  ];
  const MOVE_S = 3.2, FADE_S = 0.6, FADE_IN_S = 0.4;
  function stateAt(t) {
    const back = ramp(t, 17.8, 19.0);
    const warpS = ramp(t, 2.5, 5.0) * (1 - back);
    const title = ramp(t, 3.0, 3.8) * (1 - back);
    const slide = ramp(t, 5.0, 5.8) * (1 - back);
    const show = ramp(t, 5.4, 6.2) * (1 - ramp(t, 17.8, 18.4));
    let active = -1;
    const d = [0, 0], overlay = [0, 0];
    AXIS_T.forEach((a, k) => {
      const start = a.overlayIn === null ? 6.2 : a.overlayIn;
      if (t >= start && t < a.end) active = k;
      if (t >= a.move && t < a.end) d[k] = Math.sin(2 * Math.PI * (t - a.move) / MOVE_S);
      const fadeIn = a.overlayIn === null ? 1 : ramp(t, a.overlayIn, a.overlayIn + FADE_IN_S);
      overlay[k] = (a.overlayIn === null || t >= a.overlayIn) && t < a.move ? fadeIn * (1 - ramp(t, a.overlayOut, a.move)) : 0;
    });
    return { warpS, title, slide, show, active, d, overlay, still: false };
  }

  const STILL = { warpS: 1, title: 1, slide: 1, show: 1, active: -1, d: [1, 1], overlay: [0, 0], still: true };

  const level = (d) => Math.max(0, Math.min(LEVELS - 1, Math.round((Math.asin(Math.max(-1, Math.min(1, d))) + Math.PI / 2) / (Math.PI / (LEVELS - 1)))));

  const LAYOUTS = {
    wide: {
      W: 820, H: 400, S: 340, y0: 44, x0Start: 240, x0End: 30, titleY: 26,
      tiles: [{ x: 540, y: 60, size: 140 }, { x: 540, y: 232, size: 140 }],
      labelDy: -10, leaders: true,
    },
    narrow: {
      W: 360, H: 560, S: 320, y0: 40, x0Start: 20, x0End: 20, titleY: 24,
      tiles: [{ x: 34, y: 412, size: 128 }, { x: 198, y: 412, size: 128 }],
      labelDy: -10, leaders: false,
    },
    video: {
      W: 800, H: 450, S: 370, y0: 58, x0Start: 215, x0End: 36, titleY: 38,
      tiles: [{ x: 562, y: 86, size: 156 }, { x: 562, y: 282, size: 156 }],
      labelDy: -12, leaders: true, areaY: 38,
    },
  };
  const LABELS = ["eigenvector 1", "eigenvector 2"]; // the talk's display order (paper Fig. 3E): eigenvalue ranks 2 and 4

  function el(name, attrs = {}, parent) {
    const e = document.createElementNS(SVG_NS, name);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
    if (parent) parent.appendChild(e);
    return e;
  }

  const fmt = (v) => (Math.round(v * 100) / 100).toString();

  class LandingAnimation {
    constructor(root) {
      this.root = root;
      root.igAnimation = this; // used by preview/shoot.mjs and render_landing_video.mjs to seek to a scene
      this.loopS = LOOP_S;
      this.variant = root.dataset.variant || new URLSearchParams(location.search).get("variant") || "page";
      this.stage = root.querySelector(".ig-anim-stage");
      this.button = root.querySelector(".ig-anim-toggle");
      this.time = 0;
      this.playing = !reducedMotion.matches;
      this.visible = true;
      this.last = null;
      this.raf = 0;
      this.build();
      this.button.hidden = false;
      this.button.addEventListener("click", () => this.toggle());
      NARROW.addEventListener("change", () => { this.build(); this.render(); });
      reducedMotion.addEventListener("change", () => { this.setPlaying(!reducedMotion.matches); });
      if ("IntersectionObserver" in window) {
        new IntersectionObserver((entries) => {
          this.visible = entries.some((e) => e.isIntersecting);
          this.schedule();
        }).observe(this.stage);
      }
      this.updateButton();
      this.render();
      this.schedule();
    }

    toggle() { this.setPlaying(!this.playing); }

    seek(t) { this.time = ((t % LOOP_S) + LOOP_S) % LOOP_S; this.stillShown = false; this.setPlaying(false); }

    setPlaying(on) {
      if (on && this.stillShown) { this.time = 0; this.stillShown = false; }
      this.playing = on;
      this.last = null;
      this.updateButton();
      this.render();
      this.schedule();
    }

    updateButton() {
      this.button.textContent = this.playing ? "Pause" : "Play";
      this.button.setAttribute("aria-label", this.playing ? "Pause the animation" : "Play the animation");
    }

    schedule() {
      if (this.raf || !this.playing || !this.visible) return;
      this.raf = requestAnimationFrame((now) => this.tick(now));
    }

    tick(now) {
      this.raf = 0;
      if (!this.playing || !this.visible) { this.last = null; return; }
      if (this.last !== null) this.time = (this.time + Math.min(0.1, (now - this.last) / 1000)) % LOOP_S;
      this.last = now;
      this.render();
      this.schedule();
    }

    build() {
      const video = this.variant === "video";
      const L = (this.L = video ? LAYOUTS.video : NARROW.matches ? LAYOUTS.narrow : LAYOUTS.wide);
      this.stage.textContent = "";
      if (video) this.stage.style.aspectRatio = `${L.W} / ${L.H}`;
      const svg = el("svg", {
        viewBox: `0 0 ${L.W} ${L.H}`, role: "img",
        "aria-label": "Animation in three scenes. A regular grid of stimulus space with image x, a photograph of a frog, at the centre and a small circle around it. The grid then warps smoothly and the circle becomes a tilted ellipse, the ellipse of the multi-scale metric. Finally, for eigenvector 1, the long axis of the ellipse, and then for eigenvector 2, its short axis, an enlarged copy of image x first shows the eigenvector in red and blue, and then image x moves back and forth along that axis.",
      }, this.stage);
      if (video) svg.classList.add("is-video");
      const defs = el("defs", {}, svg);
      const clipId = `ig-la-clip-${Math.random().toString(36).slice(2, 8)}`;
      this.clipRect = el("rect", { width: L.S, height: L.S }, el("clipPath", { id: clipId }, defs));

      this.plane = el("g", {}, svg);
      el("rect", { fill: "none", class: "ig-la-frame", x: 0, y: 0, width: L.S, height: L.S }, this.plane);
      const clipped = el("g", { "clip-path": `url(#${clipId})` }, this.plane);
      this.gridPaths = [];
      const ticks = [];
      for (let k = -6; k <= 6; k++) ticks.push(k / 5);
      for (const c of ticks) {
        for (const vertical of [true, false]) {
          const pts = [];
          for (let i = 0; i <= 90; i++) { const u = -1.3 + 2.6 * i / 90; pts.push(vertical ? [c, u] : [u, c]); }
          this.gridPaths.push({ pts, node: el("path", { fill: "none", class: "ig-la-grid" }, clipped) });
        }
      }
      this.circlePts = [];
      for (let i = 0; i < 120; i++) { const a = 2 * Math.PI * i / 120; this.circlePts.push([CIRCLE_R * Math.cos(a), CIRCLE_R * Math.sin(a)]); }
      this.ellipseFill = el("path", { class: "ig-la-ellipse-fill" }, clipped);
      this.circleInk = el("path", { fill: "none", class: "ig-la-circle" }, clipped);
      this.circleRose = el("path", { fill: "none", class: "ig-la-ellipse" }, clipped);
      this.axisNodes = AXES.map((_, k) => el("line", { class: k === 0 ? "ig-la-axis-long" : "ig-la-axis-short" }, clipped));
      this.centreDot = el("circle", { class: "ig-la-dot", r: 3 }, clipped);
      this.endDots = AXES.map((_, k) => el("circle", { class: k === 0 ? "ig-la-end-long" : "ig-la-end-short", r: 3.5 }, clipped));
      this.thumb = this.spriteImage(clipped, "ig-la-thumb");
      this.thumbBorder = el("rect", { fill: "none", class: "ig-la-thumb-border" }, clipped);
      this.titleA = el("text", { class: "ig-la-title", "text-anchor": "middle" }, svg);
      this.titleA.textContent = "stimulus space";
      this.titleB = el("text", { class: "ig-la-title ig-la-rose", "text-anchor": "middle" }, svg);
      this.titleB.textContent = "multi-scale metric";

      this.tileGroup = el("g", {}, svg);
      this.area = null;
      if (video) {
        const xc = L.tiles[0].x + L.tiles[0].size / 2;
        this.area = el("text", { class: "ig-la-title ig-la-area", x: xc, y: L.areaY, "text-anchor": "middle" }, this.tileGroup);
        this.area.textContent = "primary visual cortex (V1)";
      }
      this.leaders = L.leaders ? AXES.map(() => el("line", { class: "ig-la-leader" }, this.tileGroup)) : [];
      this.tiles = L.tiles.map((T, k) => {
        const label = el("text", { class: `ig-la-label${k === 0 ? " ig-la-rose" : ""}`, x: T.x + T.size / 2, y: T.y + L.labelDy, "text-anchor": "middle" }, this.tileGroup);
        label.textContent = LABELS[k];
        const img = this.spriteImage(this.tileGroup, "ig-la-tile");
        img.svg.setAttribute("x", T.x); img.svg.setAttribute("y", T.y);
        img.svg.setAttribute("width", T.size); img.svg.setAttribute("height", T.size);
        // overlay layers: backdrop (lowers the frog contrast to BACK_C) and the red/blue map with per-pixel alpha
        const backdrop = el("rect", { x: T.x, y: T.y, width: T.size, height: T.size, fill: TILE_BG, class: "ig-la-backdrop" }, this.tileGroup);
        const map = el("svg", { class: "ig-la-overlay", x: T.x, y: T.y, width: T.size, height: T.size, viewBox: `${k * TILE_PX} 0 ${TILE_PX} ${TILE_PX}`, preserveAspectRatio: "none" }, this.tileGroup);
        el("image", { href: OVERLAY, width: 2 * TILE_PX, height: TILE_PX, preserveAspectRatio: "none" }, map);
        const border = el("rect", { fill: "none", class: k === 0 ? "ig-la-border-long" : "ig-la-border-short", x: T.x, y: T.y, width: T.size, height: T.size }, this.tileGroup);
        return { img, border, label, backdrop, map };
      });
    }

    spriteImage(parent, cls) {
      const s = el("svg", { class: cls, viewBox: `0 0 ${TILE_PX} ${TILE_PX}`, preserveAspectRatio: "none" }, parent);
      el("image", { href: SPRITE, width: TILE_PX * LEVELS, height: 2 * TILE_PX, preserveAspectRatio: "none" }, s);
      return { svg: s, set(row, col) { s.setAttribute("viewBox", `${col * TILE_PX} ${row * TILE_PX} ${TILE_PX} ${TILE_PX}`); } };
    }

    render() {
      const reduce = reducedMotion.matches && !this.playing;
      this.stillShown = reduce;
      const st = reduce ? STILL : stateAt(this.time);
      const L = this.L;
      const x0 = L.x0Start + (L.x0End - L.x0Start) * st.slide;
      const half = L.S / 2;
      const toPx = (p) => [half + p[0] * half, half - p[1] * half];
      const path = (pts, close) => pts.map((p, i) => { const q = toPx(p); return `${i ? "L" : "M"}${fmt(q[0])} ${fmt(q[1])}`; }).join("") + (close ? "Z" : "");

      this.plane.setAttribute("transform", `translate(${fmt(x0)} ${L.y0})`);
      this.clipRect.setAttribute("x", 0);
      for (const g of this.gridPaths) g.node.setAttribute("d", path(g.pts.map((p) => warp(p, st.warpS)), false));
      const ring = path(this.circlePts.map((p) => warp(p, st.warpS)), true);
      for (const n of [this.circleInk, this.circleRose, this.ellipseFill]) n.setAttribute("d", ring);
      this.circleInk.style.opacity = 1 - st.warpS;
      this.circleRose.style.opacity = st.warpS;
      this.ellipseFill.style.opacity = st.warpS;
      this.titleA.setAttribute("x", fmt(x0 + half)); this.titleA.setAttribute("y", L.titleY);
      this.titleB.setAttribute("x", fmt(x0 + half)); this.titleB.setAttribute("y", L.titleY);
      // one title at a time: the first fades out over the first half of the change, the second fades in over the second half
      this.titleA.style.opacity = clamp01(1 - 2 * st.title);
      this.titleB.style.opacity = clamp01(2 * st.title - 1);

      // axes, through the centre, ends on the warped circle (the warp keeps these two lines)
      AXES.forEach((e, k) => {
        const a = toPx(warp([-CIRCLE_R * e[0], -CIRCLE_R * e[1]], 1));
        const b = toPx(warp([CIRCLE_R * e[0], CIRCLE_R * e[1]], 1));
        const n = this.axisNodes[k];
        n.setAttribute("x1", fmt(a[0])); n.setAttribute("y1", fmt(a[1]));
        n.setAttribute("x2", fmt(b[0])); n.setAttribute("y2", fmt(b[1]));
        n.style.opacity = st.show * (st.active === -1 || st.active === k ? 1 : 0.35);
        const dot = this.endDots[k];
        dot.setAttribute("cx", fmt(b[0])); dot.setAttribute("cy", fmt(b[1]));
        dot.style.opacity = st.still ? 1 : 0;
      });
      const c = toPx([0, 0]);
      this.centreDot.setAttribute("cx", fmt(c[0])); this.centreDot.setAttribute("cy", fmt(c[1]));
      this.centreDot.style.opacity = st.active >= 0 ? 1 : 0;

      // thumbnail: at the centre, or moved along the active axis (warped position of the step d r e)
      const k = st.active;
      const d = k >= 0 ? st.d[k] : 0;
      const pos = k >= 0 ? warp([d * CIRCLE_R * AXES[k][0], d * CIRCLE_R * AXES[k][1]], 1) : [0, 0];
      const q = toPx(pos);
      const w = THUMB * half;
      const ts = this.thumb.svg;
      ts.setAttribute("x", fmt(q[0] - w / 2)); ts.setAttribute("y", fmt(q[1] - w / 2));
      ts.setAttribute("width", fmt(w)); ts.setAttribute("height", fmt(w));
      for (const [a, v] of [["x", q[0] - w / 2], ["y", q[1] - w / 2], ["width", w], ["height", w]]) this.thumbBorder.setAttribute(a, fmt(v));
      this.thumb.set(k >= 0 ? k : 0, level(d));

      // tiles
      this.tileGroup.style.opacity = st.show;
      this.tiles.forEach((T, j) => {
        T.img.set(j, level(st.d[j]));
        const on = st.still || st.active === -1 || st.active === j;
        T.img.svg.style.opacity = on ? 1 : 0.45;
        T.label.style.opacity = on ? 1 : 0.45;
        const w = st.overlay[j];
        // talk: back = c * frog + (1 - c) * TILE_BG with c from BACK_C (overlay on) to 1 (overlay off); then the map at alpha w * a
        T.backdrop.style.opacity = w * (1 - BACK_C) * (on ? 1 : 0.45);
        T.map.style.opacity = w * (on ? 1 : 0.45);
        T.border.classList.toggle("is-active", st.active === j);
      });
      this.leaders.forEach((n, j) => {
        const e = AXES[j];
        const b = toPx(warp([CIRCLE_R * e[0], CIRCLE_R * e[1]], 1));
        const T = L.tiles[j];
        n.setAttribute("x1", fmt(x0 + b[0] + 8)); n.setAttribute("y1", fmt(L.y0 + b[1]));
        n.setAttribute("x2", fmt(T.x - 10)); n.setAttribute("y2", fmt(T.y + T.size / 2));
      });
    }
  }

  document.querySelectorAll('[data-widget="landing-animation"]').forEach((root) => new LandingAnimation(root));
})();

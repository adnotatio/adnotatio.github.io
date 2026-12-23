/* The stage: one pinned drawing whose every property is a function of how far
   the page has been scrolled. There is no clock and no easing, so the drawing
   stops the instant the scroll does and plays backwards on the way up.

   Progress `p` is counted in chapters: 0.5 is the hero at rest, 1.5 the middle
   of the first chapter, and so on. Scenes register with `ADN.scene` and are
   given `p` on every frame. */
(function (global) {
  "use strict";

  var ADN = global.ADN;
  var K = ADN.kit;
  var iso = ADN.iso;
  var clamp = ADN.clamp;
  var lerp = ADN.lerp;

  /* Scenes are composed for this frame at camera scale 1; `fit` maps it onto
     whatever size the stage really has. */
  var REF_W = 900;
  var REF_H = 760;

  /* Painted back to front. A scene draws into the layer that matches where its
     things stand relative to the recording, which is what keeps one module's
     artwork from covering another's. */
  var LAYERS = ["host", "ground", "back", "record", "front", "over"];

  /* How close a caption's words may come to the edge of the pane. */
  var EDGE = 8;

  /* Where things stand, in world units on the ground (z = 0). The recording is
     the origin; every scene keeps to its own plots so that nothing collides
     when the camera pulls back and the whole instance is in view.
     On screen, x - y grows to the right and x + y grows downwards. */
  ADN.world = {
    plate: { x: 0, y: 0, w: 600, d: 240 },
    /* The instance: everything below stands on it, the rest is outside. */
    platform: { x: -260, y: -440, w: 1320, d: 1140 },
    plots: {
      stacks: { x: 700, y: -300, w: 340, d: 280 },
      clips: { x: 700, y: 60, w: 260, d: 180 },
      map: { x: -140, y: 340, w: 360, d: 360 },
      campaign: { x: 360, y: 340, w: 600, d: 130 },
      /* Outside the platform: the runner behind it, the exports in front. */
      runner: { x: 380, y: -740, w: 260, d: 220 },
      exports: { x: 150, y: 780, w: 260, d: 180 }
    },
    /* Kept clear of plots so a line can run from one side to the other:
       the runner's link arrives along x = 510, the exports leave along x = 290. */
    lanes: { runner: 510, exports: 290 }
  };

  var scenes = [];
  var layers = {};
  var labels = [];
  var listeners = [];
  var chapters = [];
  var sections = [];
  var stops = [];
  var root = null;
  var svg = null;
  var world = null;
  var overlay = null;
  var probe = null;
  var width = 0;
  var height = 0;
  var anchor = 0;
  var origin = 0.5;
  var tx = 0;
  var ty = 0;
  var queued = false;
  var dirty = true;
  var lastProgress = -1;
  /* Where the reader is, as progress before it is stepped for reduced motion. */
  var place = -1;
  var reduced = global.matchMedia("(prefers-reduced-motion: reduce)");
  /* A narrow window has a small pane whichever way it is laid out, and scenes
     frame a small pane closer (`stage.compact`). */
  var narrow = global.matchMedia("(max-width: 899px)");
  /* Word for word the condition on which the stylesheet stacks the pane over
     the copy. */
  var stacked = global.matchMedia("(max-width: 559px), (max-width: 899px) and (max-aspect-ratio: 6/5)");

  var stage = (ADN.stage = {
    progress: 0.5,
    /* 0..1 across the whole page: the position in the recording. */
    playhead: 0,
    count: 0,
    fit: 1,
    scale: 1,
    compact: false,
    layer: function (name) {
      return layers[name];
    },
    label: label,
    on: function (listener) {
      listeners.push(listener);
    },
    init: init,
    scrollToProgress: scrollToProgress
  });

  /* def: { camera: [[p, {x, y, z, s}], ...], build(stage), update(p, stage) } */
  ADN.scene = function (name, def) {
    def.name = name;
    scenes.push(def);
  };

  function project(x, y, z) {
    return [tx + iso.x(x, y) * stage.scale, ty + iso.y(x, y, z) * stage.scale];
  }

  /* A caption pinned to a world point but drawn in screen space, so it keeps
     its size and stays upright while the camera zooms. A centred caption
     stands above its leader, or hangs below it when `dy` points down.
     o: { at: [x, y, z], text, sub, side: "right" | "left" | "center", dx, dy, dot: false, cls } */
  function label(o) {
    var side = o.side || "right";
    var dx = o.dx == null ? (side === "left" ? -26 : side === "center" ? 0 : 26) : o.dx;
    var dy = o.dy == null ? (side === "center" ? -22 : 0) : o.dy;
    var pad = side === "left" ? -6 : side === "center" ? 0 : 6;
    var anchorAt = side === "left" ? "end" : side === "center" ? "middle" : "start";
    var above = side === "center" && dy <= 0;
    var first = side !== "center" ? dy + 4 : above ? dy - (o.sub ? 21 : 7) : dy + 13;
    var last = o.sub ? first + 14 : first;

    var g = K.el("g", { class: "label" + (o.cls ? " " + o.cls : "") }, overlay);
    g.style.display = "none";
    if (o.dot !== false) K.el("circle", { r: 1.75, class: "label-dot" }, g);
    var leader = dx || dy ? K.el("line", { x1: 0, y1: 0, x2: dx, y2: dy, class: "label-leader" }, g) : null;
    var main = K.el("text", { x: dx + pad, y: first, "text-anchor": anchorAt, class: "label-text", text: o.text }, g);
    var sub = o.sub
      ? K.el("text", { x: dx + pad, y: first + 14, "text-anchor": anchorAt, class: "label-sub", text: o.sub }, g)
      : null;

    var item = {
      at: o.at.slice(),
      node: g,
      alpha: 0,
      side: side,
      reach: dx + pad,
      extent: 0,
      /* The words, measured from the point: the top of the first line and
         the foot of the last. */
      top: first - 10,
      bottom: last + 4,
      /* Words that stand above or below their point can be moved along the
         edge of the pane. Words level with it would run over it, so those
         change sides instead. */
      slides: side === "center" || Math.abs(dy) >= 12,
      flipped: false,
      sx: 0,
      sy: 0,
      show: function (alpha) {
        var a = Math.round(clamp(alpha, 0, 1) * 1000) / 1000;
        if (a !== item.alpha) {
          item.alpha = a;
          g.style.display = a > 0.002 ? "" : "none";
          g.style.opacity = a;
        }
        return item;
      },
      to: function (x, y, z) {
        item.at[0] = x;
        item.at[1] = y;
        item.at[2] = z;
        return item;
      },
      set: function (value) {
        main.textContent = value;
        item.extent = 0;
        return item;
      },
      measure: function () {
        item.extent = Math.max(main.getComputedTextLength(), sub ? sub.getComputedTextLength() : 0);
      },
      flip: function (on) {
        item.flipped = on;
        var sign = on ? -1 : 1;
        var end = (side === "left") !== on ? "end" : "start";
        if (leader) leader.setAttribute("x2", sign * dx);
        main.setAttribute("x", sign * (dx + pad));
        main.setAttribute("text-anchor", end);
        if (sub) {
          sub.setAttribute("x", sign * (dx + pad));
          sub.setAttribute("text-anchor", end);
        }
      },
      /* Moves the words, and the end of the leader with them. Only a caption
         that never flips is moved sideways. */
      shift: function (sx, sy) {
        if (sx !== item.sx) {
          item.sx = sx;
          if (leader) leader.setAttribute("x2", dx + sx);
          main.setAttribute("x", dx + pad + sx);
          if (sub) sub.setAttribute("x", dx + pad + sx);
        }
        if (sy !== item.sy) {
          item.sy = sy;
          if (leader) leader.setAttribute("y2", dy + sy);
          main.setAttribute("y", first + sy);
          if (sub) sub.setAttribute("y", first + 14 + sy);
        }
      }
    };
    labels.push(item);
    return item;
  }

  /* The nearest value to zero that keeps a stretch lo..hi inside its bounds;
     where it cannot fit, the near bound is the one kept. */
  function inward(lo, hi) {
    return Math.round(Math.max(lo, Math.min(0, hi)) * 2) / 2;
  }

  /* Captions are kept inside the pane by clamping, which is linear in the
     scroll like everything else: the words stop at the edge while their point
     moves on, and the leader follows. */
  function placeLabels() {
    var right = width - EDGE;
    var foot = height - stage.inset - EDGE;
    for (var i = 0; i < labels.length; i++) {
      var item = labels[i];
      if (item.alpha <= 0.002) continue;
      var p = project(item.at[0], item.at[1], item.at[2]);
      item.node.setAttribute("transform", "translate(" + Math.round(p[0] * 2) / 2 + " " + Math.round(p[1] * 2) / 2 + ")");
      /* Measured once, while it is displayed. */
      if (!item.extent) item.measure();

      var sy = inward(EDGE - p[1] - item.top, foot - p[1] - item.bottom);
      if (item.slides) {
        var from = p[0] + item.reach - (item.side === "left" ? item.extent : item.side === "center" ? item.extent / 2 : 0);
        item.shift(inward(EDGE - from, right - from - item.extent), sy);
        continue;
      }
      item.shift(0, sy);
      var far = item.side === "right" ? p[0] + item.reach + item.extent : p[0] + item.reach - item.extent;
      var out = item.side === "right" ? far > right : far < EDGE;
      if (out !== item.flipped) item.flip(out);
    }
  }

  /* A stop may carry `m`, a partial override used in a narrow window, where
     the pane is small and a scene may need to stand closer. */
  function resolve(stop) {
    var value = stop[1];
    if (!stage.compact || !value.m) return value;
    return {
      x: value.m.x == null ? value.x : value.m.x,
      y: value.m.y == null ? value.y : value.m.y,
      z: value.m.z == null ? value.z : value.m.z,
      s: value.m.s == null ? value.s : value.m.s
    };
  }

  function cameraAt(p) {
    if (!stops.length) return { x: 0, y: 0, z: 0, s: 1 };
    var a = stops[0];
    if (p <= a[0]) return resolve(a);
    for (var i = 1; i < stops.length; i++) {
      var b = stops[i];
      if (p <= b[0]) {
        var t = (p - a[0]) / (b[0] - a[0]);
        var from = resolve(a);
        var to = resolve(b);
        return {
          x: lerp(from.x, to.x, t),
          y: lerp(from.y, to.y, t),
          z: lerp(from.z || 0, to.z || 0, t),
          s: lerp(from.s, to.s, t)
        };
      }
      a = b;
    }
    return resolve(a);
  }

  function applyCamera(camera) {
    var k = camera.s * stage.fit;
    tx = width / 2 - iso.x(camera.x, camera.y) * k;
    ty = (height - stage.inset) / 2 - iso.y(camera.x, camera.y, camera.z || 0) * k;
    stage.scale = k;
    world.setAttribute("transform", "translate(" + K.n(tx) + " " + K.n(ty) + ") scale(" + k.toFixed(4) + ")");
  }

  function measure() {
    /* The SVG's own box and not the frame's, which is larger by its border:
       one unit of the drawing is then exactly one pixel. */
    var rect = svg.getBoundingClientRect();
    width = rect.width;
    height = rect.height;
    svg.setAttribute("viewBox", "0 0 " + K.n(width) + " " + K.n(height));

    var bar = root.querySelector(".stage-bar");
    /* The transport bar covers the foot of the pane; the drawing centres on
       what is left above it. */
    stage.inset = bar ? bar.getBoundingClientRect().height : 0;
    stage.fit = Math.min(width / REF_W, (height - stage.inset) / REF_H);
    /* A wide window that is very short, such as a large phone on its side,
       leaves a pane as small as a narrow window does. */
    stage.compact = narrow.matches || stage.fit < 0.5;

    var scrollY = global.pageYOffset;
    sections = chapters.map(function (node) {
      var r = node.getBoundingClientRect();
      return { top: r.top + scrollY, height: r.height };
    });

    /* The reading line. Beside the stage it is the middle of the area under
       the header. Under a stacked pane the copy has only a short band, and
       the line sits lower in it, so that a chapter's drawing starts once its
       first lines are in the band and not while they are still below it. */
    var header = parseFloat(global.getComputedStyle(document.documentElement).getPropertyValue("--header-height")) || 0;
    var pinned = stacked.matches ? header + root.parentNode.getBoundingClientRect().height : header;
    var tall = probe.getBoundingClientRect().height || global.innerHeight;
    anchor = pinned + (tall - pinned) * (stacked.matches ? 0.64 : 0.5);
    /* The recording starts where the page does: at the top of the page the
       reading line is already a little way into the first chapter, by an
       amount that depends on the layout, and the clock must read zero there. */
    origin = Math.max(0.5, progressAt(0));
  }

  function progressAt(scrollY) {
    var line = scrollY + anchor;
    var last = sections.length - 1;
    for (var i = 0; i <= last; i++) {
      var s = sections[i];
      if (line < s.top + s.height || i === last) return i + clamp((line - s.top) / s.height, 0, 1);
    }
    return 0;
  }

  function scrollToProgress(p) {
    if (!sections.length) return;
    var i = clamp(Math.floor(p), 0, sections.length - 1);
    var s = sections[i];
    global.scrollTo({ top: Math.max(0, s.top + (p - i) * s.height - anchor), behavior: "instant" });
    dirty = true;
    frame();
  }

  function frame() {
    queued = false;
    if (!root) return;

    var p = progressAt(global.pageYOffset);
    place = p;
    /* With reduced motion the drawing steps from one chapter's resting state
       to the next and never travels. */
    if (reduced.matches) p = Math.min(Math.floor(p), stage.count - 1) + 0.5;
    if (!dirty && p === lastProgress) return;
    dirty = false;
    lastProgress = p;

    stage.progress = p;
    stage.playhead = ADN.ramp(p, origin, stage.count);
    applyCamera(cameraAt(p));

    for (var i = 0; i < scenes.length; i++) {
      var scene = scenes[i];
      if (scene.broken || !scene.update) continue;
      try {
        scene.update(p, stage);
      } catch (error) {
        scene.broken = true;
        if (global.console) global.console.error("[adnotatio] scene " + scene.name + " stopped:", error);
      }
    }

    placeLabels();
    for (var j = 0; j < listeners.length; j++) listeners[j](p, stage);
  }

  function request() {
    if (queued) return;
    queued = true;
    global.requestAnimationFrame(frame);
  }

  /* Everything that turns a scroll offset into progress. The reading line is
     part of it: WebKit reports a changed media query only after the resize
     event, so the line settles one measurement later than the chapters do. */
  function mapping() {
    return (
      anchor +
      ";" +
      sections
        .map(function (s) {
          return s.height;
        })
        .join()
    );
  }

  function remeasure() {
    if (!root) return;
    var held = place;
    var before = mapping();
    measure();
    /* The chapters are sized by the window, so once it is another size the
       same scroll offset is another place in them, and the reader is put back
       where they were. Not in the first chapter, which starts at the top of
       the page in every layout, nor past the last, where the page is no
       longer counted in chapters. */
    if (before !== mapping() && held >= 1 && held < stage.count) {
      scrollToProgress(held);
      place = held;
      return;
    }
    dirty = true;
    request();
  }

  function init(node) {
    root = node;
    svg = K.el("svg", { class: "stage-svg", focusable: "false", "aria-hidden": "true" });
    root.insertBefore(svg, root.firstChild);
    world = K.el("g", { class: "world" }, svg);
    for (var i = 0; i < LAYERS.length; i++) layers[LAYERS[i]] = K.el("g", { class: "layer layer-" + LAYERS[i] }, world);
    overlay = K.el("g", { class: "labels" }, svg);
    /* As tall as the small viewport, which is what the stylesheet sizes the
       pane by. A phone's address bar sliding away changes innerHeight and
       fires resize, but moves nothing that is laid out. */
    probe = document.createElement("div");
    probe.style.cssText = "position:fixed;top:0;left:0;width:0;height:100vh;height:100svh;visibility:hidden;pointer-events:none";
    root.appendChild(probe);

    chapters = [].slice.call(document.querySelectorAll("[data-chapter]"));
    stage.count = chapters.length;

    for (var s = 0; s < scenes.length; s++) {
      var scene = scenes[s];
      try {
        if (scene.build) scene.build(stage);
        if (scene.camera) stops = stops.concat(scene.camera);
      } catch (error) {
        scene.broken = true;
        if (global.console) global.console.error("[adnotatio] scene " + scene.name + " failed to build:", error);
      }
    }
    stops.sort(function (a, b) {
      return a[0] - b[0];
    });

    measure();
    frame();

    global.addEventListener("scroll", request, { passive: true });
    global.addEventListener("resize", remeasure);
    global.addEventListener("load", remeasure);
    if (reduced.addEventListener) reduced.addEventListener("change", remeasure);
    if (narrow.addEventListener) narrow.addEventListener("change", remeasure);
    if (stacked.addEventListener) stacked.addEventListener("change", remeasure);
    /* The copy reflows when a font arrives or a line wraps differently, and
       every chapter boundary moves with it. */
    if (global.ResizeObserver) {
      var copy = document.querySelector(".copy");
      if (copy) new global.ResizeObserver(remeasure).observe(copy);
    }
  }
})(window);

/* The recording: one plate that separates into the annotator's layers
   (waveform, spectrogram, annotations, review) and closes again. Every other
   scene stands around it, so its geometry is published as `ADN.record`. */
(function (global) {
  "use strict";

  var ADN = global.ADN;
  var K = ADN.kit;
  var S = ADN.spectrogram;
  var ramp = ADN.ramp;
  var track = ADN.track;

  /* Time runs along world x, frequency along world y with the high end at
     y = 0, so the artwork reads like the pane in the product. */
  var W = 600;
  var D = 240;
  var THICK = 8;
  var GAP = 105;
  var REVIEW_GAP = 92;
  /* How far the closed plate rises once it becomes the top of its collection's
     stack. The organise scene draws the stack underneath to the same height. */
  var STACK = 54;

  var record = (ADN.record = {
    W: W,
    D: D,
    THICK: THICK,
    STACK: STACK,
    /* Plane groups in plate coordinates (u: 0..W time, v: 0..D frequency, top
       is high). Anything appended travels with its layer. */
    sheets: {},
    /* Filled on every frame, before the other scenes run:
       explode / review 0..1, and the height of each layer's surface. */
    state: { explode: 0, review: 0, base: 0, zWave: 0, zSpec: THICK, zAnn: THICK + 1, zReview: THICK + 1, zTop: THICK + 1 },
    u: function (seconds) {
      return (seconds / S.DURATION) * W;
    },
    v: function (hz) {
      return (1 - S.mOf(hz)) * D;
    }
  });

  var whole = null;
  var lifts = {};
  var glass = null;
  var cuts = null;
  var reviewGlass = null;
  var heads = [];
  var curtain = null;
  var posts = [];
  var names = {};

  /* Each layer is a plane inside a group that is only ever translated, so
     lifting a layer is one attribute and its children come along. */
  function layer(parent, name, z) {
    lifts[name] = K.group(parent, "lift lift-" + name);
    var sheet = K.plane(lifts[name], { x: 0, y: 0, z: z });
    record.sheets[name] = sheet;
    return sheet;
  }

  function frameRect(parent, cls) {
    return K.el("rect", { x: 0, y: 0, width: W, height: D, class: cls }, parent);
  }

  function playhead(parent) {
    var line = K.el("line", { x1: 0, y1: 0, x2: 0, y2: D, class: "playhead-line" }, parent);
    heads.push(line);
    return line;
  }

  function buildWave(parent) {
    var sheet = layer(parent, "wave", 0);
    frameRect(sheet, "sheet");
    K.el("line", { x1: 0, y1: D / 2, x2: W, y2: D / 2, class: "rule-soft" }, sheet);

    var above = S.PEAKS.above;
    var below = S.PEAKS.below;
    var buckets = above.length;
    var reach = D * 0.42;
    var upper = [];
    var lower = [];
    for (var i = 0; i < buckets; i++) {
      var u = K.n(((i + 0.5) / buckets) * W);
      upper.push(u + " " + K.n(D / 2 - above[i] * reach));
      lower.unshift(u + " " + K.n(D / 2 + below[i] * reach));
    }
    K.el("path", { d: "M" + upper.join("L") + "L" + lower.join("L") + "Z", class: "wave-ink" }, sheet);
    playhead(sheet);
  }

  function buildSpectrogram(parent) {
    lifts.spec = K.group(parent, "lift lift-spec");
    K.slab(lifts.spec, { x: 0, y: 0, z: 0, w: W, d: D, h: THICK, cls: "plate" });
    var sheet = K.plane(lifts.spec, { x: 0, y: 0, z: THICK });
    record.sheets.spec = sheet;

    /* The plane's matrix lays the image flat. The id lets another scene show
       a cut of the same picture with <use> instead of loading a second one. */
    K.el(
      "image",
      { id: "adn-spectrogram", href: S.PICTURE, x: 0, y: 0, width: W, height: D, preserveAspectRatio: "none" },
      sheet
    );
    frameRect(sheet, "plate-edge");

    var ticks = K.group(sheet, "ticks");
    for (var i = 0; i < S.TICKS.length; i++) {
      var v = record.v(S.TICKS[i].hz);
      K.el("line", { x1: -5, y1: K.n(v), x2: 0, y2: K.n(v), class: "rule-soft" }, ticks);
      K.text(ticks, { x: -9, y: K.n(v + 3), text: S.TICKS[i].label, anchor: "end" });
    }
    for (var s = 0; s <= S.DURATION; s += 1) {
      var u = record.u(s);
      K.el("line", { x1: K.n(u), y1: D, x2: K.n(u), y2: D + 5, class: "rule-soft" }, ticks);
      K.text(ticks, { x: K.n(u), y: D + 16, text: s + " s", anchor: "middle" });
    }
    record.ticks = ticks;
    playhead(sheet);
  }

  /* Lifted, a shape on the glass hangs over a part of the spectrogram that is
     not the sound it marks, and would seem to frame that one. So each shape
     takes its own piece of the picture up with it. Returns the rectangle the
     piece is cut to, for a shape that is still being drawn. */
  record.cut = function (o) {
    var id = "adn-cut-" + cuts.childNodes.length;
    var edge = K.el(
      "rect",
      { x: K.n(o.u), y: K.n(o.v), width: K.n(o.w), height: K.n(o.h), rx: 2 },
      K.el("clipPath", { id: id }, cuts)
    );
    K.el("use", { href: "#adn-spectrogram" }, K.el("g", { "clip-path": "url(#" + id + ")" }, cuts));
    return edge;
  };

  function buildAnnotations(parent) {
    var sheet = layer(parent, "ann", THICK + 1);
    glass = frameRect(sheet, "glass");
    /* Under every shape, whichever scene adds it. */
    cuts = K.group(sheet, "cuts");
    S.BOXES.forEach(function (b) {
      var o = { u: b.left * W, v: b.top * D, w: b.width * W, h: b.height * D, color: b.color, label: b.label };
      record.cut(o);
      K.annotation(sheet, o);
    });
    playhead(sheet);
  }

  function buildReview(parent) {
    var sheet = layer(parent, "review", THICK + 1);
    reviewGlass = frameRect(sheet, "glass");
    playhead(sheet);
  }

  ADN.scene("record", {
    /* Holds drift a little instead of standing still, so the drawing is in
       motion for as long as the page is. */
    camera: [
      [0.5, { x: 300, y: 120, z: 0, s: 1.08 }],
      [0.95, { x: 300, y: 120, z: 0, s: 1.12 }],
      /* A layer name changes sides when it would run past the pane. The stops
         at 1.15, 2.15 and 3.1 keep the camera where the names fit for as long
         as one is visible, so they are never seen doing it: the plate stands
         left of centre by about half the width of its names, and on the
         compact layout against the left edge. */
      [1.15, { x: 340, y: 80, z: 43.2, s: 0.85, m: { x: 343, y: -21, s: 0.77 } }],
      [1.45, { x: 340, y: 80, z: 108, s: 0.83, m: { x: 343, y: -21, s: 0.77 } }],
      [1.9, { x: 340, y: 80, z: 108, s: 0.845, m: { x: 345, y: -23, s: 0.77 } }],
      [2.15, { x: 340, y: 80, z: 108, s: 0.85, m: { x: 346, y: -24, s: 0.77 } }],
      [2.4, { x: 335, y: 171, z: 150, s: 1.04 }],
      [2.8, { x: 337, y: 169, z: 148, s: 1.07 }],
      [3.1, { x: 340, y: 80, z: 129, s: 0.85, m: { x: 377, y: 13, s: 0.77 } }],
      [3.3, { x: 340, y: 80, z: 150, s: 0.78, m: { x: 377, y: 13, s: 0.77 } }],
      [3.8, { x: 340, y: 80, z: 150, s: 0.81, m: { x: 379, y: 11, s: 0.77 } }],
      /* On the way to the next chapter's first stop, and exactly on that
         line: it changes nothing in a wide window, and in a narrow one holds
         the view until the names have gone. */
      [3.95, { x: 376, y: 116.9, z: 95.1, s: 0.677, m: { x: 379, y: 11, z: 150, s: 0.77 } }]
    ],

    build: function (stage) {
      var root = (whole = K.group(stage.layer("record"), "record"));

      /* The three corner posts behind the layers go in first; the one at the
         front corner is drawn last because it is the nearest edge. */
      var behind = K.group(root, "posts");
      buildWave(root);
      buildSpectrogram(root);
      buildAnnotations(root);
      buildReview(root);
      curtain = K.el("polygon", { class: "playhead-curtain" }, root);
      var front = K.group(root, "posts");
      [[0, 0], [W, 0], [0, D], [W, D]].forEach(function (corner, index) {
        var line = K.el("line", { class: "rule-dash" }, index === 3 ? front : behind);
        line.corner = corner;
        posts.push(line);
      });

      names.wave = stage.label({ at: [W, 0, 0], text: "Waveform" });
      names.spec = stage.label({ at: [W, 0, THICK], text: "Spectrogram" });
      names.ann = stage.label({ at: [W, 0, THICK], text: "Annotations" });
      names.review = stage.label({ at: [W, 0, THICK], text: "Review" });
    },

    update: function (p, stage) {
      var explode = track(p, [[0.9, 0], [1.45, 1], [3.85, 1], [4.4, 0]]);
      var review = track(p, [[2.9, 0], [3.35, 1], [3.85, 1], [4.25, 0]]);
      var base = ramp(p, 4.05, 4.45) * STACK;
      var state = record.state;

      state.explode = explode;
      state.review = review;
      state.base = base;
      state.zWave = base;
      state.zSpec = base + THICK + explode * GAP;
      state.zAnn = base + THICK + 1 + 2 * explode * GAP;
      state.zReview = state.zAnn + review * REVIEW_GAP;
      state.zTop = review > 0 ? state.zReview : state.zAnn;

      K.move(whole, 0, 0, base);

      K.move(lifts.spec, 0, 0, explode * GAP);
      K.move(lifts.ann, 0, 0, 2 * explode * GAP);
      K.move(lifts.review, 0, 0, 2 * explode * GAP + review * REVIEW_GAP);

      /* Closed, the stack is one plate: the waveform is underneath it and the
         glass would only grey the spectrogram. */
      K.fade(lifts.wave, ramp(explode, 0, 0.1));
      K.fade(glass, explode);
      /* Closed, a piece lies on the very place it was cut from. */
      K.fade(cuts, ramp(explode, 0, 0.1));
      K.fade(lifts.review, ramp(review, 0, 0.08));
      K.fade(reviewGlass, review);
      K.fade(record.ticks, 1 - ramp(p, 3.9, 4.3));

      var u = K.n(stage.playhead * W);
      for (var i = 0; i < heads.length; i++) {
        heads[i].setAttribute("x1", u);
        heads[i].setAttribute("x2", u);
      }
      var top = state.zTop - base;
      curtain.setAttribute("points", K.points([[u, 0, top], [u, D, top], [u, D, 0], [u, 0, 0]]));
      K.fade(curtain, explode);

      for (var j = 0; j < posts.length; j++) {
        var c = posts[j].corner;
        var a = ADN.iso.pt(c[0], c[1], 0);
        var b = ADN.iso.pt(c[0], c[1], top);
        K.set(posts[j], { x1: K.n(a[0]), y1: K.n(a[1]), x2: K.n(b[0]), y2: K.n(b[1]) });
        K.fade(posts[j], explode * 0.9);
      }

      /* The names step aside while the camera is close on one sheet. */
      var named = Math.max(ADN.span(p, 1.15, 1.45, 1.95, 2.15), ADN.span(p, 3.1, 3.3, 3.75, 3.95));
      names.wave.to(W, 0, state.zWave).show(named);
      names.spec.to(W, 0, state.zSpec).show(named);
      names.ann.to(W, 0, state.zAnn).show(named);
      names.review.to(W, 0, state.zReview).show(Math.min(named, ramp(review, 0.5, 1)));
    }
  });
})(window);

/* Chapters 1 to 3 on and around the plate: the transport keys, an annotation
   being drawn and labelled, and the review of each annotation. */
(function (global) {
  "use strict";

  var ADN = global.ADN;
  var K = ADN.kit;
  var S = ADN.spectrogram;
  var R = ADN.record;
  var iso = ADN.iso;
  var ramp = ADN.ramp;
  var span = ADN.span;
  var track = ADN.track;

  /* Three annotations are on the plate already and two are drawn here. */
  var AMPHIBIAN = S.BOXES[0];
  var BIRD = S.BOXES[1];
  var AIRPLANE = S.BOXES[2];
  var RANGE = S.DRAWN.range;
  var INSECT = S.DRAWN.box;

  var KEY = 30;
  var KEY_H = 8;
  var TRAVEL = 4.5;
  var ROW_Y = 298;
  var PIN = 14;
  /* The world step along x and -y that moves a point one unit across the screen. */
  var ACROSS = 1 / (2 * iso.COS);

  var transport = null;
  var tools = null;
  var rows = {};
  var range = null;
  var box = null;
  var cross = null;
  var marks = [];
  var pins = null;
  var captions = {};
  var shownClock = "";

  function two(value) {
    return (value < 10 ? "0" : "") + value;
  }

  /* The format of the transport bar under the drawing. */
  function clock(seconds) {
    var whole = Math.floor(seconds);
    return two(Math.floor(whole / 60)) + ":" + two(whole % 60) + "." + two(Math.floor((seconds - whole) * 100));
  }

  /* Writes an attribute only when it changed: most frames move nothing here. */
  function put(node, name, value) {
    var slot = "__" + name;
    if (node[slot] === value) return;
    node[slot] = value;
    node.setAttribute(name, value);
  }

  function letter(value) {
    return function (top, w, d) {
      K.text(top, { x: w / 2, y: d / 2 + 4.5, text: value, anchor: "middle", cls: "t-13 t-body" });
    };
  }

  /* Drawn, not typed: an arrow or a minus sign changes shape from one system
     font to the next, and a stroke matches the rules around it. */
  function glyph(d) {
    return function (top, w, depth) {
      K.el(
        "path",
        { d: d, transform: "translate(" + w / 2 + " " + depth / 2 + ")", class: "fill-none ink-text thick round" },
        top
      );
    };
  }

  /* A key is a low slab. Pressed, the cap sinks and the two walls shorten, so
     the foot of the key stays on the ground. */
  function key(parent, x, y, w, legend, glowClass) {
    var d = KEY;
    var g = K.group(parent, "key");
    var left = K.el("polygon", { class: "face face-left" }, g);
    var right = K.el("polygon", { class: "face face-right" }, g);
    var cap = K.group(g);
    K.el(
      "polygon",
      { class: "face face-top", points: K.points([[x, y, KEY_H], [x + w, y, KEY_H], [x + w, y + d, KEY_H], [x, y + d, KEY_H]]) },
      cap
    );
    var top = K.plane(cap, { x: x, y: y, z: KEY_H });
    var glow = glowClass ? K.el("rect", { x: 0, y: 0, width: w, height: d, class: glowClass }, top) : null;
    K.el("rect", { x: 3.5, y: 3.5, width: w - 7, height: d - 7, rx: 3, class: "fill-none ink-soft" }, top);
    legend(top, w, d);

    var item = { x: x, w: w, down: -1 };
    item.set = function (press, lit) {
      if (press !== item.down) {
        item.down = press;
        var h = KEY_H - press * TRAVEL;
        left.setAttribute("points", K.points([[x, y + d, h], [x + w, y + d, h], [x + w, y + d, 0], [x, y + d, 0]]));
        right.setAttribute("points", K.points([[x + w, y + d, h], [x + w, y, h], [x + w, y, 0], [x + w, y + d, 0]]));
        K.move(cap, 0, 0, -press * TRAVEL);
      }
      if (glow) K.fade(glow, lit);
    };
    item.set(0, 0);
    return item;
  }

  /* A row of keys centred on the plate's middle. `items` mixes key specs
     ({ id, w, legend, glow }) with numbers, which are gaps. `groups` names a
     run of keys on the ground in front of it. */
  function row(parent, items, groups) {
    var g = K.group(parent, "keys");
    var total = 0;
    for (var i = 0; i < items.length; i++) total += typeof items[i] === "number" ? items[i] : items[i].w;

    var x = (R.W - total) / 2;
    var keys = {};
    for (var j = 0; j < items.length; j++) {
      var it = items[j];
      if (typeof it === "number") {
        x += it;
        continue;
      }
      keys[it.id] = key(g, x, ROW_Y, it.w, it.legend, it.glow);
      x += it.w;
    }

    var ground = K.plane(g, { x: 0, y: 0, z: 0 });
    for (var n = 0; n < groups.length; n++) {
      var first = keys[groups[n].from];
      var last = keys[groups[n].to];
      K.text(ground, {
        x: K.n((first.x + last.x + last.w) / 2),
        y: ROW_Y + KEY + 18,
        text: groups[n].name,
        anchor: "middle",
        cls: "t-13 t-soft"
      });
    }
    return { node: g, keys: keys };
  }

  function buildTransport(parent) {
    transport = row(
      parent,
      [
        { id: "space", w: 126, legend: letter("Space"), glow: "fill-play" },
        20,
        { id: "back", w: KEY, legend: glyph("M5.5 0H-5.5M-1.5 -4L-5.5 0L-1.5 4") },
        6,
        { id: "on", w: KEY, legend: glyph("M-5.5 0H5.5M1.5 -4L5.5 0L1.5 4") },
        20,
        { id: "plus", w: KEY, legend: glyph("M-5 0H5M0 -5V5") },
        6,
        { id: "minus", w: KEY, legend: glyph("M-5 0H5") }
      ],
      [
        { name: "Play", from: "space", to: "space" },
        { name: "Seek", from: "back", to: "on" },
        { name: "Zoom", from: "plus", to: "minus" }
      ]
    );
  }

  /* The shared label tree lies in front of the label keys, starting under key
     1: the keys and the names they assign read together, and the sheet stays
     inside the frame the plate and the keys already need. */
  function buildTree(parent, x, stage) {
    var list = [
      { name: "Biophony", level: 0 },
      { name: "Bird", level: 1, paint: "fill-positive" },
      { name: "Insect", level: 1, paint: "fill-insect" },
      { name: "Anthropophony", level: 0 },
      { name: "Aircraft", level: 1 }
    ];
    var y = ROW_Y + KEY + 24;
    var w = 116;
    var pitch = 21;
    var d = list.length * pitch + 15;

    var sheet = K.plane(parent, { x: x, y: y, z: 0 });
    K.el("rect", { x: 0, y: 0, width: w, height: d, class: "sheet" }, sheet);

    for (var i = 0; i < list.length; i++) {
      var item = list[i];
      var cy = 18 + i * pitch;
      var cx = 13 + item.level * 14;
      if (item.paint) {
        rows[item.name] = K.el("rect", { x: 4, y: cy - 10, width: w - 8, height: 20, rx: 3, class: item.paint }, sheet);
      }
      K.el("circle", { cx: cx, cy: cy, r: 3.5, class: item.paint || "fill-none ink-text" }, sheet);
      K.text(sheet, { x: cx + 9, y: cy + 4.5, text: item.name, cls: "t-13 t-body" });
    }
    /* Children hang from their parent's mark. */
    K.el("path", { d: "M13 21.5V60H22.5M13 39H22.5M13 84.5V102H22.5", class: "rule" }, sheet);

    /* Beside the sheet a caption runs into the key row once the camera stands
       back on a narrow pane, so it hangs under the front corner. */
    captions.tree = stage.label({ at: [x + w, y + d, 0], text: "Taxonomy", side: "center", dy: 12 });
  }

  function buildTools(parent, stage) {
    var items = [
      { id: "P", w: KEY, legend: letter("P"), glow: "fill-text" },
      6,
      { id: "R", w: KEY, legend: letter("R"), glow: "fill-text" },
      6,
      { id: "B", w: KEY, legend: letter("B"), glow: "fill-text" },
      24
    ];
    /* Keys 1 and 2 are Bird and Insect, and light in those labels' colours. */
    var glows = { 1: "fill-positive", 2: "fill-insect" };
    for (var digit = 1; digit <= 9; digit++) {
      items.push({ id: String(digit), w: KEY, legend: letter(String(digit)), glow: glows[digit] });
      if (digit < 9) items.push(6);
    }
    tools = row(parent, items, [
      { name: "Tool", from: "P", to: "B" },
      { name: "Label", from: "1", to: "9" }
    ]);
    buildTree(tools.node, tools.keys["1"].x, stage);
  }

  /* A shape is drawn unlabelled (grey, dashed) and takes its label's colour
     and chip when a label key is pressed, which is how the annotator behaves. */
  function draft(sheet, u, v, h) {
    return K.el("rect", { x: K.n(u), y: K.n(v), width: 0, height: K.n(h), rx: 2, class: "fill-quiet tint ink-text dash" }, sheet);
  }

  /* Fractions of the plate to its own units. */
  function extent(b) {
    return { u0: b.left * R.W, u1: (b.left + b.width) * R.W, v0: b.top * R.D, v1: (b.top + b.height) * R.D };
  }

  function buildDrawing() {
    var sheet = R.sheets.ann;
    var D = R.D;
    range = extent(RANGE);
    range.draft = draft(sheet, range.u0, 0, D);
    range.cut = R.cut({ u: range.u0, v: 0, w: 0, h: D });
    /* A range spans the whole height, so there is no room above it: the chip
       goes inside the top edge, as the product places it. */
    range.done = K.annotation(sheet, {
      u: range.u0,
      v: 0,
      w: range.u1 - range.u0,
      h: D,
      color: RANGE.color,
      label: RANGE.label,
      inside: true
    });

    box = extent(INSECT);
    box.draft = draft(sheet, box.u0, box.v0, 0);
    box.cut = R.cut({ u: box.u0, v: box.v0, w: 0, h: 0 });
    box.done = K.annotation(sheet, {
      u: box.u0,
      v: box.v0,
      w: box.u1 - box.u0,
      h: box.v1 - box.v0,
      color: INSECT.color,
      label: INSECT.label
    });

    cross = K.group(sheet, "cursor");
    K.el("path", { d: "M-8 0H-2M2 0H8M0 -8V-2M0 2V8", class: "fill-none ink-text thick" }, cross);
  }

  var VERDICT = {
    accepted: { ink: "ink-positive", fill: "fill-positive", name: "Accepted", glyph: "M-6.2 0.4L-2 4.8L6.5 -4.8" },
    rejected: { ink: "ink-play", fill: "fill-play", name: "Rejected", glyph: "M-4.9 -4.9L4.9 4.9M4.9 -4.9L-4.9 4.9" },
    uncertain: {
      ink: "ink-caution",
      fill: "fill-caution",
      name: "Uncertain",
      glyph: "M-4.1 -3.8A4.1 4.1 0 1 1 2.05 -0.25C0.7 0.55 0 1.4 0 3",
      dot: 6.9
    }
  };

  function centreOf(b) {
    return { u: (b.left + b.width / 2) * R.W, v: (b.top + b.height / 2) * R.D };
  }

  function buildReview(stage) {
    var sheet = R.sheets.review;
    var lift = sheet.parentNode;
    /* Under the review sheet, so each rule is seen through the glass it hangs from. */
    var drops = K.el("g", { class: "drops" });
    lift.insertBefore(drops, sheet);
    /* Upright on the screen, like the head of a pin: a check or a question
       mark laid flat on the sheet is skewed past recognition. They go in
       after the playhead curtain and not in the lift: nothing that stands on
       the top sheet is behind the curtain, and drawn under it a pin has the
       curtain's edge struck through it as the playhead passes. */
    pins = K.group(lift.parentNode, "verdicts");

    var amphibian = centreOf(AMPHIBIAN);
    var bird = centreOf(BIRD);
    var insect = centreOf(INSECT);
    var airplane = centreOf(AIRPLANE);
    /* The annotations overlap, so each pin stands where its rule misses the
       pins and the chips behind it. All four are in place by the middle of the
       chapter, which is the frame a reader with reduced motion is shown. */
    var list = [
      { u: amphibian.u, v: amphibian.v, verdict: "accepted", at: 3.16, side: "center" },
      { u: insect.u, v: insect.v, verdict: "uncertain", at: 3.26, side: "center" },
      { u: bird.u, v: bird.v, verdict: "accepted", at: 3.36 },
      { u: airplane.u + 190, v: airplane.v, verdict: "rejected", at: 3.46, side: "right", tilt: -Math.PI / 3 }
    ];

    for (var i = 0; i < list.length; i++) {
      var t = list[i];
      var style = VERDICT[t.verdict];
      var top = iso.pt(t.u, t.v, R.THICK + 1);
      var x = K.n(top[0]);
      var y = K.n(top[1]);

      t.y = top[1];
      t.drop = K.el("line", { x1: x, y1: y, x2: x, y2: y, class: style.ink }, drops);
      t.foot = K.el("circle", { cx: K.n(t.u), cy: K.n(t.v), r: 2, class: style.fill }, R.sheets.ann);

      t.pin = K.group(pins);
      t.place = "translate(" + x + " " + y + ") scale(";
      K.el("circle", { r: PIN, class: "fill-panel thick " + style.ink }, t.pin);
      K.el("path", { d: style.glyph, class: "fill-none thick round " + style.ink }, t.pin);
      if (style.dot) K.el("circle", { cy: style.dot, r: 1.3, class: style.fill }, t.pin);

      if (t.side) {
        /* The caption stands against its pin, which is mark enough: no dot. */
        t.caption = stage.label({
          at: [t.u, t.v, 0],
          text: style.name,
          side: t.side,
          dx: t.side === "center" ? 0 : 12,
          dy: 0,
          dot: false
        });
      }
      marks.push(t);
    }
  }

  ADN.scene("workbench", {
    build: function (stage) {
      var front = K.group(stage.layer("front"), "workbench");
      buildTransport(front);
      buildTools(front, stage);
      buildDrawing();
      buildReview(stage);
      captions.clock = stage.label({ at: [0, 0, 0], text: "00:00.00", side: "center", dy: -26 });
    },

    update: function (p, stage) {
      var state = R.state;

      /* Space is held down across the middle of the chapter. */
      var press = track(p, [[1.28, 0], [1.34, 1], [1.52, 1], [1.58, 0]]);
      K.fade(transport.node, span(p, 1.02, 1.2, 1.86, 1.98));
      transport.keys.space.set(press, press * 0.4);

      var now = clock(stage.playhead * S.DURATION);
      if (now !== shownClock) {
        shownClock = now;
        captions.clock.set(now);
      }
      captions.clock.to(stage.playhead * R.W, 0, state.zTop).show(span(p, 1.12, 1.3, 1.88, 2));

      /* One tool is active at a time: the pointer, then the range while it is
         drawn, then the box, then the pointer again. The box is half drawn at
         the middle of the chapter, which is the frame a reader with reduced
         motion is shown. */
      var rangeOn = span(p, 2.07, 2.1, 2.36, 2.4);
      var boxOn = span(p, 2.36, 2.4, 2.7, 2.74);
      K.fade(tools.node, span(p, 1.98, 2.08, 2.92, 3.06));
      tools.keys.P.set(0, (1 - Math.min(1, rangeOn + boxOn)) * 0.2);
      tools.keys.R.set(track(p, [[2.06, 0], [2.08, 1], [2.1, 0]]), rangeOn * 0.2);
      tools.keys.B.set(track(p, [[2.36, 0], [2.38, 1], [2.4, 0]]), boxOn * 0.2);

      var birdKey = span(p, 2.34, 2.37, 2.52, 2.58);
      var insectKey = span(p, 2.64, 2.67, 2.84, 2.9);
      tools.keys["1"].set(track(p, [[2.34, 0], [2.36, 1], [2.38, 0]]), birdKey * 0.5);
      tools.keys["2"].set(track(p, [[2.64, 0], [2.66, 1], [2.68, 0]]), insectKey * 0.5);
      K.fade(rows.Bird, birdKey * 0.24);
      K.fade(rows.Insect, insectKey * 0.24);
      captions.tree.show(span(p, 2.0, 2.1, 2.9, 3.0));

      /* The piece of spectrogram under a shape grows with it, so the sound
         shows inside the shape while it is being drawn around it. */
      var drawn = K.n(ramp(p, 2.1, 2.34) * (range.u1 - range.u0));
      put(range.draft, "width", drawn);
      put(range.cut, "width", drawn);
      K.fade(range.draft, span(p, 2.1, 2.11, 2.34, 2.39));
      K.fade(range.done, ramp(p, 2.34, 2.39));

      var boxed = ramp(p, 2.4, 2.64);
      var boxW = K.n(boxed * (box.u1 - box.u0));
      var boxH = K.n(boxed * (box.v1 - box.v0));
      put(box.draft, "width", boxW);
      put(box.draft, "height", boxH);
      put(box.cut, "width", boxW);
      put(box.cut, "height", boxH);
      K.fade(box.draft, span(p, 2.4, 2.41, 2.64, 2.69));
      K.fade(box.done, ramp(p, 2.64, 2.69));

      /* The pointer comes in, drags the range, crosses to the insect, drags the
         box and leaves: one line through all of it. */
      var cu = track(p, [[2.03, range.u0 - 34], [2.1, range.u0], [2.34, range.u1], [2.4, box.u0], [2.64, box.u1], [2.74, box.u1 + 30]]);
      var cv = track(p, [[2.03, 112], [2.1, 144], [2.34, 170], [2.4, box.v0], [2.64, box.v1], [2.74, box.v1 + 26]]);
      put(cross, "transform", "translate(" + K.n(cu) + " " + K.n(cv) + ")");
      K.fade(cross, span(p, 2.03, 2.09, 2.68, 2.74));

      /* Each pin arrives, its rule drops to the annotation below and lands on
         it. A pin shrinks with the drawing only down to a size that can still
         be read, which is where it stays on a small screen. The captions go
         first and the pins after them, ahead of the sheet they stand on: held
         at that size they would be the loudest thing on the plate once the
         camera has pulled back for the next chapter. */
      var gap = state.zReview - state.zAnn;
      var grow = Math.max(1, 8.5 / (PIN * stage.scale));
      var reach = PIN * grow + 3 / stage.scale;
      var leaving = 1 - ramp(p, 3.8, 3.92);
      var gone = 1 - ramp(p, 3.97, 4.15);
      K.move(pins, 0, 0, state.zReview - state.base - (R.THICK + 1));
      for (var i = 0; i < marks.length; i++) {
        var m = marks[i];
        K.fade(m.pin, Math.min(ramp(p, m.at, m.at + 0.03), gone));
        put(m.pin, "transform", m.place + grow.toFixed(3) + ")");
        put(m.drop, "y2", K.n(m.y + ramp(p, m.at + 0.01, m.at + 0.04) * gap));
        K.fade(m.drop, Math.min(ramp(p, m.at + 0.01, m.at + 0.02), gone));
        K.fade(m.foot, Math.min(ramp(p, m.at + 0.035, m.at + 0.045), gone));

        if (!m.caption) continue;
        if (m.side === "center") {
          m.caption.to(m.u, m.v, state.zReview + PIN * grow);
        } else {
          /* On a small screen the word would run into the layer names, so
             there it leaves its pin from further round the ring. */
          var tilt = (m.tilt || 0) * ramp(grow, 1, 1.8);
          var out = reach * Math.cos(tilt) * ACROSS;
          m.caption.to(m.u + out, m.v - out, state.zReview + reach * Math.sin(tilt));
        }
        m.caption.show(Math.min(ramp(p, m.at + 0.01, m.at + 0.04), leaving));
      }
    }
  });
})(window);

/* Chapter 5: a classification model's runner and its suggestions. Chapter 6:
   the exported files; the clips cut beside them are in the organise scene.
   Both ends stand outside the instance on pads of their own: the runner
   behind it, the files in front. Each lane is marked in one direction only,
   because the runner is the side that calls and an export only leaves. */
(function (global) {
  "use strict";

  var ADN = global.ADN;
  var K = ADN.kit;
  var S = ADN.spectrogram;
  var R = ADN.record;
  var ramp = ADN.ramp;
  var span = ADN.span;
  var track = ADN.track;
  var lerp = ADN.lerp;
  var clamp = ADN.clamp;

  var PLATE = ADN.world.plate;
  var PLATFORM = ADN.world.platform;
  var RUNNER = ADN.world.plots.runner;
  var EXPORTS = ADN.world.plots.exports;
  var IN = ADN.world.lanes.runner;
  var OUT = ADN.world.lanes.exports;

  var PAD_H = 14;
  var STEP = 46;

  var MACHINE = { x: IN - 65, y: RUNNER.y + 40, w: 130, d: 110, h: 64 };
  /* The link leaves the machine at its front face and passes out of sight
     behind the raised collection a little before the plate's own edge. */
  var MOUTH = MACHINE.y + MACHINE.d;
  var DOOR = PLATE.y + 30;
  /* Where the link is captioned: near the runner, so the words stay clear of
     the collection's back edge on a narrow pane too. */
  var SIGN = MOUTH + 190;

  /* Three calls, all made by the runner. `out` is the direction the parcel
     travels: towards the instance, or back with what the call returned. */
  var TRIPS = [
    { from: 5.02, to: 5.14, out: true, text: "Asks for Work" },
    { from: 5.14, to: 5.26, out: false, text: "Reads the Audio" },
    { from: 5.26, to: 5.38, out: true, text: "Returns Suggestions" }
  ];

  /* Sounds in the excerpt that have no annotation of their own yet, in seconds
     and Hz. They were placed by eye for this scene; no model returned them.
     The short, faint one is left unconfirmed. */
  var INSECT = ADN.recording.ANNOTATIONS.insect.color;
  var SUGGESTIONS = [
    { from: 0.3, to: 1.95, low: 8300, high: 9800, label: "Insect", color: INSECT, appear: 5.38, confirm: 5.43 },
    { from: 0.15, to: 3.9, low: 10600, high: 14200, label: "Insect", color: INSECT, appear: 5.39, confirm: 5.53 },
    { from: 2.82, to: 2.94, low: 2560, high: 3300, label: "Amphibian", appear: 5.4, confirm: null }
  ];

  var SHEET_W = 66;
  var SHEET_D = 120;
  var ROWS = 26;
  var LEAD = 7;
  /* The outline that makes one package of the files stands this far off
     them, and the pad keeps this much clear ground around it. */
  var HEM = 4;
  var CLEAR = 9;
  /* With this much between two files the row fills the pad, and the middle
     file comes to rest on the lane. */
  var GAP = 8;
  var FRONT = PLATE.y + PLATE.d;
  var REST_Y = EXPORTS.y + EXPORTS.d - CLEAR - HEM - SHEET_D;
  var LANE_X = OUT - SHEET_W / 2;
  /* A sheet starts wholly under the collection and keeps to the lane until it
     has cleared the platform; only then does it turn towards its place. */
  var START_Y = FRONT - SHEET_D - 8;
  var EDGE_Y = PLATFORM.y + PLATFORM.d;
  var TURN = (EDGE_Y - START_Y) / (REST_Y - START_Y);
  var TRAVEL = 0.16;

  /* In row order. The lane ends at the middle place, so that one fills last:
     a sheet turning aside would otherwise cross one already at rest. */
  var FILES = [
    { name: "annotations.json", rows: jsonRows, from: 6.07 },
    { name: "annotations.csv", rows: csvRows, from: 6.1 },
    { name: "annotations.txt", rows: tableRows, from: 6.04 }
  ];

  var back = null;
  var link = null;
  var exported = null;
  var pad = null;
  var way = null;
  var pack = null;
  var names = {};

  function slide(node, x, y) {
    var tx = K.n(x);
    var ty = K.n(y);
    if (node.__sx === tx && node.__sy === ty) return;
    node.__sx = tx;
    node.__sy = ty;
    node.setAttribute("transform", "translate(" + tx + " " + ty + ")");
  }

  function clipRect(parent, id, x, y, w, h) {
    var clip = K.el("clipPath", { id: id }, K.el("defs", null, parent));
    K.el("rect", { x: x, y: y, width: w, height: h }, clip);
    return K.el("g", { "clip-path": "url(#" + id + ")" }, parent);
  }

  /* A rule on the ground with marks for the direction of travel, the last of
     them closing the rule as its arrowhead. Clipped at the near end, so the
     marks and whatever rides the lane come out of the source instead of
     appearing in front of it. */
  function lane(parent, id, x, from, to) {
    var g = clipRect(parent, id, x - 60, from, 120, to - from + STEP);
    K.el("line", { x1: x, y1: from, x2: x, y2: to, class: "rule" }, g);
    g.marks = K.group(g);
    for (var y = to; y > from - STEP; y -= STEP) {
      /* Narrow on purpose: arms at 45 degrees on the ground project to one
         vertical and one horizontal stroke, which no longer reads as a head. */
      var mark = K.el(
        "polyline",
        { points: x - 4.5 + "," + (y - 10) + " " + x + "," + y + " " + (x + 4.5) + "," + (y - 10), class: "fill-none ink-text round" },
        g.marks
      );
      if (!g.head) g.head = mark;
    }
    return g;
  }

  /* The mark that steps off the end of the rule dissolves over its own
     length, so the rule never ends in half a mark. */
  function march(g, by) {
    slide(g.marks, 0, by);
    K.fade(g.head, 1 - ramp(by, 0, 10));
  }

  /* A parcel is drawn centred on the lane at y = 0 and slid along it. The
     opaque backing keeps the rule from showing through the tint. */
  function tile(parent, w, d) {
    var g = K.group(parent);
    K.el("rect", { x: IN - w / 2, y: -d / 2, width: w, height: d, rx: 2, class: "fill-pane" }, g);
    K.el("rect", { x: IN - w / 2, y: -d / 2, width: w, height: d, rx: 2, class: "fill-accent tint ink-accent thick" }, g);
    return g;
  }

  function buildRunner(parent) {
    K.slab(parent, { x: RUNNER.x, y: RUNNER.y, z: -PAD_H, w: RUNNER.w, d: RUNNER.d, h: PAD_H, cls: "is-deep" });

    var machine = K.slab(parent, { x: MACHINE.x, y: MACHINE.y, z: 0, w: MACHINE.w, d: MACHINE.d, h: MACHINE.h });
    var lid = K.onTop(machine);
    K.el("rect", { x: 9, y: 9, width: MACHINE.w - 18, height: MACHINE.d - 18, rx: 2, class: "fill-none ink-soft" }, lid);

    var face = K.onLeft(machine);
    for (var i = 0; i < 4; i++) {
      K.el("line", { x1: 12, y1: 15 + i * 8, x2: 74, y2: 15 + i * 8, class: "rule" }, face);
    }
    K.el("circle", { cx: 108, cy: 19, r: 3.5, class: "fill-positive" }, face);
    K.el("rect", { x: MACHINE.w / 2 - 11, y: MACHINE.h - 11, width: 22, height: 11, class: "fill-bg ink" }, face);

    var side = K.onRight(machine);
    for (var j = 0; j < 2; j++) {
      K.el("line", { x1: 12, y1: 15 + j * 8, x2: 58, y2: 15 + j * 8, class: "rule" }, side);
    }
  }

  function buildLink(parent) {
    link = lane(K.plane(parent, { x: 0, y: 0, z: 0 }), "adn-link-clip", IN, MOUTH, DOOR + 20);

    TRIPS[0].node = tile(link, 32, 22);

    /* The audio travels as a miniature of the plate itself. */
    var audio = (TRIPS[1].node = K.group(link));
    var scale = 0.12;
    var w = R.W * scale;
    var d = R.D * scale;
    K.el("rect", { x: IN - w / 2, y: -d / 2, width: w, height: d, class: "fill-bg" }, audio);
    K.el(
      "use",
      { href: "#adn-spectrogram", transform: "translate(" + K.n(IN - w / 2) + " " + K.n(-d / 2) + ") scale(" + scale + ")" },
      audio
    );
    K.el("rect", { x: IN - w / 2, y: -d / 2, width: w, height: d, class: "fill-none ink-text" }, audio);

    var result = (TRIPS[2].node = tile(link, 44, 28));
    for (var i = 0; i < 3; i++) {
      K.el("rect", { x: IN - 15 + i * 11, y: -7, width: 8, height: 14, class: "fill-none ink-accent" }, result);
    }
  }

  function buildSuggestions() {
    var sheet = R.sheets.ann;
    SUGGESTIONS.forEach(function (item) {
      var at = S.place(item);
      var u = at.left * R.W;
      var w = at.width * R.W;
      var v = at.top * R.D;
      var h = at.height * R.D;

      /* Grey whatever its label, as the product draws a shape nobody has
         confirmed, so "suggested" cannot be read as "paler". */
      item.pending = K.annotation(sheet, {
        u: u,
        v: v,
        w: w,
        h: h,
        color: "var(--muted2)",
        label: item.label,
        cls: "is-pending"
      });

      item.accepted = item.confirm
        ? K.annotation(sheet, { u: u, v: v, w: w, h: h, color: item.color, label: item.label })
        : null;
      item.corner = [u + w, v];
    });
  }

  function jsonRows(page) {
    var indent = [0, 8, 16, 8, 0];
    var length = [10, 46, 62, 54, 10];
    var d = "";
    for (var i = 0; i < indent.length; i++) d += "M" + (8 + indent[i]) + " " + (ROWS + i * LEAD) + "h" + length[i];
    K.el("path", { d: d, class: "rule" }, page);
  }

  function csvRows(page) {
    var d = "";
    for (var i = 1; i < 5; i++) {
      var y = ROWS + i * LEAD;
      d += "M8 " + y + "h20M36 " + y + "h28M72 " + y + "h" + (i % 3 === 1 ? 16 : 26);
    }
    K.el("path", { d: "M8 " + ROWS + "h20M36 " + ROWS + "h28M72 " + ROWS + "h26", class: "fill-none ink-text" }, page);
    K.el("path", { d: d, class: "rule" }, page);
  }

  function tableRows(page) {
    var left = 8;
    var right = SHEET_D - 8;
    var top = ROWS - LEAD / 2;
    var foot = top + 5 * LEAD;
    var d = "";
    for (var i = 0; i <= 5; i++) d += "M" + left + " " + (top + i * LEAD) + "H" + right;
    d += "M" + left + " " + top + "V" + foot + "M30 " + top + "V" + foot + "M56 " + top + "V" + foot + "M84 " + top + "V" + foot + "M" + right + " " + top + "V" + foot;
    K.el("rect", { x: left, y: top, width: right - left, height: LEAD, class: "fill-line" }, page);
    K.el("path", { d: d, class: "rule" }, page);
  }

  function buildSheet(parent, file) {
    var g = K.group(parent);
    /* The page lies with its long side along y and reads towards the
       instance, which is the only way a whole file name fits on it. */
    var page = K.el("g", { transform: "matrix(0 -1 1 0 0 " + SHEET_D + ")" }, g);
    var cut = 14;
    K.el("path", { d: "M0 0H" + (SHEET_D - cut) + "L" + SHEET_D + " " + cut + "V" + SHEET_W + "H0Z", class: "fill-raised ink" }, page);
    K.el("path", { d: "M" + (SHEET_D - cut) + " 0V" + cut + "H" + SHEET_D, class: "fill-none ink" }, page);
    K.text(page, { x: 8, y: 17, text: file.name, cls: "t-13 t-body" });
    file.rows(page);
    return g;
  }

  function buildExports(parent) {
    /* The lane does not run down the middle of its plot, so the pad is the
       widest one centred on the lane that the plot still holds. */
    var half = EXPORTS.x + EXPORTS.w - OUT;
    pad = K.slab(parent, { x: OUT - half, y: EXPORTS.y, z: -PAD_H, w: 2 * half, d: EXPORTS.d, h: PAD_H, cls: "is-deep" });

    var ground = K.plane(parent, { x: 0, y: 0, z: 0 });
    way = lane(ground, "adn-way-clip", OUT, FRONT - 1, REST_Y - 16);

    var x = OUT - half + CLEAR + HEM;
    FILES.forEach(function (file) {
      file.x = x;
      file.xs = [[0, LANE_X], [TURN, LANE_X], [1, x]];
      file.ys = [[0, START_Y], [TURN, EDGE_Y], [1, REST_Y]];
      x += SHEET_W + GAP;
    });

    /* The three files ship together; the outline is the package. */
    pack = K.el(
      "rect",
      {
        x: FILES[0].x - HEM,
        y: REST_Y - HEM,
        width: FILES[2].x + SHEET_W - FILES[0].x + 2 * HEM,
        height: SHEET_D + 2 * HEM,
        rx: 3,
        class: "rule-dash"
      },
      ground
    );

    /* Clipped at the collection's front face, so a sheet slides out from
       under the stack. */
    var sheets = clipRect(ground, "adn-export-clip", OUT - 220, FRONT - 1, 440, 900);
    FILES.forEach(function (file) {
      file.node = buildSheet(sheets, file);
    });
  }

  ADN.scene("automate", {
    /* The camera leaves the runner together with the result and rests on the
       recording, where the suggestions are. For the export it draws back until
       the files and the clips are both whole. The compact pane
       cannot hold them, so there it stands by the files and then goes to the
       clips. */
    camera: [
      [5.15, { x: 490, y: -102, z: 0, s: 0.6, m: { x: 480, y: -328, s: 0.85 } }],
      [5.28, { x: 485, y: -107, z: 0, s: 0.6, m: { x: 476, y: -324, s: 0.85 } }],
      [5.5, { x: 330, y: 60, z: 30, s: 0.85, m: { x: 300, y: 90, s: 1.05 } }],
      [5.85, { x: 330, y: 60, z: 30, s: 0.87, m: { x: 300, y: 90, s: 1.06 } }],
      [6.1, { x: 370, y: 290, z: 0, s: 0.55, m: { x: 130, y: 750, s: 0.95 } }],
      [6.36, { x: 370, y: 290, z: 0, s: 0.553, m: { x: 130, y: 750, s: 0.955 } }],
      [6.5, { x: 370, y: 290, z: 0, s: 0.555, m: { x: 507, y: 3, z: 22, s: 0.65 } }],
      [6.85, { x: 370, y: 290, z: 0, s: 0.56, m: { x: 507, y: 3, z: 22, s: 0.655 } }]
    ],

    build: function (stage) {
      back = K.group(stage.layer("back"), "automate");
      buildRunner(back);
      buildLink(back);
      buildSuggestions();
      exported = K.group(stage.layer("front"), "automate");
      buildExports(exported);

      names.runner = stage.label({
        at: [IN, MACHINE.y + MACHINE.d / 2, MACHINE.h],
        text: "Model Runner",
        sub: "Your Own Machine",
        side: "center",
        dy: -42
      });
      /* One fixed point on the link for all three: a caption riding its
         parcel would run over the collection as it arrived. */
      TRIPS.forEach(function (trip) {
        trip.label = stage.label({ at: [IN, SIGN, 0], text: trip.text, side: "left", dx: -44 });
      });
      names.suggest = stage.label({
        at: [0, 0, 0],
        text: "Suggestions",
        sub: "For Human Review",
        side: "center",
        dy: -46
      });
      /* Both hang below the pad: above the row the words would run into the
         platform's edge, which lies parallel to the files and close by. The
         leaders lean outwards so that neither runs down a corner of the pad. */
      names.pack = stage.label({
        at: [FILES[1].x + SHEET_W * 0.75, REST_Y + SHEET_D + HEM, 0],
        text: "Export Package",
        side: "left",
        dx: -10,
        dy: 32
      });
      names.table = stage.label({
        at: [FILES[2].x + SHEET_W, REST_Y + SHEET_D, 0],
        text: "Annotation Table",
        side: "right",
        dx: 10,
        dy: 22
      });
    },

    update: function (p, stage) {
      var i;

      K.fade(back, ramp(p, 4.75, 5.0));
      /* Once the instance opens downwards the pad lies across the front edge
         of the level below it, and would read as standing on that level. */
      K.fade(exported, 1 - ramp(p, 8.1, 8.3));
      K.fade(pad, ramp(p, 5.86, 6.02));
      K.fade(way, ramp(p, 5.94, 6.04));

      /* A whole number of steps over each lane's life, so the marks come to
         rest exactly where they were drawn. */
      march(link, ((clamp(p, 4.75, 6) - 4.75) * 12 * STEP) % STEP);
      march(way, ((clamp(p, 5.75, 7) - 5.75) * 12 * STEP) % STEP);

      for (i = 0; i < TRIPS.length; i++) {
        var trip = TRIPS[i];
        var t = ramp(p, trip.from, trip.to);
        slide(trip.node, 0, trip.out ? lerp(MOUTH - 14, DOOR, t) : lerp(DOOR, MOUTH - 14, t));
        K.fade(trip.node, span(p, trip.from - 0.004, trip.from, trip.to, trip.to + 0.004));
        trip.label.show(span(p, trip.from, trip.from + 0.02, trip.to - 0.02, trip.to));
      }

      for (i = 0; i < SUGGESTIONS.length; i++) {
        var item = SUGGESTIONS[i];
        var shown = ramp(p, item.appear, item.appear + 0.03);
        var confirmed = item.confirm ? ramp(p, item.confirm, item.confirm + 0.04) : 0;
        K.fade(item.pending, shown * (1 - confirmed));
        if (item.accepted) K.fade(item.accepted, confirmed);
      }

      for (i = 0; i < FILES.length; i++) {
        var file = FILES[i];
        var along = ramp(p, file.from, file.from + TRAVEL);
        slide(file.node, track(along, file.xs), track(along, file.ys));
        K.fade(file.node, ramp(p, file.from - 0.004, file.from));
      }
      K.fade(pack, ramp(p, 6.26, 6.29));

      var corner = SUGGESTIONS[0].corner;
      names.runner.show(span(p, 5.07, 5.12, 5.27, 5.31));
      /* Still up at the middle of the chapter, which is the one frame a reader
         with reduced motion is shown: without it that frame names nothing. */
      names.suggest.to(corner[0], corner[1], R.state.zAnn).show(span(p, 5.39, 5.42, 5.78, 5.85));
      /* On the compact layout the view goes on to the clips. */
      var leave = stage.compact ? 1 - ramp(p, 6.35, 6.39) : 1 - ramp(p, 6.8, 6.86);
      names.table.show(Math.min(ramp(p, 6.2, 6.24), leave));
      names.pack.show(Math.min(ramp(p, 6.27, 6.3), leave));
    }
  });
})(window);

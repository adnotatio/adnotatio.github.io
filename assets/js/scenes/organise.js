/* Chapter 4: the closed plate becomes the top of its collection's pile and the
   view widens to what is organised around a recording: other collections, a
   study area with its recorder, a campaign. The clips cut from its annotations
   are built here too, and leave the plate in chapter 6, beside the export. */
(function (global) {
  "use strict";

  var ADN = global.ADN;
  var K = ADN.kit;
  var R = ADN.record;
  var PLOTS = ADN.world.plots;
  var ramp = ADN.ramp;
  var span = ADN.span;
  var lerp = ADN.lerp;

  var W = R.W;
  var D = R.D;
  /* One recording in a pile. The collection grows by whole plates, so the
     seams on its sides are this far apart. */
  var PLATE = 9;
  var TILE = 6;
  /* The height a clip travels at: clear of the plate on its finished pile. */
  var CRUISE = R.STACK + R.THICK + 34;
  /* How long a clip's runs take, in chapters: the way up and the way down
     each take the first, the way across takes the second. */
  var RISE = 0.03;
  var CROSS = 0.11;
  /* The clips come to rest one on another, centred on this line. Each is as
     deep as the plate, so it only has to travel straight along it. */
  var CLIPS = { x: PLOTS.clips.x + PLOTS.clips.w / 2 };
  /* The longest clip that is cut, two seconds of the recording. It may stand
     a little over both sides of its plot, where the ground is clear. */
  var LONGEST = 300;

  var back = null;
  var front = null;
  var stack = null;
  var arriving = null;
  var tiles = [];
  var gauge = null;
  var names = {};
  var tight = {};

  function seam(parent, x, y, w, d, z) {
    return K.poly(parent, [[x, y + d, z], [x + w, y + d, z], [x + w, y, z]], "rule-soft");
  }

  /* The dark face of a recording, with a few strokes where its sounds would
     be. The one real spectrogram on the page stays the plate's. */
  function face(sheet, w, d, turn) {
    K.el("rect", { x: 0, y: 0, width: w, height: d, class: "fill-bg ink" }, sheet);
    var spots = turn
      ? [[0.12, 0.6, 1], [0.36, 0.3, 0], [0.6, 0.64, 1], [0.8, 0.34, 0]]
      : [[0.14, 0.32, 0], [0.4, 0.62, 1], [0.64, 0.3, 0], [0.84, 0.6, 1]];
    for (var i = 0; i < spots.length; i++) {
      K.el(
        "path",
        {
          transform: "translate(" + K.n(spots[i][0] * w) + " " + K.n(spots[i][1] * d) + ")",
          d: spots[i][2] ? "M0 0l22-5M0 7l22-5M0 14l22-5" : "M0 8l7-15l6 12l7-14l6 11",
          class: "fill-none ink-quiet round"
        },
        sheet
      );
    }
  }

  function pile(parent, o) {
    var g = K.group(parent, "pile");
    var body = K.slab(g, { x: o.x, y: o.y, z: 0, w: o.w, d: o.d, h: o.n * PLATE });
    for (var k = 1; k < o.n; k++) seam(g, o.x, o.y, o.w, o.d, k * PLATE);
    face(K.onTop(body), o.w, o.d, o.turn);
    return g;
  }

  /* The pile under the plate. Its top is never drawn: the plate is on it. */
  function buildStack(parent) {
    var g = K.group(parent, "collection");
    var item = {
      node: g,
      left: K.el("polygon", { class: "face face-left" }, g),
      right: K.el("polygon", { class: "face face-right" }, g),
      seams: [],
      height: -1
    };
    for (var k = 1; k * PLATE < R.STACK; k++) item.seams.push(seam(g, 0, 0, W, D, 0));
    return item;
  }

  /* New plates enter underneath, so every seam rides up with the top. */
  function raiseStack(height) {
    if (stack.height === height) return;
    stack.height = height;
    K.fade(stack.node, height > 0.2 ? 1 : 0);
    stack.left.setAttribute("points", K.points([[0, D, height], [W, D, height], [W, D, 0], [0, D, 0]]));
    stack.right.setAttribute("points", K.points([[W, D, height], [W, 0, height], [W, 0, 0], [W, D, 0]]));
    for (var k = 0; k < stack.seams.length; k++) {
      var z = height - (k + 1) * PLATE;
      K.fade(stack.seams[k], z > 0.5 ? 1 : 0);
      K.move(stack.seams[k], 0, 0, Math.max(z, 0));
    }
  }

  function buildCollections(parent) {
    var plot = PLOTS.stacks;
    var tall = { x: plot.x + 12, y: plot.y + 24, w: 260, d: 105, n: 6, turn: 0 };
    var low = { x: plot.x + 48, y: plot.y + 160, w: 200, d: 85, n: 3, turn: 1 };
    pile(parent, tall);

    /* One more recording comes down onto the tall pile during the chapter: a
       file found in a folder the server scans. */
    arriving = K.group(parent, "pile");
    var plate = K.slab(arriving, { x: tall.x, y: tall.y, z: tall.n * PLATE, w: tall.w, d: tall.d, h: PLATE });
    face(K.onTop(plate), tall.w, tall.d, 1);

    pile(parent, low);
  }

  /* The annotations that are on the plate when this scene is built: those that
     come with the recording and those the workbench scene draws. A scene built
     after this one adds its own later, which is what keeps a model's
     suggestion from being cut as a clip. They are read off the sheet itself,
     so a clip is always cut from a shape that is really there. One that spans
     most of the recording is left whole: its clip would not fit the ground.
     Longest first: it leaves first and ends at the bottom. */
  function regions() {
    var boxes = R.sheets.ann.querySelectorAll(".ann-box");
    var found = [];
    for (var i = 0; i < boxes.length; i++) {
      found.push({
        u: parseFloat(boxes[i].getAttribute("x")),
        v: parseFloat(boxes[i].getAttribute("y")),
        w: parseFloat(boxes[i].getAttribute("width")),
        h: parseFloat(boxes[i].getAttribute("height")),
        color: boxes[i].parentNode.style.getPropertyValue("--ink")
      });
    }
    return found
      .filter(function (r) {
        return r.w <= LONGEST;
      })
      .sort(function (a, b) {
        return b.w - a.w;
      });
  }

  /* A clip is cut along time only: the stretch of the recording its
     annotation spans, at every frequency, which is what the product writes to
     a new file. So each is a strip as deep as the plate, a thin tile whose
     face is the plate's own image, referenced and clipped, so no pixels are
     copied. It is built where its annotation lies and only ever translated. */
  function buildClips(parent) {
    var all = regions();
    /* Annotations that span the same stretch share one clip: cut for each of
       them, it would be the same picture twice. */
    function same(a, b) {
      return Math.abs(a.u - b.u) <= 2 && Math.abs(a.u + a.w - b.u - b.w) <= 2;
    }
    var list = all.filter(function (r, index) {
      return !all.slice(0, index).some(function (o) {
        return same(o, r);
      });
    });
    list.forEach(function (r, index) {
      var g = K.group(parent, "clip");
      K.slab(g, { x: r.u, y: 0, z: 0, w: r.w, d: D, h: TILE });
      var sheet = K.plane(g, { x: 0, y: 0, z: TILE });
      var strip = { x: K.n(r.u), y: 0, width: K.n(r.w), height: D };
      var id = "adn-clip-" + index;

      K.el("rect", strip, K.el("clipPath", { id: id }, sheet));
      K.set(K.el("rect", strip, sheet), { class: "fill-bg" });
      K.el("use", { href: "#adn-spectrogram" }, K.el("g", { "clip-path": "url(#" + id + ")" }, sheet));
      K.set(K.el("rect", strip, sheet), { class: "plate-edge" });
      /* Every annotation of the stretch goes with its clip. Outline only: the
         cut is the sound. */
      all.forEach(function (o) {
        if (!same(o, r)) return;
        var outline = K.el("rect", { x: K.n(o.u), y: K.n(o.v), width: K.n(o.w), height: K.n(o.h), rx: 2, class: "ann-outline" }, sheet);
        outline.style.setProperty("--ink", o.color);
      });

      tiles.push({
        node: g,
        dx: CLIPS.x - (r.u + r.w / 2),
        rest: index * TILE,
        /* The first is down by the middle of the chapter, the frame a reader
           with reduced motion is shown, and the others are on their way. */
        start: 6.32 + index * 0.08
      });
    });
    return [CLIPS.x + list[0].w / 2, D, TILE];
  }

  /* A closed, slightly irregular ring. One shape at several radii nests
     without crossing, which is what makes the rings read as relief. */
  function contour(cu, cv, radius) {
    var count = 16;
    var pts = [];
    for (var i = 0; i < count; i++) {
      var a = (i / count) * Math.PI * 2;
      var k = 1 + 0.15 * Math.sin(2 * a + 0.6) + 0.09 * Math.sin(3 * a + 2.1) + 0.05 * Math.sin(5 * a + 4);
      pts.push([cu + Math.cos(a) * radius * k * 1.18, cv + Math.sin(a) * radius * k * 0.86]);
    }
    function mid(a, b) {
      return K.n((a[0] + b[0]) / 2) + " " + K.n((a[1] + b[1]) / 2);
    }
    /* Quadratic segments from midpoint to midpoint, with each sample as the
       control point: smooth through every joint without solving for tangents. */
    var d = "M" + mid(pts[count - 1], pts[0]);
    for (var j = 0; j < count; j++) {
      d += "Q" + K.n(pts[j][0]) + " " + K.n(pts[j][1]) + " " + mid(pts[j], pts[(j + 1) % count]);
    }
    return d + "Z";
  }

  var MAP = { x: PLOTS.map.x + 60, y: PLOTS.map.y + 5, size: 300 };
  var AREA = [[132, 62], [220, 85], [249, 168], [189, 231], [104, 205], [81, 124]];
  var RECORDER = [181, 150];

  function buildMap(parent) {
    var g = K.group(parent, "map");
    var tile = K.slab(g, { x: MAP.x, y: MAP.y, z: 0, w: MAP.size, d: MAP.size, h: TILE, cls: "is-deep" });
    var sheet = K.onTop(tile);

    /* The relief runs past the sheet, as terrain runs past a map's edge. */
    K.el("rect", { x: 0, y: 0, width: MAP.size, height: MAP.size }, K.el("clipPath", { id: "adn-map-sheet" }, sheet));
    var relief = K.el("g", { "clip-path": "url(#adn-map-sheet)" }, sheet);
    [182, 145, 109, 78, 48, 21].forEach(function (radius, index) {
      K.el("path", { d: contour(116, 189, radius), class: "fill-none " + (index % 2 ? "ink-soft" : "ink") }, relief);
    });

    K.el(
      "polygon",
      {
        points: AREA.map(function (point) {
          return point.join(",");
        }).join(" "),
        class: "fill-accent tint ink-accent thick"
      },
      sheet
    );
    AREA.forEach(function (point) {
      K.el("circle", { cx: point[0], cy: point[1], r: 3, class: "fill-accent" }, sheet);
    });
    K.el("circle", { cx: RECORDER[0], cy: RECORDER[1], r: 9, class: "fill-none ink-text" }, sheet);

    var x = MAP.x + RECORDER[0];
    var y = MAP.y + RECORDER[1];
    K.slab(g, { x: x - 3, y: y - 3, z: TILE, w: 6, d: 6, h: 46 });
    var body = K.slab(g, { x: x - 17, y: y - 12, z: TILE + 46, w: 34, d: 24, h: 22 });
    var panel = K.onLeft(body);
    K.el("rect", { x: 5, y: 5, width: 14, height: 8, class: "fill-bg ink-soft" }, panel);
    K.el("path", { d: "M23 7h6M23 11h6", class: "fill-none ink-quiet" }, panel);
    K.cylinder(g, { x: x + 9, y: y, z: TILE + 68, r: 4.5, h: 11 });
  }

  var STRIP = { x: PLOTS.campaign.x + 20, y: PLOTS.campaign.y + 45, w: 510, d: 50, h: 8 };
  var WINDOW = { from: 38, to: 478 };

  function buildCampaign(parent) {
    var g = K.group(parent, "campaign");
    var strip = K.slab(g, { x: STRIP.x, y: STRIP.y, z: 0, w: STRIP.w, d: STRIP.d, h: STRIP.h });
    var sheet = K.onTop(strip);

    var fill = K.el("rect", { x: WINDOW.from, y: 0, width: 0, height: STRIP.d, class: "fill-play" }, sheet);
    fill.style.fillOpacity = 0.22;
    for (var k = 0; k <= 12; k++) {
      var u = K.n(lerp(WINDOW.from, WINDOW.to, k / 12));
      K.el("line", { x1: u, y1: 0, x2: u, y2: k % 3 ? 8 : 15, class: "ink-quiet" }, sheet);
    }
    var edge = K.el("line", { x1: WINDOW.from, y1: 0, x2: WINDOW.from, y2: STRIP.d, class: "ink-play" }, sheet);
    gauge = { fill: fill, edge: edge, at: -1 };

    /* The window's two bounds stand across the strip like bookends. */
    K.slab(g, { x: STRIP.x + WINDOW.from - 4, y: STRIP.y, z: STRIP.h, w: 4, d: STRIP.d, h: 28 });
    K.slab(g, { x: STRIP.x + WINDOW.to, y: STRIP.y, z: STRIP.h, w: 4, d: STRIP.d, h: 28 });

    /* The public link: a signboard past the end of the strip, with two chain
       links in the colour the interface gives a link. */
    var end = STRIP.x + STRIP.w;
    K.slab(g, { x: end + 40, y: STRIP.y + 23, z: 0, w: 4, d: 4, h: 50 });
    var board = K.wall(g, "left", end + 20, STRIP.y + 27, 64);
    K.el("rect", { x: 0, y: 0, width: 44, height: 26, rx: 2, class: "fill-panel ink" }, board);
    K.el("rect", { x: 7, y: 9, width: 18, height: 8, rx: 4, class: "fill-none ink-accent thick" }, board);
    K.el("rect", { x: 19, y: 9, width: 18, height: 8, rx: 4, class: "fill-none ink-accent thick" }, board);
  }

  function advance(share) {
    var u = K.n(lerp(WINDOW.from, WINDOW.to, share));
    if (gauge.at === u) return;
    gauge.at = u;
    gauge.fill.setAttribute("width", K.n(u - WINDOW.from));
    gauge.edge.setAttribute("x1", u);
    gauge.edge.setAttribute("x2", u);
  }

  ADN.scene("organise", {
    /* Beside the copy the pane holds the whole of it at once. The compact pane
       does not at a size worth reading, so there the camera stands closer and
       travels from the map to the other collections. */
    camera: [
      [4.15, { x: 424, y: 166, z: 22, s: 0.5, m: { x: 218, y: 280, s: 0.735 } }],
      [4.5, { x: 432, y: 172, z: 22, s: 0.492, m: { x: 339, y: 165, s: 0.65 } }],
      [4.85, { x: 440, y: 178, z: 22, s: 0.485, m: { x: 507, y: 3, s: 0.655 } }]
    ],

    build: function (stage) {
      stack = buildStack(stage.layer("back"));
      back = K.group(stage.layer("back"), "organise");
      front = K.group(stage.layer("front"), "organise");

      buildCollections(back);
      buildMap(front);
      buildCampaign(front);
      var foot = buildClips(front);

      var vertex = [MAP.x + AREA[3][0], MAP.y + AREA[3][1], TILE];
      var near = STRIP.y + STRIP.d;

      names.collection = stage.label({ at: [0, 0, R.THICK], text: "Collection", sub: "Field Recordings", side: "center" });
      names.recorder = stage.label({
        at: [MAP.x + RECORDER[0] + 9, MAP.y + RECORDER[1], TILE + 79],
        text: "Recorder",
        side: "center",
        dy: -30
      });
      names.area = stage.label({ at: vertex, text: "Study Area", side: "left", dx: -22, dy: 34 });
      names.clips = stage.label({ at: foot, text: "Clips", sub: "A New Collection", dx: 10, dy: 24 });
      names.campaign = stage.label({
        at: [STRIP.x + 60, near, 4],
        text: "Campaign",
        sub: "Time Window, Budget, Public Link",
        side: "left",
        dx: -18,
        dy: 26
      });

      /* A narrow pane has no room for the last three as they are: a caption
         that runs out of the pane is mirrored, and on the compact layout that
         would happen halfway through the camera's travel. There each stands
         on the side that stays inside, without a second line. */
      tight.area = stage.label({ at: vertex, text: "Study Area", dx: 22, dy: 48 });
      tight.clips = stage.label({ at: foot, text: "Clips", dx: 12, dy: 14 });
      tight.campaign = stage.label({ at: [STRIP.x + 280, near, 4], text: "Campaign", side: "left", dx: -18, dy: 26 });
    },

    update: function (p, stage) {
      var state = R.state;
      var shown = ramp(p, 3.82, 4.12);

      raiseStack(state.base);
      K.fade(back, shown);
      K.fade(front, shown);

      K.move(arriving, 0, 0, (1 - ramp(p, 4.34, 4.66)) * 86);
      K.fade(arriving, ramp(p, 4.34, 4.4));

      for (var i = 0; i < tiles.length; i++) {
        var tile = tiles[i];
        var t = tile.start;
        /* Up off the annotation, across past the plate's edge, down onto the
           pile: three straight runs, one after another. */
        var up = lerp(state.zAnn - TILE, CRUISE, ramp(p, t, t + RISE));
        var across = ramp(p, t + RISE, t + RISE + CROSS);
        var down = ramp(p, t + RISE + CROSS, t + RISE + CROSS + RISE);
        K.move(tile.node, across * tile.dx, 0, lerp(up, tile.rest, down));
        K.fade(tile.node, ramp(p, t + 0.003, t + 0.015));
      }

      advance(ramp(p, 4.15, 4.9) * 0.62);

      var compact = stage.compact;
      /* Under this the pane is less than about 660 px wide. */
      var narrow = compact || stage.fit < 0.74;
      /* The captions are gone by the scene's last stop: after it the view
         turns to the runner, and they would be carried to the edge of the pane. */
      var named = span(p, 4.1, 4.28, 4.76, 4.85);
      var cut = span(p, compact ? 6.45 : 6.42, 6.5, 6.78, 6.86);
      /* On the compact layout the camera is travelling, and the map leaves the
         pane before the chapter ends. A caption is shown only while its point
         is inside. */
      var mapped = compact ? Math.min(named, 1 - ramp(p, 4.5, 4.57)) : named;

      names.collection.to(0, 0, state.zSpec).show(named);
      names.recorder.show(mapped);
      names.area.show(narrow ? 0 : mapped);
      names.clips.show(narrow ? 0 : cut);
      names.campaign.show(narrow ? 0 : named);
      tight.area.show(narrow ? mapped : 0);
      tight.clips.show(narrow ? cut : 0);
      tight.campaign.show(narrow ? named : 0);
    }
  });
})(window);

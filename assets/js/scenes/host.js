/* The ground everything stands on, and chapter 8: the instance opened
   downwards into the services of one host. Drawn into the first layer, so
   every other scene sits on top of it. */
(function (global) {
  "use strict";

  var ADN = global.ADN;
  var K = ADN.kit;
  var iso = ADN.iso;
  var ramp = ADN.ramp;

  var P = ADN.world.platform;
  var X0 = P.x;
  var Y0 = P.y;
  var X1 = P.x + P.w;
  var Y1 = P.y + P.d;

  var THICK = 26;
  /* How far each service slab hangs below the one above it once open. The slab
     above hides all of it but a border along the two front edges, GAP - THICK
     deep at floor level and shallower by its own height for anything standing
     there. Everything on a lower slab is placed inside that border, and clear
     of the diagonal the front post is seen against. */
  var GAP = 300;
  var CELL = 120;
  var NAME = 36;
  /* Below this fit the captions that carry a second line no longer clear the
     drawing: beside the right corner on a narrow pane, and between the two
     pads outside on a short one. */
  var ROOMY = 0.64;

  var SLABS = [
    { text: "Web App", sub: "React, TypeScript, Vite" },
    { text: "API", sub: "Django, django-ninja" },
    { text: "Background Work", sub: "Celery" }
  ];
  /* Each store is named from its own foot. The offsets differ so that two
     captions on the same side keep a line between them on a small pane. */
  var STORES = [
    { text: "Redis", at: [586, 676], side: "left", dx: -14, dy: 34 },
    { text: "File Storage", at: [1040, 105], side: "right", dx: 14, dy: 22 },
    { text: "PostgreSQL, PostGIS", at: [1045, 355], side: "right", dx: 14, dy: 40 }
  ];
  /* The post at the back corner is never seen, so only three are drawn. The
     nearest one comes last: it is painted over the slabs, the others under. */
  var CORNERS = [[X0, Y1], [X1, Y0], [X1, Y1]];

  var platform = null;
  var under = null;
  var outside = null;
  var levels = [];
  var contents = [];
  var posts = [];
  var full = [];
  var plain = [];
  var stores = [];
  var away = [];

  /* Aligned to the world's origin, not to the platform's corner, so the
     recording lies exactly on cells. One path: twenty rules, one node. */
  function buildGrid(parent) {
    var sheet = K.plane(parent, { x: 0, y: 0, z: 0 });
    var d = "";
    for (var x = Math.ceil(X0 / CELL) * CELL; x <= X1; x += CELL) d += "M" + x + " " + Y0 + "V" + Y1;
    for (var y = Math.ceil(Y0 / CELL) * CELL; y <= Y1; y += CELL) d += "M" + X0 + " " + y + "H" + X1;
    K.el("path", { d: d, class: "fill-none ink-hair" }, sheet);
  }

  function plateau(parent) {
    return K.slab(parent, { x: X0, y: Y0, z: -THICK, w: P.w, d: P.d, h: THICK, cls: "is-deep" });
  }

  /* A box with its name lying on its top face. A name runs along the front
     edge its box stands at: along world x on the left, and turned to run up
     world y on the right. */
  function named(parent, x, y, w, d, h, name, turned) {
    var box = K.slab(parent, { x: x, y: y, z: 0, w: w, d: d, h: h });
    var at = K.el(
      "g",
      { transform: "translate(" + w / 2 + " " + d / 2 + ")" + (turned ? " rotate(-90)" : "") },
      K.onTop(box)
    );
    var word = K.text(at, { y: K.n(NAME * 0.35), text: name, anchor: "middle", cls: "t-body" });
    word.style.fontSize = NAME + "px";
  }

  function drum(parent, x, y, r, h, rings) {
    var g = K.cylinder(parent, { x: x, y: y, z: 0, r: r, h: h });
    var c = iso.pt(x, y, 0);
    var rx = r * Math.SQRT2 * iso.COS;
    var ry = r * Math.SQRT2 * iso.SIN;
    for (var i = 1; i <= rings; i++) {
      K.el(
        "path",
        {
          class: "rule",
          d: "M" + K.n(c[0] - rx) + " " + K.n(c[1] - (h * i) / (rings + 1)) + "a" + K.n(rx) + " " + K.n(ry) + " 0 0 0 " + K.n(2 * rx) + " 0"
        },
        g
      );
    }
  }

  /* Files are drawn as what the page has shown them to be all along: plates,
     here standing on edge in a tray. */
  function rack(parent, x, y, w, count, h) {
    var pitch = 44;
    K.slab(parent, { x: x, y: y, z: 0, w: w, d: (count - 1) * pitch + 27, h: 10 });
    for (var i = 0; i < count; i++) {
      K.slab(parent, { x: x + 10, y: y + 10 + i * pitch, z: 10, w: w - 20, d: 7, h: h });
    }
  }

  function buildApi(parent) {
    named(parent, 386, 459, 400, 100, 6, "Annotation");
    named(parent, 386, 573, 400, 100, 6, "Organization");
    named(parent, 819, 26, 100, 400, 6, "Team and Governance", true);
    named(parent, 933, 26, 100, 400, 6, "Automation", true);
  }

  function buildWork(parent) {
    named(parent, 316, 520, 240, 150, 44, "Scheduler");
    named(parent, 616, 520, 240, 150, 44, "Worker");
    named(parent, 880, 106, 150, 240, 44, "Audit Worker", true);
  }

  /* The rack comes before the drum that stands in front of it. */
  function buildData(parent) {
    drum(parent, 586, 620, 56, 62, 1);
    rack(parent, 870, 26, 170, 4, 64);
    drum(parent, 975, 355, 70, 90, 2);
  }

  /* A rule across the gap between a pad and the platform, with a mark for the
     direction in which data moves along it. */
  function link(parent, y, towards) {
    var tip = -310 + 8 * towards;
    var tail = tip - 16 * towards;
    K.el(
      "path",
      {
        class: "rule",
        d: "M-360 " + y + "H" + X0 + "M" + tail + " " + (y - 9) + "L" + tip + " " + y + "L" + tail + " " + (y + 9)
      },
      K.plane(parent, { x: 0, y: 0, z: 0 })
    );
  }

  /* What the instance reaches out to, on pads of their own beside it. */
  function buildOutside(parent) {
    K.slab(parent, { x: -520, y: -150, z: -14, w: 160, d: 150, h: 14, cls: "is-deep" });
    var server = K.slab(parent, { x: -490, y: -110, z: 0, w: 100, d: 70, h: 48 });
    var top = K.onTop(server);
    K.el("rect", { x: 22, y: 17, width: 56, height: 36, class: "fill-none ink-text" }, top);
    K.el("polyline", { points: "22,17 50,37 78,17", class: "fill-none ink-text" }, top);
    link(parent, -75, -1);

    K.slab(parent, { x: -520, y: 230, z: -14, w: 160, d: 150, h: 14, cls: "is-deep" });
    rack(parent, -505, 250, 130, 3, 50);
    link(parent, 305, 1);
  }

  ADN.scene("host", {
    /* Only the height changes while the instance opens: the view sinks at the
       rate the slabs do, so the stack grows around the middle of the pane. */
    camera: [
      [8.15, { x: 653, y: 3, z: -32, s: 0.3, m: { x: 812, y: -128, z: -177, s: 0.26 } }],
      [8.42, { x: 653, y: 3, z: -350, s: 0.3, m: { x: 812, y: -128, z: -472, s: 0.26 } }],
      [8.95, { x: 653, y: 3, z: -362, s: 0.295, m: { x: 812, y: -128, z: -484, s: 0.256 } }]
    ],

    build: function (stage) {
      var root = K.group(stage.layer("host"), "host");

      outside = K.group(root, "outside");
      buildOutside(outside);

      var behind = K.group(root, "posts");
      under = K.group(root, "under");
      for (var i = 3; i >= 1; i--) {
        levels[i] = K.group(under, "level");
        plateau(levels[i]);
        contents[i] = K.group(levels[i], "contents");
      }
      buildApi(contents[1]);
      buildWork(contents[2]);
      buildData(contents[3]);
      platform = plateau(root);
      buildGrid(root);
      var front = K.group(root, "posts");
      for (var c = 0; c < CORNERS.length; c++) {
        var head = iso.pt(CORNERS[c][0], CORNERS[c][1], -THICK);
        posts.push(
          K.el(
            "line",
            { class: "rule-dash", x1: K.n(head[0]), y1: K.n(head[1]), x2: K.n(head[0]), y2: K.n(head[1]) },
            c === CORNERS.length - 1 ? front : behind
          )
        );
      }

      SLABS.forEach(function (slab) {
        full.push(stage.label({ at: [X1, Y0, 0], text: slab.text, sub: slab.sub, dx: 14 }));
        plain.push(stage.label({ at: [X1, Y0, 0], text: slab.text, dx: 6 }));
      });
      STORES.forEach(function (store) {
        stores.push(stage.label({ at: [store.at[0], store.at[1], 0], text: store.text, side: store.side, dx: store.dx, dy: store.dy }));
      });
      away.push(stage.label({ at: [-440, -75, 48], text: "SMTP Server", side: "center" }));
      away.push(stage.label({ at: [-440, 305, 60], text: "Recorder Folders", sub: "Read-Only", side: "center" }));
    },

    update: function (p, stage) {
      var open = ramp(p, 8.08, 8.42);
      var drop = open * GAP;
      var stocked = ramp(p, 8.2, 8.36);
      var shown = ramp(p, 8.3, 8.42);

      K.fade(platform, ramp(p, 3.9, 4.4));
      /* Closed, the lower slabs lie exactly where the top one does, and would
         show through it for as long as it has not fully arrived. */
      K.fade(under, open > 0 ? 1 : 0);
      K.fade(outside, ramp(p, 8.15, 8.38));
      for (var i = 1; i <= 3; i++) {
        K.move(levels[i], 0, 0, -i * drop);
        K.fade(contents[i], stocked);
      }
      for (var j = 0; j < posts.length; j++) {
        posts[j].setAttribute("y2", K.n(iso.y(CORNERS[j][0], CORNERS[j][1], -Math.max(THICK, 3 * drop))));
        K.fade(posts[j], open);
      }

      /* Decided by the size of the pane and not by the room left on a given
         frame, so a caption never changes form while it fades. */
      var roomy = !stage.compact && stage.fit >= ROOMY;
      for (var s = 0; s < SLABS.length; s++) {
        var z = -s * drop - THICK / 2;
        full[s].to(X1, Y0, z).show(roomy ? shown : 0);
        plain[s].to(X1, Y0, z).show(roomy ? 0 : shown);
      }
      for (var t = 0; t < stores.length; t++) {
        stores[t].to(STORES[t].at[0], STORES[t].at[1], -3 * drop).show(shown);
      }
      for (var o = 0; o < away.length; o++) away[o].show(roomy ? shown : 0);
    }
  });
})(window);

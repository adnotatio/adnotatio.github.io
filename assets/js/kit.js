/* The drawing kit: linear timing, the isometric projection, and the few SVG
   primitives every scene is built from. Classic script on purpose, so the page
   also opens from the file system, where module scripts are refused. */
(function (global) {
  "use strict";

  var ADN = (global.ADN = global.ADN || {});
  var NS = "http://www.w3.org/2000/svg";
  var COS = Math.cos(Math.PI / 6);
  var SIN = 0.5;

  function clamp(x, lo, hi) {
    return x < lo ? lo : x > hi ? hi : x;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  /* The only timing function on the page: scroll maps to motion in a straight
     line, so nothing eases, overshoots or keeps moving after the scroll stops. */
  function ramp(p, a, b) {
    return clamp((p - a) / (b - a), 0, 1);
  }

  /* Rises over a..b, holds, falls over c..d. */
  function span(p, a, b, c, d) {
    return Math.min(ramp(p, a, b), 1 - ramp(p, c, d));
  }

  /* Piecewise-linear value through [[p, value], ...], held flat outside. */
  function track(p, stops) {
    var a = stops[0];
    if (p <= a[0]) return a[1];
    for (var i = 1; i < stops.length; i++) {
      var b = stops[i];
      if (p <= b[0]) return lerp(a[1], b[1], (p - a[0]) / (b[0] - a[0]));
      a = b;
    }
    return a[1];
  }

  /* Two decimals keep attribute strings short without a visible step. */
  function n(value) {
    return Math.round(value * 100) / 100;
  }

  /* World axes: x runs down-right on screen, y down-left, z straight up. The
     viewer therefore sees the top of a box, its y-max face (on the left) and
     its x-max face (on the right). */
  var iso = {
    COS: COS,
    SIN: SIN,
    x: function (x, y) {
      return (x - y) * COS;
    },
    y: function (x, y, z) {
      return (x + y) * SIN - (z || 0);
    },
    pt: function (x, y, z) {
      return [(x - y) * COS, (x + y) * SIN - (z || 0)];
    },
    /* The projection is affine, so flat artwork drawn in a plane's own (u, v)
       lands on that plane exactly through one matrix. v always points "down"
       the artwork. */
    top: function (x, y, z) {
      return matrix(COS, SIN, -COS, SIN, x, y, z);
    },
    /* A wall in the x-z plane: u along +x, v towards the ground. */
    left: function (x, y, z) {
      return matrix(COS, SIN, 0, 1, x, y, z);
    },
    /* A wall in the y-z plane: u along -y (so text reads left to right), v
       towards the ground. */
    right: function (x, y, z) {
      return matrix(COS, -SIN, 0, 1, x, y, z);
    }
  };

  function matrix(a, b, c, d, x, y, z) {
    return (
      "matrix(" +
      [a.toFixed(5), b.toFixed(5), c.toFixed(5), d.toFixed(5), n(iso.x(x, y)), n(iso.y(x, y, z))].join(" ") +
      ")"
    );
  }

  function set(node, attrs) {
    for (var key in attrs) {
      if (key === "text") node.textContent = attrs[key];
      else node.setAttribute(key, attrs[key]);
    }
    return node;
  }

  function el(name, attrs, parent) {
    var node = document.createElementNS(NS, name);
    if (attrs) set(node, attrs);
    if (parent) parent.appendChild(node);
    return node;
  }

  function group(parent, cls) {
    return el("g", cls ? { class: cls } : null, parent);
  }

  /* World points [[x, y, z], ...] as an SVG points string. */
  function points(list) {
    var out = [];
    for (var i = 0; i < list.length; i++) {
      var p = iso.pt(list[i][0], list[i][1], list[i][2]);
      out.push(n(p[0]) + "," + n(p[1]));
    }
    return out.join(" ");
  }

  /* A group whose children are drawn flat on the ground plane at height z,
     in (u, v) = (world x, world y) measured from the given origin. */
  function plane(parent, o) {
    return el("g", { transform: iso.top(o.x || 0, o.y || 0, o.z || 0) }, parent);
  }

  /* A group on a vertical plane; `side` is "left" (x-z) or "right" (y-z). The
     origin is the top corner where the artwork's (0, 0) sits. */
  function wall(parent, side, x, y, z) {
    return el("g", { transform: iso[side](x, y, z) }, parent);
  }

  /* A box drawn as its three visible faces. Returns the group, with `box`
     holding the geometry for `onTop` / `onLeft` / `onRight`. */
  function slab(parent, o) {
    var x = o.x || 0;
    var y = o.y || 0;
    var z = o.z || 0;
    var w = o.w;
    var d = o.d;
    var h = o.h;
    var g = el("g", { class: "slab" + (o.cls ? " " + o.cls : "") }, parent);
    el(
      "polygon",
      {
        class: "face face-left",
        points: points([[x, y + d, z + h], [x + w, y + d, z + h], [x + w, y + d, z], [x, y + d, z]])
      },
      g
    );
    el(
      "polygon",
      {
        class: "face face-right",
        points: points([[x + w, y + d, z + h], [x + w, y, z + h], [x + w, y, z], [x + w, y + d, z]])
      },
      g
    );
    el(
      "polygon",
      {
        class: "face face-top",
        points: points([[x, y, z + h], [x + w, y, z + h], [x + w, y + d, z + h], [x, y + d, z + h]])
      },
      g
    );
    g.box = { x: x, y: y, z: z, w: w, d: d, h: h };
    return g;
  }

  /* Artwork groups on a slab's faces. Top: (u, v) spans (w, d). Left: (w, h).
     Right: (d, h), with u starting at the front edge. */
  function onTop(s) {
    return plane(s, { x: s.box.x, y: s.box.y, z: s.box.z + s.box.h });
  }

  function onLeft(s) {
    return wall(s, "left", s.box.x, s.box.y + s.box.d, s.box.z + s.box.h);
  }

  function onRight(s) {
    return wall(s, "right", s.box.x + s.box.w, s.box.y + s.box.d, s.box.z + s.box.h);
  }

  /* An upright cylinder centred on (x, y), standing on z. A circle on the
     ground projects to an ellipse whose axes are the screen's, which is why
     the body needs no rotation. */
  function cylinder(parent, o) {
    var c = iso.pt(o.x, o.y, o.z || 0);
    var rx = o.r * Math.SQRT2 * COS;
    var ry = o.r * Math.SQRT2 * SIN;
    var h = o.h;
    var g = el("g", { class: "cyl" + (o.cls ? " " + o.cls : "") }, parent);
    el(
      "path",
      {
        class: "face face-left",
        d:
          "M" + n(c[0] - rx) + " " + n(c[1] - h) +
          "v" + n(h) +
          "a" + n(rx) + " " + n(ry) + " 0 0 0 " + n(2 * rx) + " 0" +
          "v" + n(-h) +
          "a" + n(rx) + " " + n(ry) + " 0 0 1 " + n(-2 * rx) + " 0z"
      },
      g
    );
    el("ellipse", { class: "face face-top", cx: n(c[0]), cy: n(c[1] - h), rx: n(rx), ry: n(ry) }, g);
    return g;
  }

  function poly(parent, list, cls, closed) {
    return el(closed ? "polygon" : "polyline", { points: points(list), class: cls || "rule" }, parent);
  }

  function text(parent, o) {
    return el(
      "text",
      { x: o.x || 0, y: o.y || 0, class: o.cls || "tick", "text-anchor": o.anchor || "start", text: o.text },
      parent
    );
  }

  /* An annotation as the product draws it: a tinted box in its label's colour
     and the label on a chip above the top-left corner, or inside it (`inside`)
     for a shape that already touches the top of its pane. Drawn in the (u, v)
     of whatever plane it is added to. */
  function annotation(parent, o) {
    var g = el("g", { class: "ann" + (o.cls ? " " + o.cls : "") }, parent);
    g.style.setProperty("--ink", o.color);
    g.box = el("rect", { x: n(o.u), y: n(o.v), width: n(o.w), height: n(o.h), rx: 2, class: "ann-box" }, g);
    if (o.label) {
      /* Measured by rule of thumb: getBBox would force a layout per label. */
      var chip = o.label.length * 5.3 + 10;
      var top = o.inside ? o.v : o.v - 13;
      g.chip = el("rect", { x: n(o.u), y: n(top), width: n(chip), height: 13, rx: 2, class: "ann-chip" }, g);
      g.label = el("text", { x: n(o.u + 5), y: n(top + 9.6), class: "ann-text", text: o.label }, g);
    }
    return g;
  }

  /* Offsets a group by a world-space vector. A translate is enough because the
     projection is linear. */
  function move(node, dx, dy, dz) {
    var tx = n(iso.x(dx, dy));
    var ty = n(iso.y(dx, dy, dz));
    if (node.__tx === tx && node.__ty === ty) return;
    node.__tx = tx;
    node.__ty = ty;
    node.setAttribute("transform", "translate(" + tx + " " + ty + ")");
  }

  /* Opacity that also drops the node from rendering at zero, and skips the
     write when nothing changed. */
  function fade(node, alpha) {
    var a = Math.round(clamp(alpha, 0, 1) * 1000) / 1000;
    if (node.__a === a) return;
    node.__a = a;
    node.style.display = a > 0.002 ? "" : "none";
    node.style.opacity = a;
  }

  ADN.clamp = clamp;
  ADN.lerp = lerp;
  ADN.ramp = ramp;
  ADN.span = span;
  ADN.track = track;
  ADN.iso = iso;
  ADN.kit = {
    n: n,
    el: el,
    set: set,
    group: group,
    points: points,
    plane: plane,
    wall: wall,
    slab: slab,
    onTop: onTop,
    onLeft: onLeft,
    onRight: onRight,
    cylinder: cylinder,
    poly: poly,
    text: text,
    annotation: annotation,
    move: move,
    fade: fade
  };
})(window);

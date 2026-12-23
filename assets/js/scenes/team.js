/* Chapter 7: roles and their scope, and the audit trail. */
(function (global) {
  "use strict";

  var ADN = global.ADN;
  var K = ADN.kit;
  var ramp = ADN.ramp;
  var span = ADN.span;

  var TILE = { x: -10, w: 240, d: 80, h: 12 };

  /* Back to front, so the column reads top to bottom on screen. */
  var ROLES = [
    { name: "Annotator", initials: "JD", y: -400 },
    { name: "Reviewer", initials: "MK", y: -300 },
    { name: "Admin", initials: "AL", y: -200 }
  ];

  /* One rule per collection a role may open, as ground points [x, y], in the
     order they are drawn: the Annotator's single assignment, the Reviewer's
     two, then the Admin's, which reach every pile. Each ends at the foot of
     its collection, on a face turned away from the viewer, so it is seen to
     run in underneath: the recording's own pile along y = 0, the two others
     at x = 712 and x = 748. The routes are nested so that no two rules cross,
     and those bound for the far piles cross the runner's lane square.
     `pad` marks a start on a face that is in view. */
  var RULES = [
    { pts: [[-10, -360], [-74, -360], [-74, -80], [30, -80], [30, 0]] },
    { pts: [[-10, -260], [-48, -260], [-48, -100], [80, -100], [80, 0]] },
    { pts: [[230, -260], [712, -260]], pad: true },
    { pts: [[130, -120], [130, 0]], pad: true },
    { pts: [[230, -186], [712, -186]], pad: true },
    { pts: [[230, -134], [748, -134]], pad: true }
  ];

  var RULES_FROM = 7.1;
  var RULES_TO = 7.46;
  /* Added to every rule's length when the scroll is shared out, so the short
     rules are not over in a few pixels of scrolling. */
  var RULE_LEAD = 250;

  var TAPE = { x: 420, y: 552, w: 420, d: 84, h: 4 };
  var ROW_ENDS = [74, 66, 72, 60, 76, 68, 62, 74, 70, 64, 76, 68];
  var ROWS_FROM = 7.54;
  var ROWS_TO = 7.86;

  var HEAT = { x: 880, y: 540, w: 120, d: 104, h: 6 };
  /* Annotations and reviews per day, 0 (none) to 3, one string per week. */
  var WEEKS = ["01230", "12310", "02321", "13230", "23312", "12331"];
  var TONE = [0, 0.28, 0.55, 0.9];

  /* The trail and the activity both have a past: this much of each is on its
     tile before anything is added. Neither is then bare while the roles are
     shown, nor at the middle of the chapter, which is where a reader who asked
     for reduced motion sees it at rest. */
  var ROWS_KEPT = 4;
  var WEEKS_KEPT = 2;

  var roles = null;
  var ground = null;
  var ledger = null;
  var rows = [];
  var weeks = [];
  var names = {};

  function measure(rule) {
    rule.lens = [];
    rule.total = 0;
    for (var i = 1; i < rule.pts.length; i++) {
      var length = Math.abs(rule.pts[i][0] - rule.pts[i - 1][0]) + Math.abs(rule.pts[i][1] - rule.pts[i - 1][1]);
      rule.lens.push(length);
      rule.total += length;
    }
  }

  /* The rule up to `length` along it, as plane points. */
  function cut(rule, length) {
    var out = [rule.pts[0][0] + "," + rule.pts[0][1]];
    for (var i = 0; i < rule.lens.length; i++) {
      var a = rule.pts[i];
      var b = rule.pts[i + 1];
      if (length >= rule.lens[i]) {
        out.push(b[0] + "," + b[1]);
        length -= rule.lens[i];
        continue;
      }
      var t = length / rule.lens[i];
      out.push(K.n(a[0] + (b[0] - a[0]) * t) + "," + K.n(a[1] + (b[1] - a[1]) * t));
      break;
    }
    return out.join(" ");
  }

  function buildRules(parent) {
    var sum = 0;
    var i;
    for (i = 0; i < RULES.length; i++) {
      measure(RULES[i]);
      sum += RULES[i].total + RULE_LEAD;
    }
    var at = RULES_FROM;
    for (i = 0; i < RULES.length; i++) {
      var rule = RULES[i];
      rule.from = at;
      at += ((rule.total + RULE_LEAD) / sum) * (RULES_TO - RULES_FROM);
      rule.to = at;

      rule.node = K.el("polyline", { class: "fill-none ink-text" }, parent);
      rule.drawn = -1;
      if (rule.pad) {
        K.el("rect", { x: rule.pts[0][0] - 4, y: rule.pts[0][1] - 4, width: 8, height: 8, class: "fill-quiet" }, parent);
      }
    }
  }

  function buildRole(parent, role) {
    var tile = K.slab(parent, { x: TILE.x, y: role.y, z: 0, w: TILE.w, d: TILE.d, h: TILE.h });
    var name = K.text(K.onTop(tile), { x: 84, y: 50, text: role.name, cls: "t-strong" });
    /* Past the largest size the stylesheet offers: the whole instance is in
       view in this chapter, so a name is read from far off. */
    name.style.fontSize = "30px";

    var cx = TILE.x + 42;
    var cy = role.y + TILE.d / 2;
    /* The slab classes are borrowed for their darker faces: the monogram then
       sits on a disc that stands out from the tile, as an avatar does. */
    K.cylinder(parent, { x: cx, y: cy, z: TILE.h, r: 27, h: 5, cls: "slab is-deep" });
    K.text(K.plane(parent, { x: cx, y: cy, z: TILE.h + 5 }), {
      x: 0,
      y: 7.5,
      text: role.initials,
      anchor: "middle",
      cls: "t-22 t-strong t-medium"
    });
  }

  function entry(parent, u, end, ink, fill) {
    var g = K.group(parent);
    return {
      g: g,
      stamp: K.el("line", { x1: u, y1: 10, x2: u, y2: 26, class: ink }, g),
      who: K.el("circle", { cx: u, cy: 34, r: 2.4, class: fill }, g),
      what: K.el("line", { x1: u, y1: 42, x2: u, y2: end, class: ink }, g)
    };
  }

  /* Every row that is added exists twice, in neutral ink and in the copper,
     so that the newest row can hand the colour on by opacity alone. */
  function buildTape(parent) {
    var tape = K.slab(parent, { x: TAPE.x, y: TAPE.y, z: 0, w: TAPE.w, d: TAPE.d, h: TAPE.h, cls: "is-deep" });
    var top = K.onTop(tape);
    var step = (ROWS_TO - ROWS_FROM) / (ROW_ENDS.length - ROWS_KEPT);
    for (var i = 0; i < ROW_ENDS.length; i++) {
      var u = 22 + i * 33;
      var settled = entry(top, u, ROW_ENDS[i], "ink-text", "fill-quiet");
      if (i < ROWS_KEPT) continue;
      var from = ROWS_FROM + (i - ROWS_KEPT) * step;
      rows.push({
        end: ROW_ENDS[i],
        from: from,
        to: from + step,
        settled: settled,
        fresh: entry(top, u, ROW_ENDS[i], "ink-play thick", "fill-play"),
        drawn: -1
      });
    }
  }

  function buildHeat(parent) {
    var tile = K.slab(parent, { x: HEAT.x, y: HEAT.y, z: 0, w: HEAT.w, d: HEAT.d, h: HEAT.h, cls: "is-deep" });
    var top = K.onTop(tile);
    for (var w = 0; w < WEEKS.length; w++) {
      var week = K.group(top);
      for (var d = 0; d < WEEKS[w].length; d++) {
        var tone = +WEEKS[w].charAt(d);
        var cell = K.el(
          "rect",
          { x: 7.5 + w * 18, y: 8.5 + d * 18, width: 15, height: 15, rx: 2, class: tone ? "fill-quiet" : "fill-line" },
          week
        );
        if (tone) cell.style.fillOpacity = TONE[tone];
      }
      if (w >= WEEKS_KEPT) weeks.push(week);
    }
  }

  function drawRule(rule, p) {
    var t = ramp(p, rule.from, rule.to);
    if (t === rule.drawn) return;
    rule.drawn = t;
    rule.node.setAttribute("points", cut(rule, t * rule.total));
  }

  function drawRow(row, next, p) {
    var t = ramp(p, row.from, row.to);
    /* How far the following row has come: this one gives up the copper at
       the same rate. */
    var handed = next ? ramp(p, next.from, next.to) : 0;

    if (t !== row.drawn) {
      row.drawn = t;
      row.fresh.stamp.setAttribute("y2", K.n(10 + 16 * ramp(t, 0, 0.3)));
      row.fresh.what.setAttribute("y2", K.n(42 + (row.end - 42) * ramp(t, 0.45, 1)));
      K.fade(row.fresh.who, ramp(t, 0.3, 0.45));
    }
    K.fade(row.fresh.g, t > 0 ? 1 - handed : 0);
    K.fade(row.settled.g, handed);
  }

  ADN.scene("team", {
    /* Wide enough to hold the roles, every collection they reach and the tape
       at once, with the study area and the runner whole at either side, and a
       slow drift from the roles towards the tape. The compact pane cannot
       show that legibly, so there the view stands by the roles, draws back as
       their rules run out to the collections, and then closes on the tape. */
    camera: [
      [7.15, { x: 458, y: 26, z: 0, s: 0.52, m: { x: 161, y: -199, s: 0.923 } }],
      [7.5, { x: 484, y: 50, z: 0, s: 0.52, m: { x: 292, y: -69, s: 0.55 } }],
      [7.82, { x: 508, y: 76, z: 0, s: 0.52, m: { x: 732, y: 552, s: 1 } }]
    ],

    build: function (stage) {
      ground = K.plane(stage.layer("ground"), { x: 0, y: 0, z: 0 });
      buildRules(ground);

      roles = K.group(stage.layer("back"), "team-roles");
      for (var i = 0; i < ROLES.length; i++) buildRole(roles, ROLES[i]);

      ledger = K.group(stage.layer("front"), "team-ledger");
      buildTape(ledger);
      buildHeat(ledger);

      names.roles = stage.label({ at: [TILE.x, ROLES[0].y, TILE.h], text: "Roles", sub: "Scope: Assigned or All", dx: 30, dy: -38 });
      names.assigned = stage.label({ at: [-74, -230, 0], text: "Assigned", side: "left" });

      /* The two captions of the tape hang below the platform's front edges,
         where nothing is drawn: one reads away to the left, one to the right.
         The plain one stands in on the compact layout, where the longer line
         would be turned over as the view leaves for the next chapter. */
      var foot = [730, TAPE.y + TAPE.d, 0];
      names.audit = stage.label({ at: foot, text: "Audit Trail", sub: "Recorded Actions, Exportable", side: "left", dx: 0, dy: 64 });
      names.auditPlain = stage.label({ at: foot, text: "Audit Trail", side: "left", dx: 0, dy: 64 });
      names.activity = stage.label({ at: [HEAT.x + HEAT.w, HEAT.y + HEAT.d / 2, 0], text: "Activity", dx: 0, dy: 64 });
    },

    update: function (p, stage) {
      var arrive = ramp(p, 6.75, 7.02);
      K.fade(roles, arrive);
      K.fade(ground, arrive);
      K.fade(ledger, arrive);

      var i;
      for (i = 0; i < RULES.length; i++) drawRule(RULES[i], p);
      for (i = 0; i < rows.length; i++) drawRow(rows[i], rows[i + 1], p);

      var week = (ROWS_TO - ROWS_FROM) / weeks.length;
      for (i = 0; i < weeks.length; i++) K.fade(weeks[i], ramp(p, ROWS_FROM + i * week, ROWS_FROM + (i + 1) * week));

      /* A caption comes in between this scene's own stops, where the view is
         known, and never on the way in from the chapter before. On the compact
         layout it is shown only while the view stands by its subject. */
      var compact = stage.compact;
      var early = compact ? span(p, 7.15, 7.2, 7.5, 7.55) : span(p, 7.15, 7.23, 7.86, 7.96);
      var late = compact ? span(p, 7.75, 7.82, 7.86, 7.96) : span(p, 7.36, 7.46, 7.86, 7.96);
      names.roles.show(early);
      names.assigned.show(Math.min(ramp(p, RULES[0].to, RULES[0].to + 0.05), early));
      names.audit.show(compact ? 0 : late);
      names.auditPlain.show(compact ? late : 0);
      names.activity.show(late);
    }
  });
})(window);

/* Page behaviour outside the drawing: start the stage, run the transport
   readout, mark the current section, copy a command. */
(function (global) {
  "use strict";

  var ADN = global.ADN;
  var doc = global.document;

  function clock(seconds) {
    var whole = Math.floor(seconds);
    var hundredths = Math.floor((seconds - whole) * 100);
    var mm = String(Math.floor(whole / 60));
    var ss = String(whole % 60);
    var cc = String(hundredths);
    return (mm.length < 2 ? "0" : "") + mm + ":" + (ss.length < 2 ? "0" : "") + ss + "." + (cc.length < 2 ? "0" : "") + cc;
  }

  function startStage() {
    var node = doc.getElementById("stage");
    if (!node || !ADN || !ADN.stage) return;

    var readout = doc.getElementById("clock");
    var fill = doc.getElementById("playbar");
    var duration = ADN.spectrogram.DURATION;
    var shown = "";

    ADN.stage.on(function (p, stage) {
      var text = clock(stage.playhead * duration);
      if (text !== shown) {
        shown = text;
        if (readout) readout.textContent = text;
      }
      if (fill) fill.style.transform = "scaleX(" + stage.playhead.toFixed(4) + ")";
    });

    ADN.stage.init(node);

    /* `?p=3.5` opens the page at that chapter progress, which is how a single
       frame of the drawing is inspected. */
    var match = /[?&]p=(\d+\.?\d*)/.exec(global.location.search);
    if (match) ADN.stage.scrollToProgress(parseFloat(match[1]));
  }

  function watchSections() {
    var links = [].slice.call(doc.querySelectorAll(".nav a[data-nav]"));
    if (!links.length || !global.IntersectionObserver) return;

    var groups = {
      features: ["listen", "annotate", "review", "organize", "automate", "export", "team"],
      architecture: ["architecture"],
      "quick-start": ["quick-start"]
    };
    var owner = {};
    Object.keys(groups).forEach(function (name) {
      groups[name].forEach(function (id) {
        owner[id] = name;
      });
    });

    var observer = new global.IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          var current = owner[entry.target.id] || "";
          links.forEach(function (link) {
            if (link.getAttribute("data-nav") === current) link.setAttribute("aria-current", "true");
            else link.removeAttribute("aria-current");
          });
        });
      },
      { rootMargin: "-50% 0px -50% 0px" }
    );
    ["top"].concat(Object.keys(owner)).forEach(function (id) {
      var node = doc.getElementById(id);
      if (node) observer.observe(node);
    });
  }

  /* The button sits in the caption row, outside the block, so a long command
     that scrolls sideways is not covered by it. */
  function addCopyButtons() {
    if (!global.navigator.clipboard) return;
    /* A screen reader does not read out a button whose words change, so the
       result is also written where it listens. */
    var said = doc.createElement("p");
    said.className = "unseen";
    said.setAttribute("role", "status");
    doc.body.appendChild(said);

    [].slice.call(doc.querySelectorAll(".step")).forEach(function (step, index) {
      var code = step.querySelector("code");
      var head = step.querySelector(".step-head");
      if (!code || !head) return;
      var button = doc.createElement("button");
      button.type = "button";
      button.className = "copy-button";
      button.textContent = "Copy";
      /* Every step has the same button: its caption tells them apart. */
      var caption = head.querySelector(".step-caption");
      if (caption) {
        caption.id = "step-" + (index + 1);
        button.setAttribute("aria-describedby", caption.id);
      }
      var timer = 0;
      button.addEventListener("click", function () {
        global.navigator.clipboard.writeText(code.textContent).then(
          function () {
            button.textContent = "Copied";
            said.textContent = "Copied";
            global.clearTimeout(timer);
            timer = global.setTimeout(function () {
              button.textContent = "Copy";
              said.textContent = "";
            }, 2000);
          },
          /* Refused, the command is left selected, one key press from copied. */
          function () {
            global.getSelection().selectAllChildren(code);
          }
        );
      });
      head.appendChild(button);
    });
  }

  function start() {
    startStage();
    watchSections();
    addCopyButtons();
  }

  if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", start);
  else start();
})(window);

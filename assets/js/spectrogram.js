/* Reads the excerpt in recording.js for the drawing: its frequency axis, its
   waveform and the place of each annotation on the plate. */
(function (global) {
  "use strict";

  var ADN = (global.ADN = global.ADN || {});
  var REC = ADN.recording;

  function mel(hz) {
    return 2595 * Math.log10(1 + hz / 700);
  }

  var FLOOR = mel(REC.LOW_HZ);
  var REACH = mel(REC.HIGH_HZ) - FLOOR;

  /* Hz to 0..1 on the product's mel axis: 0 at the bottom of the plate. */
  function mOf(hz) {
    return (mel(hz) - FLOOR) / REACH;
  }

  function levels(text) {
    var place = {};
    for (var i = 0; i < REC.ALPHABET.length; i++) place[REC.ALPHABET[i]] = i / (REC.ALPHABET.length - 1);
    var out = new Float32Array(text.length);
    for (var j = 0; j < text.length; j++) out[j] = place[text[j]];
    return out;
  }

  /* Seconds and Hz to fractions of the plate: left/width along time,
     top/height along frequency. Without frequencies it is a range, which
     spans the whole height. */
  function place(o) {
    var low = o.low === undefined ? 0 : mOf(o.low);
    var high = o.high === undefined ? 1 : mOf(o.high);
    return {
      label: o.label,
      color: o.color,
      left: o.from / REC.DURATION,
      top: 1 - high,
      width: (o.to - o.from) / REC.DURATION,
      height: high - low
    };
  }

  var marked = REC.ANNOTATIONS;

  ADN.spectrogram = {
    DURATION: REC.DURATION,
    TICKS: [
      { hz: 24000, label: "24.0k" },
      { hz: 8000, label: "8.0k" },
      { hz: 3000, label: "3.0k" },
      { hz: 1000, label: "1.0k" },
      { hz: 20, label: "20" }
    ],
    mOf: mOf,
    PICTURE: REC.PICTURE,
    place: place,
    /* The waveform's peaks above and below the midline, 0..1. */
    PEAKS: { above: levels(REC.above), below: levels(REC.below) },
    /* On the plate from the start. */
    BOXES: [marked.amphibian, marked.bird, marked.airplane].map(place),
    /* Drawn in front of the reader in the second chapter. */
    DRAWN: { range: place(marked.range), box: place(marked.insect) }
  };
})(window);

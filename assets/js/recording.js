/* The recording the page follows: four seconds of a field recording, and the
   annotations made on it in the product. Only the picture and the outline of the sound are here, never the audio.

   The picture is assets/img/spectrogram.webp: 1800 x 720, mel axis from 20 Hz
   to 24 kHz, computed from the audio (1536 samples, three sine tapers) with
   each frequency's steady level taken off, so that the sounds stand out of the
   noise. The recording holds next to nothing above 14.3 kHz, and the picture is
   left dark there. `above` and `below` are the waveform's peaks on either side of the
   midline. A character's place in `ALPHABET` is its level. */
(function (global) {
  "use strict";

  var ADN = (global.ADN = global.ADN || {});

  ADN.recording = {
    PICTURE: "assets/img/spectrogram.webp",
    DURATION: 4,
    LOW_HZ: 20,
    HIGH_HZ: 24000,
    ALPHABET: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_",
    /* In seconds from the start of the excerpt, and in Hz. `bird`, `insect`
       and `airplane` go on after the excerpt and are cut at its end. `range`
       is not in the product: it was placed by eye over a faint call. */
    ANNOTATIONS: {
      range: { label: "Bird", color: "#4f9a6a", from: 0.06, to: 0.25 },
      amphibian: { label: "Amphibian", color: "#2b8f96", from: 0.617, to: 1.936, low: 1282, high: 3810 },
      bird: { label: "Bird", color: "#4f9a6a", from: 2.028, to: 4, low: 545, high: 2274 },
      insect: { label: "Insect", color: "#8d9a3a", from: 2.033, to: 4, low: 3457, high: 9586 },
      airplane: { label: "Airplane", color: "#9a6cc0", from: 0.844, to: 4, low: 20, high: 159 }
    },
    above:
      "bcUTShZZXVeZUXUYWVZbYdUYXVXbaWXZhUVXVVXYUXYUYWVbXYVTXUUZacYYWYahWZVUQZjbRWWTXYcRYYVTVYWcUYdaUbXVbbdUcWWVcYZSZW" +
      "VYdcZXWVeaVZWbYZhgfdeYaVfadWZZcacVgXXgeifZeWhdZUXZdYcZZUYcXWcZUhtp6eldsYqdhWbljaWVUZZYVXXXWZWeZVahXVXWVebVZSWc" +
      "fTSZZRUbZYYcgXcTWdXYWcVcUZjeVcYbUbZPWWVbWYWXVUfXXafTUXYXVjhfYXgegdrwmiVcZdafSYcb",
    below:
      "YcWSTfWXWSaYWVUUUTWcXZddfXXXbWZajTWaVVYaSUVWcVWcUTYTVUWWceUYYYXWYaTWWbZaZcVZUTdSYYTcaWSZUaaVWWbUbcZUdVVYZXZUYW" +
      "WYbZZYWYgXTYYbbWgeZedXWbddaZYYacdWiYWhekeYdXgaZUUZgXZYbVbdcZbZYYrn_mrbjbgfhbXgccSYXXWZWYUXYYVeYXefXXXYUjcaZYZh" +
      "aXUdaWUaYYddlVaVYaZbXWTbVjjXTecZXVZUUVVYVZaUXYcXXZdWScabZiohaXbedgivkmbbYYYZTWYb"
  };
})(window);

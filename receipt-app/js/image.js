/*
 * image.js — image quality checks and clean-up before OCR.
 *
 * Quality is measured on a greyscale copy scaled so the longest side is 1000 px,
 * so the numbers are comparable between a phone photo and a screenshot.
 *   sharpness   variance of the Laplacian (edge strength). Blurry photos have weak edges.
 *   brightness  mean grey level, 0 (black) to 255 (white).
 */
var RA = window.RA;

(function () {
  function makeCanvas(w, h) {
    var c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
    return c;
  }

  // Draws the image scaled so its longest side is `longSide` px; returns canvas + grey values.
  function greyscale(img, longSide) {
    var scale = longSide / Math.max(img.width, img.height);
    var c = makeCanvas(img.width * scale, img.height * scale);
    var ctx = c.getContext("2d", { willReadFrequently: true });
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img, 0, 0, c.width, c.height);
    var data = ctx.getImageData(0, 0, c.width, c.height);
    var grey = new Float32Array(c.width * c.height);
    for (var i = 0, p = 0; i < grey.length; i++, p += 4) {
      grey[i] = 0.299 * data.data[p] + 0.587 * data.data[p + 1] + 0.114 * data.data[p + 2];
    }
    return { canvas: c, ctx: ctx, imageData: data, grey: grey, w: c.width, h: c.height };
  }

  RA.loadImage = async function (blob) {
    // createImageBitmap applies the phone's rotation (EXIF) so the receipt is upright.
    try { return await createImageBitmap(blob, { imageOrientation: "from-image" }); }
    catch (e) {
      return await new Promise(function (resolve, reject) {
        var img = new Image();
        img.onload = function () { resolve(img); };
        img.onerror = function () { reject(new Error("This file can't be opened as an image. iPhone HEIC photos must be saved as JPEG first.")); };
        img.src = URL.createObjectURL(blob);
      });
    }
  };

  RA.measureQuality = function (img, source) {
    var g = greyscale(img, 1000);
    var n = g.grey.length, sum = 0;
    for (var i = 0; i < n; i++) sum += g.grey[i];
    var mean = sum / n;

    // Light text on a dark background (dark-mode screenshots, black tickets): mostly dark
    // pixels plus a clear share of bright ones. An underexposed photo has almost no bright
    // pixels, so it is not mistaken for this. Such images are inverted, which is not a defect.
    // (Text covers only a small share of a screenshot, so a few bright pixels are enough.)
    var dark = 0, bright = 0;
    for (var b = 0; b < n; b++) { if (g.grey[b] < 80) dark++; else if (g.grey[b] > 150) bright++; }
    var darkMode = mean < 100 && dark / n > 0.6 && bright / n > 0.003;
    if (darkMode) mean = 255 - mean;

    // Laplacian: 4*centre minus the four neighbours. Strong response = sharp edges.
    var lap = [], s = 0;
    for (var y = 1; y < g.h - 1; y++) {
      for (var x = 1; x < g.w - 1; x++) {
        var k = y * g.w + x;
        var v = 4 * g.grey[k] - g.grey[k - 1] - g.grey[k + 1] - g.grey[k - g.w] - g.grey[k + g.w];
        lap.push(v); s += v;
      }
    }
    var m = s / lap.length, varSum = 0;
    for (var j = 0; j < lap.length; j++) varSum += (lap[j] - m) * (lap[j] - m);

    return {
      source: source,
      sharpness: Math.round(varSum / lap.length),
      brightness: Math.round(mean),
      longSide: Math.max(img.width, img.height),
      darkMode: darkMode
    };
  };

  // Local average brightness around every pixel, in a square of (2r+1) pixels, using an
  // integral image so it stays fast for large windows.
  function boxMean(src, w, h, r) {
    var ii = new Float64Array((w + 1) * (h + 1));
    for (var y = 0; y < h; y++) {
      var row = 0;
      for (var x = 0; x < w; x++) { row += src[y * w + x]; ii[(y + 1) * (w + 1) + x + 1] = ii[y * (w + 1) + x + 1] + row; }
    }
    var out = new Float32Array(w * h);
    for (var yy = 0; yy < h; yy++) {
      var y0 = Math.max(0, yy - r), y1 = Math.min(h, yy + r + 1);
      for (var xx = 0; xx < w; xx++) {
        var x0 = Math.max(0, xx - r), x1 = Math.min(w, xx + r + 1);
        var sum = ii[y1 * (w + 1) + x1] - ii[y0 * (w + 1) + x1] - ii[y1 * (w + 1) + x0] + ii[y0 * (w + 1) + x0];
        out[yy * w + xx] = sum / ((y1 - y0) * (x1 - x0));
      }
    }
    return out;
  }

  // Contrast stretch between the given percentiles. The cut-off must stay small: on a
  // screenshot the text can be under 1% of the pixels, and a larger cut-off would erase it.
  // If the range found is too narrow to be trusted, the image is left as it is.
  function stretch(grey, cut) {
    var hist = new Uint32Array(256);
    for (var a = 0; a < grey.length; a++) hist[Math.max(0, Math.min(255, grey[a] | 0))]++;
    var lo = 0, hi = 255, acc = 0, n = grey.length;
    for (var b = 0; b < 256; b++) { acc += hist[b]; if (acc > n * cut) { lo = b; break; } }
    acc = 0;
    for (var c = 255; c >= 0; c--) { acc += hist[c]; if (acc > n * cut) { hi = c; break; } }
    if (hi - lo < 60) return;
    var range = hi - lo;
    for (var p = 0; p < grey.length; p++) grey[p] = Math.max(0, Math.min(255, (grey[p] - lo) * 255 / range));
  }

  /*
   * Clean-up for OCR:
   * 1. resize to a size Tesseract reads well and turn grey; invert light-on-dark images
   * 2. flatten the lighting: divide every pixel by the average brightness around it, so
   *    shadows, creases and a dark table around the receipt become even white paper
   *    (tested on 10 real photos and documents: 19 of 29 key values found instead of 11)
   * 3. stretch the contrast so faded thermal print becomes darker
   */
  RA.prepareForOcr = function (img, quality, options) {
    var long = Math.max(img.width, img.height);
    var target = Math.min(2400, Math.max(1600, long));      // small screenshots are scaled up
    var g = greyscale(img, target);
    var grey = g.grey, w = g.w, h = g.h;
    if (quality.darkMode) for (var i = 0; i < grey.length; i++) grey[i] = 255 - grey[i];

    if (!options || options.flatten !== false) {
      var bg = boxMean(grey, w, h, Math.max(15, Math.round(w / 25)));
      for (var k = 0; k < grey.length; k++) grey[k] = Math.min(255, grey[k] / Math.max(bg[k], 1) * 220);
      stretch(grey, 0.01);
    } else {
      stretch(grey, 0.005);
    }

    var d = g.imageData.data;
    for (var p = 0, q = 0; p < grey.length; p++, q += 4) { d[q] = d[q + 1] = d[q + 2] = grey[p]; d[q + 3] = 255; }
    g.ctx.putImageData(g.imageData, 0, 0);

    return g.canvas;
  };

  /*
   * Tilt measurement: tries angles from -10° to +10° and keeps the one where the dark
   * text pixels line up best in horizontal rows (the rows' totals vary most when the lines are
   * level). Returns 0 for pictures that are already straight or have too little text to tell.
   */
  RA.findTilt = function (canvas) {
    var g = greyscale(canvas, 800), w = g.w, h = g.h;
    var mean = boxMean(g.grey, w, h, Math.max(5, Math.round(w / 40)));
    var xs = [], ys = [];
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
      var k = y * w + x;
      if (g.grey[k] < mean[k] - 20) { xs.push(x - w / 2); ys.push(y - h / 2); }
    }
    if (xs.length < 500) return 0;
    var step = Math.max(1, Math.floor(xs.length / 60000));
    var size = Math.ceil(Math.sqrt(w * w + h * h)) + 2;
    function score(deg) {
      var a = deg * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a), bins = new Float64Array(size), off = size / 2, s = 0;
      for (var i = 0; i < xs.length; i += step) bins[Math.round(ys[i] * ca - xs[i] * sa + off)]++;
      for (var b = 0; b < size; b++) s += bins[b] * bins[b];
      return s;
    }
    var best = 0, bestScore = score(0), base = bestScore;
    for (var d = -10; d <= 10; d += 0.5) { var sc = score(d); if (sc > bestScore) { bestScore = sc; best = d; } }
    if (Math.abs(best) < 0.75 || bestScore < base * 1.05) return 0;       // straight enough
    return best;
  };

  /*
   * Straightens a slightly tilted photo for reading. Returns { canvas, tilt } or null when the
   * picture is already straight. (Tested on 15 real receipts: a delivery note photographed at
   * 2.5° went from wrong total and no VAT to both correct; nothing got worse. Automatic cropping
   * was tested too and did not help, so it is not used.)
   */
  RA.straighten = function (img) {
    var tilt = RA.findTilt(img);
    if (!tilt) return null;
    var a = -tilt * Math.PI / 180, ca = Math.abs(Math.cos(a)), sa = Math.abs(Math.sin(a));
    var r = makeCanvas(img.width * ca + img.height * sa, img.width * sa + img.height * ca), rc = r.getContext("2d");
    // fill the new corners with the picture's average colour, so they don't look like edges or text
    var probe = greyscale(img, 50), avg = 0;
    for (var i = 0; i < probe.grey.length; i++) avg += probe.grey[i];
    avg = Math.round(avg / probe.grey.length);
    rc.fillStyle = "rgb(" + avg + "," + avg + "," + avg + ")"; rc.fillRect(0, 0, r.width, r.height);
    rc.translate(r.width / 2, r.height / 2); rc.rotate(a); rc.drawImage(img, -img.width / 2, -img.height / 2);
    return { canvas: r, tilt: tilt };
  };

  // Turns an image or canvas clockwise by 90, 180 or 270 degrees.
  RA.rotateCanvas = function (src, degrees) {
    var turn = ((degrees % 360) + 360) % 360;
    if (!turn) return src;
    var sideways = turn === 90 || turn === 270;
    var c = makeCanvas(sideways ? src.height : src.width, sideways ? src.width : src.height);
    var ctx = c.getContext("2d");
    ctx.translate(c.width / 2, c.height / 2);
    ctx.rotate(turn * Math.PI / 180);
    ctx.drawImage(src, -src.width / 2, -src.height / 2);
    return c;
  };

  // Colour copy kept for the review screen (smaller, JPEG), turned upright if the
  // receipt was only readable after turning it.
  RA.makePreview = function (img, degrees) {
    var scale = Math.min(1, 1400 / Math.max(img.width, img.height));
    var c = makeCanvas(img.width * scale, img.height * scale);
    var ctx = c.getContext("2d");
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img, 0, 0, c.width, c.height);
    return RA.rotateCanvas(c, degrees || 0).toDataURL("image/jpeg", 0.78);
  };
})();

/*
 * ocr.js — reading text from images (Tesseract.js) and from PDFs (pdf.js).
 *
 * Both libraries are loaded from a CDN in index.html, so the first receipt
 * needs an internet connection (Tesseract downloads its Danish and English
 * language data, about 15 MB, once; the browser caches it after that).
 */
var RA = window.RA;

(function () {
  var workerPromise = null;
  var progressCallback = null;

  // Called when the language choice changes, so the next receipt starts a new OCR engine.
  RA.resetOcr = function () {
    var old = workerPromise;
    workerPromise = null;
    if (old) old.then(function (w) { w.terminate(); }).catch(function () {});
  };

  function getWorker() {
    if (!workerPromise) {
      var langs = (RA.settings && RA.settings.get("ocrLanguages", null)) || RA.OCR.languages;
      workerPromise = (async function () {
        var worker = await Tesseract.createWorker(langs, 1, {
          logger: function (m) { if (progressCallback && m.status) progressCallback(m.status, m.progress || 0); }
        });
        await worker.setParameters({
          tessedit_pageseg_mode: RA.OCR.pageSegMode,
          preserve_interword_spaces: "1"
        });
        return worker;
      })();
      workerPromise.catch(function () { workerPromise = null; });
    }
    return workerPromise;
  }

  // Tesseract nests words inside lines inside paragraphs inside blocks.
  function linesFromResult(data) {
    var out = [];
    if (data.blocks && data.blocks.length) {
      data.blocks.forEach(function (b) {
        (b.paragraphs || []).forEach(function (p) {
          (p.lines || []).forEach(function (l) {
            var t = (l.text || "").replace(/\s+$/, "");
            if (t.trim()) out.push({ text: t, confidence: Math.round(l.confidence) });
          });
        });
      });
    } else if (data.lines && data.lines.length) {
      data.lines.forEach(function (l) { if (l.text.trim()) out.push({ text: l.text.trim(), confidence: Math.round(l.confidence) }); });
    } else {
      (data.text || "").split("\n").forEach(function (t) {
        if (t.trim()) out.push({ text: t.trim(), confidence: Math.round(data.confidence || 0) });
      });
    }
    return out;
  }

  RA.ocrImage = async function (canvas, onProgress) {
    progressCallback = onProgress || null;
    var worker = await getWorker();
    var res = await worker.recognize(canvas, {}, { text: true, blocks: true });
    progressCallback = null;
    return {
      engine: "tesseract",
      text: res.data.text || "",
      confidence: typeof res.data.confidence === "number" ? Math.round(res.data.confidence) : null,
      lines: linesFromResult(res.data)
    };
  };

  /* ---------- PDF receipts ---------- */

  async function openPdf(file) {
    if (!window.pdfjsLib) throw new Error("The PDF reader didn't load. Check the internet connection and reload the page.");
    var buf = await file.arrayBuffer();
    return pdfjsLib.getDocument({ data: buf }).promise;
  }

  // Text layer of the PDF, grouped into lines by vertical position.
  async function pdfTextLines(pdf) {
    var lines = [];
    for (var p = 1; p <= Math.min(pdf.numPages, 3); p++) {
      var page = await pdf.getPage(p);
      var content = await page.getTextContent();
      var rows = [];
      content.items.forEach(function (it) {
        if (!it.str || !it.str.trim()) return;
        var y = it.transform[5], x = it.transform[4];
        var row = rows.find(function (r) { return Math.abs(r.y - y) < 3; });
        if (!row) { row = { y: y, parts: [] }; rows.push(row); }
        row.parts.push({ x: x, s: it.str });
      });
      rows.sort(function (a, b) { return b.y - a.y; });            // top of page first
      rows.forEach(function (r) {
        r.parts.sort(function (a, b) { return a.x - b.x; });
        lines.push({ text: r.parts.map(function (q) { return q.s; }).join("  ").replace(/\s{3,}/g, "  "), confidence: 99 });
      });
    }
    return lines;
  }

  async function renderPage(pdf, scale) {
    var page = await pdf.getPage(1);
    var vp = page.getViewport({ scale: scale });
    var c = document.createElement("canvas");
    c.width = vp.width; c.height = vp.height;
    var ctx = c.getContext("2d");
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height);
    await page.render({ canvasContext: ctx, viewport: vp }).promise;
    return c;
  }

  /*
   * Returns { ocr, image } — image is a canvas of page 1 used for the preview
   * (and for OCR when the PDF is a scan with no text layer).
   */
  RA.readPdf = async function (file, onProgress) {
    var pdf = await openPdf(file);
    var image = await renderPage(pdf, 2);
    var lines = await pdfTextLines(pdf);
    var chars = lines.map(function (l) { return l.text; }).join("").replace(/\s/g, "").length;
    if (chars >= 20) {
      return { image: image, ocr: { engine: "pdf-text", text: lines.map(function (l) { return l.text; }).join("\n"),
                                    confidence: 99, lines: lines } };
    }
    // Scanned PDF: no text layer, so read the rendered page with OCR.
    var q = RA.measureQuality(image, "pdf");
    return { image: image, ocr: await RA.ocrImage(RA.prepareForOcr(image, q), onProgress) };
  };
})();

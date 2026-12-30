/*
 * rules.js — the traffic light.
 *
 *   red     the image or the OCR result is too poor to use
 *   yellow  readable, but a person must check, complete or approve something
 *   green   all key fields found and every check passed
 *
 * Every reason is listed, so a reviewer can see why a receipt got its colour.
 */
var RA = (typeof globalThis !== "undefined" ? globalThis : window).RA;

(function () {
  function money(v) { return v === null || v === undefined || v === "" ? "–" : Number(v).toFixed(2).replace(".", ","); }

  function daysBetween(isoA, isoB) {
    return Math.round((Date.parse(isoB) - Date.parse(isoA)) / 86400000);
  }

  /*
   * fields:  extracted or reviewed values { merchant, date, total, vat, cvr, cvrValid, currency,
   *          category, categoryHow, merchantKnown, totalGuessed, flags, fieldConfidence, purpose }
   * ctx:     { quality, ocr, thresholds, today (YYYY-MM-DD), others (other receipts, for duplicates),
   *          reviewed (true = values typed/checked by a person, so skip OCR-confidence checks) }
   */
  RA.evaluate = function (fields, ctx) {
    var th = ctx.thresholds || RA.DEFAULT_THRESHOLDS;
    var red = [], yellow = [];
    var q = ctx.quality, ocr = ctx.ocr;

    // ----- red: can't be used at all -----
    if (!ctx.reviewed) {
      if (q && q.longSide < th.minLongSide) red.push("Image too small (" + q.longSide + " px)");
      if (q && q.source !== "pdf" && q.sharpness < th.minSharpness) red.push("Too blurry (sharpness " + Math.round(q.sharpness) + ", need " + th.minSharpness + ")");
      if (q && q.brightness < th.minBrightness) red.push("Too dark (brightness " + Math.round(q.brightness) + ")");
      if (ocr) {
        var chars = (ocr.text || "").replace(/\s/g, "").length;
        if (chars < th.minTextChars) red.push("Almost no readable text (" + chars + " characters)");
        else if (ocr.confidence !== null && ocr.confidence < th.minOcrConfidence) red.push("OCR confidence too low (" + Math.round(ocr.confidence) + "%)");
      }
      if (!fields.merchant && (fields.total === null || fields.total === undefined)) red.push("Neither store nor total could be found");
      if (red.length) return { light: "red", reasons: red };
    }

    // ----- yellow: a person must look -----
    var cat = RA.categoryById(fields.category) || RA.categoryById("uncategorised");

    if (!fields.merchant) yellow.push("Store name missing");
    else if (!fields.merchantKnown && !ctx.reviewed) yellow.push("Store not in the list: check name and category");

    if (!fields.date) yellow.push("Date missing");
    else if (ctx.today) {
      var age = daysBetween(fields.date, ctx.today);
      if (age < 0) yellow.push("Date is in the future (" + fields.date + ")");
      else if (age > th.maxAgeDays) yellow.push("Receipt older than " + th.maxAgeDays + " days");
    }

    if (fields.total === null || fields.total === undefined || fields.total === "") yellow.push("Total missing");
    else {
      if (fields.totalGuessed && !ctx.reviewed) yellow.push("Total guessed (no \"I alt\" / \"Total\" line found)");
      if (fields.total <= 0) yellow.push("Total is zero or negative");
      var dkk = RA.totalDkk ? RA.totalDkk(fields) : (fields.currency === th.currency ? fields.total : null);
      if (dkk !== null && dkk > th.approvalLimit) yellow.push("Over " + th.approvalLimit + " " + th.currency + ": needs manager approval");
    }

    // Foreign currency: converted at the ECB rate for the receipt date (see fx.js).
    if (fields.currency && fields.currency !== th.currency) {
      if (!fields.fx) yellow.push("No exchange rate found for " + fields.currency + (fields.date ? " on " + fields.date : "") + ": amount not converted");
      else if (th.foreignNeedsReview && !ctx.reviewed)
        yellow.push("Foreign currency: " + money(fields.total) + " " + fields.currency + " = " + money(fields.fx.totalDkk) +
                    " DKK at " + fields.fx.rate + " (" + fields.fx.rateDate + "). Check the currency");
    }

    // VAT: Danish VAT is 25% on top of the net price = 20% of the total.
    // A reviewer records which of three situations applies (vatStatus):
    //   "shown"   the receipt shows the VAT amount
    //   "none"    the receipt shows that no VAT was charged (0%, exempt, reverse charge, second-hand)
    //   "missing" VAT was probably charged but the receipt doesn't show it: the receipt can't be
    //             used to deduct VAT, so it stays yellow even after review
    var vatExpected = cat.vatExpected !== false;
    var hasVat = fields.vat !== null && fields.vat !== undefined && fields.vat !== "";
    if (fields.vatStatus === "none") {
      // nothing to check
    } else if (fields.vatStatus === "missing") {
      if (vatExpected && fields.currency === th.currency) yellow.push("VAT not shown on the receipt: no VAT can be deducted");
    } else if (vatExpected && fields.currency === th.currency) {
      if (!hasVat) yellow.push("VAT (moms) missing");
      else if (fields.total) {
        var expected = fields.total * RA.VAT_SHARE_OF_TOTAL;
        var diff = Math.abs(fields.vat - expected);
        if (diff > Math.max(0.05, expected * th.vatTolerance))
          yellow.push("VAT " + money(fields.vat) + " is not 20% of total (expected " + money(expected) + ")");
      }
    }

    if (fields.cvr && fields.cvrValid === false) yellow.push("CVR number " + fields.cvr + " fails the check digit");

    if (fields.category === "uncategorised") yellow.push("No category found");
    else if (fields.categoryHow === "mixed-guess" && !ctx.reviewed) yellow.push("Store sells several kinds of goods: confirm category");
    if (cat.purposeRequired && !fields.purpose) yellow.push("Business purpose needed (e.g. staff meal or client meeting)");

    (fields.flags || []).forEach(function (f) { yellow.push(f); });

    // OCR confidence on the words each key field was read from
    if (!ctx.reviewed && fields.fieldConfidence) {
      var low = [];
      ["merchant", "date", "total", "vat"].forEach(function (k) {
        var c = fields.fieldConfidence[k];
        if (c !== null && c !== undefined && c < th.minFieldConfidence) low.push(k);
      });
      if (low.length) yellow.push("Low OCR confidence on: " + low.join(", "));
    }

    // Possible duplicate: same store, date and total already submitted
    (ctx.others || []).forEach(function (o) {
      var v = o.final || o.extracted;
      if (v && v.merchant && v.merchant === fields.merchant && v.date === fields.date &&
          v.total !== null && Number(v.total) === Number(fields.total)) {
        yellow.push("Possible duplicate of " + (o.fileName || o.id));
      }
    });

    return yellow.length ? { light: "yellow", reasons: yellow } : { light: "green", reasons: ["All checks passed"] };
  };
})();

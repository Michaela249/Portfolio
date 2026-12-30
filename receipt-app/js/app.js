/*
 * app.js — the screens: Add receipts, Receipts, Review, Dashboard, Accuracy, Settings.
 */
(function () {
  var RA = window.RA;
  var view = document.getElementById("view");
  var noticeEl = document.getElementById("notice");

  /* ================= helpers ================= */

  function esc(s) {
    return String(s === null || s === undefined ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function money(v) {
    if (v === null || v === undefined || v === "" || isNaN(v)) return "–";
    return Number(v).toLocaleString("da-DK", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  function moneyShort(v) { return Number(v || 0).toLocaleString("da-DK", { maximumFractionDigits: 0 }); }
  function plural(n, word, many) { return n + " " + (n === 1 ? word : (many || word + "s")); }
  function pct(a, b) { return b ? Math.round(100 * a / b) : 0; }
  function pctClass(p) { return p >= 90 ? "pct-good" : p >= 70 ? "pct-mid" : "pct-bad"; }
  function todayIso() {
    var d = new Date();
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }
  function newId() { return "r" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function catLabel(id) { var c = RA.categoryById(id); return c ? c.label : (id || "–"); }
  function catGroup(id) { var c = RA.categoryById(id); return c ? c.group : "Needs review"; }
  function lightName(l) { return l === "green" ? "Green" : l === "yellow" ? "Yellow" : l === "red" ? "Red" : "–"; }
  function dot(l) { return '<span class="dot ' + esc(l) + '">' + lightName(l) + "</span>"; }
  function values(r) { return r.status === "approved" && r.final ? r.final : r.extracted; }
  function isOpen(r) { return r.status !== "approved" && r.status !== "rejected"; }
  var REJECT_REASONS = [["unreadable", "Unreadable, even for a person"], ["wrong", "Wrong file or not a receipt"],
                        ["duplicate", "Duplicate of another receipt"], ["private", "Not a business expense"], ["other", "Other reason"]];
  function rejectLabel(code) { var r = REJECT_REASONS.find(function (x) { return x[0] === code; }); return r ? r[1] : code; }
  function statusText(r) {
    return r.status === "approved" ? "Approved" : r.status === "rejected" ? '<span class="pct-bad">Rejected</span>' : '<span class="muted">Not reviewed</span>';
  }
  function sourceName(s) { return s === "photo" ? "Photo" : s === "screenshot" ? "Screenshot" : s === "pdf" ? "PDF" : s; }
  function splitName(s) { return s === "dev" ? "Development" : s === "test" ? "Test" : s === "classmate" ? "Classmate" : (s || "–"); }

  var noticeTimer = null;
  function notice(msg, isError) {
    noticeEl.textContent = msg;
    noticeEl.className = "notice" + (isError ? " error" : "");
    noticeEl.hidden = false;
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(function () { noticeEl.hidden = true; }, isError ? 10000 : 5000);
  }

  function download(name, content, type) {
    var blob = new Blob([content], { type: type });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
  }

  function employees() { return RA.settings.get("employees", []); }
  function customMerchants() { return RA.settings.get("customMerchants", []); }

  function categoryOptions(selected, allowEmpty) {
    var html = allowEmpty ? '<option value="">Choose a category…</option>' : "";
    RA.GROUPS.forEach(function (g) {
      html += '<optgroup label="' + esc(g) + '">';
      RA.CATEGORIES.filter(function (c) { return c.group === g; }).forEach(function (c) {
        html += '<option value="' + c.id + '"' + (c.id === selected ? " selected" : "") + ">" + esc(c.label) + "</option>";
      });
      html += "</optgroup>";
    });
    return html;
  }
  function options(list, selected) {
    return list.map(function (o) {
      var v = Array.isArray(o) ? o[0] : o, t = Array.isArray(o) ? o[1] : o;
      return '<option value="' + esc(v) + '"' + (v === selected ? " selected" : "") + ">" + esc(t) + "</option>";
    }).join("");
  }

  function evalContext(rec, others, reviewed) {
    return { thresholds: RA.thresholds(), today: todayIso(), quality: rec.quality, ocr: rec.ocr,
             reviewed: reviewed, others: others.filter(function (o) { return o.id !== rec.id && o.status !== "rejected"; }) };
  }

  async function updateBadge() {
    var all = await RA.store.all();
    var n = all.filter(isOpen).length;
    var b = document.getElementById("badge-review");
    b.hidden = !n; b.textContent = n; b.title = n + " receipts not reviewed yet";
  }

  /* ================= router ================= */

  async function route() {
    var hash = location.hash.replace(/^#/, "") || "receipts";
    var parts = hash.split("/");
    var tab = parts[0] === "review" ? "receipts" : parts[0];
    document.querySelectorAll(".tabs a").forEach(function (a) {
      if (a.dataset.tab === tab) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    });
    try {
      if (parts[0] === "add") renderAdd();
      else if (parts[0] === "review") await renderReview(parts[1]);
      else if (parts[0] === "dashboard") await renderDashboard();
      else if (parts[0] === "accuracy") await renderAccuracy();
      else if (parts[0] === "settings") await renderSettings();
      else await renderReceipts();
    } catch (e) {
      console.error(e);
      view.innerHTML = '<div class="panel"><h2>Something went wrong</h2><p>' + esc(e.message) + "</p></div>";
    }
    updateBadge();
  }
  window.addEventListener("hashchange", function () { route(); window.scrollTo(0, 0); });

  /* ================= Add receipts ================= */

  var queue = [];   // files being processed in this session

  function renderAdd() {
    var emps = employees();
    var lastEmp = RA.settings.get("lastEmployee", emps[0] || "");
    view.innerHTML =
      '<h1>Add receipts</h1>' +
      '<p class="lead">Photos, screenshots or PDF receipts. Each one is read, sorted into a category and given a traffic light.</p>' +
      '<div class="panel">' +
        '<div class="row">' +
          '<div class="field"><label for="emp">Employee</label>' +
            (emps.length
              ? '<select id="emp">' + options(emps, lastEmp) + "</select>"
              : '<input id="emp" type="text" placeholder="Name of the employee">') +
          "</div>" +
          '<div class="field"><label for="src">Image type</label>' +
            '<select id="src">' + options([["auto", "Detect (PNG = screenshot, JPG = photo)"], ["photo", "Photo of a paper receipt"], ["screenshot", "Screenshot"]], "auto") + "</select></div>" +
        "</div>" +
        (emps.length ? "" : '<p class="small muted">Tip: add all employees once in Settings to pick them from a list.</p>') +
        '<label class="drop" id="drop" tabindex="0">' +
          '<input type="file" id="files" accept="image/*,application/pdf" multiple hidden>' +
          "<strong>Choose receipts or drop them here</strong>" +
          '<span class="muted">JPG, PNG or PDF. Select as many as you like at once (Ctrl+click several files, or Ctrl+A for a whole folder); they are read one after another.</span>' +
        "</label>" +
        '<div id="batch" aria-live="polite"></div>' +
        '<ul class="queue" id="queue"></ul>' +
      "</div>";

    var drop = document.getElementById("drop"), input = document.getElementById("files");
    drop.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); input.click(); } });
    input.addEventListener("change", function () { addFiles(input.files); input.value = ""; });
    ["dragenter", "dragover"].forEach(function (t) { drop.addEventListener(t, function (e) { e.preventDefault(); drop.classList.add("over"); }); });
    ["dragleave", "drop"].forEach(function (t) { drop.addEventListener(t, function (e) { e.preventDefault(); drop.classList.remove("over"); }); });
    drop.addEventListener("drop", function (e) { addFiles(e.dataTransfer.files); });
    drawQueue();
  }

  function drawQueue() {
    var ul = document.getElementById("queue");
    if (!ul) return;
    drawBatchSummary();
    ul.innerHTML = queue.map(function (q) {
      var right = q.state === "done" ? '<a class="btn" href="#review/' + q.id + '">Review</a>'
                : q.state === "error" ? '<span class="dot red">Failed</span>' : "";
      return '<li data-q="' + q.key + '">' +
        "<span>" + (q.light ? dot(q.light) : '<span class="dot">Waiting</span>') + "</span>" +
        '<div><div class="file">' + esc(q.name) + '</div><div class="small muted" data-msg>' + esc(q.msg) + "</div>" +
        (q.state === "working" ? '<div class="bar"><i style="width:' + Math.round(q.progress * 100) + '%"></i></div>' : "") +
        "</div>" + right + "</li>";
    }).join("");
  }

  function drawBatchSummary() {
    var box = document.getElementById("batch");
    if (!box) return;
    if (!queue.length) { box.innerHTML = ""; return; }
    var done = queue.filter(function (q) { return q.state === "done" || q.state === "error"; }).length;
    var n = { green: 0, yellow: 0, red: 0 }, failed = 0;
    queue.forEach(function (q) { if (q.state === "done") n[q.light]++; if (q.state === "error") failed++; });
    var counts = n.green + " green, " + n.yellow + " yellow, " + n.red + " red" + (failed ? ", " + failed + " could not be opened" : "");
    if (done < queue.length) {
      box.innerHTML = '<p class="recheck"><strong>Reading ' + (done + 1) + " of " + queue.length + "</strong> · so far " + counts +
        '. You can switch to other tabs while this runs.</p>';
    } else {
      box.innerHTML = '<div class="recheck"><strong>' + plural(queue.length, "receipt") + " read:</strong> " + counts + "." +
        '<div class="actions"><button class="btn primary" type="button" id="go-review">Review receipts that need a person</button>' +
        '<button class="btn" type="button" id="clear-queue">Clear this list</button></div></div>';
      document.getElementById("go-review").onclick = function () { listFilter.status = "new"; listFilter.light = ""; location.hash = "receipts"; };
      document.getElementById("clear-queue").onclick = function () { queue = []; drawQueue(); };
    }
  }

  var processing = false;
  function addFiles(fileList) {
    var empEl = document.getElementById("emp");
    var employee = empEl.value.trim();
    if (!employee) { notice("Enter or choose the employee first.", true); empEl.focus(); return; }
    var split = "", src = document.getElementById("src").value;
    RA.settings.set("lastEmployee", employee);
    Array.from(fileList).forEach(function (f) {
      queue.push({ key: newId(), file: f, name: f.name, employee: employee, split: split, srcChoice: src,
                   state: "waiting", msg: "Waiting", progress: 0 });
    });
    drawQueue();
    if (!processing) runQueue();
  }

  var STATUS_TEXT = {
    "loading tesseract core": "Loading the OCR engine",
    "initializing tesseract": "Starting the OCR engine",
    "loading language traineddata": "Downloading Danish and English language data (first time only)",
    "initializing api": "Starting the OCR engine",
    "recognizing text": "Reading text"
  };

  async function runQueue() {
    processing = true;
    var q;
    while ((q = queue.find(function (x) { return x.state === "waiting"; }))) {
      q.state = "working"; q.msg = "Checking image quality"; drawQueue();
      try {
        var rec = await processFile(q, function (status, p) {
          if (/^Turning/.test(status)) q.turning = status;
          q.msg = (q.turning && status === "recognizing text" ? q.turning : STATUS_TEXT[status] || status); q.progress = p;
          var li = document.querySelector('[data-q="' + q.key + '"]');
          if (li) {
            li.querySelector("[data-msg]").textContent = q.msg;
            var bar = li.querySelector(".bar i"); if (bar) bar.style.width = Math.round(p * 100) + "%";
          }
        });
        q.state = "done"; q.id = rec.id; q.light = rec.light;
        q.msg = (rec.extracted.merchant || "Unknown store") + " · " + money(rec.extracted.total) + " " + rec.extracted.currency + " · " + rec.reasons[0];
      } catch (e) {
        console.error(e);
        q.state = "error"; q.msg = e.message || "Could not read this file";
      }
      drawQueue(); updateBadge();
    }
    processing = false;
  }

  // Readable characters weighted by OCR confidence: higher = better reading.
  function ocrScore(ocr) {
    var chars = (ocr.text || "").replace(/\s/g, "").length;
    return chars * (ocr.confidence || 0) / 100;
  }

  // How many of store, date, total and VAT a reading gives. A store only counts when it is in the
  // store list: otherwise a line of nonsense would count as a store name.
  function fieldsFound(ocr) {
    var e = RA.parseReceipt(ocr.lines, customMerchants());
    return (e.merchantKnown ? 1 : 0) + (e.date ? 1 : 0) + (e.total !== null ? 1 : 0) + (e.vat !== null ? 1 : 0);
  }

  async function processFile(q, onProgress) {
    var file = q.file;
    var isPdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name);
    var source = isPdf ? "pdf" : q.srcChoice !== "auto" ? q.srcChoice
               : (/png|webp|gif/i.test(file.type) || /\.(png|webp)$/i.test(file.name)) ? "screenshot" : "photo";
    var quality, ocr, preview;

    if (isPdf) {
      var res = await RA.readPdf(file, onProgress);
      quality = RA.measureQuality(res.image, "pdf");
      ocr = res.ocr;
      preview = RA.makePreview(res.image);
    } else {
      var photo = await RA.loadImage(file);
      quality = RA.measureQuality(photo, source);
      preview = RA.makePreview(photo);
      // A slightly tilted photo is straightened automatically before reading (the saved
      // picture stays as it was taken).
      var straight = RA.straighten(photo), img = straight ? straight.canvas : photo;
      if (straight) quality.tilt = straight.tilt;
      // OCR runs even on "red" images, so you can later check whether red was justified.
      ocr = await RA.ocrImage(RA.prepareForOcr(img, quality), onProgress);
      // Hardly anything readable? Try once more with the colours inverted (light text on dark
      // backgrounds that the quality check didn't recognise), and keep the better reading.
      if (ocrScore(ocr) < 30) {
        var flipped = Object.assign({}, quality, { darkMode: !quality.darkMode });
        var ocr2 = await RA.ocrImage(RA.prepareForOcr(img, flipped), onProgress);
        if (ocrScore(ocr2) > ocrScore(ocr)) {
          ocr = ocr2;
          quality.darkMode = flipped.darkMode;
          quality.brightness = 255 - quality.brightness;
          quality.invertedOnRetry = true;
        }
      }
      // Nothing found? The photo may be sideways or upside down: an upside-down receipt still
      // gives plenty of OCR text, just nonsense. So when store, date, total and VAT are all empty,
      // turn the picture 90° and read again, at most 3 times (90°, 180°, 270°). Stop as soon as a
      // reading finds something, and keep the reading that found the most.
      if (fieldsFound(ocr) === 0) {
        var prepared = RA.prepareForOcr(img, quality), bestTurn = 0, bestFound = 0;
        quality.turnsTried = [];
        for (var turn = 90; turn <= 270 && bestFound === 0; turn += 90) {
          onProgress("Turning the picture " + turn + "° and reading again", 0);
          var turned = await RA.ocrImage(RA.rotateCanvas(prepared, turn), onProgress);
          var found = fieldsFound(turned);
          quality.turnsTried.push(turn + "°: " + found + " of 4 found");
          if (found > bestFound) { ocr = turned; bestTurn = turn; bestFound = found; }
        }
        if (bestTurn) { quality.rotated = bestTurn; preview = RA.makePreview(photo, bestTurn); }
      }
    }

    var extracted = RA.parseReceipt(ocr.lines, customMerchants());
    await RA.attachFx(extracted);
    var others = await RA.store.all();
    var rec = { id: newId(), fileName: file.name, employee: q.employee, source: source, split: q.split,
                createdAt: new Date().toISOString(), quality: quality, ocr: ocr, extracted: extracted,
                final: null, status: "new" };
    var ev = RA.evaluate(extracted, evalContext(rec, others, false));
    rec.light = ev.light; rec.reasons = ev.reasons;
    await RA.store.putImage(rec.id, preview);
    await RA.store.put(rec);
    return rec;
  }

  /* ================= Receipts list ================= */

  var listFilter = { light: "", employee: "", status: "", split: "" };

  async function renderReceipts() {
    var all = await RA.store.all();
    if (!all.length) {
      view.innerHTML = '<div class="panel empty"><h1>No receipts yet</h1>' +
        "<p>Add photos, screenshots or PDF receipts. Each one is read, sorted into a category and given a traffic light.</p>" +
        '<div class="actions" style="justify-content:center"><a class="btn primary" href="#add">Add receipts</a></div></div>';
      return;
    }
    var emps = Array.from(new Set(all.map(function (r) { return r.employee; }))).sort();
    var rows = all.filter(function (r) {
      return (!listFilter.light || r.light === listFilter.light) &&
             (!listFilter.employee || r.employee === listFilter.employee) &&
             (!listFilter.split || r.split === listFilter.split) &&
             (!listFilter.status || (listFilter.status === "new" ? isOpen(r) : r.status === listFilter.status));
    });
    var toReview = all.filter(isOpen).length;

    view.innerHTML =
      '<h1>Receipts</h1>' +
      '<p class="lead">' + all.length + " receipts, " + toReview + " not reviewed yet. The light shows what the app decided when it read the receipt.</p>" +
      '<div class="filters">' +
        filterSelect("f-light", "Light", [["", "All"], ["green", "Green"], ["yellow", "Yellow"], ["red", "Red"]], listFilter.light) +
        filterSelect("f-status", "Review", [["", "All"], ["new", "Not reviewed"], ["approved", "Approved"], ["rejected", "Rejected"]], listFilter.status) +
        filterSelect("f-emp", "Employee", [["", "All"]].concat(emps.map(function (e) { return [e, e]; })), listFilter.employee) +
      "</div>" +
      '<div class="panel" style="padding:0"><div class="table-wrap"><table>' +
        "<thead><tr><th>Light</th><th>Store</th><th>Date</th><th class=num>Total</th><th>Category</th><th>Employee</th><th>Review</th><th>File</th></tr></thead><tbody>" +
        rows.map(function (r) {
          var v = values(r);
          return '<tr class="link" tabindex="0" data-id="' + r.id + '">' +
            "<td>" + dot(r.light) + "</td>" +
            "<td>" + esc(v.merchant || "–") + "</td>" +
            "<td>" + esc(v.date || "–") + "</td>" +
            '<td class="num">' + money(v.total) + (v.currency && v.currency !== "DKK" ? " " + esc(v.currency) +
              '<div class="small muted">' + (v.fx ? money(v.fx.totalDkk) + " DKK" : "not converted") + "</div>" : "") + "</td>" +
            "<td>" + esc(catLabel(v.category)) + "</td>" +
            "<td>" + esc(r.employee) + "</td>" +
            "<td>" + statusText(r) + "</td>" +
            '<td class="small muted">' + esc(r.fileName) + "</td></tr>";
        }).join("") +
        (rows.length ? "" : '<tr><td colspan="8" class="muted">No receipts match these filters.</td></tr>') +
      "</tbody></table></div></div>";

    [["f-light", "light"], ["f-status", "status"], ["f-emp", "employee"]].forEach(function (p) {
      document.getElementById(p[0]).onchange = function (e) { listFilter[p[1]] = e.target.value; renderReceipts(); };
    });
    view.querySelectorAll("tr.link").forEach(function (tr) {
      var go = function () { location.hash = "review/" + tr.dataset.id; };
      tr.onclick = go;
      tr.onkeydown = function (e) { if (e.key === "Enter") go(); };
    });
  }

  function filterSelect(id, label, opts, val) {
    return '<div class="field"><label for="' + id + '">' + label + '</label><select id="' + id + '">' + options(opts, val) + "</select></div>";
  }

  /* ================= Review ================= */

  async function renderReview(id) {
    var rec = await RA.store.get(id);
    if (!rec) { view.innerHTML = '<div class="panel"><h2>Receipt not found</h2><p><a href="#receipts">Back to receipts</a></p></div>'; return; }
    var all = await RA.store.all();
    var image = await RA.store.getImage(id);
    var blind = RA.settings.get("blindMode", false) && isOpen(rec);
    var ex = rec.extracted;
    var start = blind ? { merchant: "", date: "", total: null, vat: null, cvr: "", currency: "DKK", category: "", purpose: "", note: "" }
                      : Object.assign({ purpose: "", note: "" }, rec.final || ex);

    var pending = all.filter(function (r) { return isOpen(r) && r.id !== id; });
    var next = pending.length ? pending[pending.length - 1] : null;   // oldest first
    var emps = Array.from(new Set(employees().concat(all.map(function (r) { return r.employee; })))).sort();
    var th = RA.thresholds();
    var rejected = rec.status === "rejected";
    var VAT_STATUS = [["shown", "Shown on the receipt"], ["none", "No VAT charged (0)"], ["missing", "Not shown on the receipt"]];
    var startVatStatus = start.vatStatus || (blind ? "shown"
      : (start.vat === null || start.vat === undefined || start.vat === "") ? "missing" : Number(start.vat) === 0 ? "none" : "shown");
    // Always in the same place, under the traffic light. Opened straight away for red receipts.
    var openReject = rec.light === "red";
    var rejectPanel = rejected ? "" :
      '<div class="panel reject-box">' +
        '<div class="reject-head"><span>' + (openReject ? "Can't be read? Reject it." : "Can't use this receipt?") + "</span>" +
          '<button class="btn danger" type="button" id="rej-open" aria-expanded="' + openReject + '"' + (openReject ? " hidden" : "") + ">Reject receipt</button></div>" +
        '<div id="rej-form"' + (openReject ? "" : " hidden") + ">" +
          '<p class="small muted">The receipt stays on record with the reason, but is left out of all spending figures. The employee can submit a better one.</p>' +
          '<div class="row"><div class="field"><label for="rej-reason">Reason</label><select id="rej-reason">' +
            options(REJECT_REASONS, openReject ? "unreadable" : "wrong") + "</select></div>" +
            '<div class="field"><label for="rej-note">Note <span class="hint">(needed for "Other reason")</span></label><input id="rej-note" type="text" placeholder="e.g. Asked Jonas to upload it again"></div></div>' +
          '<div class="actions"><button class="btn danger" type="button" id="rej-btn">Confirm rejection</button>' +
            (openReject ? "" : '<button class="btn" type="button" id="rej-cancel">Cancel</button>') + "</div>" +
        "</div></div>";
    var rejectedPanel = !rejected ? "" :
      '<div class="panel" style="border-color:var(--red)"><h2>Rejected</h2><p><strong>' + esc(rejectLabel(rec.rejection.reason)) + "</strong>" +
        (rec.rejection.note ? ": " + esc(rec.rejection.note) : "") + "</p>" +
        '<p class="small muted">Rejected on ' + esc((rec.rejection.at || "").slice(0, 10)) + ". Not included in spending figures.</p>" +
        '<div class="actions"><button class="btn" type="button" id="unreject">Undo rejection</button>' +
        '<button class="btn danger" type="button" id="del">Delete permanently</button></div>' +
        '<p class="small muted">Delete permanently only for files that should not be kept at all, such as a private photo uploaded by mistake.</p></div>';

    view.innerHTML =
      '<div class="nav-review"><a href="#receipts">Back to receipts</a>' +
        (next ? '<a href="#review/' + next.id + '">Next receipt to review</a>' : "") + "</div>" +
      '<div class="review">' +
        '<div class="receipt-image" id="imgbox">' +
          (image ? '<img src="' + image + '" alt="Receipt ' + esc(rec.fileName) + '" id="rimg">' : '<p class="muted">No image saved for this receipt.</p>') +
        "</div>" +
        "<div>" +
          (blind
            ? '<div class="panel"><h2>Answer-key mode</h2><p>Type what the receipt actually says. What the app read, and its traffic light, are shown after you save, so they can\'t influence your answer.</p></div>'
            : '<div class="panel">' + signalHtml(rec.light, rec.reasons, "What the app decided when reading") + "</div>") +
          rejectedPanel +
          rejectPanel +
          (rejected ? "" : '<form class="panel" id="form" novalidate>' +
            "<h2>" + (blind ? "Your answer" : rec.status === "approved" ? "Approved values" : "Check and correct") + "</h2>" +
            '<div class="row">' +
              fieldHtml("merchant", "Store", "text", start.merchant, ex.merchant, !blind) +
              fieldHtml("date", "Date", "date", start.date, ex.date, !blind) +
            "</div>" +
            '<div class="row">' +
              fieldHtml("total", "Total", "number", start.total, ex.total, !blind) +
              fieldHtml("vat", "VAT (moms)", "number", start.vat, ex.vat, !blind) +
              '<div class="field" style="flex:0 1 110px"><label for="currency">Currency</label><select id="currency">' +
                options(["DKK", "EUR", "SEK", "NOK", "GBP", "USD"], start.currency || "DKK") + "</select></div>" +
            "</div>" +
            '<div class="field"><label for="vatstatus">VAT on the receipt</label><select id="vatstatus">' +
              options(VAT_STATUS, startVatStatus) + "</select>" +
              '<div class="was">Use "No VAT charged" only when the receipt itself shows 0 % or no VAT (exempt, reverse charge, second-hand). ' +
              'If VAT was probably charged but isn\'t printed, choose "Not shown": the VAT can\'t be deducted.</div></div>' +
            '<p class="small muted" id="fxline" aria-live="polite"></p>' +
            '<div class="row">' +
              fieldHtml("cvr", "CVR number", "text", start.cvr, ex.cvr, !blind) +
              '<div class="field"><label for="category">Category</label><select id="category">' + categoryOptions(start.category, blind || !start.category) + "</select>" +
                (blind ? "" : '<div class="was" data-was="category" hidden>Read as: ' + esc(catLabel(ex.category)) + "</div>") + "</div>" +
            "</div>" +
            '<div class="field"><label for="purpose">Business purpose <span class="hint">(needed for meals and gifts)</span></label>' +
              '<input id="purpose" type="text" value="' + esc(start.purpose) + '" placeholder="e.g. Client meeting with Fyn Tools, 3 people"></div>' +
            '<div class="row">' +
              '<div class="field"><label for="employee">Employee</label><select id="employee">' + options(emps, rec.employee) + "</select></div>" +
              '<div class="field"><label for="source">Image type</label><select id="source">' + options([["photo", "Photo"], ["screenshot", "Screenshot"], ["pdf", "PDF"]], rec.source) + "</select></div>" +
            "</div>" +
            '<div class="field"><label for="note">Note</label><textarea id="note">' + esc(start.note) + "</textarea></div>" +
            '<label class="check" id="learn-wrap" hidden><input type="checkbox" id="learn" checked> <span id="learn-text"></span></label>' +
            '<div class="recheck" id="recheck" aria-live="polite"></div>' +
            '<div class="actions">' +
              '<button class="btn primary" type="submit">' + (blind ? "Save answer" : rec.status === "approved" ? "Save changes" : "Approve") + "</button>" +
            "</div>" +
          "</form>") +
          (blind ? "" : ocrDetailsHtml(rec, th)) +
        "</div>" +
      "</div>";

    var imgbox = document.getElementById("imgbox"), rimg = document.getElementById("rimg");
    if (rimg) rimg.onclick = function () { imgbox.classList.toggle("zoom"); };

    if (document.getElementById("del")) document.getElementById("del").onclick = async function () {
      if (!confirm("Delete this receipt and its image permanently? This leaves no record and can't be undone.")) return;
      await RA.store.remove(rec.id);
      notice("Receipt deleted.");
      location.hash = next ? "review/" + next.id : "receipts";
    };

    if (rejected) {
      document.getElementById("unreject").onclick = async function () {
        rec.status = rec.final ? "approved" : "new";
        delete rec.rejection;
        await RA.store.put(rec);
        notice("Rejection undone.");
        renderReview(rec.id); updateBadge();
      };
      return;
    }

    var rejOpen = document.getElementById("rej-open"), rejForm = document.getElementById("rej-form");
    rejOpen.onclick = function () { rejForm.hidden = false; rejOpen.hidden = true; rejOpen.setAttribute("aria-expanded", "true"); document.getElementById("rej-reason").focus(); };
    if (document.getElementById("rej-cancel")) document.getElementById("rej-cancel").onclick = function () { rejForm.hidden = true; rejOpen.hidden = false; rejOpen.setAttribute("aria-expanded", "false"); };
    document.getElementById("rej-btn").onclick = async function () {
      var reason = document.getElementById("rej-reason").value;
      var note = document.getElementById("rej-note").value.trim();
      if (reason === "other" && !note) { notice("Write a short note explaining the reason.", true); document.getElementById("rej-note").focus(); return; }
      rec.status = "rejected";
      rec.rejection = { reason: reason, note: note, at: new Date().toISOString() };
      await RA.store.put(rec);
      notice("Receipt rejected: " + rejectLabel(reason).toLowerCase() + ".");
      location.hash = next ? "review/" + next.id : "receipts";
    };

    function readForm() {
      var num = function (id) { var v = document.getElementById(id).value; return v === "" ? null : Math.round(parseFloat(v) * 100) / 100; };
      var cvr = document.getElementById("cvr").value.replace(/\D/g, "");
      return {
        merchant: document.getElementById("merchant").value.trim(),
        date: document.getElementById("date").value,
        total: num("total"),
        vatStatus: document.getElementById("vatstatus").value,
        vat: { none: 0, missing: null }.hasOwnProperty(document.getElementById("vatstatus").value)
               ? { none: 0, missing: null }[document.getElementById("vatstatus").value] : num("vat"),
        cvr: cvr, cvrValid: cvr ? RA.parse.validCvr(cvr) : null,
        currency: document.getElementById("currency").value,
        category: document.getElementById("category").value || "uncategorised",
        purpose: document.getElementById("purpose").value.trim(),
        note: document.getElementById("note").value.trim(),
        merchantKnown: true, categoryHow: "person", flags: ex.flags || []
      };
    }

    // Learn when the store was unknown to the list, or its name was corrected:
    // what the OCR read becomes another name for the store the person typed.
    function learnable(f) {
      if (!f.merchant || f.category === "uncategorised") return null;
      var sq = RA.parse.squash;
      var renamed = ex.merchant && sq(ex.merchant) !== sq(f.merchant);
      if (ex.merchantKnown && !renamed) return null;
      var aliases = [f.merchant];
      // Don't learn generic header lines ("Kvittering", "Velkommen"…): they appear on many receipts.
      var generic = /kvittering|receipt|kassebon|quittung|kvitto|faktura|invoice|velkommen|welcome|willkommen|tak for|thank you|danke|bon\b|copy|kopi/i;
      if (!ex.merchantKnown && renamed && sq(ex.merchant).length >= 4 && !generic.test(ex.merchant)) aliases.push(ex.merchant);
      return { name: f.merchant, aliases: aliases, category: f.category,
               text: "Learn from this correction: next time" + (aliases.length > 1 ? ' "' + ex.merchant + '" is read' : ' "' + f.merchant + '" appears') +
                     ", use store \"" + f.merchant + "\" and category \"" + catLabel(f.category) + "\"" };
    }

    // The VAT amount field follows the choice: 0 for "No VAT charged", empty for "Not shown".
    var vatInput = document.getElementById("vat"), vatSel = document.getElementById("vatstatus"), typedVat = vatInput.value;
    function syncVat() {
      var st = vatSel.value;
      if (st === "shown") { vatInput.disabled = false; if (vatInput.value === "" || vatInput.dataset.auto) vatInput.value = typedVat; delete vatInput.dataset.auto; }
      else { if (!vatInput.dataset.auto) typedVat = vatInput.value; vatInput.value = st === "none" ? "0" : ""; vatInput.disabled = true; vatInput.dataset.auto = "1"; }
    }
    vatSel.addEventListener("change", syncVat);
    syncVat();

    var refreshNo = 0;
    async function refresh() {
      var my = ++refreshNo;
      var f = readForm();
      var fxline = document.getElementById("fxline");
      if (f.currency !== "DKK") {
        fxline.textContent = "Looking up the exchange rate…";
        await RA.attachFx(f);
        if (my !== refreshNo) return;           // a newer edit has started its own lookup
        fxline.textContent = f.fx
          ? money(f.total) + " " + f.currency + " = " + money(f.fx.totalDkk) + " DKK at " + f.fx.rate + " (" + f.fx.source + ", " + f.fx.rateDate + ")"
          : "No exchange rate found for " + f.currency + ". Check the currency and the internet connection.";
      } else fxline.textContent = "";
      if (!blind) {
        // Mark fields that differ from what the app read
        [["merchant", ex.merchant, f.merchant], ["date", ex.date, f.date], ["total", ex.total, f.total],
         ["vat", ex.vat, f.vat], ["cvr", ex.cvr, f.cvr], ["category", ex.category, f.category]].forEach(function (p) {
          var changed = String(p[1] === null || p[1] === undefined ? "" : p[1]) !== String(p[2] === null ? "" : p[2]);
          document.getElementById(p[0]).classList.toggle("changed", changed);
          var was = view.querySelector('[data-was="' + p[0] + '"]'); if (was) was.hidden = !changed;
        });
      }
      var lr = learnable(f);
      document.getElementById("learn-wrap").hidden = !lr || blind;   // in answer-key mode the app's reading stays hidden
      if (lr) document.getElementById("learn-text").textContent = lr.text;
      var ev = RA.evaluate(f, evalContext(rec, all, true));
      document.getElementById("recheck").innerHTML = "<strong>With these values:</strong> " + dot(ev.light) +
        (ev.light === "green" ? "" : '<ul class="reasons small">' + ev.reasons.map(function (r) { return "<li>" + esc(r) + "</li>"; }).join("") + "</ul>");
    }
    view.querySelectorAll("#form input, #form select, #form textarea").forEach(function (el) {
      el.addEventListener("input", refresh); el.addEventListener("change", refresh);
    });
    refresh();

    document.getElementById("form").onsubmit = async function (e) {
      e.preventDefault();
      var f = readForm();
      await RA.attachFx(f);
      if (!f.merchant || f.total === null || !f.date) {
        if (!confirm("Store, date or total is empty. Save anyway?")) return;
      }
      rec.final = f;
      rec.status = "approved";
      rec.reviewedAt = new Date().toISOString();
      rec.employee = document.getElementById("employee").value;
      rec.source = document.getElementById("source").value;
      var lr = learnable(f), learnEl = document.getElementById("learn"), updated = 0;
      await RA.store.put(rec);
      if (lr && learnEl && learnEl.checked) updated = await learnStore(lr);
      if (blind) { notice("Answer saved. Showing what the app read, for comparison."); RA.settings.set("blindMode", true); }
      else notice(lr && learnEl && learnEl.checked
        ? "Saved. Learned " + lr.name + (updated ? "; " + plural(updated, "receipt") + " waiting for review " + (updated === 1 ? "was" : "were") + " updated." : ".")
        : "Saved.");
      if (blind) { await renderReviewCompare(rec); return; }
      location.hash = next ? "review/" + next.id : "receipts";
    };

  }

  // Saves a learned store (merging names with an earlier one) and re-checks receipts
  // still waiting for review, so they benefit straight away. Returns how many changed.
  async function learnStore(lr) {
    var cm = customMerchants();
    var old = cm.find(function (m) { return m.name.toLowerCase() === lr.name.toLowerCase(); });
    if (old) {
      lr.aliases.forEach(function (a) { if (old.aliases.indexOf(a) < 0) old.aliases.push(a); });
      old.category = lr.category;
    } else cm.push({ name: lr.name, aliases: lr.aliases, category: lr.category, learnedAt: todayIso() });
    RA.settings.set("customMerchants", cm);

    var all = await RA.store.all(), changed = 0;
    for (var i = 0; i < all.length; i++) {
      var r = all[i];
      if (!isOpen(r)) continue;
      var before = r.extracted.merchant + "|" + r.extracted.category;
      r.extracted = RA.parseReceipt(r.ocr.lines, cm);
      await RA.attachFx(r.extracted);
      if (r.extracted.merchant + "|" + r.extracted.category === before) continue;
      var ev = RA.evaluate(r.extracted, evalContext(r, all, false));
      r.light = ev.light; r.reasons = ev.reasons;
      await RA.store.put(r);
      changed++;
    }
    return changed;
  }

  // After an answer-key entry: show the app's reading next to the typed answer.
  async function renderReviewCompare(rec) {
    var rows = compareFields(rec);
    updateBadge();
    var all = await RA.store.all();
    var next = all.filter(isOpen).pop();
    view.innerHTML =
      '<div class="nav-review"><a href="#receipts">Back to receipts</a>' + (next ? '<a href="#review/' + next.id + '">Next receipt to review</a>' : "") + "</div>" +
      '<div class="grid-2"><div class="panel">' + signalHtml(rec.light, rec.reasons, "The app's traffic light") + "</div>" +
      '<div class="panel"><h2>Your answer vs. what the app read</h2><table><thead><tr><th>Field</th><th>Your answer</th><th>App read</th><th></th></tr></thead><tbody>' +
      rows.map(function (r) {
        return "<tr><td>" + r.label + "</td><td>" + esc(r.show(r.truth)) + "</td><td>" + esc(r.show(r.read)) + "</td><td>" + (r.ok ? '<span class="pct-good">Correct</span>' : '<span class="pct-bad">Wrong</span>') + "</td></tr>";
      }).join("") + "</tbody></table>" +
      '<div class="actions"><a class="btn" href="#review/' + rec.id + '">Edit answer</a>' + (next ? '<a class="btn primary" href="#review/' + next.id + '">Next receipt</a>' : "") + "</div></div></div>";
  }

  function fieldHtml(id, label, type, value, readAs, showWas) {
    var v = value === null || value === undefined ? "" : value;
    var extra = type === "number" ? ' step="0.01" inputmode="decimal"' : "";
    var empty = readAs === null || readAs === undefined || readAs === "";
    var shown = empty ? "nothing" : type === "number" ? money(readAs) : readAs;
    return '<div class="field"><label for="' + id + '">' + label + "</label>" +
      '<input id="' + id + '" type="' + type + '" value="' + esc(v) + '"' + extra + ">" +
      (showWas ? '<div class="was" data-was="' + id + '" hidden>Read as: ' + esc(shown) + "</div>" : "") +
      "</div>";
  }

  function signalHtml(light, reasons, title) {
    return '<div class="signal"><div class="housing ' + esc(light) + '" role="img" aria-label="Traffic light: ' + lightName(light) + '">' +
      '<span class="lamp r"></span><span class="lamp y"></span><span class="lamp g"></span></div>' +
      '<div class="signal-text"><p class="small muted" style="margin:0">' + esc(title) + "</p><h2>" + lightName(light) +
      (light === "red" ? ": can't be used" : light === "yellow" ? ": needs a person" : ": ready") + "</h2>" +
      '<ul class="reasons">' + (reasons || []).map(function (r) { return "<li>" + esc(r) + "</li>"; }).join("") + "</ul></div></div>";
  }

  function ocrDetailsHtml(rec, th) {
    var q = rec.quality || {};
    return '<div class="panel"><details><summary>What the OCR read (' + plural((rec.ocr.lines || []).length, "line") + ", " +
      (rec.ocr.engine === "pdf-text" ? "PDF text layer" : "confidence " + (rec.ocr.confidence === null ? "–" : rec.ocr.confidence + "%")) + ")</summary>" +
      '<p class="small muted">Image: ' + sourceName(rec.source) + ", sharpness " + (q.sharpness === undefined ? "–" : q.sharpness) +
      " (red below " + th.minSharpness + "), brightness " + (q.brightness === undefined ? "–" : q.brightness) +
      ", longest side " + (q.longSide || "–") + " px" + (q.darkMode ? ", dark mode inverted" : "") + (q.tilt ? ", straightened by " + Math.abs(q.tilt) + "° before reading" : "") + (q.rotated ? ", turned " + q.rotated + "° to read it" : "") +
      (q.turnsTried ? ". Nothing found the right way up, so the picture was turned and read again (" + q.turnsTried.join(", ") + ")" +
        (q.rotated ? "" : ": no angle worked") : "") + ". Highlighted lines were read with under " + th.minFieldConfidence + "% confidence.</p>" +
      '<ul class="ocr-lines">' + (rec.ocr.lines || []).map(function (l) {
        return '<li class="' + (l.confidence < th.minFieldConfidence ? "low" : "") + '"><span>' + esc(l.text) + '</span><span class="c">' + l.confidence + "%</span></li>";
      }).join("") + "</ul></details></div>";
  }

  /* ================= comparing app vs. person ================= */

  function sameNum(a, b) {
    var na = a === null || a === undefined || a === "", nb = b === null || b === undefined || b === "";
    if (na || nb) return na && nb;
    return Math.abs(Number(a) - Number(b)) < 0.011;
  }
  var FIELDS = [
    { key: "merchant", label: "Store", eq: function (a, b) { return RA.parse.squash(a || "") === RA.parse.squash(b || ""); } },
    { key: "date", label: "Date", eq: function (a, b) { return (a || "") === (b || ""); } },
    { key: "total", label: "Total", eq: sameNum, money: true },
    { key: "vat", label: "VAT", eq: sameNum, money: true },
    { key: "cvr", label: "CVR", eq: function (a, b) { return String(a || "").replace(/\D/g, "") === String(b || "").replace(/\D/g, ""); } },
    { key: "category", label: "Category", eq: function (a, b) { return (a || "uncategorised") === (b || "uncategorised"); }, cat: true }
  ];
  function compareFields(rec) {
    return FIELDS.map(function (f) {
      var read = rec.extracted[f.key], truth = rec.final[f.key];
      return { key: f.key, label: f.label, read: read, truth: truth, ok: f.eq(read, truth),
               show: function (v) { return f.money ? money(v) : f.cat ? catLabel(v) : (v || "–"); } };
    });
  }

  /* ================= Dashboard ================= */

  var dashMode = "all";

  async function renderDashboard() {
    var all = await RA.store.all();
    if (!all.length) { view.innerHTML = '<div class="panel empty"><h1>Dashboard</h1><p>Add receipts first; spending appears here.</p><a class="btn primary" href="#add">Add receipts</a></div>'; return; }

    // Which receipts count: approved ones always; unreviewed ones too unless red (their numbers are unreliable).
    var used = all.filter(function (r) {
      if (r.status === "rejected") return false;
      if (dashMode === "approved") return r.status === "approved";
      return r.status === "approved" || r.light !== "red";
    });
    var foreign = used.filter(function (r) { return values(r).currency && values(r).currency !== "DKK"; });
    var noRate = used.filter(function (r) { var v = values(r); return v.total && RA.totalDkk(v) === null; });
    var dkk = used.filter(function (r) { return RA.totalDkk(values(r)) !== null; });

    var total = 0, byGroup = {}, byCat = {}, byEmp = {}, byMonth = {};
    dkk.forEach(function (r) {
      var v = values(r), t = Number(RA.totalDkk(v)), g = catGroup(v.category), m = v.date ? v.date.slice(0, 7) : "No date";
      total += t;
      byGroup[g] = (byGroup[g] || 0) + t;
      byCat[v.category] = (byCat[v.category] || 0) + t;
      byMonth[m] = (byMonth[m] || 0) + t;
      if (!byEmp[r.employee]) byEmp[r.employee] = { total: 0, n: 0, groups: {}, cats: {} };
      var e = byEmp[r.employee];
      e.total += t; e.n++; e.groups[g] = (e.groups[g] || 0) + t; e.cats[v.category] = (e.cats[v.category] || 0) + t;
    });

    var lights = { green: 0, yellow: 0, red: 0 };
    all.forEach(function (r) { lights[r.light] = (lights[r.light] || 0) + 1; });
    var approved = all.filter(function (r) { return !isOpen(r); }).length;
    var rejectedN = all.filter(function (r) { return r.status === "rejected"; }).length;

    var empRows = Object.keys(byEmp).map(function (k) { return [k, byEmp[k]]; }).sort(function (a, b) { return b[1].total - a[1].total; });
    var groupsUsed = RA.GROUPS.filter(function (g) { return byGroup[g]; });

    view.innerHTML =
      '<h1>Dashboard</h1>' +
      '<div class="filters"><div class="field"><label for="dmode">Receipts included</label><select id="dmode">' +
        options([["all", "Approved, plus unreviewed green and yellow"], ["approved", "Approved only"]], dashMode) + "</select></div></div>" +
      '<div class="figures">' +
        figure(moneyShort(total) + " kr", "Spent, in DKK") +
        figure(dkk.length, "Receipts counted") +
        figure(Object.keys(byEmp).length, "Employees") +
        figure(approved + " of " + all.length, "Reviewed") +
      "</div>" +
      (foreign.length ? '<p class="small muted">All amounts in DKK. ' + plural(foreign.length, "receipt") + " in other currencies " + (foreign.length === 1 ? "is" : "are") +
        " converted at the ECB reference rate for the receipt date." + (noRate.length ? " " + plural(noRate.length, "receipt") + " without an exchange rate " + (noRate.length === 1 ? "is" : "are") + " left out." : "") + "</p>" : "") +
      '<div class="grid-2">' +
        '<div class="panel"><h2>Spending by area</h2>' + bars(RA.GROUPS.map(function (g) { return [g, byGroup[g] || 0]; }).filter(function (x) { return x[1]; })) + "</div>" +
        '<div class="panel"><h2>Traffic lights</h2>' +
          '<div class="split-bar" role="img" aria-label="' + lights.green + " green, " + lights.yellow + " yellow, " + lights.red + ' red">' +
            ["green", "yellow", "red"].map(function (l) { return '<i class="' + l + '" style="width:' + pct(lights[l], all.length) + '%"></i>'; }).join("") + "</div>" +
          bars([["Green: ready", lights.green, "green"], ["Yellow: needs a person", lights.yellow, "yellow"], ["Red: can't be used", lights.red, "red"]], true) +
          '<p class="small muted">' + pct(lights.green, all.length) + "% of receipts could go through without a person checking them." +
            (rejectedN ? " " + plural(rejectedN, "receipt was", "receipts were") + " rejected and " + (rejectedN === 1 ? "is" : "are") + " not counted in spending." : "") + "</p></div>" +
      "</div>" +
      '<div class="panel"><h2>Employees</h2><p class="small muted">Sorted by total spending.</p><div class="table-wrap"><table><thead><tr><th>Employee</th>' +
        groupsUsed.map(function (g) { return '<th class="num">' + esc(g) + "</th>"; }).join("") +
        '<th class="num">Total</th><th class="num">Receipts</th><th>Largest category</th></tr></thead><tbody>' +
        empRows.map(function (er) {
          var e = er[1], topCat = Object.keys(e.cats).sort(function (a, b) { return e.cats[b] - e.cats[a]; })[0];
          return "<tr><td>" + esc(er[0]) + "</td>" + groupsUsed.map(function (g) { return '<td class="num">' + (e.groups[g] ? money(e.groups[g]) : "–") + "</td>"; }).join("") +
            '<td class="num"><strong>' + money(e.total) + '</strong></td><td class="num">' + e.n + "</td><td>" + esc(catLabel(topCat)) + "</td></tr>";
        }).join("") +
        "</tbody><tfoot><tr><td>All</td>" + groupsUsed.map(function (g) { return '<td class="num">' + money(byGroup[g]) + "</td>"; }).join("") +
        '<td class="num">' + money(total) + '</td><td class="num">' + dkk.length + "</td><td></td></tr></tfoot></table></div></div>" +
      '<div class="grid-2">' +
        '<div class="panel"><h2>By category</h2>' + bars(Object.keys(byCat).map(function (c) { return [catLabel(c), byCat[c]]; }).sort(function (a, b) { return b[1] - a[1]; })) + "</div>" +
        '<div class="panel"><h2>By month</h2>' + bars(Object.keys(byMonth).sort().map(function (m) { return [m, byMonth[m]]; })) + "</div>" +
      "</div>";
    document.getElementById("dmode").onchange = function (e) { dashMode = e.target.value; renderDashboard(); };
  }

  function figure(value, label) { return '<div class="figure"><div class="value">' + value + '</div><div class="label">' + label + "</div></div>"; }

  function bars(items, counts) {
    if (!items.length) return '<p class="muted">Nothing to show yet.</p>';
    var max = Math.max.apply(null, items.map(function (i) { return i[1]; })) || 1;
    return '<ul class="bars">' + items.map(function (i) {
      return '<li><span class="name" title="' + esc(i[0]) + '">' + esc(i[0]) + '</span><span class="track"><span class="fill ' + (i[2] || "") +
        '" style="display:block;width:' + Math.max(1, Math.round(100 * i[1] / max)) + '%"></span></span><span class="num">' + (counts ? i[1] : money(i[1])) + "</span></li>";
    }).join("") + "</ul>";
  }

  /* ================= Accuracy ================= */

  var accSplit = "";

  async function renderAccuracy() {
    var all = await RA.store.all();
    var reviewed = all.filter(function (r) { return r.status === "approved" && r.final && (!accSplit || r.split === accSplit); });

    var head = '<h1>Accuracy</h1><p class="lead">Compares what the app read with the values a person approved. Only approved receipts count; rejected ones appear only in the traffic-light check.</p>';

    if (!reviewed.length) {
      view.innerHTML = head + '<div class="panel empty"><p>No reviewed receipts yet. Open a receipt, check its values and approve it.</p></div>';
      return;
    }

    var results = reviewed.map(function (r) { var c = compareFields(r); return { r: r, c: c, errors: c.filter(function (x) { return !x.ok; }) }; });

    var fieldRows = FIELDS.map(function (f, i) {
      var ok = results.filter(function (x) { return x.c[i].ok; }).length;
      return [f.label, ok, results.length];
    });

    function byKey(keyFn, order) {
      var m = {};
      results.forEach(function (x) {
        var k = keyFn(x.r); if (!m[k]) m[k] = { n: 0, clean: 0 };
        m[k].n++; if (!x.errors.length) m[k].clean++;
      });
      return (order || Object.keys(m)).filter(function (k) { return m[k]; }).map(function (k) { return [k, m[k]]; });
    }
    var byLight = byKey(function (r) { return r.light; }, ["green", "yellow", "red"]);
    var bySource = byKey(function (r) { return r.source; }, ["photo", "screenshot", "pdf"]);

    var greenWrong = results.filter(function (x) { return x.r.light === "green" && x.errors.length; });
    var yellowClean = results.filter(function (x) { return x.r.light === "yellow" && !x.errors.length; });
    var redClean = results.filter(function (x) { return x.r.light === "red" && !x.errors.length; });
    var rejectedAll = all.filter(function (r) { return r.status === "rejected"; });
    var redRejectedUnreadable = rejectedAll.filter(function (r) { return r.light === "red" && r.rejection && r.rejection.reason === "unreadable"; });
    var nonRedUnreadable = rejectedAll.filter(function (r) { return r.light !== "red" && r.rejection && r.rejection.reason === "unreadable"; });

    view.innerHTML = head +
      '<div class="grid-2">' +
        '<div class="panel"><h2>Per field</h2><table><thead><tr><th>Field</th><th class="num">Correct</th><th class="num">Accuracy</th></tr></thead><tbody>' +
          fieldRows.map(function (f) { var p = pct(f[1], f[2]); return "<tr><td>" + f[0] + '</td><td class="num">' + f[1] + " of " + f[2] + '</td><td class="num ' + pctClass(p) + '">' + p + "%</td></tr>"; }).join("") +
        "</tbody></table></div>" +
        '<div class="panel"><h2>Did the traffic light work?</h2><table><thead><tr><th>Light</th><th class="num">Receipts</th><th class="num">All fields right</th></tr></thead><tbody>' +
          byLight.map(function (b) { return "<tr><td>" + dot(b[0]) + '</td><td class="num">' + b[1].n + '</td><td class="num">' + b[1].clean + " (" + pct(b[1].clean, b[1].n) + "%)</td></tr>"; }).join("") +
        "</tbody></table>" +
        '<ul class="small" style="margin-top:12px;padding-left:18px">' +
          "<li><strong>" + plural(greenWrong.length, "green receipt") + "</strong> had an error. These would pass without a person noticing.</li>" +
          "<li><strong>" + plural(yellowClean.length, "yellow receipt") + "</strong> " + (yellowClean.length === 1 ? "was" : "were") + " already fully correct. A person checked " + (yellowClean.length === 1 ? "it" : "them") + " for nothing.</li>" +
          (redClean.length ? "<li><strong>" + plural(redClean.length, "red receipt") + "</strong> " + (redClean.length === 1 ? "was" : "were") + " read correctly anyway. The red thresholds may be too strict.</li>" : "") +
          (redRejectedUnreadable.length ? "<li><strong>" + plural(redRejectedUnreadable.length, "red receipt") + "</strong> " + (redRejectedUnreadable.length === 1 ? "was" : "were") + " rejected as unreadable by a person too. Red was right.</li>" : "") +
          (nonRedUnreadable.length ? "<li><strong>" + plural(nonRedUnreadable.length, "receipt") + "</strong> rejected as unreadable " + (nonRedUnreadable.length === 1 ? "was" : "were") + " not red. The red thresholds may be too loose.</li>" : "") +
        "</ul></div>" +
      "</div>" +
      '<div class="panel"><h2>By image type</h2><table><thead><tr><th>Type</th><th class="num">Receipts</th><th class="num">All fields right</th></tr></thead><tbody>' +
        bySource.map(function (b) { return "<tr><td>" + sourceName(b[0]) + '</td><td class="num">' + b[1].n + '</td><td class="num">' + b[1].clean + " (" + pct(b[1].clean, b[1].n) + "%)</td></tr>"; }).join("") +
      "</tbody></table></div>" +
      '<div class="panel"><h2>Receipts with errors</h2>' +
        (results.some(function (x) { return x.errors.length; })
          ? '<div class="table-wrap"><table><thead><tr><th>Light</th><th>File</th><th>Wrong fields (app read → correct)</th></tr></thead><tbody>' +
            results.filter(function (x) { return x.errors.length; }).map(function (x) {
              return '<tr class="link" data-id="' + x.r.id + '" tabindex="0"><td>' + dot(x.r.light) + '</td><td class="small">' + esc(x.r.fileName) + "</td><td>" +
                x.errors.map(function (e) { return "<div>" + e.label + ': <span class="diff-old">' + esc(e.show(e.read)) + '</span> → <span class="diff-new">' + esc(e.show(e.truth)) + "</span></div>"; }).join("") + "</td></tr>";
            }).join("") + "</tbody></table></div>"
          : '<p class="muted">Every reviewed receipt was read correctly.</p>') +
        '<div class="actions"><button class="btn" id="acc-csv">Download accuracy table (CSV)</button></div></div>';

    view.querySelectorAll("tr.link").forEach(function (tr) {
      tr.onclick = function () { location.hash = "review/" + tr.dataset.id; };
      tr.onkeydown = function (e) { if (e.key === "Enter") location.hash = "review/" + tr.dataset.id; };
    });
    document.getElementById("acc-csv").onclick = function () {
      var head = ["file", "employee", "source", "light"].concat(FIELDS.map(function (f) { return f.key + "_correct"; }));
      var rows = results.map(function (x) {
        return [x.r.fileName, x.r.employee, x.r.source, x.r.light].concat(x.c.map(function (c) { return c.ok ? 1 : 0; }));
      });
      download("accuracy.csv", toCsv([head].concat(rows)), "text/csv;charset=utf-8");
    };
  }

  /* ================= Settings & data ================= */

  var THRESHOLD_TEXT = {
    minSharpness: ["Minimum sharpness", "Photos below this are too blurry: red. Compare the sharpness of your deliberately blurry photos with good ones to pick a value."],
    minBrightness: ["Minimum brightness", "0 = black, 255 = white. Darker photos are red."],
    minLongSide: ["Minimum image size (px)", "Longest side. Smaller images are red."],
    minTextChars: ["Minimum readable characters", "Fewer characters found by OCR: red."],
    minOcrConfidence: ["Minimum page confidence (%)", "Tesseract's average confidence for the whole receipt. Below this: red."],
    minFieldConfidence: ["Minimum field confidence (%)", "If the line a key field was read from is below this: yellow."],
    vatTolerance: ["VAT tolerance", "Allowed difference between the VAT and 20% of the total, as a share (0.02 = 2%)."],
    maxAgeDays: ["Maximum receipt age (days)", "Older receipts: yellow."],
    approvalLimit: ["Approval limit (DKK)", "Larger receipts (after conversion to DKK) need manager approval: yellow."],
    foreignNeedsReview: ["Foreign currency needs a person (1 = yes, 0 = no)", "With 1, receipts in other currencies are yellow so someone confirms the currency before the converted amount is used."]
  };

  async function renderSettings() {
    var th = RA.thresholds(), emps = employees(), cm = customMerchants();
    var langs = RA.settings.get("ocrLanguages", null) || RA.DEFAULT_OCR_LANGUAGES;
    var all = await RA.store.all();
    view.innerHTML =
      '<h1>Settings and data</h1><p class="lead">Settings are saved in this browser.</p>' +
      '<div class="grid-2">' +
        '<div class="panel"><h2>Employees</h2>' +
          '<ul id="emp-list" style="padding-left:18px">' + (emps.length ? emps.map(function (e, i) { return "<li>" + esc(e) + ' <button class="btn small" data-rm="' + i + '" style="padding:2px 8px">Remove</button></li>'; }).join("") : '<li class="muted">None yet</li>') + "</ul>" +
          '<div class="row"><div class="field"><label for="emp-new">New employee</label><input id="emp-new" type="text"></div><button class="btn" id="emp-add" style="margin-bottom:14px">Add</button></div>' +
        "</div>" +
        '<div class="panel"><h2>Receipt languages</h2>' +
          '<p class="small muted">The OCR only reads the languages ticked here. Each one adds 1–4 MB to download the first time and makes every receipt a little slower, so tick only those you need.</p>' +
          '<div class="lang-grid">' + RA.OCR_LANGUAGES.map(function (l) {
            return '<label class="check small"><input type="checkbox" name="lang" value="' + l[0] + '"' + (langs.indexOf(l[0]) > -1 ? " checked" : "") + "> " + l[1] + "</label>";
          }).join("") + "</div>" +
          '<div class="actions"><button class="btn" type="button" id="lang-save">Save languages</button><button class="btn" type="button" id="lang-reset">Default (Danish, English, German, Swedish, Norwegian)</button></div>' +
        "</div>" +
        '<div class="panel"><h2>Review</h2>' +
          '<label class="check"><input type="checkbox" id="blind"' + (RA.settings.get("blindMode", false) ? " checked" : "") + "> Answer-key mode</label>" +
          '<p class="small muted">Fields start empty and the app\'s reading is hidden until you save. Use this when typing the true values for your answer key, so the app\'s guesses don\'t influence you.</p>' +
          "<h3>Learned from your corrections</h3>" +
          '<p class="small muted">When you correct an unknown store or its name, the app remembers what it read and what you typed. This is a lookup list, not machine learning: it only helps with stores it has seen before.</p>' +
          (cm.length ? '<ul style="padding-left:18px">' + cm.map(function (m, i) {
              return "<li>" + esc(m.aliases.filter(function (a) { return a !== m.name; }).map(function (a) { return '"' + a + '" → '; }).join("")) + "<strong>" + esc(m.name) + "</strong>, " + esc(catLabel(m.category)) +
                ' <button class="btn" data-cm="' + i + '" style="padding:2px 8px">Forget</button></li>'; }).join("") + "</ul>"
                     : '<p class="small muted">Nothing learned yet.</p>') +
        "</div>" +
      "</div>" +
      '<form class="panel" id="th-form"><h2>Traffic-light thresholds</h2><p class="small muted">After changing them, press "Re-check all receipts". This repeats the checks using the saved OCR text, without reading the images again.</p>' +
        '<div class="grid-2">' + Object.keys(THRESHOLD_TEXT).map(function (k) {
          return '<div class="field"><label for="th-' + k + '">' + THRESHOLD_TEXT[k][0] + ' <span class="hint">(default ' + RA.DEFAULT_THRESHOLDS[k] + ')</span></label>' +
            '<input id="th-' + k + '" type="number" step="any" value="' + th[k] + '"><div class="was">' + THRESHOLD_TEXT[k][1] + "</div></div>";
        }).join("") + "</div>" +
        '<div class="actions"><button class="btn primary" type="submit">Save thresholds</button><button class="btn" type="button" id="th-reset">Restore defaults</button>' +
        '<button class="btn" type="button" id="recheck-all">Re-check all receipts</button></div></form>' +
      '<div class="panel"><h2>Data</h2><p class="small muted">' + all.length + " receipts stored in this browser.</p>" +
        '<div class="actions">' +
          '<button class="btn" id="exp-csv">Download spreadsheet (CSV)</button>' +
          '<button class="btn" id="exp-json">Download backup</button>' +
          '<label class="check small" style="margin:0 8px"><input type="checkbox" id="exp-img"> include receipt images in backup</label>' +
        "</div>" +
        '<div class="actions">' +
          '<label class="btn" for="imp-file">Import backup</label><input type="file" id="imp-file" accept=".json,application/json" hidden>' +
          '<button class="btn" id="load-pub">Load example dataset</button>' +
          '<button class="btn danger" id="clear">Delete all receipts</button>' +
        "</div>" +
        '<p class="small muted">Import adds receipts from a classmate\'s backup to yours. The example dataset is the file data/dataset.json on this website.</p>' +
      "</div>";

    document.getElementById("emp-add").onclick = function () {
      var v = document.getElementById("emp-new").value.trim(); if (!v) return;
      var list = employees(); if (list.indexOf(v) < 0) list.push(v);
      RA.settings.set("employees", list.sort()); renderSettings();
    };
    document.getElementById("emp-new").onkeydown = function (e) { if (e.key === "Enter") document.getElementById("emp-add").click(); };
    view.querySelectorAll("[data-rm]").forEach(function (b) {
      b.onclick = function () { var list = employees(); list.splice(+b.dataset.rm, 1); RA.settings.set("employees", list); renderSettings(); };
    });
    view.querySelectorAll("[data-cm]").forEach(function (b) {
      b.onclick = function () { var list = customMerchants(); list.splice(+b.dataset.cm, 1); RA.settings.set("customMerchants", list); renderSettings(); };
    });
    document.getElementById("lang-save").onclick = function () {
      var chosen = Array.from(view.querySelectorAll('input[name="lang"]:checked')).map(function (i) { return i.value; });
      if (!chosen.length) { notice("Choose at least one language.", true); return; }
      RA.settings.set("ocrLanguages", chosen); RA.resetOcr();
      notice("Languages saved: new receipts are read in " + chosen.length + (chosen.length === 1 ? " language." : " languages."));
    };
    document.getElementById("lang-reset").onclick = function () { RA.settings.set("ocrLanguages", null); RA.resetOcr(); renderSettings(); notice("Default languages restored."); };
    document.getElementById("blind").onchange = function (e) { RA.settings.set("blindMode", e.target.checked); };

    document.getElementById("th-form").onsubmit = function (e) {
      e.preventDefault();
      var out = {};
      Object.keys(THRESHOLD_TEXT).forEach(function (k) {
        var v = parseFloat(document.getElementById("th-" + k).value);
        if (!isNaN(v)) out[k] = v;
      });
      RA.settings.set("thresholds", out); notice("Thresholds saved. Re-check all receipts to apply them.");
    };
    document.getElementById("th-reset").onclick = function () { RA.settings.set("thresholds", {}); renderSettings(); notice("Defaults restored."); };
    document.getElementById("recheck-all").onclick = recheckAll;
    document.getElementById("exp-csv").onclick = exportCsv;
    document.getElementById("exp-json").onclick = function () { exportBackup(document.getElementById("exp-img").checked); };
    document.getElementById("imp-file").onchange = function (e) { if (e.target.files[0]) importBackup(e.target.files[0]); };
    document.getElementById("load-pub").onclick = loadPublished;
    document.getElementById("clear").onclick = async function () {
      if (!confirm("Delete all " + all.length + " receipts from this browser? Download a backup first if you need them.")) return;
      await RA.store.clear(); notice("All receipts deleted."); renderSettings();
    };
  }

  async function recheckAll() {
    var all = await RA.store.all(), changed = 0;
    for (var i = 0; i < all.length; i++) {
      var r = all[i];
      r.extracted = RA.parseReceipt(r.ocr.lines, customMerchants());
      await RA.attachFx(r.extracted);
      if (r.final && r.final.currency && r.final.currency !== "DKK" && !r.final.fx) await RA.attachFx(r.final);
      var ev = RA.evaluate(r.extracted, evalContext(r, all.slice(0, i), false));
      if (ev.light !== r.light) changed++;
      r.light = ev.light; r.reasons = ev.reasons;
      await RA.store.put(r);
    }
    notice("Re-checked " + all.length + " receipts. " + changed + " changed colour.");
  }

  /* ----- export / import ----- */

  // Semicolon-separated with decimal commas, so Danish Excel opens it correctly.
  function toCsv(rows) {
    return "﻿" + rows.map(function (row) {
      return row.map(function (v) {
        if (typeof v === "number") return String(v).replace(".", ",");
        var s = v === null || v === undefined ? "" : String(v);
        return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
      }).join(";");
    }).join("\r\n");
  }

  async function exportCsv() {
    var all = await RA.store.all();
    var head = ["id", "file", "employee", "source", "light", "reasons", "review_status", "rejection",
      "read_store", "read_date", "read_total", "read_vat", "read_cvr", "read_currency", "read_category",
      "store", "date", "total", "vat", "vat_status", "cvr", "currency", "category", "category_group", "purpose", "note",
      "exchange_rate", "rate_date", "total_dkk", "ocr_confidence", "sharpness", "brightness"];
    var rows = all.map(function (r) {
      var e = r.extracted, f = r.final || {};
      return [r.id, r.fileName, r.employee, r.source, r.light, (r.reasons || []).join(" | "), r.status === "approved" ? "approved" : r.status === "rejected" ? "rejected" : "not reviewed",
        r.rejection ? rejectLabel(r.rejection.reason) + (r.rejection.note ? ": " + r.rejection.note : "") : "",
        e.merchant, e.date, e.total, e.vat, e.cvr, e.currency, e.category,
        f.merchant, f.date, f.total, f.vat, f.vatStatus ? { shown: "shown", none: "no VAT charged", missing: "not shown" }[f.vatStatus] : "", f.cvr, f.currency, f.category, f.category ? catGroup(f.category) : "", f.purpose, f.note,
        (f.fx || e.fx) ? (f.fx || e.fx).rate : (values(r).currency === "DKK" ? 1 : ""), (f.fx || e.fx) ? (f.fx || e.fx).rateDate : "",
        RA.totalDkk(values(r)),
        r.ocr.confidence, r.quality ? r.quality.sharpness : "", r.quality ? r.quality.brightness : ""];
    });
    download("receipts-" + todayIso() + ".csv", toCsv([head].concat(rows)), "text/csv;charset=utf-8");
  }

  async function exportBackup(withImages) {
    var all = await RA.store.all(), images = {};
    if (withImages) for (var i = 0; i < all.length; i++) images[all[i].id] = await RA.store.getImage(all[i].id);
    var data = { app: "receipt-check", version: 1, exportedAt: new Date().toISOString(),
                 customMerchants: customMerchants(), receipts: all, images: withImages ? images : undefined };
    download("receipt-backup-" + todayIso() + ".json", JSON.stringify(data), "application/json");
  }

  async function importData(data, label) {
    if (!data || data.app !== "receipt-check" || !Array.isArray(data.receipts)) throw new Error(label + " is not a Receipt Check backup.");
    var existing = new Set((await RA.store.all()).map(function (r) { return r.id; }));
    var added = 0, skipped = 0;
    for (var i = 0; i < data.receipts.length; i++) {
      var r = data.receipts[i];
      if (existing.has(r.id)) { skipped++; continue; }
      await RA.store.put(r);
      if (data.images && data.images[r.id]) await RA.store.putImage(r.id, data.images[r.id]);
      added++;
    }
    if (Array.isArray(data.customMerchants)) {
      var cm = customMerchants(), names = new Set(cm.map(function (m) { return m.name.toLowerCase(); }));
      data.customMerchants.forEach(function (m) { if (!names.has(m.name.toLowerCase())) cm.push(m); });
      RA.settings.set("customMerchants", cm);
    }
    var emps = employees();
    data.receipts.forEach(function (r) { if (r.employee && emps.indexOf(r.employee) < 0) emps.push(r.employee); });
    RA.settings.set("employees", emps.sort());
    notice("Imported " + added + " receipts" + (skipped ? " (" + skipped + " were already here)" : "") + ".");
  }

  async function importBackup(file) {
    try { await importData(JSON.parse(await file.text()), file.name); route(); }
    catch (e) { notice(e.message || "That file could not be imported.", true); }
  }

  async function loadPublished() {
    try {
      var res = await fetch("data/dataset.json", { cache: "no-store" });
      if (!res.ok) throw new Error("No example dataset on this site yet. Export a backup and save it as data/dataset.json in the repository.");
      await importData(await res.json(), "data/dataset.json");
      route();
    } catch (e) {
      notice(e.message.indexOf("dataset") > -1 ? e.message : "The example dataset can't be loaded when the page is opened as a file. Use the published website.", true);
    }
  }

  /* ================= start ================= */

  if (!window.Tesseract) notice("The OCR library didn't load, so new receipts can't be read. Check the internet connection and reload.", true);
  route();
})();

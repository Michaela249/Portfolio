/*
 * parse.js — turns OCR text into receipt fields.
 *
 * Input:  lines = [{ text, confidence }]   (confidence 0-100 from Tesseract)
 * Output: { merchant, date, total, vat, cvr, currency, category, flags, ... }
 *
 * Pure functions only (no page, no OCR), so they can be tested with Node:
 *   node tests/test_parse.js
 */
var RA = (typeof globalThis !== "undefined" ? globalThis : window).RA;

(function () {
  var LETTER = "a-zA-Z0-9æøåÆØÅéÉüÜöÖäÄ";

  /* ---------- text helpers ---------- */

  // For store-name matching: OCR often confuses 0/O and 1/I, and drops spaces.
  function squash(s) {
    return String(s).toUpperCase()
      .replace(/Æ/g, "AE").replace(/Ø/g, "O").replace(/Å/g, "A")
      .replace(/[ÉÈ]/g, "E").replace(/Ü/g, "U").replace(/Ö/g, "O").replace(/Ä/g, "A")
      .replace(/0/g, "O").replace(/[1|]/g, "I")
      .replace(/[^A-Z0-9]/g, "");
  }

  function escapeRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }

  // Whole-word test that also works for Danish letters (\b does not).
  function hasWord(text, word) {
    var re = new RegExp("(^|[^" + LETTER + "])" + escapeRe(word) + "($|[^" + LETTER + "])", "i");
    return re.test(text);
  }

  /* ---------- keyword helper ---------- */

  // Builds a case-insensitive regex that matches any of the words or phrases as
  // whole words, for any alphabet (\b only works for English letters).
  function kw(list) {
    var alts = list.map(function (w) { return escapeRe(w).replace(/ /g, "\\s*"); });
    return new RegExp("(?<![\\p{L}\\p{N}])(?:" + alts.join("|") + ")(?![\\p{L}\\p{N}])", "iu");
  }

  /* ---------- amounts ---------- */

  // Amounts like 1.234,56 · 1,234.56 · 1234,56 · 123.45 · 45,- · "kr 45" · "45 €"
  // (A space is not accepted as thousands separator: "2 125,00" on a receipt is
  //  usually quantity 2 and price 125,00, not 2125.)
  var AMOUNT_RE = /-?\d{1,3}(?:\.\d{3})+(?:,\d{2})?(?!\d)|-?\d{1,3}(?:,\d{3})+\.\d{2}(?!\d)|-?\d+[.,]\d{2}(?!\d)|-?\d+,-/g;

  function parseAmount(raw) {
    var s = String(raw).replace(/\s/g, "").replace(/,-$/, ",00");
    var lastDot = s.lastIndexOf("."), lastComma = s.lastIndexOf(",");
    var dec = Math.max(lastDot, lastComma);
    var value;
    if (dec > -1 && s.length - dec - 1 === 2) {
      value = parseFloat(s.slice(0, dec).replace(/[.,]/g, "") + "." + s.slice(dec + 1));
    } else {
      value = parseFloat(s.replace(/[.,]/g, ""));   // 1.234 = one thousand two hundred ...
    }
    return isNaN(value) ? null : Math.round(value * 100) / 100;
  }

  // Remove things that look like amounts but aren't: percentages, times, dates, long numbers.
  function stripNonAmounts(line) {
    return line
      .replace(/\d+(?:[.,]\d+)?\s?%/g, " ")
      .replace(/\b\d{1,2}:\d{2}(?::\d{2})?\s?(?:am|pm)?\b/gi, " ")      // 14:22
      .replace(/\bkl\.?\s*\d{1,2}[.:]\d{2}\b/gi, " ")                     // kl. 14.22
      .replace(/\b\d{1,4}[-./]\d{1,2}[-./]\d{2,4}\b/g, " ")
      .replace(/\d{6,}/g, " ");
  }

  var CUR_WORD = "(?:kr\\.?|dkk|sek|nok|eur|euro|€|\\$|usd|£|gbp|chf|pln|zł|zl|czk|kč|kc)";
  var WHOLE_RE = new RegExp(CUR_WORD + "\\s*(\\d{1,6})(?![\\d.,])|(\\d{1,6})\\s*" + CUR_WORD + "(?![a-z])", "i");

  function amountsIn(line) {
    // OCR sometimes puts a space after the decimal comma on creased paper: "168, 80" -> "168,80"
    var cleaned = stripNonAmounts(line).replace(/(\d)([.,]) (\d{2})(?![\d.,])/g, "$1$2$3");
    var out = [], m;
    AMOUNT_RE.lastIndex = 0;
    while ((m = AMOUNT_RE.exec(cleaned)) !== null) {
      var v = parseAmount(m[0]);
      if (v !== null) out.push(v);
    }
    // Screenshots often show whole amounts: "45 kr", "DKK 45", "€ 12"
    if (!out.length) {
      var k = cleaned.match(WHOLE_RE);
      if (k) out.push(parseFloat(k[1] || k[2]));
    }
    return out;
  }

  /* ---------- total ---------- */

  // Words for "total" in the receipt languages, strongest first.
  // OCR often reads Danish "I ALT" as "1 ALT" or "IALT", handled separately.
  var TOTAL_KEYS = [
    { re: kw(["at betale", "å betale", "att betala", "to pay", "amount due", "balance due", "zu zahlen",
              "te betalen", "à payer", "a payer", "net à payer", "a pagar", "da pagare", "do zapłaty", "do zaplaty",
              "k úhradě", "k uhrade", "na úhradu", "na uhradu", "fizetendő", "fizetendo", "maksettava", "spolu na úhradu"]), weight: 10 },
    { re: /(^|[^\p{L}])[il1|]\s?alt([^\p{L}]|$)/iu, weight: 9 },
    { re: kw(["total", "totalt", "totaal", "totale", "grand total", "total ttc", "summe", "gesamt", "gesamtbetrag",
              "endbetrag", "yhteensä", "yhteensa", "razem", "celkem", "celkom", "spolu", "összesen", "osszesen",
              "samtals", "suma", "ukupno", "skupaj", "kopā", "kokku", "iš viso", "toplam", "σύνολο", "итого", "всего"]), weight: 8 },
    { re: kw(["beløb", "belob", "beløp", "belopp", "betrag", "bedrag", "montant", "importe", "importo", "kwota",
              "amount", "összeg", "summa"]), weight: 7 },
    { re: kw(["betalt", "betald", "bezahlt", "paid", "pagado", "pagato", "payé", "zaplaceno", "zaplatené"]), weight: 6 },
    { re: kw(["sum"]), weight: 5 },
    { re: kw(["pris", "price", "preis", "prix", "precio", "prezzo", "prijs", "cena"]), weight: 4 },
    { re: kw(["dankort", "visa", "mastercard", "maestro", "mobilepay", "kort", "karte", "girocard", "ec-karte", "card",
              "carte", "tarjeta", "carta", "karta", "swish", "vipps", "kontant", "cash", "bar"]), weight: 3 }
  ];
  var NOT_TOTAL = kw(["subtotal", "sub total", "zwischensumme", "sous-total", "subtotaal", "delsum", "mellemsum",
                      "rabat", "rabatt", "discount", "remise", "descuento", "sconto", "korting", "byttepenge", "retur",
                      "växel", "vaxel", "wechselgeld", "rückgeld", "change", "spar", "sparet", "bonus", "point", "points",
                      "punkte", "grundlag", "netto", "net", "ht"]);

  // "Total incl. VAT 83,45" is a total; "VAT 16,69" is not.
  var INCL_RE = kw(["inkl", "inkl.", "incl", "incl.", "inklusive", "inkludert", "inklusive moms", "ttc", "einschl", "including", "med moms"]);

  function findTotal(lines) {
    var best = null;
    for (var i = 0; i < lines.length; i++) {
      var t = lines[i].text;
      if (NOT_TOTAL.test(t)) continue;
      if (VAT_RE.test(t) && !INCL_RE.test(t)) continue;
      for (var k = 0; k < TOTAL_KEYS.length; k++) {
        if (!TOTAL_KEYS[k].re.test(t)) continue;
        var amounts = amountsIn(t), lineIdx = i;
        if (!amounts.length && i + 1 < lines.length) { amounts = amountsIn(lines[i + 1].text); lineIdx = i + 1; }
        if (!amounts.length) continue;
        var cand = { value: amounts[amounts.length - 1], weight: TOTAL_KEYS[k].weight,
                     line: lineIdx, confidence: lines[lineIdx].confidence };
        // Prefer higher-priority keyword; on a tie, the later line (totals are near the bottom).
        if (!best || cand.weight > best.weight || (cand.weight === best.weight && cand.line > best.line)) best = cand;
        break;
      }
    }
    // A total of 0 is not a real total (e.g. a free second ticket on the same invoice).
    if (best && best.value > 0) return { value: best.value, confidence: best.confidence, guessed: false };

    // No keyword found: take the largest amount, but say it is a guess.
    var max = null;
    lines.forEach(function (l) {
      amountsIn(l.text).forEach(function (v) {
        if (max === null || v > max.value) max = { value: v, confidence: l.confidence };
      });
    });
    return max ? { value: max.value, confidence: max.confidence, guessed: true } : null;
  }

  /* ---------- VAT ---------- */

  // VAT in the receipt languages: moms (da/sv), mva (no), MwSt/USt (de), TVA (fr), IVA (es/it/pt), BTW (nl),
  // DPH (cs/sk), PTU (pl), ÁFA (hu), ALV (fi), PVM (lt), PVN (lv), KDV (tr), DDS (bg/sl), VSK (is), ΦΠΑ (el), НДС (ru)
  var VAT_RE = kw(["moms", "vat", "mva", "mwst", "mwst.", "ust", "ust.", "tva", "iva", "btw", "dph", "ptu", "vat/ptu",
                   "áfa", "afa", "alv", "pvm", "pvn", "kdv", "dds", "ddv", "vsk", "km", "käibemaks", "tax", "gst",
                   "φπα", "фпа", "ндс", "пдв"]);
  var NOT_VAT = kw(["grundlag", "momsgrundlag", "ekskl", "excl", "exkl", "uden moms", "momsfri", "momspligtig",
                    "før moms", "ohne", "netto", "net", "ht", "hors taxe", "base", "basis", "zonder", "bez dph",
                    "sin iva", "imponibile", "nettó", "subtotal", "zwischensumme"]);

  // "VAT no. DK12345678", "IE VAT IE4276970QH": a registration number, not an amount.
  var VAT_ID_RE = /(?:vat|moms|mva|ust|tva|iva|btw|dph)[\s.:-]*(?:no|nr|number|nummer|id|reg)|[A-Z]{2}\s?\d{7,}[A-Z]{0,2}/i;

  function findVat(lines, total) {
    var cands = [];
    for (var i = 0; i < lines.length; i++) {
      var t = lines[i].text;
      if (!VAT_RE.test(t) || NOT_VAT.test(t) || VAT_ID_RE.test(t)) continue;
      var amounts = amountsIn(t), lineIdx = i;
      if (!amounts.length && i + 1 < lines.length && !VAT_RE.test(lines[i + 1].text)) { amounts = amountsIn(lines[i + 1].text); lineIdx = i + 1; }
      if (!amounts.length) continue;
      var v;
      if (/(?:^|[^\d.,])0(?:[.,]0+)?\s?%/.test(t)) v = 0;          // "DPH 0%": zero-rated line
      else {
        // "Moms 25%   80,00   20,00" -> the VAT amount is the smallest positive number on the line
        var positive = amounts.filter(function (a) { return a > 0; });
        v = positive.length ? Math.min.apply(null, positive) : amounts[0];
      }
      cands.push({ value: v, line: lineIdx, confidence: lines[lineIdx].confidence });
    }
    if (!cands.length) return null;
    // VAT can't be more than about a fifth of the total; of the plausible amounts take the largest,
    // so a "VAT total" line wins over "hereof VAT" lines for parts of the bill.
    if (total) {
      var ok = cands.filter(function (c) { return c.value <= total * 0.3 + 0.01; });
      if (!ok.length) return null;
      cands = ok;
    }
    cands.sort(function (a, b) { return b.value - a.value || a.line - b.line; });
    return cands[0];
  }

  /* ---------- date ---------- */

  // Month names (first letters, accents removed) in the receipt languages.
  var MONTHS = {
    jan: 1, janv: 1, ene: 1, gen: 1, tam: 1,
    feb: 2, febr: 2, fev: 2, hel: 2,
    mar: 3, maer: 3, mrz: 3, mrt: 3, mars: 3, maa: 3,
    apr: 4, abr: 4, avr: 4, huh: 4,
    maj: 5, mai: 5, may: 5, mag: 5, mei: 5, tou: 5,
    jun: 6, juin: 6, giu: 6, kes: 6,
    jul: 7, juil: 7, lug: 7, hei: 7,
    aug: 8, ago: 8, aou: 8, elo: 8,
    sep: 9, sept: 9, set: 9, syy: 9,
    okt: 10, oct: 10, ott: 10, lok: 10,
    nov: 11, marr: 11,
    dec: 12, dez: 12, dic: 12, des: 12, jou: 12
  };
  function plainLetters(s) {
    return s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ä/g, "ae");
  }
  function monthNumber(word) {
    var w = plainLetters(word);
    if (w.slice(0, 3) === "mae" || w.slice(0, 4) === "marz") return 3;   // März
    return MONTHS[w.slice(0, 4)] || MONTHS[w.slice(0, 3)] || null;
  }

  function pad(n) { return (n < 10 ? "0" : "") + n; }

  function makeDate(y, m, d) {
    if (y < 100) y += 2000;
    if (m < 1 || m > 12 || d < 1 || d > 31 || y < 2000 || y > 2099) return null;
    var dt = new Date(Date.UTC(y, m - 1, d));
    if (dt.getUTCMonth() !== m - 1) return null;          // 31-02 is not a date
    return y + "-" + pad(m) + "-" + pad(d);
  }

  function findDate(lines) {
    for (var i = 0; i < lines.length; i++) {
      var t = lines[i].text, m, iso = null;
      if ((m = t.match(/\b(20\d{2})[-./](\d{1,2})[-./](\d{1,2})\b/))) iso = makeDate(+m[1], +m[2], +m[3]);
      if (!iso && (m = t.match(/\b(\d{1,2})[-./](\d{1,2})[-./](\d{2}|\d{4})\b/))) {
        var d = +m[1], mo = +m[2];
        if (mo > 12 && d <= 12) { var tmp = d; d = mo; mo = tmp; }       // US style 10/31/2026
        iso = makeDate(+m[3], mo, d);
      }
      // 12. okt 2026 · 3 März 2026 · 15 de octubre de 2026
      if (!iso && (m = t.match(/(?<![\p{L}\d])(\d{1,2})\.?\s*(?:de\s+)?(\p{L}{3,10})\.?\s*(?:de\s+)?(\d{4})\b/iu)) && monthNumber(m[2]))
        iso = makeDate(+m[3], monthNumber(m[2]), +m[1]);
      // Oct 15, 2026
      if (!iso && (m = t.match(/(?<![\p{L}])(\p{L}{3,10})\.?\s+(\d{1,2}),?\s+(\d{4})\b/iu)) && monthNumber(m[1]))
        iso = makeDate(+m[3], monthNumber(m[1]), +m[2]);
      if (iso) return { value: iso, confidence: lines[i].confidence };
    }
    return null;
  }

  /* ---------- CVR (Danish company number) ---------- */

  // CVR numbers have a check digit: weights 2,7,6,5,4,3,2,1; the sum must divide by 11.
  function validCvr(cvr) {
    if (!/^\d{8}$/.test(cvr) || cvr[0] === "0") return false;
    var w = [2, 7, 6, 5, 4, 3, 2, 1], sum = 0;
    for (var i = 0; i < 8; i++) sum += w[i] * +cvr[i];
    return sum % 11 === 0;
  }

  function findCvr(lines) {
    for (var i = 0; i < lines.length; i++) {
      // "CVR-nr. 12 34 56 78", "SE-nr 12345678"; "se" on its own is too common ("SPARKASSE", "Purchase").
      var m = lines[i].text.match(/(?<![\p{L}])(?:cvr|se[-\s.]*n(?:r|ummer))[^0-9]{0,12}((?:\d[\s-]?){8})/iu);
      if (m) {
        var digits = m[1].replace(/\D/g, "").slice(0, 8);
        return { value: digits, valid: validCvr(digits), confidence: lines[i].confidence };
      }
    }
    return null;
  }

  /* ---------- currency ---------- */

  // A currency only counts when its sign or code stands next to a number ("€ 12,50", "45 kr",
  // "PLN 45,90"). Loose letters are often OCR noise from creases ("zł", "£"), which once turned
  // Danish receipts into Polish or British ones.
  var NUM = "\\d[\\d.,]*";
  function near(sign) {
    return new RegExp("(?:" + sign + ")\\s?" + NUM + "|" + NUM + "\\s?(?:" + sign + ")(?![\\p{L}])", "giu");
  }
  var CURRENCY_SIGNS = {
    EUR: near("€|eur|euro|euros"), SEK: near("sek"), NOK: near("nok"), GBP: near("£|gbp"), USD: near("\\$|usd"),
    CHF: near("chf"), PLN: near("pln|zł"), CZK: near("czk|kč"), HUF: near("huf|ft"), ISK: near("isk"), TRY: near("₺|try"),
    DKK: near("dkk|kr\\.?|kroner")
  };

  function findCurrency(text) {
    var counts = {};
    Object.keys(CURRENCY_SIGNS).forEach(function (c) { counts[c] = (text.match(CURRENCY_SIGNS[c]) || []).length; });
    // Danish-only words count as evidence for DKK, so one stray foreign sign can't outvote a Danish
    // receipt. ("moms" is left out: Swedish uses it too.)
    counts.DKK += (text.match(/(?<![\p{L}])(?:heraf|i alt|beløb|byttepenge|dankort)(?![\p{L}])/giu) || []).length;
    var best = "DKK";
    Object.keys(counts).forEach(function (c) { if (counts[c] > counts[best]) best = c; });
    if (best !== "DKK" && counts[best] > 0) return best;
    // No foreign currency next to an amount: "mva" (Norwegian VAT) points to NOK, otherwise DKK.
    if (!counts.DKK && /(?<![\p{L}])mva(?![\p{L}])/iu.test(text)) return "NOK";
    return "DKK";
  }

  /* ---------- merchant ---------- */

  var HEADING_RE = kw(["invoice", "receipt", "kvittering", "kvitto", "faktura", "faktúra", "faktur", "rechnung", "quittung",
                         "súhrn", "suhrn", "summary", "oversigt", "betalingsoversigt", "ordre", "order", "din ordre", "your order",
                         "leveringsadresse", "delivery address", "billing address", "åbningstider", "abningstider", "velkommen",
                         "welcome", "tak for", "thank you", "parking session details", "følgeseddel", "folgeseddel"]);

  function findMerchant(lines, merchants) {
    var hits = [];
    lines.forEach(function (line, idx) {
      var sq = squash(line.text);
      merchants.forEach(function (m) {
        m.aliases.forEach(function (alias) {
          // start: the line must begin with the name, capitalised as a store sign is ("NETTO", "Netto"),
          // not the lowercase word in a table header ("wartość netto", "netto,")
          var ok = m.start ? sq.indexOf(squash(alias)) === 0 && /^[^\p{L}]*\p{Lu}/u.test(line.text)
                 : m.exact ? hasWord(line.text, alias)
                 : (squash(alias).length >= 3 && sq.indexOf(squash(alias)) > -1);
          if (ok) hits.push({ merchant: m, alias: alias, line: idx, confidence: line.confidence });
        });
      });
    });
    if (hits.length) {
      // Earliest line wins (the store name is at the top); then the longest alias.
      hits.sort(function (a, b) { return a.line - b.line || squash(b.alias).length - squash(a.alias).length; });
      var h = hits[0];
      return { value: h.merchant.name, known: true, category: h.merchant.category,
               mixed: !!h.merchant.mixed, confidence: h.confidence };
    }
    // Unknown store: first line in the top part that is mostly letters, skipping
    // document headings ("Invoice", "Kvittering", "Súhrn"…) that are never the store's name.
    for (var i = 0; i < Math.min(lines.length, 6); i++) {
      var t = lines[i].text.trim();
      if (HEADING_RE.test(t)) continue;
      var letters = (t.match(/\p{L}/gu) || []).length;
      if (letters >= 3 && letters / t.length > 0.6) {
        return { value: t.replace(/\s+/g, " ").slice(0, 40), known: false, category: null,
                 mixed: false, confidence: lines[i].confidence };
      }
    }
    return null;
  }

  /* ---------- category and flags ---------- */

  function keywordCategory(text, keywordGroups) {
    for (var g = 0; g < keywordGroups.length; g++) {
      for (var w = 0; w < keywordGroups[g].words.length; w++) {
        if (hasWord(text, keywordGroups[g].words[w])) return keywordGroups[g].category;
      }
    }
    return null;
  }

  function decideCategory(merchant, text, keywordGroups) {
    var byKeyword = keywordCategory(text, keywordGroups);
    if (merchant && merchant.known && !merchant.mixed) return { value: merchant.category, how: "store" };
    if (merchant && merchant.known && merchant.mixed) {
      if (byKeyword) return { value: byKeyword, how: "keyword" };
      return { value: merchant.category, how: "mixed-guess" };
    }
    if (byKeyword) return { value: byKeyword, how: "keyword" };
    return { value: "uncategorised", how: "none" };
  }

  function findFlags(text, flagGroups) {
    var out = [];
    flagGroups.forEach(function (g) {
      for (var i = 0; i < g.words.length; i++) {
        if (hasWord(text, g.words[i])) { out.push(g.flag); break; }
      }
    });
    return out;
  }

  /* ---------- everything together ---------- */

  RA.parseReceipt = function (lines, extraMerchants) {
    lines = (lines || []).filter(function (l) { return l.text && l.text.trim(); });
    var text = lines.map(function (l) { return l.text; }).join("\n");
    var merchants = (extraMerchants || []).concat(RA.MERCHANTS);

    var merchant = findMerchant(lines, merchants);
    var total = findTotal(lines);
    var vat = findVat(lines, total && !total.guessed ? total.value : (total ? total.value : null));
    var date = findDate(lines);
    var cvr = findCvr(lines);
    var cat = decideCategory(merchant, text, RA.CATEGORY_KEYWORDS);

    return {
      merchant: merchant ? merchant.value : "",
      merchantKnown: !!(merchant && merchant.known),
      date: date ? date.value : "",
      total: total ? total.value : null,
      totalGuessed: !!(total && total.guessed),
      vat: vat ? vat.value : null,
      cvr: cvr ? cvr.value : "",
      cvrValid: cvr ? cvr.valid : null,
      currency: findCurrency(text),
      category: cat.value,
      categoryHow: cat.how,
      flags: findFlags(text, RA.FLAG_KEYWORDS),
      fieldConfidence: {
        merchant: merchant ? merchant.confidence : null,
        date: date ? date.confidence : null,
        total: total ? total.confidence : null,
        vat: vat ? vat.confidence : null
      }
    };
  };

  // Exposed for tests and for the review screen.
  RA.parse = { parseAmount: parseAmount, amountsIn: amountsIn, findTotal: findTotal, findVat: findVat,
               findDate: findDate, findCvr: findCvr, validCvr: validCvr, findMerchant: findMerchant,
               squash: squash, hasWord: hasWord };
})();

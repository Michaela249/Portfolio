/*
 * fx.js — converting foreign-currency receipts to DKK.
 *
 * Uses the European Central Bank's official euro reference rates, through the
 * free Frankfurter service (api.frankfurter.dev), which works directly from a
 * web page. The rate is taken for the receipt's date; on weekends and holidays
 * the ECB publishes no rate, so the latest rate before that date is used.
 * Rates are remembered in the browser, so each currency and date is fetched once.
 */
var RA = (typeof globalThis !== "undefined" ? globalThis : window).RA;

(function () {
  var API = "https://api.frankfurter.dev/v2/providers/ecb/rates";
  RA.FX_SOURCE = "ECB euro reference rate";

  function cacheGet(key) { try { var v = localStorage.getItem("rc.fx." + key); return v ? JSON.parse(v) : null; } catch (e) { return null; } }
  function cacheSet(key, v) { try { localStorage.setItem("rc.fx." + key, JSON.stringify(v)); } catch (e) { /* storage blocked */ } }

  async function fetchRate(currency, date) {
    var url = API + "?base=" + encodeURIComponent(currency) + "&quotes=DKK" + (date ? "&date=" + date : "");
    var res = await fetch(url);
    if (!res.ok) throw new Error("Exchange-rate service answered " + res.status);
    var data = await res.json();
    return Array.isArray(data) && data.length ? { rate: data[0].rate, rateDate: data[0].date } : null;
  }

  // Rate for 1 unit of `currency` in DKK on `date` (YYYY-MM-DD). Returns null if unavailable.
  RA.fxRate = async function (currency, date) {
    if (!currency || currency === "DKK") return { rate: 1, rateDate: date || "", source: "DKK" };
    var today = new Date().toISOString().slice(0, 10);
    var day = date && date <= today ? date : "";            // no date or a future date: latest rate
    var key = currency + "." + (day || "latest-" + today);
    var hit = cacheGet(key);
    if (hit) return hit;
    try {
      var r = (day && await fetchRate(currency, day)) || await fetchRate(currency, "");
      if (!r) return null;
      r.source = RA.FX_SOURCE;
      cacheSet(key, r);
      return r;
    } catch (e) {
      console.warn("Exchange rate not available:", e.message);
      return null;
    }
  };

  // Adds fields.fx = { rate, rateDate, source, totalDkk, vatDkk } (or null if no rate was found).
  RA.attachFx = async function (fields) {
    if (!fields) return fields;
    if (!fields.currency || fields.currency === "DKK") { fields.fx = null; return fields; }
    var r = await RA.fxRate(fields.currency, fields.date);
    var round = function (v) { return v === null || v === undefined || v === "" ? null : Math.round(Number(v) * r.rate * 100) / 100; };
    fields.fx = r ? { rate: r.rate, rateDate: r.rateDate, source: r.source, totalDkk: round(fields.total), vatDkk: round(fields.vat) } : null;
    return fields;
  };

  // The amount in DKK, or null when a foreign receipt has no rate yet.
  RA.totalDkk = function (fields) {
    if (!fields || fields.total === null || fields.total === undefined || fields.total === "") return null;
    if (!fields.currency || fields.currency === "DKK") return Number(fields.total);
    return fields.fx ? fields.fx.totalDkk : null;
  };
})();

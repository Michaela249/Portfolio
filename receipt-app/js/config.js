/*
 * config.js — categories and thresholds.
 *
 * Everything that decides a receipt's traffic light lives here, so it can be
 * tuned without touching the parsing code. Change a number, reload the page,
 * and press "Re-check all receipts" in Settings to see the effect.
 */
var RA = (typeof globalThis !== "undefined" ? globalThis : window).RA || {};
(typeof globalThis !== "undefined" ? globalThis : window).RA = RA;

/*
 * Expense categories, grouped under 7 headings.
 *  vatExpected:     false where receipts normally show no Danish VAT
 *                   (passenger transport and flights are VAT-exempt in Denmark;
 *                   verify against skat.dk before relying on this).
 *  purposeRequired: the receipt alone can't say why it was spent, so the
 *                   employee must state the business purpose (yellow until given).
 */
RA.CATEGORIES = [
  { id: "groceries",     label: "Groceries & office refreshments", group: "Food & drink" },
  { id: "meals",         label: "Meals & restaurants",             group: "Food & drink", purposeRequired: true },

  { id: "public",        label: "Public transport",                group: "Transport", vatExpected: false },
  { id: "taxi",          label: "Taxi & ride services",            group: "Transport", vatExpected: false },
  { id: "fuel",          label: "Fuel & EV charging",              group: "Transport" },
  { id: "parking",       label: "Parking",                         group: "Transport" },
  { id: "tolls",         label: "Bridges, tolls & ferries",        group: "Transport" },
  { id: "carrental",     label: "Car rental & car sharing",        group: "Transport" },

  { id: "flights",       label: "Flights",                         group: "Travel", vatExpected: false },
  { id: "accommodation", label: "Accommodation",                   group: "Travel" },

  { id: "office",        label: "Office supplies & stationery",    group: "Office & equipment" },
  { id: "it",            label: "IT & electronics",                group: "Office & equipment" },
  { id: "software",      label: "Software & subscriptions",        group: "Office & equipment" },

  { id: "phone",         label: "Phone & internet",                group: "Bills" },
  { id: "utilities",     label: "Utilities & rent",                group: "Bills" },

  { id: "postage",       label: "Postage & shipping",              group: "Other business costs" },
  { id: "training",      label: "Training, books & conferences",   group: "Other business costs" },
  { id: "repairs",       label: "Repairs, maintenance & tools",    group: "Other business costs" },
  { id: "gifts",         label: "Gifts & flowers",                 group: "Other business costs", purposeRequired: true },
  { id: "pharmacy",      label: "Pharmacy & first aid",            group: "Other business costs" },

  { id: "uncategorised", label: "Uncategorised – needs review",    group: "Needs review" }
];

RA.GROUPS = ["Food & drink", "Transport", "Travel", "Office & equipment", "Bills",
             "Other business costs", "Needs review"];

RA.categoryById = function (id) {
  for (var i = 0; i < RA.CATEGORIES.length; i++) if (RA.CATEGORIES[i].id === id) return RA.CATEGORIES[i];
  return null;
};

/* Default thresholds. Settings in the app can override them (saved per browser). */
RA.DEFAULT_THRESHOLDS = {
  // Image quality (measured on a greyscale copy, longest side scaled to 1000 px)
  minSharpness: 40,        // variance of the Laplacian; below this the photo is too blurry -> red
  minBrightness: 45,       // mean grey level 0-255; below this the photo is too dark -> red
  minLongSide: 500,        // pixels; smaller images are too small to read -> red

  // OCR
  minTextChars: 25,        // fewer readable characters than this -> red
  minOcrConfidence: 45,    // whole-page Tesseract confidence 0-100; below this -> red
  minFieldConfidence: 70,  // confidence of the words a key field was read from; below -> yellow

  // Content checks
  vatTolerance: 0.02,      // allowed relative difference between VAT and 20% of total
  maxAgeDays: 365,         // older receipts -> yellow
  approvalLimit: 5000,     // DKK (after conversion); larger receipts need manager approval -> yellow
  foreignNeedsReview: 1,   // 1 = foreign-currency receipts go yellow so a person confirms the currency; 0 = no
  currency: "DKK"
};

/* Danish VAT is 25% of the net price, which is 20% of the gross total. */
RA.VAT_SHARE_OF_TOTAL = 0.20;

/*
 * OCR languages. Tesseract reads only the languages it is given, and every extra
 * language makes reading slower and downloads another 1-4 MB the first time.
 * The default covers Denmark and its neighbours; more can be ticked in Settings.
 */
RA.OCR_LANGUAGES = [
  ["dan", "Danish"], ["eng", "English"], ["deu", "German"], ["swe", "Swedish"], ["nor", "Norwegian"],
  ["fin", "Finnish"], ["isl", "Icelandic"], ["nld", "Dutch"], ["fra", "French"], ["spa", "Spanish"],
  ["ita", "Italian"], ["por", "Portuguese"], ["pol", "Polish"], ["ces", "Czech"], ["slk", "Slovak"],
  ["hun", "Hungarian"], ["ron", "Romanian"], ["hrv", "Croatian"], ["slv", "Slovenian"], ["lit", "Lithuanian"],
  ["lav", "Latvian"], ["est", "Estonian"], ["tur", "Turkish"], ["ell", "Greek"], ["rus", "Russian"], ["ukr", "Ukrainian"]
];
RA.DEFAULT_OCR_LANGUAGES = ["dan", "eng", "deu", "swe", "nor"];

/* Tesseract settings. PSM 4 = "single column of text of variable sizes", which suits receipts. */
RA.OCR = {
  languages: RA.DEFAULT_OCR_LANGUAGES.slice(),
  pageSegMode: "4"
};

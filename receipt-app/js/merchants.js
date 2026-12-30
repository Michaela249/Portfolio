/*
 * merchants.js — which store belongs to which category.
 *
 * name:     how the merchant is shown in the app
 * aliases:  text to look for on the receipt (old and new store names both count:
 *           receipts and store signs keep old names for years)
 * category: id from config.js
 * mixed:    the store sells several kinds of things (fuel stations, hypermarkets);
 *           keywords on the receipt decide, otherwise the receipt goes yellow
 * exact:    alias is short, so it must appear as a whole word (avoids "OK" matching "BOOK")
 *
 * Add stores at the bottom of the list, or teach the app a new store from the
 * review screen ("Remember this store") — those are saved in your browser.
 */
var RA = (typeof globalThis !== "undefined" ? globalThis : window).RA;

RA.MERCHANTS = [
  // ---- Groceries & office refreshments ----
  // Salling Group
  // "netto" is also a common word (net amount), so the store only counts at the start of a line.
  { name: "Netto", aliases: ["Netto"], category: "groceries", start: true },
  { name: "føtex", aliases: ["føtex", "fotex", "foetex", "føtex food"], category: "groceries" },
  { name: "Bilka", aliases: ["Bilka"], category: "groceries" },
  { name: "Salling", aliases: ["Salling"], category: "groceries" },
  // Coop (Kvickly/SuperBrugsen/Irma/Fakta names still appear on receipts)
  { name: "Kvickly", aliases: ["Kvickly"], category: "groceries" },
  { name: "SuperBrugsen", aliases: ["SuperBrugsen", "Super Brugsen"], category: "groceries" },
  { name: "Dagli'Brugsen", aliases: ["Dagli'Brugsen", "Dagli Brugsen", "DagliBrugsen"], category: "groceries" },
  { name: "Brugsen", aliases: ["Brugsen", "LokalBrugsen"], category: "groceries" },
  { name: "Coop 365", aliases: ["365discount", "365 discount", "Coop 365", "Coop365"], category: "groceries" },
  { name: "Fakta", aliases: ["Fakta"], category: "groceries" },
  { name: "Irma", aliases: ["Irma"], category: "groceries", exact: true },
  { name: "Coop", aliases: ["Coop"], category: "groceries", exact: true },
  // Reitan
  { name: "REMA 1000", aliases: ["REMA 1000", "REMA1000", "Rema"], category: "groceries" },
  { name: "7-Eleven", aliases: ["7-Eleven", "7 Eleven", "7Eleven", "Seven Eleven"], category: "groceries" },
  // Lidl
  { name: "Lidl", aliases: ["Lidl"], category: "groceries" },
  // Dagrofa
  { name: "Meny", aliases: ["Meny"], category: "groceries", exact: true },
  { name: "SPAR", aliases: ["SPAR"], category: "groceries", exact: true },
  { name: "Min Købmand", aliases: ["Min Købmand", "Min Kobmand"], category: "groceries" },
  { name: "Let-Køb", aliases: ["Let-Køb", "Let Køb", "LetKøb"], category: "groceries" },
  { name: "ABC Lavpris", aliases: ["ABC Lavpris", "ABCLavpris"], category: "groceries" },
  // Independent and online
  { name: "Løvbjerg", aliases: ["Løvbjerg", "Lovbjerg"], category: "groceries" },
  { name: "Liva Stormarked", aliases: ["Liva Stormarked", "Liva"], category: "groceries" },
  { name: "Nemlig.com", aliases: ["Nemlig.com", "Nemlig"], category: "groceries" },
  { name: "Aldi", aliases: ["Aldi"], category: "groceries", exact: true },
  // Common supermarkets abroad (business trips)
  { name: "REWE", aliases: ["REWE"], category: "groceries", exact: true },
  { name: "EDEKA", aliases: ["EDEKA"], category: "groceries" },
  { name: "Kaufland", aliases: ["Kaufland"], category: "groceries" },
  { name: "Penny", aliases: ["Penny Markt"], category: "groceries" },
  { name: "ICA", aliases: ["ICA"], category: "groceries", exact: true },
  { name: "Willys", aliases: ["Willys"], category: "groceries" },
  { name: "Hemköp", aliases: ["Hemköp", "Hemkop"], category: "groceries" },
  { name: "Kiwi", aliases: ["Kiwi"], category: "groceries", exact: true },
  { name: "Bunnpris", aliases: ["Bunnpris"], category: "groceries" },
  { name: "Biedronka", aliases: ["Biedronka"], category: "groceries" },
  { name: "Carrefour", aliases: ["Carrefour"], category: "groceries" },
  { name: "Tesco", aliases: ["Tesco"], category: "groceries" },
  { name: "Sainsbury's", aliases: ["Sainsbury's", "Sainsburys"], category: "groceries" },
  { name: "Albert Heijn", aliases: ["Albert Heijn"], category: "groceries" },
  { name: "Billa", aliases: ["Billa"], category: "groceries", exact: true },
  // Bakeries
  { name: "Lagkagehuset", aliases: ["Lagkagehuset"], category: "groceries" },
  { name: "Ole & Steen", aliases: ["Ole & Steen", "Ole og Steen", "Ole&Steen"], category: "groceries" },
  { name: "Emmerys", aliases: ["Emmerys", "Emmery's"], category: "groceries" },

  // ---- Meals & restaurants ----
  { name: "McDonald's", aliases: ["McDonald's", "McDonalds", "Mc Donald"], category: "meals" },
  { name: "Burger King", aliases: ["Burger King"], category: "meals" },
  { name: "Max Burgers", aliases: ["Max Burgers", "MAX Hamburgare"], category: "meals" },
  { name: "Sunset Boulevard", aliases: ["Sunset Boulevard"], category: "meals" },
  { name: "Joe & the Juice", aliases: ["Joe & the Juice", "Joe and the Juice", "JOE&THEJUICE"], category: "meals" },
  { name: "Espresso House", aliases: ["Espresso House"], category: "meals" },
  { name: "Starbucks", aliases: ["Starbucks"], category: "meals" },
  { name: "Wolt", aliases: ["Wolt"], category: "meals" },
  { name: "Just Eat", aliases: ["Just Eat", "JustEat"], category: "meals" },

  // ---- Public transport ----
  { name: "DSB", aliases: ["DSB"], category: "public", exact: true },
  { name: "Rejsekort", aliases: ["Rejsekort"], category: "public" },
  { name: "Movia", aliases: ["Movia"], category: "public" },
  { name: "FynBus", aliases: ["FynBus", "Fyn Bus"], category: "public" },
  { name: "Midttrafik", aliases: ["Midttrafik"], category: "public" },
  { name: "Sydtrafik", aliases: ["Sydtrafik"], category: "public" },
  { name: "Nordjyllands Trafikselskab", aliases: ["Nordjyllands Trafikselskab"], category: "public" },
  { name: "BAT", aliases: ["BAT Bornholm", "Bornholms Trafik"], category: "public" },
  { name: "Arriva", aliases: ["Arriva"], category: "public" },
  { name: "Metro", aliases: ["Metroselskabet", "Metro Service"], category: "public" },
  { name: "Letbane", aliases: ["Letbane", "Letbanen", "Odense Letbane", "Aarhus Letbane"], category: "public" },
  { name: "FlixBus", aliases: ["FlixBus", "Flix Bus", "Flix SE", "flixcz", "flixbus.sk", "flixbus.dk"], category: "public" },
  { name: "Kombardo", aliases: ["Kombardo"], category: "public" },

  // ---- Taxi & ride services ----
  { name: "Dantaxi", aliases: ["Dantaxi", "Dan Taxi"], category: "taxi" },
  { name: "Taxa 4x35", aliases: ["Taxa 4x35", "4x35", "TAXA"], category: "taxi" },
  { name: "Uber", aliases: ["Uber"], category: "taxi", exact: true },
  { name: "Bolt", aliases: ["Bolt"], category: "taxi", exact: true },
  { name: "Viggo", aliases: ["Viggo"], category: "taxi" },

  // ---- Fuel & EV charging (fuel stations also sell food: mixed) ----
  { name: "Circle K", aliases: ["Circle K", "CircleK"], category: "fuel", mixed: true },
  { name: "Q8", aliases: ["Q8"], category: "fuel", mixed: true, exact: true },
  { name: "F24", aliases: ["F24"], category: "fuel", exact: true },
  { name: "OK", aliases: ["OK Benzin", "OK Plus", "OK a.m.b.a"], category: "fuel", mixed: true },
  { name: "Shell", aliases: ["Shell"], category: "fuel", mixed: true, exact: true },
  { name: "Ingo", aliases: ["Ingo"], category: "fuel", exact: true },
  { name: "Uno-X", aliases: ["Uno-X", "UnoX", "Uno X"], category: "fuel" },
  { name: "Go'on", aliases: ["Go'on", "Goon"], category: "fuel", exact: true },
  { name: "Clever", aliases: ["Clever"], category: "fuel", exact: true },
  { name: "E.ON Drive", aliases: ["E.ON", "EON Drive"], category: "fuel" },
  { name: "Ionity", aliases: ["Ionity"], category: "fuel" },
  { name: "Monta", aliases: ["Monta"], category: "fuel", exact: true },
  { name: "Spirii", aliases: ["Spirii"], category: "fuel" },
  { name: "Tesla Supercharger", aliases: ["Supercharger", "Tesla"], category: "fuel" },

  // ---- Parking ----
  { name: "EasyPark", aliases: ["EasyPark", "Easy Park"], category: "parking" },
  { name: "ParkZone", aliases: ["ParkZone", "Park Zone"], category: "parking" },
  { name: "ParkMan", aliases: ["ParkMan", "Park Man"], category: "parking" },
  { name: "APCOA", aliases: ["APCOA"], category: "parking" },
  { name: "Q-Park", aliases: ["Q-Park", "QPark"], category: "parking" },
  { name: "ParkPark", aliases: ["ParkPark"], category: "parking" },
  { name: "OnePark", aliases: ["OnePark", "One Park"], category: "parking" },
  { name: "Europark", aliases: ["Europark"], category: "parking" },

  // ---- Bridges, tolls & ferries ----
  { name: "Storebæltsbroen", aliases: ["Storebælt", "Storebaelt", "Sund & Bælt", "Sund og Bælt"], category: "tolls" },
  { name: "Øresundsbron", aliases: ["Øresundsbron", "Oresundsbron", "Øresundsbro"], category: "tolls" },
  { name: "BroBizz", aliases: ["BroBizz", "Bro Bizz"], category: "tolls" },
  { name: "Molslinjen", aliases: ["Molslinjen"], category: "tolls" },
  { name: "Scandlines", aliases: ["Scandlines"], category: "tolls" },
  { name: "Alslinjen", aliases: ["Alslinjen"], category: "tolls" },
  { name: "Fanølinjen", aliases: ["Fanølinjen", "Fanolinjen"], category: "tolls" },

  // ---- Car rental & car sharing ----
  { name: "Hertz", aliases: ["Hertz"], category: "carrental" },
  { name: "Avis", aliases: ["Avis Budget", "Avis Rent"], category: "carrental" },
  { name: "Europcar", aliases: ["Europcar"], category: "carrental" },
  { name: "Sixt", aliases: ["Sixt"], category: "carrental", exact: true },
  { name: "GreenMobility", aliases: ["GreenMobility", "Green Mobility"], category: "carrental" },

  // ---- Flights ----
  { name: "SAS", aliases: ["Scandinavian Airlines", "flysas"], category: "flights" },
  { name: "Norwegian", aliases: ["Norwegian Air"], category: "flights" },
  { name: "Flight Network", aliases: ["flight network", "flightnetwork", "Rejsegruppen"], category: "flights" },
  { name: "Icelandair", aliases: ["Icelandair"], category: "flights" },
  { name: "Ryanair", aliases: ["Ryanair"], category: "flights" },
  { name: "easyJet", aliases: ["easyJet"], category: "flights" },
  { name: "Wizz Air", aliases: ["Wizz Air", "WizzAir"], category: "flights" },
  { name: "KLM", aliases: ["KLM"], category: "flights", exact: true },
  { name: "Lufthansa", aliases: ["Lufthansa"], category: "flights" },

  // ---- Accommodation ----
  { name: "Scandic", aliases: ["Scandic"], category: "accommodation" },
  { name: "Comwell", aliases: ["Comwell"], category: "accommodation" },
  { name: "Radisson", aliases: ["Radisson"], category: "accommodation" },
  { name: "Hilton", aliases: ["Hilton"], category: "accommodation" },
  { name: "Best Western", aliases: ["Best Western"], category: "accommodation" },
  { name: "Zleep", aliases: ["Zleep"], category: "accommodation" },
  { name: "Cabinn", aliases: ["Cabinn"], category: "accommodation" },
  { name: "Airbnb", aliases: ["Airbnb"], category: "accommodation" },
  { name: "Booking.com", aliases: ["Booking.com"], category: "accommodation" },

  // ---- Office supplies & stationery ----
  { name: "Bog & idé", aliases: ["Bog & idé", "Bog & ide", "Bog og idé", "Bog&idé"], category: "office" },
  { name: "Lyreco", aliases: ["Lyreco"], category: "office" },
  { name: "Lomax", aliases: ["Lomax"], category: "office" },
  { name: "Flying Tiger", aliases: ["Flying Tiger", "Tiger Copenhagen"], category: "office" },
  { name: "Søstrene Grene", aliases: ["Søstrene Grene", "Sostrene Grene"], category: "office" },
  { name: "Panduro", aliases: ["Panduro"], category: "office" },

  // ---- IT & electronics ----
  { name: "Elgiganten", aliases: ["Elgiganten"], category: "it" },
  { name: "Power", aliases: ["POWER A/S", "Power.dk"], category: "it" },
  { name: "Proshop", aliases: ["Proshop"], category: "it" },
  { name: "Apple", aliases: ["Apple Store", "Apple Retail"], category: "it" },
  { name: "Computersalg", aliases: ["Computersalg"], category: "it" },

  // ---- Software & subscriptions ----
  { name: "Microsoft", aliases: ["Microsoft"], category: "software" },
  { name: "Adobe", aliases: ["Adobe"], category: "software" },
  { name: "Google", aliases: ["Google Workspace", "Google Cloud", "Google Ireland"], category: "software" },
  { name: "Zoom", aliases: ["Zoom Video"], category: "software" },
  { name: "Dropbox", aliases: ["Dropbox"], category: "software" },
  { name: "Anthropic", aliases: ["Anthropic"], category: "software" },
  { name: "LinkedIn", aliases: ["LinkedIn"], category: "software" },

  // ---- Phone & internet ----
  { name: "YouSee", aliases: ["YouSee"], category: "phone" },
  { name: "Telenor", aliases: ["Telenor"], category: "phone" },
  { name: "Telia", aliases: ["Telia"], category: "phone", exact: true },
  { name: "3", aliases: ["Hi3G", "3.dk"], category: "phone", exact: true },
  { name: "Hiper", aliases: ["Hiper"], category: "phone" },
  { name: "Oister", aliases: ["Oister"], category: "phone" },
  { name: "CBB", aliases: ["CBB Mobil"], category: "phone" },
  { name: "Lebara", aliases: ["Lebara"], category: "phone" },

  // ---- Utilities & rent ----
  { name: "Norlys", aliases: ["Norlys"], category: "utilities" },
  { name: "Andel Energi", aliases: ["Andel Energi"], category: "utilities" },
  { name: "Energi Fyn", aliases: ["Energi Fyn"], category: "utilities" },
  { name: "Fjernvarme Fyn", aliases: ["Fjernvarme Fyn"], category: "utilities" },
  { name: "HOFOR", aliases: ["HOFOR"], category: "utilities" },
  { name: "VandCenter Syd", aliases: ["VandCenter Syd", "Vandcenter"], category: "utilities" },

  // ---- Postage & shipping ----
  { name: "PostNord", aliases: ["PostNord", "Post Nord"], category: "postage" },
  { name: "GLS", aliases: ["GLS"], category: "postage", exact: true },
  { name: "DAO", aliases: ["DAO"], category: "postage", exact: true },
  { name: "Bring", aliases: ["Bring"], category: "postage", exact: true },
  { name: "UPS", aliases: ["UPS"], category: "postage", exact: true },
  { name: "DHL", aliases: ["DHL"], category: "postage", exact: true },

  // ---- Training, books & conferences ----
  { name: "Saxo", aliases: ["Saxo.com", "Saxo"], category: "training", exact: true },
  { name: "Academic Books", aliases: ["Academic Books"], category: "training" },

  // ---- Repairs, maintenance & tools ----
  { name: "Bauhaus", aliases: ["Bauhaus"], category: "repairs" },
  { name: "Silvan", aliases: ["Silvan"], category: "repairs" },
  { name: "jem & fix", aliases: ["jem & fix", "jem og fix", "jem&fix"], category: "repairs" },
  { name: "Harald Nyborg", aliases: ["Harald Nyborg"], category: "repairs" },
  { name: "XL-BYG", aliases: ["XL-BYG", "XL BYG"], category: "repairs" },
  { name: "STARK", aliases: ["STARK"], category: "repairs", exact: true },
  { name: "Bygma", aliases: ["Bygma"], category: "repairs" },

  // ---- Second-hand / charity shops: they sell everything, so the receipt's lines decide ----
  { name: "Røde Kors", aliases: ["Røde Kors", "Rode Kors", "Røde Kors Butik"], category: "uncategorised", mixed: true },
  { name: "Kirkens Korshær", aliases: ["Kirkens Korshær", "Kirkens Korshaer"], category: "uncategorised", mixed: true },
  { name: "Blå Kors", aliases: ["Blå Kors", "Bla Kors"], category: "uncategorised", mixed: true },
  { name: "Frelsens Hær", aliases: ["Frelsens Hær", "Frelsens Haer"], category: "uncategorised", mixed: true },

  // ---- Gifts & flowers ----
  { name: "Interflora", aliases: ["Interflora"], category: "gifts" },

  // ---- Pharmacy & first aid ----
  { name: "Apotek", aliases: ["Apotek", "Apoteket"], category: "pharmacy" },
  { name: "Matas", aliases: ["Matas"], category: "pharmacy" }
];

/*
 * Keywords that decide the category when the store is unknown or "mixed".
 * Checked in this order; the first group with a match wins.
 */
RA.CATEGORY_KEYWORDS = [
  { category: "fuel",          words: ["blyfri", "benzin", "diesel", "miles 95", "e10", "brændstof", "kwh", "ladning", "opladning", "ladestander"] },
  { category: "parking",       words: ["parkering", "p-billet", "p-afgift", "p-plads", "parkeringsafgift"] },
  { category: "tolls",         words: ["bropassage", "brobizz", "overfart", "færge", "vejafgift", "toll", "vignet"] },
  { category: "accommodation", words: ["hotel", "overnatning", "værelse", "check-in"] },
  { category: "public",        words: ["billet", "pendlerkort", "zone", "zones", "zoner", "rejsekort", "passenger", "passager"] },
  { category: "taxi",          words: ["taxa", "taxi", "vognnummer", "vogn nr"] },
  { category: "meals",         words: ["restaurant", "café", "cafe", "pizzeria", "sushi", "burger", "kebab", "bistro", "brasserie", "servering", "drikkepenge", "kuvert"] },
  // ("pakke" and "forsendelse" are left out: they appear on every online order as shipping lines)
  { category: "postage",       words: ["porto", "frimærke", "frimærker", "pakkelabel"] },
  { category: "repairs",       words: ["værktøj", "værktoj", "skrue", "skruer", "søm", "beslag", "maling", "pensel"] },
  { category: "training",      words: ["kursus", "konference", "seminar", "kursusgebyr"] },
  { category: "flights",       words: ["flybillet", "boarding", "lufthavn", "airport"] }
];

/* Lines on a receipt that need a human to look, whatever the category. */
RA.FLAG_KEYWORDS = [
  { flag: "Alcohol on receipt", words: ["øl", "vin", "rødvin", "hvidvin", "rosé", "cava", "prosecco", "champagne", "spiritus", "vodka", "gin", "whisky", "rom", "snaps", "tuborg", "carlsberg", "heineken", "cocktail"] },
  { flag: "Tobacco on receipt", words: ["cigaretter", "cigaret", "tobak", "snus", "marlboro", "prince", "nikotin"] },
  { flag: "Gift card on receipt", words: ["gavekort", "gift card"] }
];

/* ECON — colony cylinder economy model for the UC Cislunar Plot.
 *
 * Part 1 (MODEL) is pure arithmetic with no DOM, so node can test it.
 * Part 2 (UI) injects an overlay view + a ECON button into the view rail.
 * Nothing here touches the existing views; the overlay sits on top of .stage.
 *
 * Every constant carries a confidence letter in the Method section:
 *   H = geometry/physics, M = canon-anchored, L = my assumption.
 */
(function (root) {
  "use strict";

  /* ======================================================================
     PART 1 — MODEL
     ==================================================================== */

  var G = {
    RADIUS_KM: 3.2, // Island 3: 6.4 km diameter
    LENGTH_KM: 32,
    KCAL_PER_DAY: 2200, // adult maintenance intake
    SOLAR_W_M2: 1361,
    PV_EFF: 0.22,
    PV_DUTY: 0.9, // little eclipse at the L-points
    AIR_KG_PER_M3: 1.2,
    AIR_LEAK_PER_YR: 2e-5, // hull leakage, fraction of air mass
    THROUGHPUT_KG_DAY: 30, // water+food+O2 cycled per person
    FUSION_EFF: 0.5, // thermal -> electric
    HE3_J_PER_KG: 5.85e14, // D-He3 energy per kg He-3
    IND_KT_PER_GW: 30, // industrial metal throughput
    SEC_PER_YR: 3.156e7,
    RING_R_KM: 14.35, // UC canon: dome farms in a ring of this radius
    RING_BAND_KM: 2, // radial width of one ring deck (assumption)
  };
  // land = half the inner surface (3 land strips of 3 windows/land)
  G.LAND_M2 = Math.PI * G.RADIUS_KM * 2 * G.LENGTH_KM * 0.5 * 1e6;
  G.VOLUME_M3 = Math.PI * G.RADIUS_KM * G.RADIUS_KM * G.LENGTH_KM * 1e9;
  G.AIR_KG = G.VOLUME_M3 * G.AIR_KG_PER_M3;
  // planted area of ONE ring deck, m2
  G.RING_DECK_M2 = Math.PI * 2 * G.RING_R_KM * G.RING_BAND_KM * 1e6;
  // tonnes of He-3 per year per GW of electric output
  G.HE3_T_PER_GWE =
    ((1e9 / G.FUSION_EFF) * G.SEC_PER_YR) / G.HE3_J_PER_KG / 1000;

  var ARCH = {
    agri: {
      name: "Agricultural",
      short: "AGRI",
      pop: 1.2,
      farm: 85,
      ring: 2,
      yld: 25,
      diet: 1.0,
      kw: 3,
      ind: 3,
      solar: 30,
      recycle: 90,
      closure: 99.5,
      gdp: 25,
      tax: 18,
    },
    ind: {
      name: "Industrial",
      short: "INDUSTRIAL",
      pop: 4,
      farm: 0,
      ring: 2,
      yld: 25,
      diet: 1.0,
      kw: 3,
      ind: 40,
      solar: 15,
      recycle: 90,
      closure: 99.5,
      gdp: 55,
      tax: 18,
    },
    res: {
      name: "Residential",
      short: "RESIDENTIAL",
      pop: 10,
      farm: 0,
      ring: 5,
      yld: 25,
      diet: 1.0,
      kw: 3,
      ind: 4,
      solar: 20,
      recycle: 90,
      closure: 99.5,
      gdp: 40,
      tax: 18,
    },
  };

  var SIDE = {
    nA: 4,
    nI: 3,
    nR: 3,
    imp: 0,
    ships: 3, // Jupitris-class carriers serving this Side
    load: 28, // t of He-3 per carrier per round trip (assumption)
    trip: 3, // round trip, years (mechabay: about three years)
    stock: 1, // stockpile, years of burn
    cut: false, // fleet cut off (blockade, convoy loss)
    mass: 6,
    embargo: false,
  };

  function clone(o) {
    return JSON.parse(JSON.stringify(o));
  }

  // One cylinder. p.pop is in millions, p.farm/solar/recycle/closure/tax in %,
  // p.gdp in thousand USD per person, p.kw in kW per person, p.ind in GW.
  function cylinder(p) {
    var pop = p.pop * 1e6;
    var kcalNeed = pop * G.KCAL_PER_DAY * p.diet;
    var interiorM2 = G.LAND_M2 * (p.farm / 100);
    var kcalProd = (interiorM2 + p.ring * G.RING_DECK_M2) * p.yld;
    var perPersonKcal = G.KCAL_PER_DAY * p.diet;
    var r = {
      pop: pop,
      kcalNeed: kcalNeed,
      kcalProd: kcalProd,
      selfSuff: kcalNeed > 0 ? kcalProd / kcalNeed : 0,
      peopleFedOwn: kcalProd / perPersonKcal,
      landPerPerson: perPersonKcal / p.yld, // m2
      // ring decks needed if the interior farmland were all there is besides the ring
      decksNeeded: Math.max(0, kcalNeed / p.yld - interiorM2) / G.RING_DECK_M2,
      ringKm2: (p.ring * G.RING_DECK_M2) / 1e6,
      plantedKm2: (interiorM2 + p.ring * G.RING_DECK_M2) / 1e6,
      surplusPeople: kcalProd / perPersonKcal - pop,
    };
    // power
    r.demandGW = (pop * p.kw) / 1e6 + p.ind;
    r.solarGW = (r.demandGW * p.solar) / 100;
    r.fusionGW = r.demandGW - r.solarGW;
    r.he3T = r.fusionGW * G.HE3_T_PER_GWE;
    r.solarKm2 =
      (r.solarGW * 1e9) / (G.SOLAR_W_M2 * G.PV_EFF * G.PV_DUTY) / 1e6;
    // mass flows, kt per year
    var metalDemand = (((pop * 0.3) / 1e6) * 1e3) / 1e3; // placeholder replaced below
    metalDemand = (pop * 300) / 1e6 + p.ind * G.IND_KT_PER_GW; // 300 kg/person
    r.metalDemandKt = metalDemand;
    r.metalNetKt = metalDemand * (1 - p.recycle / 100);
    r.volKt =
      (pop * G.THROUGHPUT_KG_DAY * (1 - p.closure / 100) * 365) / 1e6 +
      (G.AIR_KG * G.AIR_LEAK_PER_YR) / 1e6;
    r.massKt = r.metalNetKt + r.volKt;
    // money, billions of USD
    r.gdpB = (pop * p.gdp * 1e3) / 1e9;
    r.burdenB = (r.gdpB * p.tax) / 100;
    r.retainedK = p.gdp * (1 - p.tax / 100);
    r.flags = cylFlags(p, r);
    return r;
  }

  function cylFlags(p, r) {
    var f = [];
    if (r.decksNeeded > 10) {
      f.push([
        "warn",
        "Needs " + r.decksNeeded.toFixed(1) + " ring decks at this yield; implausible",
      ]);
    } else if (r.selfSuff < 0.5) {
      f.push([
        "bad",
        "Food: grows " + Math.round(r.selfSuff * 100) + "% of its own",
      ]);
    } else if (r.selfSuff < 1) {
      f.push([
        "warn",
        "Food: grows " + Math.round(r.selfSuff * 100) + "% of its own",
      ]);
    } else {
      f.push(["ok", "Food: surplus feeds " + fmtN(r.surplusPeople) + " more"]);
    }
    if (p.tax >= 22)
      f.push(["warn", "Fiscal stress: " + p.tax + "% of GDP leaves"]);
    else f.push(["ok", "Fiscal: " + p.tax + "% of GDP to Federation + debt"]);
    if (r.solarKm2 > 150)
      f.push([
        "warn",
        "Solar field " + Math.round(r.solarKm2) + " km2 outside hull",
      ]);
    return f;
  }

  // A Side built from N cylinders of each kind plus external trade.
  function side(cyl, g) {
    var n = { agri: g.nA, ind: g.nI, res: g.nR };
    var t = {
      pop: 0,
      need: 0,
      prod: 0,
      he3: 0,
      massKt: 0,
      gdpB: 0,
      burdenB: 0,
    };
    ["agri", "ind", "res"].forEach(function (k) {
      t.pop += n[k] * cyl[k].pop;
      t.need += n[k] * cyl[k].kcalNeed;
      t.prod += n[k] * cyl[k].kcalProd;
      t.he3 += n[k] * cyl[k].he3T;
      t.massKt += n[k] * cyl[k].massKt;
      t.gdpB += n[k] * cyl[k].gdpB;
      t.burdenB += n[k] * cyl[k].burdenB;
    });
    t.selfSuff = t.need > 0 ? t.prod / t.need : 0;
    t.imports = g.embargo ? 0 : (t.need * g.imp) / 100;
    t.cover = t.need > 0 ? (t.prod + t.imports) / t.need : 0;
    // farm cylinders needed to feed the non-agri cylinders without imports
    var urbanNeed = n.ind * cyl.ind.kcalNeed + n.res * cyl.res.kcalNeed;
    var urbanProd = n.ind * cyl.ind.kcalProd + n.res * cyl.res.kcalProd;
    var perAgri = cyl.agri.kcalProd - cyl.agri.kcalNeed;
    t.agriNeeded =
      perAgri > 0 ? Math.max(0, (urbanNeed - urbanProd) / perAgri) : Infinity;
    // farm cylinders per city cylinder (I + R) at current settings
    var cities = n.ind + n.res;
    t.supportRatio = cities > 0 ? t.agriNeeded / cities : 0;
    t.he3Supply = g.cut ? 0 : (g.ships * g.load) / g.trip; // t/yr delivered
    t.he3Cover = t.he3 > 0 ? t.he3Supply / t.he3 : Infinity;
    t.gapYears = g.ships > 0 ? g.trip / g.ships : Infinity; // between arrivals
    t.runwayMonths = g.stock * 12; // stockpile, if deliveries stop
    t.massCover = t.massKt > 0 ? (g.mass * 1000) / t.massKt : Infinity;
    t.flags = sideFlags(g, t, n);
    return t;
  }

  function sideFlags(g, t, n) {
    var f = [];
    if (t.cover < 0.9)
      f.push([
        "bad",
        "Food: " +
          pct(t.cover) +
          " covered" +
          (g.embargo ? " under embargo" : " incl. imports") +
          "; short the food for " +
          fmtN(Math.max(0, (t.need - t.prod - t.imports) / G.KCAL_PER_DAY)) +
          " people",
      ]);
    else if (t.cover < 1)
      f.push(["warn", "Food: " + pct(t.cover) + " covered; thin margin"]);
    else
      f.push([
        "ok",
        "Food: " +
          pct(t.cover) +
          " covered" +
          (g.embargo ? " with no imports" : ""),
      ]);
    if (g.cut) {
      var m = t.runwayMonths;
      f.push([
        m < 12 ? "bad" : m < 24 ? "warn" : "ok",
        "Fleet cut: stockpile covers " + Math.round(m) + " months of burn",
      ]);
    } else if (t.he3Cover < 1) {
      f.push([
        "bad",
        "Fleet delivers " + t.he3Supply.toFixed(1) + " t/yr, burn " + t.he3.toFixed(1),
      ]);
    } else if (t.he3Cover < 1.15) {
      f.push([
        "warn",
        "Fleet delivers " + t.he3Supply.toFixed(1) + " t/yr, burn " + t.he3.toFixed(1) + ", thin margin",
      ]);
    } else {
      f.push([
        "ok",
        "Fleet delivers " + t.he3Supply.toFixed(1) + " t/yr, burn " + t.he3.toFixed(1),
      ]);
    }
    if (!g.cut && isFinite(t.gapYears) && g.stock < t.gapYears) {
      f.push([
        "warn",
        "Carriers arrive every " + t.gapYears.toFixed(1) + " yr; stockpile is " + g.stock + " yr",
      ]);
    }
    if (t.massCover < 1)
      f.push([
        "bad",
        "Metals + volatiles: need " +
          (t.massKt / 1000).toFixed(1) +
          " Mt/yr, supply " +
          g.mass,
      ]);
    else if (t.massCover < 1.15)
      f.push([
        "warn",
        "Metals + volatiles: need " +
          (t.massKt / 1000).toFixed(1) +
          " Mt/yr, thin margin",
      ]);
    else
      f.push([
        "ok",
        "Metals + volatiles: need " +
          (t.massKt / 1000).toFixed(1) +
          " Mt/yr of " +
          g.mass,
      ]);
    if (isFinite(t.agriNeeded) && t.agriNeeded > n.agri) {
      f.push([
        "warn",
        "Farm cylinders: have " +
          n.agri +
          ", need " +
          t.agriNeeded.toFixed(1) +
          " to skip imports",
      ]);
    }
    return f;
  }

  function fmtN(v) {
    var a = Math.abs(v);
    if (!isFinite(v)) return "n/a";
    if (a >= 1e9) return (v / 1e9).toFixed(1) + "B";
    if (a >= 1e6) return (v / 1e6).toFixed(1) + "M";
    if (a >= 1e3) return (v / 1e3).toFixed(0) + "k";
    return String(Math.round(v));
  }
  function pct(x) {
    return Math.round(x * 100) + "%";
  }

  var MODEL = {
    G: G,
    ARCH: ARCH,
    SIDE: SIDE,
    cylinder: cylinder,
    side: side,
    fmtN: fmtN,
    pct: pct,
    clone: clone,
  };
  root.ECON_MODEL = MODEL;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = MODEL;
    return;
  }
  if (typeof document === "undefined") return;

  /* ======================================================================
     PART 2 — UI
     ==================================================================== */

  var CSS = [
    "#econ{position:absolute;inset:0;z-index:60;background:var(--void);overflow:auto;display:none;color:var(--ink)}",
    ".stage.ec-on #econ{display:block}",
    "#ec-exit{position:sticky;top:0;float:right;z-index:5;margin:0 0 8px 8px;padding:8px 14px;letter-spacing:.06em}",
    ".body:has(.stage.ec-on) > aside.readout, .body:has(.stage.ec-on) .viewrail{z-index:70 !important}",
    "#econ .ec-wrap{max-width:1180px;margin:0 auto;padding:16px 18px 80px}",
    "#econ h1{font:600 15px/1.2 var(--ui);letter-spacing:.14em;color:var(--phos);margin:0 0 4px;text-transform:uppercase}",
    "#econ h3{font:600 10px/1 var(--ui);letter-spacing:.2em;color:var(--phos);margin:22px 0 10px;text-transform:uppercase}",
    "#econ .ec-sub{font-size:11px;color:var(--ink-lo);margin:0 0 6px;max-width:80ch}",
    "#econ .ec-grid{display:grid;grid-template-columns:260px 1fr;gap:16px;align-items:start}",
    "#econ .ec-ctl{background:var(--hull);border:1px solid var(--rule-hi);padding:12px 14px;position:sticky;top:0}",
    "#econ .ec-seg{display:flex;gap:4px;margin-bottom:10px}",
    "#econ .ec-seg button.key{flex:1;padding:6px 2px;font-size:10px}",
    "#econ .ec-row{display:grid;grid-template-columns:1fr 62px;gap:2px 6px;align-items:center;margin-bottom:7px}",
    "#econ .ec-row>span{font-size:10px;color:var(--ink-lo);letter-spacing:.05em}",
    "#econ .ec-row>output{font-size:10px;color:var(--ink-hi);text-align:right;font-variant-numeric:tabular-nums}",
    "#econ .ec-row input[type=range]{grid-column:1/3;width:100%;min-width:0;accent-color:var(--phos);margin:0}",
    "#econ .ec-btns{display:flex;gap:6px;margin-top:10px}",
    "#econ .ec-cards{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}",
    "#econ .ec-card{background:var(--hull);border:1px solid var(--rule);padding:12px 14px;min-width:0}",
    "#econ .ec-card.sel{border-color:var(--phos)}",
    "#econ .ec-card h2{font:600 13px/1.2 var(--ui);letter-spacing:.08em;color:var(--ink-hi);margin:0 0 8px;text-transform:uppercase}",
    "#econ .ec-big{font:600 22px/1 var(--mono);color:var(--ink-hi);font-variant-numeric:tabular-nums}",
    "#econ .ec-bar{height:6px;background:var(--rule);margin:6px 0 8px;position:relative}",
    "#econ .ec-bar i{position:absolute;left:0;top:0;bottom:0;background:var(--phos)}",
    "#econ .ec-bar i.warn{background:var(--amber)}#econ .ec-bar i.bad{background:var(--rust)}",
    "#econ table.ec-t{width:100%;border-collapse:collapse;font-size:11px}",
    "#econ table.ec-t td,#econ table.ec-t th{padding:3px 0;border-top:1px solid var(--rule);text-align:left;font-weight:400}",
    "#econ table.ec-t th{font:500 9px/1 var(--ui);letter-spacing:.14em;color:var(--ink-xlo);text-transform:uppercase;border-top:0}",
    "#econ table.ec-t td.n,#econ table.ec-t th.n{text-align:right;font-variant-numeric:tabular-nums;color:var(--ink-hi)}",
    "#econ .ec-fl{margin:8px 0 0;padding:0;list-style:none;font-size:11px;line-height:1.4}",
    "#econ .ec-fl li{padding:3px 0 3px 12px;border-left:3px solid var(--rule-hi);margin-bottom:3px}",
    "#econ .ec-fl li.ok{border-left-color:var(--phos)}#econ .ec-fl li.warn{border-left-color:var(--amber);color:var(--amber)}",
    "#econ .ec-fl li.bad{border-left-color:var(--rust);color:#ff8a8a}",
    "#econ .ec-side{background:var(--hull);border:1px solid var(--rule);padding:12px 14px}",
    "#econ .ec-sg{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px 22px}",
    "#econ .ec-note{border:1px dashed var(--rule-hi);padding:8px 10px;margin:0 0 8px;font-size:11px;line-height:1.5;color:var(--ink)}",
    "#econ .ec-note b{color:var(--ink-hi);font-weight:600}",
    "#econ .ec-c{display:inline-block;min-width:14px;margin-right:6px;font:600 9px/1.3 var(--ui);text-align:center;border:1px solid var(--rule-hi);color:var(--ink-lo)}",
    "#econ .ec-c.H{color:var(--phos);border-color:var(--phos)}#econ .ec-c.M{color:#7fb2e0;border-color:#7fb2e0}",
    "#econ .ec-c.L{color:var(--amber);border-color:var(--amber);border-style:dashed}",
    "#econ .ec-ln{font-size:11px;line-height:1.55;margin:0 0 5px}",
    "#econ .ec-win{background:var(--hull);border:1px solid var(--rule);padding:12px 14px}",
    "#econ .ec-win canvas{display:block;width:100%;max-width:880px;height:auto;background:#000;border:1px solid var(--rule-hi)}",
    "#econ .ec-wc{max-width:880px;margin-top:10px;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px 18px}",
    "#econ label.ec-chk{display:flex;gap:8px;align-items:center;font-size:11px;color:var(--ink);margin:8px 0}",
    "@media (max-width:860px){#econ .ec-grid{grid-template-columns:1fr}#econ .ec-ctl{position:static}",
    "#econ .ec-cards{grid-template-columns:1fr}#econ .ec-sg{grid-template-columns:1fr}}",
  ].join("\n");

  // slider definitions: key, label, min, max, step, unit text, formatter
  var SL = [
    ["pop", "Population", 0.1, 30, 0.1, "M"],
    ["farm", "Interior land under crops", 0, 100, 1, "%"],
    ["ring", "Farm ring decks", 0, 12, 0.5, ""],
    ["yld", "Crop yield (edible kcal/m2/day)", 5, 60, 1, ""],
    ["diet", "Diet multiplier (1 = 2200 kcal)", 0.7, 1.6, 0.05, "x"],
    ["kw", "Power per person", 1, 8, 0.1, "kW"],
    ["ind", "Industrial load", 0, 120, 1, "GW"],
    ["solar", "Solar share of power", 0, 80, 1, "%"],
    ["recycle", "Metals recycled", 50, 99, 1, "%"],
    ["closure", "Air/water/food loop closure", 95, 99.9, 0.1, "%"],
    ["gdp", "Output per person", 5, 120, 1, "k$"],
    ["tax", "Federation tax + debt service", 0, 40, 1, "% GDP"],
  ];
  var SG = [
    ["nA", "Agricultural cylinders", 0, 40, 1, ""],
    ["nI", "Industrial cylinders", 0, 20, 1, ""],
    ["nR", "Residential cylinders", 0, 20, 1, ""],
    ["imp", "Food imported (Earth, Luna, other Sides)", 0, 60, 1, "% of need"],
    ["ships", "Jupitris-class carriers serving this Side", 0, 12, 1, ""],
    ["load", "He-3 per carrier per round trip", 5, 120, 1, "t"],
    ["trip", "Jupiter round trip", 1.5, 6, 0.5, "yr"],
    ["stock", "He-3 stockpile", 0, 5, 0.25, "yr of burn"],
    ["mass", "Metals + volatiles supply", 0, 20, 0.5, "Mt/yr"],
  ];

  var st = {
    w: { day: 1, h: 0.1, pitch: 14 },
    sel: "res",
    p: clone(ARCH),
    g: clone(SIDE),
    view: null,
  };
  var el = {};
  var wasNopanel = null;

  function $(s, r) {
    return (r || document).querySelector(s);
  }
  function h(tag, cls, html) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  }
  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
    });
  }

  function slider(def, get, set, after) {
    var row = h("div", "ec-row");
    var lab = h("span", null, esc(def[1]));
    var out = h("output");
    var inp = h("input");
    inp.type = "range";
    inp.min = def[2];
    inp.max = def[3];
    inp.step = def[4];
    function show() {
      var v = get();
      out.textContent =
        (def[4] < 1 ? Number(v).toFixed(def[4] < 0.1 ? 2 : 1) : Math.round(v)) +
        (def[5] ? " " + def[5] : "");
    }
    inp.addEventListener("input", function () {
      set(parseFloat(inp.value));
      show();
      after();
    });
    row.appendChild(lab);
    row.appendChild(out);
    row.appendChild(inp);
    row._sync = function () {
      inp.value = get();
      show();
    };
    row._sync();
    return row;
  }

  function buildControls() {
    el.ctlSliders.innerHTML = "";
    el.rows = [];
    SL.forEach(function (d) {
      var r = slider(
        d,
        function () {
          return st.p[st.sel][d[0]];
        },
        function (v) {
          st.p[st.sel][d[0]] = v;
        },
        render,
      );
      el.ctlSliders.appendChild(r);
      el.rows.push(r);
    });
    el.segBtns.forEach(function (b) {
      b.setAttribute("aria-pressed", b.dataset.k === st.sel ? "true" : "false");
    });
  }

  function buildSide() {
    el.sideCtl.innerHTML = "";
    el.sideRows = [];
    SG.forEach(function (d) {
      var r = slider(
        d,
        function () {
          return st.g[d[0]];
        },
        function (v) {
          st.g[d[0]] = v;
        },
        render,
      );
      el.sideCtl.appendChild(r);
      el.sideRows.push(r);
    });
    var lab = h("label", "ec-chk");
    var cb = h("input");
    cb.type = "checkbox";
    cb.checked = st.g.embargo;
    cb.addEventListener("change", function () {
      st.g.embargo = cb.checked;
      render();
    });
    lab.appendChild(cb);
    lab.appendChild(h("span", null, "Embargo: cut all food imports"));
    el.sideCtl.appendChild(lab);
    el.embargo = cb;
    var lab2 = h("label", "ec-chk");
    var cb2 = h("input");
    cb2.type = "checkbox";
    cb2.checked = st.g.cut;
    cb2.addEventListener("change", function () {
      st.g.cut = cb2.checked;
      render();
    });
    lab2.appendChild(cb2);
    lab2.appendChild(h("span", null, "Jupiter fleet cut off"));
    el.sideCtl.appendChild(lab2);
  }

  function cardHtml(k, r, p) {
    var a = ARCH[k];
    var cls = r.selfSuff >= 1 ? "" : r.selfSuff < 0.5 ? "bad" : "warn";
    var w = Math.min(100, r.selfSuff * 100);
    return (
      "<h2>" +
      esc(a.name) +
      "</h2>" +
      '<div class="ec-big">' +
      pct(r.selfSuff) +
      "</div>" +
      '<div class="ec-bar"><i class="' +
      cls +
      '" style="width:' +
      w +
      '%"></i></div>' +
      '<table class="ec-t"><tr><th>Line</th><th class="n">Value</th></tr>' +
      row("Population", fmtN(r.pop)) +
      row("Food land per person", Math.round(r.landPerPerson) + " m2") +
      row("People fed from own farms", fmtN(r.peopleFedOwn)) +
      row(
        "Ring decks needed to self-feed",
        r.decksNeeded.toFixed(1) + " (have " + st.p[k].ring + ")",
      ) +
      row("Power demand", r.demandGW.toFixed(1) + " GW") +
      row("He-3 burn", r.he3T.toFixed(2) + " t/yr") +
      row("Solar field", r.solarKm2.toFixed(0) + " km2") +
      row("Metals imported, net", fmtN(r.metalNetKt * 1e3) + " t/yr") +
      row("Volatile makeup", fmtN(r.volKt * 1e3) + " t/yr") +
      row("Output (GDP)", "$" + r.gdpB.toFixed(0) + "B") +
      row("Leaves as tax + debt", "$" + r.burdenB.toFixed(0) + "B") +
      "</table>" +
      '<ul class="ec-fl">' +
      r.flags
        .map(function (f) {
          return '<li class="' + f[0] + '">' + esc(f[1]) + "</li>";
        })
        .join("") +
      "</ul>"
    );
  }
  function row(a, b) {
    return "<tr><td>" + a + '</td><td class="n">' + b + "</td></tr>";
  }

  function render() {
    var cyl = {};
    ["agri", "ind", "res"].forEach(function (k) {
      cyl[k] = cylinder(st.p[k]);
    });
    var sys = side(cyl, st.g);
    ["agri", "ind", "res"].forEach(function (k) {
      el.cards[k].innerHTML = cardHtml(k, cyl[k], st.p[k]);
      el.cards[k].classList.toggle("sel", k === st.sel);
    });
    renderWindow();
    var t = sys;
    el.sideOut.innerHTML =
      '<div class="ec-sg"><table class="ec-t">' +
      '<tr><th>This Side</th><th class="n"></th></tr>' +
      row("Population", fmtN(t.pop)) +
      row("Food self-sufficiency", pct(t.selfSuff)) +
      row("Food coverage with trade", pct(t.cover)) +
      row(
        "Farm cylinders needed, no imports",
        isFinite(t.agriNeeded) ? t.agriNeeded.toFixed(1) : "n/a",
      ) +
      row(
        "Farm cylinders per city cylinder",
        isFinite(t.supportRatio) ? t.supportRatio.toFixed(2) : "n/a",
      ) +
      row("He-3 burn", t.he3.toFixed(1) + " t/yr") +
      row("Fleet delivery", t.he3Supply.toFixed(1) + " t/yr") +
      row("Gap between carrier arrivals", isFinite(t.gapYears) ? t.gapYears.toFixed(1) + " yr" : "n/a") +
      row(
        "Metals + volatiles needed",
        (t.massKt / 1000).toFixed(1) + " Mt/yr",
      ) +
      row("Output", "$" + (t.gdpB / 1000).toFixed(2) + "T") +
      row("Leaves as tax + debt", "$" + (t.burdenB / 1000).toFixed(2) + "T") +
      '</table><ul class="ec-fl">' +
      t.flags
        .map(function (f) {
          return '<li class="' + f[0] + '">' + esc(f[1]) + "</li>";
        })
        .join("") +
      "</ul></div>";
  }

  var NOTES = [
    [
      "Reading your map",
      [
        [
          "M",
          "<b>Farms are a ring, not the interior.</b> In O'Neill's Island Three and in UC canon the cylinder interior is living space and agriculture sits in a separate ring at the end of the colony. Every standard cylinder is meant to feed itself; the ring-deck count and crop yield decide whether it does. Cross-Side food is the 'imports' slider.",
        ],
        [
          "M",
          "<b>Side 3 is the industrial archetype.</b> It runs on mining and heavy industry. With ring farming covering food, an embargo mostly hits He-3, metals and volatiles. Cut the ring decks or yield to see where food becomes the weak point.",
        ],
        [
          "M",
          "<b>The Jupiter Energy Fleet is the power supply.</b> Fusion fuel is He-3 from Jupiter's atmosphere, hauled by Jupitris-class carriers (about 2 km long, 20 storage tanks, roughly a three-year round trip). It is a public corporation, and its ships are protected from attack by treaty even in wartime. Zeon ran its own carrier fleet for Side 3. Power is therefore a convoy problem: cut the fleet and the stockpile is all a Side has.",
        ],
        [
          "L",
          "<b>Which cylinder on your map is which archetype</b> is not fixed by canon. Use the population in each map popup against the Population row here to pick the nearest archetype.",
        ],
      ],
    ],
  ];
  var METHOD = [
    [
      "H",
      "Geometry: 6.4 x 32 km cylinder, land = half the inner surface = " +
        (G.LAND_M2 / 1e6).toFixed(1) +
        " km2, volume " +
        (G.VOLUME_M3 / 1e9).toFixed(0) +
        " km3.",
    ],
    [
      "H",
      "Fusion: D-He3 releases 5.85e14 J per kg of He-3. At 50% conversion that is " +
        G.HE3_T_PER_GWE.toFixed(3) +
        " t of He-3 per GW-electric-year.",
    ],
    [
      "M",
      "Agriculture is a separate ring (canon: dome farms in a ring of radius " +
        G.RING_R_KM +
        " km). One deck is " +
        (G.RING_DECK_M2 / 1e6).toFixed(0) +
        " km2 planted at a 2 km band. Radius is canon; band width and deck count are my assumptions.",
    ],
    [
      "L",
      "Crop yield of 25 edible kcal/m2/day. At that yield 10M people need about 880 km2 planted, roughly 5 decks. Range 5-60 in the slider. Default deck counts are set to meet the canon intent of self-sufficiency, so the real output is whether that deck count looks physically plausible.",
    ],
    [
      "L",
      "Power 3 kW/person, metals 300 kg/person/yr, industrial metal 30 kt/GW/yr, loop closure 99.5%, air leak 0.002%/yr. All assumptions.",
    ],
    [
      "L",
      "Money: output per person, Federation tax and construction debt as a share of GDP. Canon gives no numbers; this is for ratios between archetypes, not dollar values.",
    ],
    [
      "M",
      "Jupiter Energy Fleet: Jupitris-class carriers, 2 km long, 20 He-3 tanks, round trip about 3 years. Those figures are canon (Gundam Wiki, MechaBay).",
    ],
    [
      "L",
      "Cargo per carrier (28 t default) and carriers serving a Side are my assumptions; canon gives no tonnage. They are sized so the default fleet roughly covers the default Side. Liquid He-3 is about 0.08 t/m3, so a canon-size tank would hold far more than 28 t, which means the fleet is likely not supply-limited by tonnage in canon. Treat the supply side as a convoy and politics problem, not a tonnage one.",
    ],
    [
      "L",
      "Mass supply (metals + volatiles) is an invented default sized to roughly balance the default mix.",
    ],
    [
      "L",
      "Peacetime UC 0070s slice. No war mobilization, no colony drops, no ship production line.",
    ],
  ];

  function notesHtml() {
    var out = "";
    NOTES.forEach(function (n) {
      n[1].forEach(function (l) {
        out +=
          '<p class="ec-ln"><span class="ec-c ' +
          l[0] +
          '">' +
          l[0] +
          "</span>" +
          l[1] +
          "</p>";
      });
    });
    return out;
  }
  function methodHtml() {
    return METHOD.map(function (l) {
      return (
        '<p class="ec-ln"><span class="ec-c ' +
        l[0] +
        '">' +
        l[0] +
        "</span>" +
        esc(l[1]) +
        "</p>"
      );
    }).join("");
  }

  function goMap(sideText) {
    var b = $('#views button.key[data-view="top"]');
    if (b) b.click();
    if (!sideText) return;
    var sel = $("#jump");
    if (!sel) return;
    var re = new RegExp(sideText, "i");
    for (var i = 0; i < sel.options.length; i++) {
      if (re.test(sel.options[i].text) || re.test(sel.options[i].value)) {
        sel.selectedIndex = i;
        sel.dispatchEvent(new Event("change", { bubbles: true }));
        return;
      }
    }
  }

  /* ---- window view: a real ray cast inside the 6.4 x 32 km cylinder -------
     Three land strips alternate with three window strips. The land texture
     is procedural and driven by the selected archetype (interior farming,
     industrial load, population density). Schematic, not canon art. */
  function hs(a, b, c) {
    // integer hash -> [0,1); the sin-based version correlated across rows
    var k = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul(c | 0, 1274126177)) | 0;
    k = Math.imul(k ^ (k >>> 13), 1274126177);
    k = k ^ (k >>> 16);
    return (k >>> 0) / 4294967296;
  }
  function renderWindow() {
    if (!el.cv) return;
    var ctx = el.cv.getContext("2d");
    if (!ctx) return;
    var p = st.p[st.sel], w = st.w;
    var CW = el.cv.width, CH = el.cv.height;
    var W = 560, H = 300, X0 = (CW - W) >> 1, Y0 = (CH - H) >> 1;
    var img = ctx.createImageData(W, H), px = img.data;
    var R = G.RADIUS_KM, Lh = G.LENGTH_KM / 2, z0 = -Lh + 4;
    var oy = -(R - w.h);
    var pitch = (w.pitch * Math.PI) / 180, sp = Math.sin(pitch), cp = Math.cos(pitch);
    var tx = Math.tan((36 * Math.PI) / 180), ty = (tx * H) / W;
    var day = w.day;
    var farmF = p.farm / 100;
    var indF = Math.min(0.7, p.ind / 60) * (1 - farmF);
    var landKm2 = G.LAND_M2 / 1e6;
    var dens = (p.pop * 1e6) / (landKm2 * Math.max(0.15, 1 - farmF - indF));
    var bp = Math.max(0.2, Math.min(0.92, 0.2 + dens / 60000)); // building prob
    var fog = [20 + 130 * day, 26 + 159 * day, 40 + 185 * day];
    var x, y, i = 0;
    for (y = 0; y < H; y++) {
      var v = 1 - (2 * (y + 0.5)) / H;
      for (x = 0; x < W; x++, i += 4) {
        var u = (2 * (x + 0.5)) / W - 1;
        // ray: forward tilted up by pitch, +x right
        var dx = u * tx;
        var dy = sp + v * ty * cp;
        var dz = cp - v * ty * sp;
        var n = Math.sqrt(dx * dx + dy * dy + dz * dz);
        dx /= n; dy /= n; dz /= n;
        var a = dx * dx + dy * dy, t = Infinity;
        if (a > 1e-9) {
          var b = 2 * oy * dy, c = oy * oy - R * R;
          t = (-b + Math.sqrt(b * b - 4 * a * c)) / (2 * a);
        }
        var tEnd = dz > 1e-6 ? (Lh - z0) / dz : Infinity;
        var r, g, bl;
        if (tEnd < t) {
          // end cap: steel with port lights
          var ex = dx * tEnd, ey = oy + dy * tEnd;
          var rr = Math.sqrt(ex * ex + ey * ey) / R;
          var ring = Math.abs(Math.sin(rr * 18)) < 0.06 ? 1.5 : 1;
          var lit = (0.35 + 0.4 * day) * ring * (1 - 0.3 * rr);
          r = 70 * lit; g = 76 * lit; bl = 88 * lit;
          t = tEnd;
        } else {
          var hx = dx * t, hy = oy + dy * t, hz = z0 + dz * t;
          var th = Math.atan2(hx, -hy); // 0 at the floor under the observer
          var thd = (th * 180) / Math.PI;
          var m = (((thd + 30) % 60) + 60) % 60;
          var idx = Math.floor((((thd + 30) % 360) + 360) % 360 / 60);
          var s2 = R * th;
          if (Math.min(m, 60 - m) < 0.22) {
            r = 36; g = 40; bl = 48; // steel rib between strips
          } else if (idx % 2 === 1) {
            // window strip: space, stars, mirror glare in the day
            var st1 = hs(Math.floor(dx * 320), Math.floor(dy * 320), Math.floor(dz * 320));
            var star = st1 > 0.9984 ? 120 + 135 * hs(x, y, 3) : 0;
            var gl = day * (0.45 + 0.55 * Math.sin(hz * 0.55 + 1)) * 0.5 + 0.0;
            r = 4 + star + gl * 120; g = 6 + star + gl * 135; bl = 12 + star + gl * 170;
          } else {
            var ci = Math.floor(s2 / 1.2), cj = Math.floor(hz / 1.2);
            var dv = hs(ci, cj, 1);
            var kind = dv < farmF ? 0 : dv < farmF + indF ? 1 : 2;
            var lit2 = 0.2 + 0.8 * day;
            var fi = Math.floor(s2 / 0.12), fj = Math.floor(hz / 0.12);
            var q = hs(fi, fj, 2);
            if (kind === 0) {
              var fq = hs(Math.floor(s2 / 0.4), Math.floor(hz / 0.7), 3);
              r = fq < 0.4 ? 70 : fq < 0.75 ? 175 : 112;
              g = fq < 0.4 ? 135 : fq < 0.75 ? 160 : 92;
              bl = fq < 0.4 ? 62 : fq < 0.75 ? 70 : 60;
              if ((((s2 / 0.4) % 1) + 1) % 1 < 0.04) { r = 55; g = 100; bl = 150; }
            } else if (kind === 1) {
              var roof = q < 0.7 ? 112 : 70;
              r = roof; g = roof + 2; bl = roof + 10;
              if (q > 0.93) { r = 150; g = 80; bl = 60; }
            } else if (q < bp) {
              var hh = 105 + q * 90;
              r = hh; g = hh; bl = hh + 6;
            } else {
              r = 58; g = 118; bl = 68; // park
            }
            // river down the middle of each land strip
            var kstrip = Math.floor(idx / 2);
            var sl = R * (th - (kstrip * 2 * Math.PI) / 3);
            sl = ((sl % 6.7) + 6.7) % 6.7; if (sl > 3.35) sl -= 6.7;
            if (Math.abs(sl - 0.45 * Math.sin(hz / 2.4)) < 0.05) { r = 52; g = 96; bl = 158; }
            r *= lit2; g *= lit2; bl *= lit2;
            if ((kind !== 0) && (1 - day) > 0.1 && hs(fi, fj, 5) > 0.82 && q < bp) {
              var nl = (1 - day) * 0.6; // night lights
              r += 255 * nl; g += 190 * nl; bl += 100 * nl;
            }
          }
        }
        var f = 1 - Math.exp(-t / 75);
        px[i] = Math.min(255, r * (1 - f) + fog[0] * f);
        px[i + 1] = Math.min(255, g * (1 - f) + fog[1] * f);
        px[i + 2] = Math.min(255, bl * (1 - f) + fog[2] * f);
        px[i + 3] = 255;
      }
    }
    // wall, window, frame, sill
    ctx.fillStyle = "#171b23";
    ctx.fillRect(0, 0, CW, CH);
    ctx.putImageData(img, X0, Y0);
    ctx.strokeStyle = "#0a0c10";
    ctx.lineWidth = 14;
    ctx.strokeRect(X0 - 7, Y0 - 7, W + 14, H + 14);
    ctx.strokeStyle = "#2b3646";
    ctx.lineWidth = 2;
    ctx.strokeRect(X0 - 14, Y0 - 14, W + 28, H + 28);
    ctx.fillStyle = "#222a36";
    ctx.fillRect(X0 - 20, Y0 + H + 14, W + 40, 8);
    var gr = ctx.createLinearGradient(X0, Y0, X0 + W, Y0 + H);
    gr.addColorStop(0, "rgba(255,255,255,0.07)");
    gr.addColorStop(0.35, "rgba(255,255,255,0)");
    ctx.fillStyle = gr;
    ctx.fillRect(X0, Y0, W, H);
    var land = Math.round(100 * (1 - farmF - indF)), ind = Math.round(100 * indF), fm = Math.round(100 * farmF);
    el.winCap.textContent =
      ARCH[st.sel].name + " cylinder, " + Math.round(w.h * 1000) + " m up, looking down the axis. " +
      "Interior land: " + fm + "% farm, " + ind + "% industry, " + land + "% city and parks. " +
      "Geometry is real (3 land + 3 window strips); the textures are schematic.";
  }

  function build() {
    var style = h("style");
    style.textContent = CSS;
    document.head.appendChild(style);
    var stage = $("main.stage");
    if (!stage) throw new Error("ECON: .stage not found");
    if (getComputedStyle(stage).position === "static")
      stage.style.position = "relative";
    var root = h("div");
    root.id = "econ";
    root.hidden = false;
    var wrap = h("div", "ec-wrap");
    wrap.innerHTML =
      "<h1>Cylinder economy</h1>" +
      '<p class="ec-sub">Three Island-3 archetypes, UC 0070s peacetime. Sliders edit the selected archetype; the flags tell you what runs short first.</p>' +
      '<div class="ec-grid"><div class="ec-ctl">' +
      '<div class="ec-seg" id="ec-seg"></div><div id="ec-sl"></div>' +
      '<div class="ec-btns"><button class="key" id="ec-reset">RESET</button></div></div>' +
      '<div><div class="ec-cards" id="ec-cards"></div></div></div>' +
      "<h3>A Side made of them</h3>" +
      '<div class="ec-side"><div class="ec-grid" style="grid-template-columns:260px 1fr">' +
      '<div id="ec-sg"></div><div id="ec-so"></div></div></div>' +
      '<h3>Through the window</h3><div class="ec-win"><div id="ec-wb" class="ec-seg" style="max-width:420px"></div>' +
      '<canvas id="ec-cv" width="640" height="360"></canvas><p class="ec-sub" id="ec-wcap" style="margin-top:8px"></p><div class="ec-wc" id="ec-wc"></div></div>' +
      '<h3>Against the map</h3><div class="ec-note" id="ec-notes"></div>' +
      '<div class="ec-btns"><button class="key" id="ec-m1">OPEN MAP</button>' +
      '<button class="key" id="ec-m3">SHOW SIDE 3</button></div>' +
      '<h3>Method and limits</h3><div class="ec-note" id="ec-method"></div>';
    root.appendChild(wrap);
    stage.appendChild(root);

    el.root = root;
    el.ctlSliders = $("#ec-sl", root);
    el.sideCtl = $("#ec-sg", root);
    el.sideOut = $("#ec-so", root);
    el.cards = {};
    var cards = $("#ec-cards", root);
    var seg = $("#ec-seg", root);
    el.segBtns = [];
    ["agri", "ind", "res"].forEach(function (k) {
      var c = h("div", "ec-card");
      cards.appendChild(c);
      el.cards[k] = c;
      c.addEventListener("click", function () {
        select(k);
      });
      var b = h("button", "key", ARCH[k].short);
      b.dataset.k = k;
      b.addEventListener("click", function () {
        select(k);
      });
      seg.appendChild(b);
      el.segBtns.push(b);
    });
    el.cv = $("#ec-cv", root);
    el.winCap = $("#ec-wcap", root);
    var wb = $("#ec-wb", root);
    ["agri", "ind", "res"].forEach(function (k) {
      var b2 = h("button", "key", ARCH[k].short);
      b2.dataset.k = k;
      b2.addEventListener("click", function () { select(k); });
      wb.appendChild(b2);
      el.segBtns.push(b2);
    });
    var WS = [
      ["day", "Mirror light (0 night, 1 noon)", 0, 1, 0.05, ""],
      ["h", "Window height above floor", 0.02, 1.5, 0.02, "km"],
      ["pitch", "Look up toward the axis", -5, 40, 1, "deg"],
    ];
    var wc = $("#ec-wc", root);
    WS.forEach(function (d) {
      wc.appendChild(slider(d, function () { return st.w[d[0]]; },
        function (v) { st.w[d[0]] = v; }, function () {
          if (el.wq) cancelAnimationFrame(el.wq);
          el.wq = requestAnimationFrame(renderWindow);
        }));
    });
    $("#ec-notes", root).innerHTML = notesHtml();
    $("#ec-method", root).innerHTML = methodHtml();
    $("#ec-reset", root).addEventListener("click", function () {
      st.p = clone(ARCH);
      st.g = clone(SIDE);
      buildControls();
      buildSide();
      render();
    });
    $("#ec-m1", root).addEventListener("click", function () {
      goMap(null);
    });
    $("#ec-m3", root).addEventListener("click", function () {
      goMap("side\\s*3");
    });
    buildControls();
    buildSide();
    render();
  }

  function select(k) {
    st.sel = k;
    buildControls();
    render();
  }

  function addButton() {
    var views = $("#views");
    if (!views) throw new Error("ECON: #views not found");
    var b = h(
      "button",
      "key",
      '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5">' +
        '<ellipse cx="12" cy="6" rx="7" ry="3"/><path d="M5 6v6c0 1.7 3.1 3 7 3s7-1.3 7-3V6M5 12v6c0 1.7 3.1 3 7 3s7-1.3 7-3v-6"/></svg><span>ECON</span>',
    );
    b.dataset.view = "econ-tab";
    b.setAttribute("aria-pressed", "false");
    b.title = "Colony cylinder economy model";
    views.appendChild(b);
    el.btn = b;
    b.addEventListener("click", function (e) {
      e.stopPropagation();
      if (el.open) close(); else open();
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && el.open) close();
    });
    // any other view button closes ECON; core handles its own view switch
    views.addEventListener(
      "click",
      function (e) {
        var t = e.target.closest ? e.target.closest("button.key") : null;
        if (t && t !== b && el.open) close();
      },
      true,
    );
  }

  function exitBtn() {
    var econ = document.getElementById("econ");
    if (!econ || document.getElementById("ec-exit")) return;
    var x = document.createElement("button");
    x.id = "ec-exit";
    x.className = "key";
    x.type = "button";
    x.textContent = "EXIT ECON (ESC)";
    x.addEventListener("click", function (e) { e.stopPropagation(); close(); });
    econ.insertBefore(x, econ.firstChild);
  }
  function open() {
    if (el.open) return;
    exitBtn();
    el.open = true;
    $("main.stage").classList.add("ec-on");
    $$views().forEach(function (x) {
      x.setAttribute("aria-pressed", "false");
    });
    el.btn.setAttribute("aria-pressed", "true");
    var body = $("#body");
    wasNopanel = body.classList.contains("nopanel");
    if (!wasNopanel) {
      body.classList.add("nopanel");
      el.addedNopanel = true;
    }
  }
  function close() {
    if (!el.open) return;
    el.open = false;
    $("main.stage").classList.remove("ec-on");
    el.btn.setAttribute("aria-pressed", "false");
    if (el.addedNopanel) {
      $("#body").classList.remove("nopanel");
      el.addedNopanel = false;
    }
  }
  function $$views() {
    return Array.prototype.slice.call(
      document.querySelectorAll("#views button.key"),
    );
  }

  function init() {
    try {
      build();
      addButton();
      // hook: if core switches view by other means (keys, URL), close ECON
      var X = (root.UCX = root.UCX || {});
      var prev = X.view;
      X.view = function (v) {
        if (prev) prev(v);
        if (el.open) close();
      };
      X.econ = { open: open, close: close, model: MODEL, state: st };
    } catch (err) {
      if (root.console) console.error("[ECON] init failed:", err);
    }
  }

  if (document.readyState === "loading")
    document.addEventListener("DOMContentLoaded", init);
  else init();
})(typeof window !== "undefined" ? window : globalThis);

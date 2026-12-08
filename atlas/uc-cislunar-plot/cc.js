/* ============================================================================
   CORRECT CENTURY (CC) module for the UC Cislunar Plot.
   Adds a CC view: Turn A timeline, epoch bookmarks, Earth / Moon / Orbit maps,
   and an optional UC ghost overlay. Self-contained; hooks UCX.view like IMPACT.
   Source and confidence are written into the prose (the atlas strips
   Source / Confidence rows from popups).
   ========================================================================= */
(function () {
  "use strict";
  if (window.CC || !window.L || !window.UC) return;
  var $ = function (id) {
    return document.getElementById(id);
  };
  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
    });
  }

  /* ------------------------------------------------------------------------
     DATA
     Position wording used in popups:
       analog = pinned from the real-world place the setting names
       area   = approximate area only
       stated = the sources give the position
     --------------------------------------------------------------------- */
  var BEATS = [
    {
      id: "b0",
      date: "CC 2343",
      ep: "before ep. 1",
      title: "Moonrace scouts arrive",
      map: "earth",
      view: [43.2, -72.0, 5],
      text: "Loran Cehack, Fran Doll and Keith Laijie reach Earth as Moonrace observers and settle in Vicinity Town and Nocis City. The Moonrace also radios Guin Sard Rhineford to open talks ahead of the Return (Gundam Wiki, Correct Century chronology).",
    },
    {
      id: "b1",
      date: "CC 2345",
      ep: "ep. 1",
      title: "The Return begins",
      map: "earth",
      view: [43.2, -72.0, 5],
      text: "The Moonrace starts the Return. Dianna Counter forces land outside Nocis City and the White Doll (WD-M01 System-∘99 ∀ Gundam) wakes during a Coming of Age ceremony. War breaks out between the Moonrace and the Amerians. The ceremony falls on the summer solstice (Moegirl entry on the series).",
    },
    {
      id: "b2",
      date: "CC 2345",
      ep: "ep. 11",
      title: "The Fall of Nocis",
      map: "earth",
      view: [42.6, -71.8, 6],
      text: "Episode 11 is titled “The Fall of Nocis”. The episode guide in the sources consulted gives the title only, so the detail of the battle is not mapped here.",
    },
    {
      id: "b3",
      date: "CC 2345",
      ep: "ep. 29",
      title: "Dianna travels to Earth aboard the Soleil",
      map: "orbit",
      view: null,
      text: "Dianna Soriel is reawakened from suspended animation, biological age 19, and travels to Earth aboard the Soleil (Gundam Wiki). Episode 29 is titled “Two Aboard the Soleil”. The orbit map draws the Moon-to-Earth leg as a schematic line; no trajectory is given.",
    },
    {
      id: "b4",
      date: "CC 2345",
      ep: "ep. 42",
      title: "The Turn X activates",
      map: "moon",
      view: [0, 0, 2],
      text: "Episode 42 is titled “The Turn X Activates”. The sources consulted do not say where it wakes, so nothing is pinned for it.",
    },
    {
      id: "b5",
      date: "CC 2345",
      ep: "ep. 42–43",
      title: "Dark History is shown",
      map: "moon",
      view: [0, 0, 2],
      text: "The Dark History is revealed as footage of earlier Gundam wars. Wikipedia places this in episode 42; the Gundam Wiki episode list titles episode 43 “Shocking Dark History”. Sources disagree by one episode. The Moonrace keeps the accurate records, in the Winter Palace of the House of Maintainer, but the Moon position of that palace is not stated (Gundam Wiki).",
    },
    {
      id: "b6",
      date: "CC 2345",
      ep: "ep. 45–47",
      title: "Guin’s deal and the Ghingham invasion",
      map: "earth",
      view: [39.0, -98.0, 3],
      text: "After Guin strikes a deal with Gym Ghingham, hoping to become President of Ameria and bring Moonrace technology to the people of Earth, the Ghingham Fleet descends on North Ameria (Gundam Wiki, Nations and Factions). Episode titles: 45 “Guin’s Betrayal”, 47 “Ghingnham Invades”.",
    },
    {
      id: "b7",
      date: "CC 2345",
      ep: "ep. 48",
      title: "The Return of Dianna",
      map: "earth",
      view: [39.0, -98.0, 3],
      text: "Episode 48 is titled “The Return of Dianna”. Title only in the sources consulted.",
    },
    {
      id: "b8",
      date: "CC 2345",
      ep: "ep. 49",
      title: "Moonlight Butterfly",
      map: "earth",
      view: [10.0, -40.0, 1.5],
      text: "Episode 49 is titled “Moonlight Butterfly”, the same name as the second compilation film. The nanomachine system is also what the CC chronology blames for destroying advanced Earth civilization in the Dark History “Nanomachine Hazard”. Episode-level detail is not mapped.",
    },
    {
      id: "b9",
      date: "CC 2345",
      ep: "ep. 50",
      title: "Golden Autumn",
      map: "earth",
      view: [39.0, -98.0, 3],
      text: "Episode 50, “Golden Autumn”, is the series finale. Title only in the sources consulted.",
    },
    {
      id: "b10",
      date: "about CC 2845",
      ep: "G-Reco",
      title: "Regild Century: the Capital Tower",
      map: "orbit",
      view: null,
      text: "Tomino has said Gundam Reconguista in G is set 500 years after Turn A (Wikipedia, citing the livestream). Its Capital Tower is an orbital elevator renovated from a Universal Century elevator (Gundam Wiki, Capital Territory). The orbit map shows it for comparison. The 500-year gap is a stated figure, so the year is approximate.",
    },
  ];

  var HISTORY = [
    {
      id: "dark",
      chip: "DARK HISTORY",
      title: "Dark History (before CC)",
      text: "A run of space-age wars across several eras. In the last phase Earth’s forces and the Moonrace clash, and the Moonlight Butterfly destroys advanced Earth civilization in the “Nanomachine Hazard” (Gundam Wiki, Correct Century). The Moonrace archive keeps the footage. The wiki gives no dates for the exile, the Moon Cycle or Turn A / Turn X.",
    },
    {
      id: "uc",
      chip: "UC LINK",
      title: "How UC connects to CC",
      text: "The Master Grade Turn X manual (translated by Otaku Revolution) says UC marks the start of mankind’s space age and CC sits at its end, and that later series are folded into Dark History too. Gap between them: Wikipedia says UC is officially claimed to be about 3,000 years before Turn A. Tomino’s G-Reco statement puts G-Reco 1,000 years after UC and 500 after Turn A, which implies about 500 years for UC to Turn A. The two figures conflict, so the UC to CC gap is not fixed here.",
    },
    {
      id: "c2045",
      chip: "CC 2045",
      title: "CC 2045: Dianna proposes resettling Earth",
      text: "The Gundam Wiki chronology dates Dianna Soriel’s first proposal to resettle the Moonrace on Earth to 2045, with Agrippa Maintainer opposing it. A search snippet of the same page showed the line without a year, so treat the year as moderately reliable.",
    },
    {
      id: "c2225",
      chip: "CC 2225",
      title: "CC 2225: Will Game is born",
      text: "Will Game is born in 2225 (Gundam Wiki). He is the Earth man Dianna meets.",
    },
    {
      id: "c2245",
      chip: "CC 2245",
      title: "CC 2245: Dianna meets Will Game",
      text: "Dianna visits Earth and meets Will Game, then must return to the Moon and enter suspended animation before Will comes back from an expedition. The RRET Team goes to Earth as a test colony group and several Earth families are brought to the Moon (Gundam Wiki).",
    },
  ];
  var CHIP_BEAT = { c2343: 0, c2345: 1 };

  /* Earth places. how: stated | analog | area */
  var NE_POLY = [
    [47.4, -67.0],
    [45.0, -71.5],
    [45.0, -73.4],
    [42.7, -73.5],
    [41.0, -73.6],
    [41.3, -71.8],
    [41.5, -69.9],
    [42.7, -70.7],
    [44.2, -68.2],
  ];
  var EARTH = [
    {
      id: "inglessa",
      kind: "region",
      poly: NE_POLY,
      from: 0,
      name: "Inglessa",
      how: "analog",
      text: "The main Earth faction, matching turn-of-the-century New England. Guin Sard Rhineford is its heir (Gundam Wiki, Nations and Factions). The outline is a rough New England silhouette.",
    },
    {
      id: "nocis",
      kind: "city",
      lat: 42.3,
      lon: -71.8,
      from: 0,
      name: "Nocis City",
      how: "analog",
      text: "Capital and main city of Inglessa. Dianna Counter lands outside it in CC 2345 (Gundam Wiki). The pin is an estimate inside the New England analog.",
    },
    {
      id: "bostonia",
      kind: "city",
      lat: 42.36,
      lon: -71.06,
      from: 0,
      name: "Castle Bostonia",
      how: "analog",
      text: "Home of the Rhineford family. The name echoes Boston, so the pin sits on Boston; moderate confidence.",
    },
    {
      id: "vicinity",
      kind: "city",
      lat: 44.0,
      lon: -72.3,
      from: 0,
      name: "Vicinity Town",
      how: "area",
      text: "The Heim family town, beside the Mountain Cycle that holds System-∘99 ∀ Gundam. A Turn A weapons cache lies beneath it (Gundam Wiki). Exact position is not stated; the pin is a low-confidence estimate inside Inglessa.",
    },
    {
      id: "luzianna",
      kind: "region",
      lat: 32.0,
      lon: -91.5,
      r: 450,
      from: 0,
      name: "Luzianna",
      how: "area",
      text: "Matches the American South, or possibly the Louisiana Purchase (Gundam Wiki). Circle is an approximate area.",
    },
    {
      id: "hughes",
      kind: "city",
      lat: 29.6,
      lon: -90.4,
      from: 0,
      name: "Hughes",
      how: "area",
      text: "Coastal city of Luzianna, bought 300 years before the Earth Return Operation (Gundam Wiki). Low-confidence pin on the Gulf coast.",
    },
    {
      id: "tejas",
      kind: "region",
      lat: 31.2,
      lon: -99.3,
      r: 450,
      from: 0,
      name: "Tejas",
      how: "analog",
      text: "Matches Texas. A village there holds a parade with a White Doll float (Gundam Wiki).",
    },
    {
      id: "floria",
      kind: "region",
      lat: 28.3,
      lon: -82.0,
      r: 300,
      from: 0,
      name: "Floria",
      how: "analog",
      text: "Matches Florida; its capital is Myani (Gundam Wiki).",
    },
    {
      id: "myani",
      kind: "city",
      lat: 25.77,
      lon: -80.19,
      from: 0,
      name: "Myani",
      how: "analog",
      text: "Capital of Floria. Pinned on Miami by name; moderate confidence.",
    },
    {
      id: "erizona",
      kind: "region",
      lat: 34.3,
      lon: -111.8,
      r: 400,
      from: 0,
      name: "Erizona",
      how: "analog",
      text: "Matches Arizona (Gundam Wiki).",
    },
    {
      id: "cupa",
      kind: "region",
      lat: 21.8,
      lon: -79.6,
      r: 300,
      from: 0,
      name: "Cupa",
      how: "analog",
      text: "Matches Cuba. The name appears on a map in supplementary material, not in the series (Gundam Wiki).",
    },
    {
      id: "adeska",
      kind: "region",
      lat: 10.0,
      lon: -80.0,
      r: 1500,
      from: 0,
      name: "Adeskan Kingdom",
      how: "area",
      dash: true,
      text: "The sources give no location. Aztec and Mayan styling points to Mexico or Central America, while the space elevator points to the equator, possibly South America (Gundam Wiki). The dashed circle spans both readings. Capital Maniupich holds the Ades Tree, a collapsed space elevator with a mass driver at its base; neither is pinned.",
    },
    {
      id: "gaulia",
      kind: "label",
      lat: 48.0,
      lon: 4.0,
      from: 0,
      name: "Gaulia",
      how: "area",
      text: "Presumably Europe (Gundam Wiki).",
    },
    {
      id: "efrico",
      kind: "label",
      lat: 5.0,
      lon: 20.0,
      from: 0,
      name: "Efrico",
      how: "area",
      text: "Presumably Africa (Gundam Wiki).",
    },
    {
      id: "ezia",
      kind: "label",
      lat: 40.0,
      lon: 95.0,
      from: 0,
      name: "Ezia",
      how: "area",
      text: "Presumably Asia (Gundam Wiki).",
    },
    {
      id: "e_land",
      kind: "event",
      lat: 42.6,
      lon: -71.4,
      from: 1,
      name: "Dianna Counter landing",
      how: "area",
      text: "CC 2345. Dianna Counter forces land outside Nocis City (Gundam Wiki). The pin is an estimate near Nocis.",
    },
    {
      id: "e_fall",
      kind: "event",
      lat: 42.3,
      lon: -71.8,
      from: 2,
      name: "Fall of Nocis",
      how: "analog",
      text: "Episode 11. Title only in the sources consulted.",
    },
    {
      id: "e_gym",
      kind: "event",
      lat: 39.0,
      lon: -98.0,
      r: 1400,
      from: 6,
      name: "Ghingham Fleet in North Ameria",
      how: "area",
      text: "The Ghingham Fleet descends on North Ameria after Guin’s deal with Gym (Gundam Wiki). The circle marks the continent’s interior, not a landing site.",
    },
  ];

  /* Moon places. Genganam is placed from the atlas’s own Granada entry. */
  var MOON = [
    {
      id: "genganam",
      kind: "city",
      lat: null,
      lon: null,
      from: 0,
      name: "Genganam",
      how: "stated",
      text: "Main lunar city and seat of the Royal Palace of the House of Soriel, built by the Ghinghams on the former site of Granada (Gundam Wiki). Pinned where this atlas places Granada.",
    },
  ];

  /* ------------------------------------------------------------------------
     State and helpers
     --------------------------------------------------------------------- */
  var ST = {
    beat: 0,
    tab: "earth",
    ready: false,
    ghost: false,
    layers: { regions: true, places: true, events: true },
  };
  var MAPS = {},
    GHOST = {},
    STASH = {},
    X = null,
    TEX = null;

  function findX() {
    if (X !== null) return X;
    X = false;
    try {
      var s = document.querySelectorAll('script[type="application/json"]');
      for (var i = 0; i < s.length; i++) {
        var t = s[i].textContent;
        if (t.length > 6e6 || t.length < 200) continue;
        if (t.indexOf('"airuna"') > -1 && t.indexOf('"luna"') > -1) {
          X = JSON.parse(t);
          break;
        }
      }
    } catch (e) {
      X = false;
    }
    return X;
  }
  function loadTex() {
    if (TEX) return TEX;
    try {
      TEX = JSON.parse($("uc3d-tex").textContent);
    } catch (e) {
      TEX = {};
    }
    return TEX;
  }
  function granada() {
    var x = findX();
    if (!x || !x.luna || !x.luna.sites) return null;
    var r = x.luna.sites.filter(function (s) {
      return /granada/i.test(s.name || "");
    })[0];
    return r && isFinite(r.lat) && isFinite(r.lon) ? r : null;
  }
  var HOW = {
    stated: "Position stated in the sources.",
    analog: "Position estimated from the real-world place the setting names.",
    area: "Approximate area only; the sources do not fix a position.",
  };
  function popHtml(p) {
    return (
      '<div class="ccp"><b>' +
      esc(p.name) +
      "</b><p>" +
      esc(p.text) +
      '</p><p class="ccp-n">' +
      esc(HOW[p.how] || "") +
      "</p></div>"
    );
  }

  /* ------------------------------------------------------------------------
     DOM
     --------------------------------------------------------------------- */
  var CSS =
    "" +
    "#cc{position:absolute;inset:0;background:#05080d;color:#c9d6e3;font:12px JetBrains Mono,monospace}" +
    "#cc-tabs{position:absolute;left:0;right:0;top:0;height:34px;display:flex;gap:6px;align-items:center;padding:0 8px;background:#070b11;border-bottom:1px solid #1d2532;z-index:500}" +
    "#cc-tabs .key[aria-pressed=true]{color:#7ef0d0;border-color:#7ef0d0}" +
    "#cc-tabs .sp{flex:1}" +
    ".ccmap{position:absolute;left:0;right:0;top:34px;bottom:0;background:#05080d}" +
    ".ccmap[hidden]{display:none!important}" +
    "#cc-card{position:absolute;left:10px;bottom:10px;max-width:420px;max-height:50%;overflow:auto;background:#0b1118ee;border:1px solid #2b3646;padding:10px 12px;z-index:650;line-height:1.5}" +
    "#cc-card b{display:block;color:#7ef0d0;margin-bottom:4px}" +
    "#cc-card .x{position:absolute;right:6px;top:2px;background:none;border:0;color:#8896a6;font-size:16px;cursor:pointer}" +
    ".ccp{max-width:260px;line-height:1.45}.ccp b{color:#0b6b57}.ccp p{margin:4px 0}.ccp-n{opacity:.7;font-size:11px}" +
    "#ccside{padding:12px 14px;font:12px/1.5 JetBrains Mono,monospace;color:#c9d6e3}" +
    "#ccside h2{font:600 12px Chakra Petch,sans-serif;letter-spacing:.12em;color:#7ef0d0;margin:0 0 6px}" +
    "#ccside .blk{margin-bottom:14px}" +
    "#ccside .big{font:600 15px Chakra Petch,sans-serif;color:#e6eef7}" +
    "#ccside .dt{color:#d4a94e}" +
    "#ccside input[type=range]{width:100%}" +
    "#cc-list{display:flex;flex-direction:column;gap:3px;margin-top:6px}" +
    "#cc-list button{text-align:left;background:#0b1118;border:1px solid #1d2532;color:#9fb0c2;padding:5px 7px;cursor:pointer;font:11px JetBrains Mono,monospace}" +
    "#cc-list button[aria-pressed=true]{border-color:#7ef0d0;color:#e6eef7}" +
    "#cc-list button i{font-style:normal;color:#d4a94e;margin-right:6px}" +
    "#ccside label{display:block;margin:3px 0}" +
    "#ccside .row{display:flex;gap:6px;margin-top:6px}" +
    "#ccside .lo{opacity:.7;font-size:11px}" +
    "#ccera{display:inline-flex;gap:4px;flex-wrap:wrap;align-items:center}" +
    ".cclbl{font:10px JetBrains Mono,monospace;white-space:nowrap;text-shadow:0 0 3px #04050a,0 0 3px #04050a}";

  function el(tag, attrs, html) {
    var n = document.createElement(tag);
    for (var k in attrs || {}) n.setAttribute(k, attrs[k]);
    if (html != null) n.innerHTML = html;
    return n;
  }

  function buildDom() {
    var st = el("style");
    st.textContent = CSS;
    document.head.appendChild(st);
    var stage = document.querySelector("main.stage") || $("impact").parentNode;
    var cc = el("div", { class: "plot", id: "cc", hidden: "" });
    cc.innerHTML =
      '<div id="cc-tabs"><button class="key" data-tab="earth" aria-pressed="true">EARTH</button>' +
      '<button class="key" data-tab="moon" aria-pressed="false">MOON</button>' +
      '<button class="key" data-tab="orbit" aria-pressed="false">ORBIT</button><span class="sp"></span>' +
      '<button class="key" id="cc-ghost" aria-pressed="false" title="Show UC sites faded under the CC layer">UC OVERLAY</button></div>' +
      '<div class="ccmap" id="ccm-earth"></div><div class="ccmap" id="ccm-moon" hidden></div><div class="ccmap" id="ccm-orbit" hidden></div>' +
      '<div id="cc-card" hidden></div>';
    stage.insertBefore(cc, $("lunacard") || null);

    var side = el("div", { id: "ccside", hidden: "" });
    var lis = BEATS.map(function (b, i) {
      return (
        '<button data-i="' +
        i +
        '" aria-pressed="false"><i>' +
        esc(b.date) +
        "</i>" +
        esc(b.title) +
        "</button>"
      );
    }).join("");
    side.innerHTML =
      '<div class="blk"><h2>CORRECT CENTURY</h2><div class="lo">∀ Turn A Gundam. Earth is back at early-industrial level; the Moonrace returns in CC 2345.</div></div>' +
      '<div class="blk"><h2>TIMELINE</h2><div class="dt" id="cc-date"></div><div class="big" id="cc-title"></div>' +
      '<div class="lo" id="cc-ep"></div><p id="cc-text"></p>' +
      '<input type="range" id="cc-slider" min="0" max="' +
      (BEATS.length - 1) +
      '" step="1" value="0" aria-label="Story beat">' +
      '<div class="row"><button class="key" id="cc-prev">PREV</button><button class="key" id="cc-next">NEXT</button></div>' +
      '<div id="cc-list">' +
      lis +
      "</div></div>" +
      '<div class="blk"><h2>LAYERS</h2><label><input type="checkbox" data-ly="regions" checked> Nations and regions</label>' +
      '<label><input type="checkbox" data-ly="places" checked> Places</label>' +
      '<label><input type="checkbox" data-ly="events" checked> Events</label></div>' +
      '<div class="blk"><h2>SOURCING</h2><p class="lo">Chronology, factions and places follow the Gundam Wiki pages for Correct Century and its nations. The Dark History link and the UC gap come from Wikipedia and the translated Turn X manual. Positions on Earth are estimates from the real-world analogs the setting names, and say so in each popup. Later episodes are mapped by title only because the sources give no detail.</p></div>';
    var aside = document.querySelector("aside.readout");
    (aside || stage).appendChild(side);

    var era = el("div", { id: "ccera", hidden: "" });
    era.innerHTML =
      '<button class="key" id="cc-back" title="Back to the UC atlas">← UC</button>' +
      HISTORY.map(function (h) {
        return (
          '<button class="key" data-h="' + h.id + '">' + h.chip + "</button>"
        );
      }).join("") +
      '<button class="key" data-c="c2343">CC 2343</button><button class="key" data-c="c2345">CC 2345</button>' +
      '<button class="key" data-c="b10">REGILD +500</button>';
    var ep = $("epochs");
    ep.parentNode.insertBefore(era, ep.nextSibling);

    var vb =
      document.querySelector('#views button[data-view="impact"]') ||
      document.querySelector("#views button");
    var btn = vb.cloneNode(true);
    btn.dataset.view = "cc";
    btn.textContent = "CC · TURN A";
    btn.setAttribute("aria-pressed", "false");
    btn.removeAttribute("id");
    vb.parentNode.appendChild(btn);
    btn.addEventListener("click", function () {
      UC.setView("cc");
    });
    $("cc-back").addEventListener("click", function () {
      UC.setView("top");
    });

    $("cc-tabs").addEventListener("click", function (e) {
      var b = e.target.closest("button[data-tab]");
      if (b) setTab(b.dataset.tab);
    });
    $("cc-ghost").addEventListener("click", function () {
      ST.ghost = !ST.ghost;
      this.setAttribute("aria-pressed", String(ST.ghost));
      drawGhost();
    });
    $("cc-slider").addEventListener("input", function (e) {
      select(+e.target.value);
    });
    $("cc-prev").addEventListener("click", function () {
      select(ST.beat - 1);
    });
    $("cc-next").addEventListener("click", function () {
      select(ST.beat + 1);
    });
    $("cc-list").addEventListener("click", function (e) {
      var b = e.target.closest("button");
      if (b) select(+b.dataset.i);
    });
    side.querySelectorAll("[data-ly]").forEach(function (cb) {
      cb.addEventListener("change", function () {
        ST.layers[cb.dataset.ly] = cb.checked;
        draw();
      });
    });
    era.addEventListener("click", function (e) {
      var b = e.target.closest("button");
      if (!b) return;
      if (b.dataset.h)
        showCard(
          HISTORY.filter(function (h) {
            return h.id === b.dataset.h;
          })[0],
        );
      else if (b.dataset.c)
        select(b.dataset.c === "b10" ? 10 : CHIP_BEAT[b.dataset.c]);
    });
  }

  function showCard(h) {
    var c = $("cc-card");
    c.innerHTML =
      '<button class="x" aria-label="Close">&times;</button><b>' +
      esc(h.title) +
      "</b><div>" +
      esc(h.text) +
      "</div>";
    c.hidden = false;
    c.querySelector(".x").onclick = function () {
      c.hidden = true;
    };
  }

  /* ------------------------------------------------------------------------
     Maps
     --------------------------------------------------------------------- */
  function graticule(m) {
    for (var la = -60; la <= 60; la += 30)
      L.polyline(
        [
          [la, -540],
          [la, 540],
        ],
        { color: "#141c25", weight: 1, interactive: false },
      ).addTo(m);
    for (var lo = -540; lo <= 540; lo += 30)
      L.polyline(
        [
          [-90, lo],
          [90, lo],
        ],
        { color: "#141c25", weight: 1, interactive: false },
      ).addTo(m);
  }
  function initMap(key) {
    if (MAPS[key]) return MAPS[key];
    var m;
    if (key === "orbit") {
      m = L.map("ccm-orbit", {
        crs: L.CRS.Simple,
        minZoom: -4,
        maxZoom: 6,
        zoomSnap: 0.25,
        zoomDelta: 0.5,
        attributionControl: false,
        zoomControl: false,
      });
    } else {
      m = L.map("ccm-" + key, {
        crs: L.CRS.EPSG4326,
        minZoom: 1,
        maxZoom: key === "moon" ? 8 : 9,
        zoomSnap: 0.5,
        zoomDelta: 0.5,
        attributionControl: false,
        zoomControl: false,
        preferCanvas: true,
        worldCopyJump: false,
      });
    }
    if (key === "orbit") m.setView([0, 190], -2); else if (key === "moon") m.setView([0, 0], 2); else m.setView([43.2, -72.0], 4);
    L.control.zoom({ position: "bottomleft" }).addTo(m);
    var M = {
      map: m,
      dyn: L.layerGroup().addTo(m),
      ghost: L.layerGroup().addTo(m),
    };
    MAPS[key] = M;
    if (key === "orbit") {
      drawOrbitBase(M);
      return M;
    }
    graticule(m);
    var tex = loadTex()[key];
    if (tex) {
      m.createPane("ccimg").style.zIndex = 350;
      L.imageOverlay(
        tex,
        [
          [-90, -180],
          [90, 180],
        ],
        { interactive: false, opacity: 0.92, pane: "ccimg" },
      ).addTo(m);
    }
    if (key === "earth") {
      m.createPane("cchires").style.zIndex = 360;
      L.tileLayer("tiles/bmng/{z}/{x}/{y}.jpg", {
        pane: "cchires",
        tileSize: 1024,
        minZoom: 4,
        minNativeZoom: 4,
        maxNativeZoom: 5,
        maxZoom: 9,
        noWrap: true,
        bounds: [
          [-90, -180],
          [90, 180],
        ],
        keepBuffer: 1,
      }).addTo(m);
      var x = findX();
      if (x && x.world && x.world.land) {
        L.geoJSON(x.world.land, {
          interactive: false,
          style: tex
            ? { color: "#c9d6e3", weight: 0.6, opacity: 0.45, fillOpacity: 0 }
            : {
                color: "#2b3646",
                weight: 1,
                fillColor: "#0e1219",
                fillOpacity: 1,
              },
        }).addTo(m);
      }
    }
    return M;
  }

  var R_EARTH = 6.371,
    R_MOON = 1.737,
    D_MOON = 384.4,
    R_GEO = 42.164;
  function pol(r, deg) {
    var a = (deg * Math.PI) / 180;
    return [r * Math.sin(a), r * Math.cos(a)];
  }
  function drawOrbitBase(M) {
    var m = M.map,
      g = L.layerGroup().addTo(m);
    L.circle([0, 0], {
      radius: D_MOON,
      color: "#1d2c3a",
      weight: 1,
      fill: false,
      interactive: false,
    }).addTo(g);
    L.circle([0, 0], {
      radius: R_GEO,
      color: "#1d2c3a",
      weight: 1,
      dashArray: "3 4",
      fill: false,
      interactive: false,
    }).addTo(g);
    L.circle([0, 0], {
      radius: R_EARTH,
      color: "#4aa3ff",
      weight: 1,
      fillColor: "#1b4a7a",
      fillOpacity: 0.9,
    }).addTo(g);
    L.circle([0, D_MOON], {
      radius: R_MOON,
      color: "#9aa4ae",
      weight: 1,
      fillColor: "#59616a",
      fillOpacity: 0.9,
    }).addTo(g);
    lbl(g, [-14, 0], "Earth", "#7fb8ff");
    lbl(g, [-10, D_MOON], "Moon", "#c3ccd5");
    lbl(g, [R_GEO * 0.72 + 4, R_GEO * 0.72 + 4], "GEO ring", "#4b6a82");
    [
      ["L1", [0, 326.0]],
      ["L2", [0, 448.9]],
      ["L3", [0, -381.7]],
      ["L4", [D_MOON * 0.866, D_MOON * 0.5]],
      ["L5", [-D_MOON * 0.866, D_MOON * 0.5]],
    ].forEach(function (p) {
      L.circleMarker(p[1], {
        radius: 3,
        color: "#4b6a82",
        weight: 1,
        fillOpacity: 0,
        interactive: false,
      }).addTo(g);
      lbl(g, [p[1][0] + 10, p[1][1]], p[0], "#4b6a82");
    });
    lbl(
      g,
      [D_MOON * 0.866 + 22, D_MOON * 0.5 + 10],
      "UC Sides sit at these points; see the UC views",
      "#3d5468",
    );
  }
  function lbl(g, ll, text, color) {
    return L.marker(ll, {
      interactive: false,
      icon: L.divIcon({
        className: "",
        iconSize: null,
        html:
          '<span class="cclbl" style="color:' +
          color +
          ';display:inline-block;transform:translate(6px,-50%)">' +
          esc(text) +
          "</span>",
      }),
    }).addTo(g);
  }

  var KIND_COL = {
    region: "#7ef0d0",
    city: "#7ef0d0",
    label: "#8aa0b4",
    event: "#d9525f",
  };
  function drawEarthLike(key, list) {
    var M = MAPS[key],
      g = M.dyn;
    list.forEach(function (p) {
      if (p.from > ST.beat) return;
      var grp =
        p.kind === "region" || p.kind === "label"
          ? "regions"
          : p.kind === "event"
            ? "events"
            : "places";
      if (!ST.layers[grp]) return;
      var col = KIND_COL[p.kind] || "#7ef0d0",
        mk;
      if (p.poly) {
        mk = L.polygon(p.poly, {
          color: col,
          weight: 1.3,
          fillColor: col,
          fillOpacity: 0.1,
        });
      } else if (p.kind === "label") {
        mk = L.circleMarker([p.lat, p.lon], {
          radius: 2,
          color: col,
          weight: 1,
          fillOpacity: 0,
        });
      } else if (p.r) {
        mk = L.circle([p.lat, p.lon], {
          radius: p.r * 1000,
          color: col,
          weight: 1.2,
          dashArray: p.dash || p.kind !== "event" ? "5 4" : null,
          fillColor: col,
          fillOpacity: 0.06,
        });
      } else {
        mk = L.circleMarker([p.lat, p.lon], {
          radius: p.kind === "event" ? 8 : 5,
          color: col,
          weight: 1.6,
          fillColor: p.kind === "event" ? col : "#05080d",
          fillOpacity: p.kind === "event" ? 0.25 : 0.8,
        });
      }
      mk.bindPopup(popHtml(p)).addTo(g);
      if (p.kind !== "region" || !p.poly) {
        var at = p.poly ? null : [p.lat, p.lon];
        if (at) lbl(g, at, p.name, col);
      } else lbl(g, [44.6, -69.0], p.name, col);
    });
  }

  function drawOrbit() {
    var M = MAPS.orbit,
      g = M.dyn;
    // Ades Tree (CC): equatorial elevator, height not stated; drawn to the GEO ring.
    var a0 = pol(R_EARTH, 150),
      a1 = pol(R_GEO, 150);
    L.polyline([a0, a1], { color: "#d4a94e", weight: 2.5 })
      .bindPopup(
        popHtml({
          name: "Ades Tree and Zacktraeger",
          how: "area",
          text: "A collapsed space elevator near Maniupich in the Adeskan Kingdom. Zacktraeger is the orbital station the Adeskans treat as a branch of it (Gundam Wiki). Height is not stated; the line runs to the GEO ring as an assumption, and its angle on the map means nothing.",
        }),
      )
      .addTo(g);
    L.circleMarker(a1, { radius: 4, color: "#d4a94e", fillOpacity: 0.8 }).addTo(
      g,
    );
    lbl(g, [a1[0] + 6, a1[1]], "Ades Tree / Zacktraeger (CC)", "#d4a94e");
    if (ST.beat >= 1) {
      var big = ST.beat === 3;
      L.polyline(
        [
          [0, D_MOON - 3],
          [0, R_EARTH + 2],
        ],
        { color: "#7ef0d0", weight: big ? 3 : 1.5, dashArray: "6 5" },
      )
        .bindPopup(
          popHtml({
            name: big ? "Soleil: Dianna to Earth" : "Moonrace Return",
            how: "area",
            text: big
              ? "Dianna Soriel travels to Earth aboard the Soleil (Gundam Wiki). The line is a schematic Moon-to-Earth leg; no trajectory is given."
              : "The Moonrace Return from the Moon to Earth. Schematic line only.",
          }),
        )
        .addTo(g);
      lbl(
        g,
        [14, D_MOON / 2],
        big ? "Soleil (schematic route)" : "Return route (schematic)",
        "#7ef0d0",
      );
    }
    if (ST.beat >= 10) {
      var c1 = pol(R_GEO, 215);
      L.polyline([pol(R_EARTH, 215), c1], { color: "#d9525f", weight: 2.5 })
        .bindPopup(
          popHtml({
            name: "Capital Tower (Regild Century)",
            how: "area",
            text: "An orbital elevator in the Capital Territory, renovated from a Universal Century elevator (Gundam Wiki). About 500 years after Turn A by Tomino’s figure. Drawn to the GEO ring as an assumption.",
          }),
        )
        .addTo(g);
      L.circleMarker(c1, {
        radius: 4,
        color: "#d9525f",
        fillOpacity: 0.8,
      }).addTo(g);
      lbl(
        g,
        [c1[0] - 8, c1[1]],
        "Capital Tower (G-Reco, about CC 2845)",
        "#d9525f",
      );
    }
  }

  function drawGhost() {
    ["earth", "moon"].forEach(function (k) {
      var M = MAPS[k];
      if (!M) return;
      M.ghost.clearLayers();
      if (!ST.ghost) return;
      var x = findX();
      if (!x) return;
      var sites =
        k === "earth" ? x.earth && x.earth.sites : x.luna && x.luna.sites;
      (sites || []).forEach(function (s) {
        if (!isFinite(s.lat) || !isFinite(s.lon)) return;
        L.circleMarker([s.lat, s.lon], {
          radius: 3,
          color: "#8896a6",
          weight: 1,
          opacity: 0.55,
          fillOpacity: 0.1,
          interactive: true,
        })
          .bindTooltip("UC: " + esc(s.name || ""), { direction: "top" })
          .addTo(M.ghost);
      });
    });
  }

  function draw() {
    ["earth", "moon", "orbit"].forEach(function (k) {
      if (MAPS[k]) MAPS[k].dyn.clearLayers();
    });
    if (MAPS.earth) drawEarthLike("earth", EARTH);
    if (MAPS.moon) {
      var g = granada();
      MOON[0].lat = g ? g.lat : null;
      MOON[0].lon = g ? g.lon : null;
      drawEarthLike(
        "moon",
        MOON.filter(function (p) {
          return p.lat != null;
        }),
      );
    }
    if (MAPS.orbit) drawOrbit();
  }

  function setTab(t, quiet) {
    ST.tab = t;
    document
      .querySelectorAll("#cc-tabs button[data-tab]")
      .forEach(function (b) {
        b.setAttribute("aria-pressed", String(b.dataset.tab === t));
      });
    ["earth", "moon", "orbit"].forEach(function (k) {
      $("ccm-" + k).hidden = k !== t;
    });
    var M = initMap(t);
    M.map.invalidateSize();
    draw();
    drawGhost();
    if (!M.fitted) {
      M.fitted = true;
      if (t === "orbit")
        M.map.fitBounds([
          [-110, -420],
          [110, 480],
        ]);
      else if (t === "moon") M.map.setView([0, 0], 2);
      else M.map.setView([43.2, -72.0], 4);
    }
    if (!quiet) {
      $("cc-card").hidden = true;
    }
  }

  function select(i) {
    i = Math.max(0, Math.min(BEATS.length - 1, i | 0));
    ST.beat = i;
    var b = BEATS[i];
    $("cc-slider").value = i;
    $("cc-date").textContent = b.date;
    $("cc-title").textContent = b.title;
    $("cc-ep").textContent = b.ep;
    $("cc-text").textContent = b.text;
    document.querySelectorAll("#cc-list button").forEach(function (x) {
      x.setAttribute("aria-pressed", String(+x.dataset.i === i));
    });
    if (b.map !== ST.tab) setTab(b.map, true);
    else {
      draw();
    }
    var M = MAPS[ST.tab];
    if (M && b.view) {
      M.map.invalidateSize();
      M.map.setView([b.view[0], b.view[1]], b.view[2], { animate: false });
    } else if (M && ST.tab === "orbit")
      M.map.fitBounds(
        [
          [-110, -420],
          [110, 480],
        ],
        { animate: false },
      );
  }

  /* ------------------------------------------------------------------------
     View wiring: enter and leave
     --------------------------------------------------------------------- */
  function hideEl(id, node) {
    if (!node) return;
    if (!(id in STASH)) STASH[id] = node.hidden;
    node.hidden = true;
  }
  function enter() {
    if (!ST.ready) {
      buildDom();
      ST.ready = true;
    }
    $("cc").hidden = false;
    $("ccside").hidden = false;
    $("ccera").hidden = false;
    hideEl("epochs", $("epochs"));
    hideEl("first", document.querySelector("aside.readout > .block"));
    hideEl("readout", $("readout"));
    hideEl("hud", $("hud"));
    hideEl("foot", $("foot"));
    setTab(ST.tab, true);
    select(ST.beat);
    if (innerWidth <= 860) {
      var s = document.querySelector(".stage");
      if (s && s.scrollIntoView) s.scrollIntoView({ behavior: "smooth" });
    }
  }
  function leave() {
    if (!ST.ready) return;
    $("cc").hidden = true;
    $("ccside").hidden = true;
    $("ccera").hidden = true;
    var map = {
      epochs: $("epochs"),
      first: document.querySelector("aside.readout > .block"),
      readout: $("readout"),
      hud: $("hud"),
      foot: $("foot"),
    };
    Object.keys(STASH).forEach(function (k) {
      if (map[k]) map[k].hidden = STASH[k];
      delete STASH[k];
    });
  }
  var prev = window.UCX && window.UCX.view;
  if (window.UCX) {
    window.UCX.view = function (v) {
      if (v !== "cc") leave();
      if (prev) prev(v);
      if (v === "cc") enter();
    };
  }
  // The core rebuilds the view buttons once; create ours at load.
  function boot() {
    if (!ST.ready) {
      buildDom();
      ST.ready = true;
    }
    if (UC.S.view === "cc") enter();
  }
  if (document.readyState === "complete") boot();
  else addEventListener("load", boot);

  window.CC = {
    state: ST,
    beats: BEATS,
    select: select,
    setTab: setTab,
    maps: MAPS,
  };
})();

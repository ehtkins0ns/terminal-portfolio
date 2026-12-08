/* ofm-basemap.js — OpenFreeMap vector basemap for the ehtkinsons.net atlases.
 *
 * Load after leaflet.js, maplibre-gl.js and leaflet-maplibre-gl.js:
 *   <script src="../_lib/ofm-basemap.js" data-style="positron"></script>
 *
 * What it does, without touching the page's own code:
 *  1. Every Leaflet map gets an OpenFreeMap vector layer (OSM data, no API key)
 *     in its own pane under the page's tiles and overlays.
 *  2. While the page is starting up, the raster basemap it adds by default
 *     (CARTO / Esri / OSM raster) is taken off the map so it doesn't cover the
 *     vector layer. Overlay tiles (e.g. OpenSeaMap seamarks) are left alone.
 *  3. A small switcher picks Positron / Liberty / Dark, or "page basemap",
 *     which hands control back to the page's own basemap picker.
 *  4. If the person chooses a raster in the page's own picker later, the
 *     vector layer steps aside automatically.
 * If MapLibre can't start (no WebGL, blocked script), nothing is suppressed
 * and the page behaves exactly as it did before.
 */
(function () {
  "use strict";
  var L = window.L;
  if (!L || !L.Map) return;

  var script = document.currentScript;
  var STYLES = { positron: "Positron", liberty: "Liberty", dark: "Dark" };
  var startStyle = (script && script.getAttribute("data-style")) || "positron";
  if (!STYLES[startStyle]) startStyle = "positron";
  var STYLE_URL = function (s) {
    return "https://tiles.openfreemap.org/styles/" + s;
  };

  // Raster basemap hosts the page might default to. Seamarks etc. are not listed.
  var BASEMAP_HOST =
    /basemaps\.cartocdn\.com|arcgisonline\.com|tile\.openstreetmap\.org|opentopomap\.org|stamen|stadiamaps/i;
  var isBasemap = function (layer) {
    return (
      layer instanceof L.TileLayer &&
      typeof layer._url === "string" &&
      BASEMAP_HOST.test(layer._url)
    );
  };

  // WebGL check: without it MapLibre can't draw, so leave the page untouched.
  var glOK = (function () {
    try {
      var c = document.createElement("canvas");
      return !!(
        window.maplibregl &&
        L.maplibreGL &&
        (c.getContext("webgl2") || c.getContext("webgl"))
      );
    } catch (e) {
      return false;
    }
  })();
  if (!glOK) return;

  var startup = true; // the page's own setup phase
  window.addEventListener("load", function () {
    setTimeout(function () {
      startup = false;
    }, 600);
  });

  L.Map.addInitHook(function () {
    var map = this;
    var state = { on: true, style: startStyle, gl: null, parked: [] };

    map.createPane("ofmBase");
    map.getPane("ofmBase").style.zIndex = 150; // under tilePane (200) and overlays
    map.getPane("ofmBase").style.pointerEvents = "none";

    function addGL() {
      try {
        state.gl = L.maplibreGL({
          style: STYLE_URL(state.style),
          pane: "ofmBase",
          interactive: false,
        });
        state.gl.addTo(map);
      } catch (e) {
        state.gl = null;
        state.on = false;
        restoreRasters();
        render();
      }
    }
    function removeGL() {
      if (state.gl) {
        map.removeLayer(state.gl);
        state.gl = null;
      }
    }
    function safeRemove(l) {
      if (!map.hasLayer(l)) return;
      try {
        map.removeLayer(l);
      } catch (e) {
        /* layer was mid-add; Leaflet drops it from _layers before throwing */
      }
    }
    function park(l) {
      if (state.parked.indexOf(l) < 0) state.parked.push(l);
      safeRemove(l);
    }
    function parkRasters() {
      var hit = [];
      map.eachLayer(function (l) {
        if (isBasemap(l)) hit.push(l);
      });
      hit.forEach(park);
    }
    function restoreRasters() {
      state.parked.forEach(function (l) {
        if (!map.hasLayer(l)) l.addTo(map);
      });
      state.parked = [];
    }

    // The page adding a raster basemap: during startup, park it; afterwards it's
    // the person's choice in the page's own picker, so step aside.
    map.on("layeradd", function (e) {
      if (!isBasemap(e.layer) || !state.on) return;
      if (startup) {
        setTimeout(function () {
          park(e.layer);
        }, 0);
      } else {
        state.on = false;
        state.parked = [];
        removeGL();
        render();
      }
    });

    // Switcher
    var Ctl = L.Control.extend({
      options: { position: "bottomleft" },
      onAdd: function () {
        var box = L.DomUtil.create("div", "ofm-switch leaflet-bar");
        box.setAttribute("role", "group");
        box.setAttribute("aria-label", "Basemap");
        L.DomEvent.disableClickPropagation(box);
        L.DomEvent.disableScrollPropagation(box);
        this._box = box;
        return box;
      },
    });
    var ctl = new Ctl();
    function render() {
      var box = ctl._box;
      if (!box) return;
      var opts = Object.keys(STYLES).map(function (k) {
        var cur = state.on && state.style === k;
        return (
          '<button type="button" data-s="' +
          k +
          '" aria-pressed="' +
          cur +
          '">' +
          STYLES[k] +
          "</button>"
        );
      });
      opts.push(
        '<button type="button" data-s="page" aria-pressed="' +
          !state.on +
          '">page basemap</button>',
      );
      box.innerHTML =
        '<span class="ofm-label">OpenFreeMap</span>' + opts.join("");
    }
    function choose(s) {
      if (s === "page") {
        if (!state.on) return;
        state.on = false;
        removeGL();
        restoreRasters();
      } else {
        state.style = s;
        if (state.on && state.gl && state.gl.getMaplibreMap) {
          state.gl.getMaplibreMap().setStyle(STYLE_URL(s));
        } else {
          state.on = true;
          parkRasters();
          addGL();
        }
      }
      render();
    }

    map.whenReady(function () {
      addGL();
      ctl.addTo(map);
      render();
      L.DomEvent.on(ctl._box, "click", function (e) {
        var b = e.target.closest && e.target.closest("button[data-s]");
        if (b) choose(b.getAttribute("data-s"));
      });
      // Anything the page added before this hook ran.
      if (state.on) parkRasters();
    });
  });

  var css = document.createElement("style");
  css.textContent =
    ".ofm-switch{display:flex;flex-wrap:wrap;align-items:center;gap:2px;padding:3px;background:rgba(255,255,255,.92);font:11px/1.2 system-ui,-apple-system,sans-serif;color:#222}" +
    ".ofm-switch .ofm-label{padding:0 4px;color:#555}" +
    ".ofm-switch button{font:inherit;border:1px solid #bbb;background:#fff;color:#222;padding:2px 6px;cursor:pointer;border-radius:2px}" +
    ".ofm-switch button[aria-pressed=true]{background:#222;color:#fff;border-color:#222}" +
    ".ofm-switch button:focus-visible{outline:2px solid #0a66c2;outline-offset:1px}";
  document.head.appendChild(css);
})();

/* live-data.js: "fetch live" panels for the GEOINT atlases.
 *
 * Each page ships a dated snapshot. This adds a button that pulls the same
 * numbers from the public source right now and shows them next to the
 * snapshot. Nothing on the page is overwritten; the snapshot stays the default.
 *
 * Load after Leaflet and before the page builds its map (so the init hook
 * sees the map). Then call EHTLive.panel({...}) from a script at the end.
 */
(function () {
  "use strict";
  var maps = {};
  if (window.L && L.Map && L.Map.addInitHook) {
    L.Map.addInitHook(function () {
      var c = this.getContainer && this.getContainer();
      if (c && c.id) maps[c.id] = this;
    });
  }

  function esc(v) {
    return String(v == null ? "" : v).replace(/[&<>"']/g, function (ch) {
      return {
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      }[ch];
    });
  }

  // fetch JSON with a timeout; ArcGIS reports errors inside a 200 response
  function getJSON(url, ms) {
    var ctl = new AbortController();
    var t = setTimeout(function () {
      ctl.abort();
    }, ms || 20000);
    return fetch(url, { signal: ctl.signal })
      .then(function (r) {
        if (!r.ok)
          throw new Error("HTTP " + r.status + " from " + new URL(url).host);
        return r.json();
      })
      .then(function (j) {
        if (j && j.error) throw new Error(j.error.message || "service error");
        return j;
      })
      .finally(function () {
        clearTimeout(t);
      });
  }

  // great-circle length of a (Multi)LineString in km
  function lineKm(geom) {
    if (!geom) return 0;
    var lines =
      geom.type === "MultiLineString" ? geom.coordinates : [geom.coordinates];
    var R = 6371.0088,
      rad = Math.PI / 180,
      km = 0;
    lines.forEach(function (ln) {
      for (var i = 1; i < ln.length; i++) {
        var a = ln[i - 1],
          b = ln[i];
        var dLat = (b[1] - a[1]) * rad,
          dLon = (b[0] - a[0]) * rad;
        var h =
          Math.sin(dLat / 2) * Math.sin(dLat / 2) +
          Math.cos(a[1] * rad) *
            Math.cos(b[1] * rad) *
            Math.sin(dLon / 2) *
            Math.sin(dLon / 2);
        km += 2 * R * Math.asin(Math.sqrt(h));
      }
    });
    return km;
  }

  function fmtDate(ms) {
    if (!ms) return "unknown";
    return new Date(ms).toISOString().slice(0, 10);
  }

  var CSS =
    ".eht-live{margin:18px 0;padding:12px 14px;border:1px dashed var(--eht-muted,#5f636a);font-size:13px;line-height:1.5}" +
    ".eht-live h3{margin:0 0 4px;font-size:13px;letter-spacing:.04em;text-transform:lowercase}" +
    ".eht-live .eht-live-note{margin:0 0 8px;color:var(--eht-muted,#5f636a)}" +
    ".eht-live button{font:inherit;cursor:pointer;background:var(--eht-text,#1d1b1b);color:var(--eht-bg,#fff);border:0;padding:4px 10px;margin-right:6px}" +
    ".eht-live button:hover,.eht-live button:focus-visible{background:#00ff00;color:#000;outline:none}" +
    ".eht-live button[disabled]{opacity:.5;cursor:progress}" +
    ".eht-live table{border-collapse:collapse;margin-top:10px;width:100%;font-size:12px}" +
    ".eht-live th,.eht-live td{text-align:left;padding:3px 8px 3px 0;border-bottom:1px solid var(--eht-muted,#ccc);white-space:nowrap}" +
    ".eht-live td.n,.eht-live th.n{text-align:right}" +
    ".eht-live .up{color:var(--eht-accent,#a8405f)}" +
    ".eht-live .eht-live-out{overflow-x:auto}" +
    ".eht-live .err{color:#b00020}";

  function panel(cfg) {
    if (!document.getElementById("eht-live-css")) {
      var st = document.createElement("style");
      st.id = "eht-live-css";
      st.textContent = CSS;
      document.head.appendChild(st);
    }
    var anchor =
      typeof cfg.after === "function"
        ? cfg.after()
        : document.querySelector(cfg.after);
    if (!anchor) return;
    var box = document.createElement("section");
    box.className = "eht-live";
    box.innerHTML =
      '<h3>live data</h3><p class="eht-live-note">' +
      cfg.note +
      "</p>" +
      '<button type="button" class="eht-live-go">fetch live</button>' +
      '<span class="eht-live-status" role="status"></span>' +
      '<div class="eht-live-out"></div>';
    anchor.parentNode.insertBefore(box, anchor.nextSibling);
    var btn = box.querySelector(".eht-live-go");
    var status = box.querySelector(".eht-live-status");
    var out = box.querySelector(".eht-live-out");
    var ui = {
      box: box,
      out: out,
      map: function (id) {
        return maps[id];
      },
      status: function (t) {
        status.textContent = t || "";
      },
    };
    btn.addEventListener("click", function () {
      btn.disabled = true;
      ui.status("fetching...");
      Promise.resolve()
        .then(function () {
          return cfg.run(ui);
        })
        .then(function () {
          ui.status("fetched " + new Date().toLocaleString());
          btn.textContent = "refresh";
        })
        .catch(function (e) {
          ui.status("");
          out.innerHTML =
            '<p class="err">Couldn\'t reach the source: ' +
            esc(e.message || e) +
            ". The snapshot above is unchanged.</p>";
        })
        .finally(function () {
          btn.disabled = false;
        });
    });
  }

  window.EHTLive = {
    panel: panel,
    getJSON: getJSON,
    esc: esc,
    lineKm: lineKm,
    fmtDate: fmtDate,
    maps: maps,
  };
})();

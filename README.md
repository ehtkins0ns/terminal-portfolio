# ehtkinsons.net — deploy branch

Built output only. The whole site is one self-contained `index.html`:
home, projects, blog, misc, a startpage, and a terminal with the geo/MGRS
toolkit and The Turtles simulator. Hash routing (`#/terminal`), so it works
at any URL path with no server config.

Atlases live under `atlas/<slug>/`, each a copy of the published map.
`atlas/uc-cislunar-plot/` leaves out official Gundam setting sheets and
emblems (shown as "not hosted" tiles); the private working copy keeps them.

To update: replace `index.html` (and `404.html` with the same file), commit, push.

// Node test runner for the pure (DOM-free) modules.
// Run: node tests/run.mjs
import Image2Route from '../js/image2route.js';
import Gpx from '../js/gpx.js';
import DemoImages from '../js/demoImages.js';

let passed = 0;
let failed = 0;
const failures = [];

function ok(cond, name) {
  if (cond) {
    passed++;
    console.log('  \u2713 ' + name);
  } else {
    failed++;
    failures.push(name);
    console.log('  \u2717 ' + name);
  }
}
function eq(a, b, name) {
  ok(a === b, name + (a === b ? '' : ' (got ' + a + ', want ' + b + ')'));
}
function approx(a, b, tol, name) {
  ok(Math.abs(a - b) <= tol, name + (Math.abs(a - b) <= tol ? '' : ' (got ' + a + ', want ~' + b + ')'));
}

// Build a synthetic imageData (plain object, DOM-free)
function makeImage(w, h, fill) {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const r = (typeof fill === 'function' ? fill(i) : (fill[i] || { r: 255, g: 255, b: 255, a: 255 }));
    data[i * 4] = r.r;
    data[i * 4 + 1] = r.g;
    data[i * 4 + 2] = r.b;
    data[i * 4 + 3] = r.a;
  }
  return { width: w, height: h, data: data };
}
const black = { r: 0, g: 0, b: 0, a: 255 };
const white = { r: 255, g: 255, b: 255, a: 255 };

console.log('image2route.js');

// clamp
ok(Image2Route.clamp(10, 0, 5) === 5, 'clamp upper');
ok(Image2Route.clamp(-3, 0, 5) === 0, 'clamp lower');
eq(Image2Route.clamp(2, 0, 5), 2, 'clamp within');

// haversine: Madrid (40.41,-3.70) roughly 111100m per degree lat
const a = { lat: 40.0, lon: -3.0 };
const b = { lat: 40.01, lon: -3.0 };
approx(Image2Route.haversineKm(a, b) * 1000, 1110, 50, 'haversine ~1110m for 0.01 deg lat');
eq(Image2Route.haversineKm(a, a), 0, 'haversine same point = 0');

// totalKm monotonically increases with added distance
approx(Image2Route.totalKm([a, a]), 0, 1e-9, 'totalKm no movement = 0');
ok(Image2Route.totalKm([a, b]) > 0, 'totalKm positive for movement');

// detectMode: all-white opaque image => dark (light background)
const whiteImg = makeImage(16, 16, (i) => white);
eq(Image2Route.detectMode(whiteImg), 'dark', 'detectMode white => dark');
// transparent image (alpha 0 border)
const clearImg = makeImage(16, 16, (i) => ({ r: 255, g: 255, b: 255, a: 0 }));
eq(Image2Route.detectMode(clearImg), 'transparent', 'detectMode alpha0 => transparent');

// sampleGrid: solid black on a 4x4 image, dark mode, thr 50
const blackImg = makeImage(8, 8, (i) => black);
const sg = Image2Route.sampleGrid(blackImg, 8, 'dark', 50);
eq(sg.rows, 8, 'sampleGrid rows');
eq(sg.cols, 8, 'sampleGrid cols');
eq(sg.modeUsed, 'dark', 'sampleGrid modeUsed');
ok(sg.grid[0] === 1 && sg.grid[sg.grid.length - 1] === 1, 'sampleGrid all ink');

// sampleGrid: all white, dark mode => no ink
const ws = Image2Route.sampleGrid(whiteImg, 8, 'dark', 50);
eq(ws.grid.reduce((s, v) => s + v, 0), 0, 'sampleGrid white dark => no ink');

// trimGrid removes empty borders
const g = new Uint8Array(5 * 5);
g[1 * 5 + 2] = 1; g[2 * 5 + 2] = 1; g[3 * 5 + 2] = 1; // vertical bar in middle
const tg = Image2Route.trimGrid(g, 5, 5);
eq(tg.rows, 3, 'trimGrid rows');
eq(tg.cols, 1, 'trimGrid cols');
eq(tg.offsetX, 2, 'trimGrid offsetX');
eq(tg.offsetY, 1, 'trimGrid offsetY');
eq(tg.grid.reduce((s, v) => s + v, 0), 3, 'trimGrid ink count');

// empty grid trim
const te = Image2Route.trimGrid(new Uint8Array(9), 3, 3);
eq(te.rows, 0, 'trimGrid empty rows');

// buildPathCells: 3-cell bar should produce a connected path visiting all
const path = Image2Route.buildPathCells(tg.grid, tg.rows, tg.cols);
eq(path.length, 3, 'buildPathCells visits all ink cells');
(function () {
  const set = new Set(path.map((p) => p[0] * tg.cols + p[1]));
  eq(set.size, 3, 'buildPathCells no duplicate cells');
})();
// continuity: consecutive cells share an edge (king move)
(function () {
  let continuous = true;
  for (let i = 1; i < path.length; i++) {
    const dr = Math.abs(path[i][0] - path[i - 1][0]);
    const dc = Math.abs(path[i][1] - path[i - 1][1]);
    if (dr > 1 || dc > 1) { continuous = false; break; }
  }
  ok(continuous, 'buildPathCells consecutive cells adjacent');
})();

// connectedComponents: single bar = 1 component
(function () {
  const cc = Image2Route.connectedComponents(tg.grid, tg.rows, tg.cols);
  eq(cc.length, 1, 'connectedComponents single component');
})();

// gridToLatLngs: origin center of (0,0), grows down/right
const origin = { lat: 40.0, lon: -3.0 };
const cells = [[0, 0], [0, 1], [1, 0]];
const lm = Image2Route.gridToLatLngs(cells, origin, 111000, 2, 2);
eq(lm.length, 3, 'gridToLatLngs count');
approx(lm[0].lat, origin.lat, 1e-9, 'gridToLatLngs origin cell lat');
approx(lm[0].lon, origin.lon, 1e-9, 'gridToLatLngs origin cell lon');
ok(lm[1].lon > lm[0].lon, 'gridToLatLngs east increases lon');
ok(lm[2].lat < lm[0].lat, 'gridToLatLngs south decreases lat');

// originFromTopLeft: center(0,0) south/east of NW corner
const o = Image2Route.originFromTopLeft(40.0, -3.0, 2, 2, 111000);
ok(o.lat < 40.0, 'originFromTopLeft lat south of corner');
ok(o.lon > -3.0, 'originFromTopLeft lon east of corner');

// gridMeters
(function () {
  const gm = Image2Route.gridMeters(5, 4, 10); // rows=5, cols=4
  eq(gm.w, 40, 'gridMeters w = cols*cell');
  eq(gm.h, 50, 'gridMeters h = rows*cell');
})();

console.log('gpx.js');

// makeGpx produces valid-ish XML
(function () {
  const pts = [
    { lat: 40.41, lon: -3.70 },
    { lat: 40.411, lon: -3.699 }
  ];
  const xml = Gpx.makeGpx(pts, { name: 'Test', speedKmh: 8 });
  ok(typeof xml === 'string' && xml.length > 0, 'makeGpx returns non-empty string');
   ok(xml.indexOf('<gpx ') !== -1, 'makeGpx has <gpx> root');
  ok(xml.indexOf('xmlns=') !== -1, 'makeGpx has xmlns');
  ok(xml.indexOf('<trk>') !== -1, 'makeGpx has <trk>');
  ok(xml.indexOf('<trkseg>') !== -1, 'makeGpx has <trkseg>');
  eq(xml.split('<trkpt').length - 1, 2, 'makeGpx one trkpt per point');
  ok(xml.indexOf('<name>Test</name>') !== -1, 'makeGpx includes name');
  ok(xml.indexOf('xmlns="http://www.w3.org/2001/XMLSchema"') !== -1 || xml.indexOf('xmlns=') !== -1, 'makeGpx namespace');
   ok(xml.trimEnd().endsWith('</gpx>'), 'makeGpx closed tag');
  // XML-escape check
  const esc = Gpx.makeGpx([{ lat: 40, lon: -3 }], { name: 'A&B<name>' });
  ok(esc.indexOf('A&amp;B&lt;name&gt;') !== -1, 'makeGpx escapes entities');
})();

// gpx haversine matches image2route's
approx(Gpx.haversineKm(a, b) * 1000, Image2Route.haversineKm(a, b) * 1000, 1e-6, 'both haversine agree');

console.log('demoImages.js');

(function () {
  const heart = DemoImages.fieldToBitmap(DemoImages.heartField(), 20, 22, 2);
  ok(heart.length > 0, 'fieldToBitmap returns bitmap');
  const ink = heart.reduce((s, v) => s + v, 0);
  ok(ink > 20, 'heart has a decent amount of ink');
  const star = DemoImages.fieldToBitmap(DemoImages.starField(), 20, 20, 2);
  ok(star.reduce((s, v) => s + v, 0) > 20, 'star has ink');
  const duck = DemoImages.fieldToBitmap(DemoImages.duckField(), 18, 24, 2);
  ok(duck.reduce((s, v) => s + v, 0) > 20, 'duck has ink');
  eq(DemoImages.demoNames.length, 3, 'demoNames has 3');
})();

// End-to-end: heart bitmap -> imageData-like grid through the full pipeline
(function () {
  const rows = 24, cols = 26;
  const bitmap = DemoImages.fieldToBitmap(DemoImages.heartField(), rows, cols, 1);
  const w = rows * 4, h = cols * 4;
  const data = new Uint8ClampedArray(w * h * 4);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const ink = bitmap[r * cols + c];
      for (let py = 0; py < 4; py++) {
        for (let px = 0; px < 4; px++) {
          const i = ((r * 4 + py) * cols * 4 + (c * 4 + px)) * 4;
          data[i] = ink ? 0 : 255;
          data[i + 1] = ink ? 0 : 255;
          data[i + 2] = ink ? 0 : 255;
          data[i + 3] = 255;
        }
      }
    }
  }
  const img = { width: w, height: h, data: data };
  const sg = Image2Route.sampleGrid(img, 40, 'dark', 50);
  const tg = Image2Route.trimGrid(sg.grid, sg.rows, sg.cols);
  ok(tg.rows > 0 && tg.cols > 0, 'e2e trimmed grid non-empty');
  const path = Image2Route.buildPathCells(tg.grid, tg.rows, tg.cols);
  ok(path.length > 0, 'e2e path non-empty');
  const origin = { lat: 40.0, lon: -3.0 };
  const ll = Image2Route.gridToLatLngs(path, origin, 30, tg.rows, tg.cols);
  const km = Image2Route.totalKm(ll);
  ok(km > 0, 'e2e total distance positive');
  const xml = Gpx.makeGpx(ll, { name: 'Heart route', speedKmh: 8 });
  ok(xml.indexOf('<trkpt') !== -1, 'e2e GPX generated');
})();

console.log('');
console.log(passed + ' passed, ' + failed + ' failed');
if (failed > 0) {
  console.log('Failing tests:');
  failures.forEach((f) => console.log('  - ' + f));
  process.exit(1);
}
process.exit(0);

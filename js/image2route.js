(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.Image2Route = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // Approx meters per degree (lat ~ constant, lon depends on latitude)
  var M_PER_DEG_LAT = 111320;

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function metersPerDegLon(lat) {
    return M_PER_DEG_LAT * Math.cos((lat * Math.PI) / 180);
  }

  function haversineKm(a, b) {
    var R = 6371;
    var dLat = ((b.lat - a.lat) * Math.PI) / 180;
    var dLon = ((b.lon - a.lon) * Math.PI) / 180;
    var la1 = (a.lat * Math.PI) / 180;
    var la2 = (b.lat * Math.PI) / 180;
    var h =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(la1) * Math.cos(la2) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
  }

  function totalKm(points) {
    var d = 0;
    for (var i = 1; i < points.length; i++) d += haversineKm(points[i - 1], points[i]);
    return d;
  }

  // Decide ink mode automatically from an imageData-like object.
  // Heuristic: inspects a thin border. If border is mostly transparent => 'transparent'.
  // Else if border luminance is light => image is dark-on-light => 'dark' (keep dark).
  // Else => 'light' (keep light).
  function detectMode(imageData) {
    var data = imageData.data;
    var w = imageData.width;
    var h = imageData.height;
    if (!data || w < 4 || h < 4) return 'dark';

    var sumA = 0, sumL = 0, n = 0;
    var m = Math.max(1, Math.round(Math.min(w, h) * 0.06));
    function add(x, y) {
      var i = (y * w + x) * 4;
      sumA += data[i + 3];
      sumL += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      n++;
    }
    var x, y;
    for (x = 0; x < w; x++) { for (y = 0; y < m; y++) add(x, y); for (y = h - m; y < h; y++) add(x, y); }
    for (y = m; y < h - m; y++) { for (x = 0; x < m; x++) add(x, y); for (x = w - m; x < w; x++) add(x, y); }
    if (n === 0) return 'dark';
    var avgA = sumA / n;
    var avgL = sumL / n;
    if (avgA < 245) return 'transparent';
    if (avgL > 130) return 'dark';
    if (avgL < 110) return 'light';
    return 'dark';
  }

  // Sample a source imageData into a binary grid preserving aspect ratio.
  // size => number of cells along the longer dimension.
  // threshold (2..98): higher => more ink kept.
  // returns { grid: Uint8Array(rows*cols), rows, cols, modeUsed }
  function sampleGrid(imageData, size, mode, threshold) {
    size = clamp(size | 0, 4, 64);
    threshold = clamp(threshold == null ? 50 : threshold, 0, 100);
    var data = imageData.data;
    var w = imageData.width;
    var h = imageData.height;
    var modeUsed = mode === 'auto' || !mode ? detectMode(imageData) : mode;

    var cols, rows;
    if (w >= h) {
      cols = size;
      rows = Math.max(2, Math.round(size * h / w));
    } else {
      rows = size;
      cols = Math.max(2, Math.round(size * w / h));
    }

    var grid = new Uint8Array(rows * cols);
    var cw = w / cols;
    var ch = h / rows;

    for (var r = 0; r < rows; r++) {
      var y0 = Math.floor(r * ch);
      var y1 = Math.min(h, Math.max(y0 + 1, Math.ceil((r + 1) * ch)));
      for (var c = 0; c < cols; c++) {
        var x0 = Math.floor(c * cw);
        var x1 = Math.min(w, Math.max(x0 + 1, Math.ceil((c + 1) * cw)));
        var sumL = 0, sumA = 0, count = 0;
        for (var yy = y0; yy < y1; yy++) {
          for (var xx = x0; xx < x1; xx++) {
            var i = (yy * w + xx) * 4;
            sumL += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
            sumA += data[i + 3];
            count++;
          }
        }
        if (count === 0) continue;
        var L = sumL / count;
        var A = sumA / count;
        var ink = false;
        if (modeUsed === 'transparent') {
          ink = A > (255 * (100 - threshold) / 100);
        } else if (modeUsed === 'light') {
          ink = L > (255 * (100 - threshold) / 100);
        } else {
          ink = L < (255 * threshold / 100);
        }
        if (ink) grid[r * cols + c] = 1;
      }
    }
    return { grid: grid, rows: rows, cols: cols, modeUsed: modeUsed };
  }

  // Remove empty border rows/cols. returns { grid, rows, cols, offsetX, offsetY }
  function trimGrid(grid, rows, cols) {
    var top = -1, bottom = -1, left = -1, right = -1;
    for (var r = 0; r < rows; r++) {
      for (var c = 0; c < cols; c++) {
        if (grid[r * cols + c]) {
          if (top === -1) top = r;
          bottom = r;
          if (left === -1) left = c;
          right = c;
        }
      }
    }
    if (top === -1) return { grid: new Uint8Array(0), rows: 0, cols: 0, offsetX: 0, offsetY: 0 };
    var nRows = bottom - top + 1;
    var nCols = right - left + 1;
    var out = new Uint8Array(nRows * nCols);
    for (var rr = 0; rr < nRows; rr++) {
      for (var cc = 0; cc < nCols; cc++) {
        out[rr * nCols + cc] = grid[(rr + top) * cols + (cc + left)];
      }
    }
    return { grid: out, rows: nRows, cols: nCols, offsetX: left, offsetY: top };
  }

  // 4-connected components. returns array of cells [[r,c], ...]
  function connectedComponents(grid, rows, cols) {
    var seen = new Uint8Array(rows * cols);
    var comps = [];
    var dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (var s = 0; s < rows * cols; s++) {
      if (seen[s] || !grid[s]) continue;
      var queue = [s];
      seen[s] = 1;
      var comp = [];
      while (queue.length) {
        var cur = queue.pop();
        var cr = (cur / cols) | 0;
        var cc = cur % cols;
        comp.push([cr, cc]);
        for (var d = 0; d < 4; d++) {
          var nr = cr + dirs[d][0];
          var nc = cc + dirs[d][1];
          if (nr < 0 || nc < 0 || nr >= rows || nc >= cols) continue;
          var ni = nr * cols + nc;
          if (!seen[ni] && grid[ni]) {
            seen[ni] = 1;
            queue.push(ni);
          }
        }
      }
      comps.push(comp);
    }
    return comps;
  }

  function dist(ax, ay, bx, by) {
    var dx = ax - bx, dy = ay - by;
    return Math.sqrt(dx * dx + dy * dy);
  }

  // Greedy nearest-neighbour ordering of a list of [r,c], starting at startIdx.
  function orderByNearest(cells, startIdx) {
    var n = cells.length;
    if (n <= 1) return cells.slice();
    var visited = new Uint8Array(n);
    var order = [];
    var cur = startIdx;
    visited[cur] = 1;
    order.push(cur);
    for (var step = 1; step < n; step++) {
      var cr = cells[cur][0], cc = cells[cur][1];
      var best = -1, bestD = Infinity;
      for (var i = 0; i < n; i++) {
        if (visited[i]) continue;
        var d = dist(cr, cc, cells[i][0], cells[i][1]);
        if (d < bestD) { bestD = d; best = i; }
      }
      if (best === -1) break;
      visited[best] = 1;
      order.push(best);
      cur = best;
    }
    return order.map(function (i) { return cells[i]; });
  }

  function farthestFromCentroid(cells) {
    var mr = 0, mc = 0;
    for (var i = 0; i < cells.length; i++) { mr += cells[i][0]; mc += cells[i][1]; }
    mr /= cells.length; mc /= cells.length;
    var best = 0, bestD = -1;
    for (i = 0; i < cells.length; i++) {
      var d = dist(mr, mc, cells[i][0], cells[i][1]);
      if (d > bestD) { bestD = d; best = i; }
    }
    return best;
  }

  // Build an ordered list of [r,c] cells (a continuous path) covering all ink cells.
  // Starts at the topmost-leftmost ink cell, then greedily visits the nearest
  // unvisited cell (Hill-climbing tour). Yields one continuous polyline that
  // wanders through the shape and, when it exhausts a stroke, jumps to the
  // nearest remaining stroke. Good enough for a v0.1 route trace.
  function buildPathCells(grid, rows, cols) {
    var all = [];
    for (var s = 0; s < rows * cols; s++) if (grid[s]) all.push([s / cols | 0, s % cols]);
    if (all.length === 0) return [];
    var startIdx = 0, bestR = Infinity, bestC = Infinity;
    for (var i = 0; i < all.length; i++) {
      var r = all[i][0], c = all[i][1];
      if (r < bestR || (r === bestR && c < bestC)) { bestR = r; bestC = c; startIdx = i; }
    }
    return orderByNearest(all, startIdx);
  }

  // Map ordered [r,c] cells to lat/lon cell-centers.
  // origin = {lat,lon} is the center of cell (0,0). Image grows down/right.
  function gridToLatLngs(cells, origin, cellMeters, rows, cols) {
    var out = [];
    for (var i = 0; i < cells.length; i++) {
      var dSouth = cells[i][0] * cellMeters;
      var dEast = cells[i][1] * cellMeters;
      var lat = origin.lat - dSouth / M_PER_DEG_LAT;
      var lon = origin.lon + dEast / metersPerDegLon(origin.lat);
      out.push({ lat: lat, lon: lon });
    }
    return out;
  }

  // origin = center of cell (0,0), i.e. the top-left-most cell center, given the
  // NW corner (top-left corner) as a lat/lon. Cell grows down (south) and right
  // (east) from the corner.
  function originFromTopLeft(topLeftLat, topLeftLon, cols, rows, cellMeters) {
    var lat = topLeftLat - (0.5 * cellMeters) / M_PER_DEG_LAT;
    var lon = topLeftLon + (0.5 * cellMeters) / metersPerDegLon(topLeftLat);
    return { lat: lat, lon: lon };
  }

  // Grid extent in meters (for reference / display)
  function gridMeters(rows, cols, cellMeters) {
    return { w: cols * cellMeters, h: rows * cellMeters };
  }

  return {
    M_PER_DEG_LAT: M_PER_DEG_LAT,
    clamp: clamp,
    metersPerDegLon: metersPerDegLon,
    haversineKm: haversineKm,
    totalKm: totalKm,
    detectMode: detectMode,
    sampleGrid: sampleGrid,
    trimGrid: trimGrid,
    connectedComponents: connectedComponents,
    orderByNearest: orderByNearest,
    buildPathCells: buildPathCells,
    gridToLatLngs: gridToLatLngs,
    originFromTopLeft: originFromTopLeft,
    gridMeters: gridMeters
  };
});

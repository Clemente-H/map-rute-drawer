(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.DemoImages = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function inPoly(x, y, poly) {
    var inside = false;
    for (var i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      var xi = poly[i].x, yi = poly[i].y, xj = poly[j].x, yj = poly[j].y;
      var intersect = (yi > y) !== (yj > y) &&
        x < ((xj - xi) * (y - yi)) / (yj - yi) + xi;
      if (intersect) inside = !inside;
    }
    return inside;
  }

  // Heart on a small grid (0..1 coords). Returns boolean function.
  function heartField(g) {
    return function (x, y) {
      // normalized heart curve around center
      var cx = 0.5, cy = 0.55;
      var dx = (x - cx) * 2.4;
      var dy = (y - cy) * 2.4;
      var a = dx * dx - dy * dy;
      // classic implicit heart: (x^2 + y^2 - 1)^3 - x^2*y^3 <= 0
      var t = Math.pow(dx * dx + dy * dy - 1, 3) - dx * dx * dy * dy * dy;
      return t <= 0;
    };
  }

  function starField(g) {
    return function (x, y) {
      var cx = 0.5, cy = 0.52;
      var R = 0.42, r = 0.18;
      var ang = Math.atan2(y - cy, x - cx);
      var d = Math.sqrt(Math.pow(x - cx, 2) + Math.pow(y - cy, 2));
      // 5-point star: alternate outer/inner radius
      var step = Math.PI / 5;
      var k = Math.floor((ang + Math.PI / 2) / step) % 10;
      var rad = (k % 2 === 0) ? R : r;
      return d <= rad;
    };
  }

  // Duck: head circle + body ellipse + beak triangle.
  function duckField(g) {
    return function (x, y) {
      // body ellipse
      var bx = (x - 0.42) / 0.32, by = (y - 0.66) / 0.26;
      var body = bx * bx + by * by <= 1;
      // neck+head
      var hx = (x - 0.62) / 0.14, hy = (y - 0.36) / 0.20;
      var head = hx * hx + hy * hy <= 1;
      var neck = ((x - 0.52) / 0.11) * ((x - 0.52) / 0.11) + ((y - 0.5) / 0.2) * ((y - 0.5) / 0.2) <= 1;
      // beak
      var beak = inPoly(x, y, [{ x: 0.72, y: 0.34 }, { x: 0.92, y: 0.40 }, { x: 0.72, y: 0.44 }]);
      return body || head || neck || beak;
    };
  }

  // Build a Uint8Array bitmap (rows*cols) from a boolean field fn with margin.
  function fieldToBitmap(field, rows, cols, margin) {
    margin = margin || 4;
    var out = new Uint8Array(rows * cols);
    for (var r = 0; r < rows; r++) {
      for (var c = 0; c < cols; c++) {
        var u = (c + 0.5) / cols;
        var v = (r + 0.5) / rows;
        if (field(u, v)) out[r * cols + c] = 1;
      }
    }
    return out;
  }

  // Rasterize a bitmap (0/1) into an ImageData-like canvas, dark ink on white bg.
  // Only usable in a browser (guards on document). Returns a canvas.
  function bitmapToCanvas(bitmap, rows, cols, cellPx) {
    if (typeof document === 'undefined') return null;
    cellPx = cellPx || 12;
    var canvas = document.createElement('canvas');
    canvas.width = cols * cellPx;
    canvas.height = rows * cellPx;
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#111111';
    for (var r = 0; r < rows; r++) {
      for (var c = 0; c < cols; c++) {
        if (bitmap[r * cols + c]) ctx.fillRect(c * cellPx, r * cellPx, cellPx, cellPx);
      }
    }
    return canvas;
  }

  return {
    heartField: heartField,
    starField: starField,
    duckField: duckField,
    fieldToBitmap: fieldToBitmap,
    bitmapToCanvas: bitmapToCanvas,
    demoNames: ['corazon', 'estrella', 'pato']
  };
});

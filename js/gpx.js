(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.Gpx = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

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

  function esc(s) {
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }

  function iso(d) {
    return d.toISOString().replace(/\.\d{3}Z$/, 'Z');
  }

  // points: [{lat, lon}, ...]
  // opts: { name, speedKmh }
  // Returns GPX 1.1 XML string with a single <trk>/<trkseg> and per-point time.
  function makeGpx(points, opts) {
    opts = opts || {};
    var name = esc(opts.name || 'Ruta dibujada');
    var desc = esc(opts.description || 'Generada por map-route-drawer');
    var creator = esc(opts.creator || 'map-route-drawer');
    var speedKmh = opts.speedKmh > 0 ? opts.speedKmh : 8;
    var mps = speedKmh / 3.6;
    var startTime = opts.startTime instanceof Date ? opts.startTime : new Date();

    var lines = [];
    lines.push('<?xml version="1.0" encoding="UTF-8"?>');
    lines.push('<gpx version="1.1" creator="' + creator + '" xmlns="http://www.topografix.com/GPX/1/1" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:schemaLocation="http://www.topografix.com/GPX/1/1 http://www.topografix.com/GPX/1/1/gpx.xsd">');
    lines.push('  <metadata>');
    lines.push('    <name>' + name + '</name>');
    lines.push('    <desc>' + desc + '</desc>');
    lines.push('    <time>' + iso(startTime) + '</time>');
    lines.push('  </metadata>');
    lines.push('  <trk>');
    lines.push('    <name>' + name + '</name>');
    lines.push('    <desc>' + desc + '</desc>');
    lines.push('    <trkseg>');

    var t = startTime.getTime();
    for (var i = 0; i < points.length; i++) {
      var p = points[i];
      if (i > 0) {
        var km = haversineKm(points[i - 1], p);
        var sec = mps > 0 ? (km * 1000) / mps : 0;
        t += Math.max(0, sec) * 1000;
      }
      lines.push('      <trkpt lat="' + p.lat.toFixed(6) + '" lon="' + p.lon.toFixed(6) + '">');
      lines.push('        <ele>' + (opts.ele != null ? opts.ele : 0) + '</ele>');
      lines.push('        <time>' + iso(new Date(t)) + '</time>');
      lines.push('      </trkpt>');
    }

    lines.push('    </trkseg>');
    lines.push('  </trk>');
    lines.push('</gpx>');
    return lines.join('\n');
  }

  return { makeGpx: makeGpx, haversineKm: haversineKm };
});

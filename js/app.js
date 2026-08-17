(function () {
  'use strict';
  if (typeof window === 'undefined' || !window.L) {
    // app.js is browser-only.
    throw new Error('app.js requires a browser DOM and Leaflet (window.L).');
  }
  var I = window.Image2Route;
  var G = window.Gpx;
  var D = window.DemoImages;

  // ---- state ----
  var state = {
    imageData: null,      // source canvas ImageData
    lastRoute: null,      // { latlngs, bounds, inkCells, pts, km, extM }
    name: 'Ruta dibujada'
  };
  var startLatLng = null; // fixed anchor for placement (map center / geo)

  // ---- refs ----
  var $res = document.getElementById('res');
  var $thr = document.getElementById('thr');
  var $gm = document.getElementById('gm');
  var $mode = document.getElementById('mode');
  var $resVal = document.getElementById('resVal');
  var $thrVal = document.getElementById('thrVal');
  var $gmVal = document.getElementById('gmVal');
  var $drop = document.getElementById('drop');
  var $file = document.getElementById('file');
  var $preview = document.getElementById('preview');
  var $fit = document.getElementById('fit');
  var $download = document.getElementById('download');
  var $demos = document.getElementById('demos');
  var $panel = document.getElementById('panel');
  var $collapse = document.getElementById('collapse');
  var $stats = document.getElementById('stats');
  var $cInk = document.getElementById('c-ink');
  var $cPts = document.getElementById('c-pts');
  var $cDist = document.getElementById('c-dist');
  var $cExt = document.getElementById('c-ext');
  var $toast = document.getElementById('toast');

  // ---- map ----
  var map = L.map('map', { zoomControl: true }).setView([40.4168, -3.7038], 13);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
  }).addTo(map);

  map.locate({ setView: false });
  map.on('locationfound', function (loc) {
    startLatLng = L.latLng(loc.latlng.lat, loc.latlng.lng);
    map.setView(startLatLng, 13);
    toast('Ubicaci&oacute;n obtenida: la ruta se ancla all&#xed;.');
  });
  map.on('locationerror', function () {
    startLatLng = L.latLng(40.4168, -3.7038);
    toast('Sin geolocalizaci&oacute;n: se ancla en Madrid centro.');
  });

  var polyline = null;
  var startMarker = null;
  var endMarker = null;

  // ---- helpers ----
  var toastTimer = null;
  function toast(msg, ms) {
    $toast.innerHTML = msg;
    $toast.classList.add('show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { $toast.classList.remove('show'); }, ms || 2600);
  }

  function readImage(imgEl) {
    var w = imgEl.naturalWidth || imgEl.width;
    var h = imgEl.naturalHeight || imgEl.height;
    // cap source pixels for performance; keep aspect ratio
    var maxSide = 512;
    var scale = Math.min(1, maxSide / Math.max(w, h));
    var cw = Math.max(1, Math.round(w * scale));
    var ch = Math.max(1, Math.round(h * scale));
    var canvas = document.createElement('canvas');
    canvas.width = cw;
    canvas.height = ch;
    var ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(imgEl, 0, 0, cw, ch);
    var imageData = ctx.getImageData(0, 0, cw, ch);
    state.imageData = imageData;
  }

  function computeRoute() {
    if (!state.imageData) { clearRoute(); return; }
    var res = +$res.value;
    var thr = +$thr.value;
    var mode = $mode.value;
    var cellMeters = +$gm.value;
    var center = (startLatLng || map.getCenter());

    var sampled = I.sampleGrid(state.imageData, res, mode, thr);
    var trimmed = I.trimGrid(sampled.grid, sampled.rows, sampled.cols);
    var pathCells = I.buildPathCells(trimmed.grid, trimmed.rows, trimmed.cols);

    if (pathCells.length === 0) {
      clearRoute();
      toast('Ning&#xFA;n pixel de tinta encontrado. Sube el umbral o cambia el modo.');
      return;
    }

    var rows = trimmed.rows, cols = trimmed.cols;
    var totalW = cols * cellMeters;
    var totalH = rows * cellMeters;

    // Center the shape on the anchor point.
    var nwLat = center.lat + (totalH / 2) / I.M_PER_DEG_LAT;
    var nwLon = center.lon - (totalW / 2) / I.metersPerDegLon(center.lat);
    var origin = I.originFromTopLeft(nwLat, nwLon, cols, rows, cellMeters);
    var latlngs = I.gridToLatLngs(pathCells, origin, cellMeters, rows, cols);
    var km = I.totalKm(latlngs);
    var extM = Math.max(totalW, totalH);

    state.lastRoute = {
      latlngs: latlngs,
      bounds: L.latLngBounds(latlngs),
      inkCells: pathCells.length,
      pts: latlngs.length,
      km: km,
      extM: extM
    };
    render();
  }

  function render() {
    if (!state.lastRoute) return;
    var r = state.lastRoute;

    if (polyline) map.removeLayer(polyline);
    polyline = L.polyline(r.latlngs, {
      color: '#ff3b30', weight: 5, opacity: 0.9, lineCap: 'round', lineJoin: 'round'
    }).addTo(map);
    if (startMarker) map.removeLayer(startMarker);
    if (endMarker) map.removeLayer(endMarker);
    startMarker = L.marker(r.latlngs[0], { title: 'Inicio' }).addTo(map);
    endMarker = L.marker(r.latlngs[r.latlngs.length - 1], { title: 'Fin' }).addTo(map);

    $cInk.textContent = r.inkCells;
    $cPts.textContent = r.pts;
    $cDist.textContent = (r.km * 1000).toFixed(0) + ' m';
    $cExt.textContent = r.extM.toFixed(0) + ' m';
    $stats.classList.add('shown');
    $download.disabled = false;
  }

  function clearRoute() {
    state.lastRoute = null;
    if (polyline) { map.removeLayer(polyline); polyline = null; }
    if (startMarker) { map.removeLayer(startMarker); startMarker = null; }
    if (endMarker) { map.removeLayer(endMarker); endMarker = null; }
    $stats.classList.remove('shown');
    $download.disabled = true;
  }

  function fit() {
    if (state.lastRoute) map.fitBounds(state.lastRoute.bounds, { padding: [40, 40] });
    else toast('A&#xFA;n no hay ruta.');
  }

  function syncSliders() {
    $resVal.textContent = $res.value;
    $thrVal.textContent = $thr.value;
    $gmVal.textContent = $gm.value;
  }

  var recomputeTimer = null;
  function scheduleCompute() {
    syncSliders();
    if (recomputeTimer) clearTimeout(recomputeTimer);
    recomputeTimer = setTimeout(computeRoute, 120);
  }

  // ---- image inputs ----
  function setImageFromURL(url, name) {
    var img = new Image();
    img.onload = function () {
      readImage(img);
      state.name = name || 'Ruta dibujada';
      $preview.src = url;
      $preview.classList.add('shown');
      $drop.querySelector('span').innerHTML = 'Imagen cargada: <b>' + (name || 'archivo') + '</b> (clic para reemplazar)';
      startLatLng = map.getCenter(); // re-anchor to current view
      computeRoute();
    };
    img.onerror = function () { toast('No se pudo cargar la imagen.'); };
    img.src = url;
  }

  function handleFile(file) {
    if (!file || !file.type || file.type.indexOf('image/') !== 0) {
      toast('Eso no parece una imagen.');
      return;
    }
    var reader = new FileReader();
    reader.onload = function (e) { setImageFromURL(e.target.result, file.name); };
    reader.readAsDataURL(file);
  }

  function showFilePicker() { $file.click(); }

  // ---- demos ----
  var demoDefs = [
    { key: 'corazon', label: 'Coraz&oacute;n', field: D.heartField, rows: 40, cols: 44 },
    { key: 'estrella', label: 'Estrella', field: D.starField, rows: 40, cols: 40 },
    { key: 'pato', label: 'Pato', field: D.duckField, rows: 36, cols: 46 },
    { key: 'cat1', label: 'Gato cat1', file: 'assets/cat1.jpg', name: 'Cat 1' },
    { key: 'catmeme2', label: 'Meme gato', file: 'assets/catmeme2.jpg', name: 'Cat meme 2' }
  ];
  demoDefs.forEach(function (def) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'icon-btn';
    b.innerHTML = def.label;
    b.addEventListener('click', function () {
      if (def.file) {
        setImageFromURL(def.file, def.name);
        return;
      }
      var field = typeof def.field === 'function' ? def.field() : def.field;
      var bitmap = D.fieldToBitmap(field, def.rows, def.cols);
      var canvas = D.bitmapToCanvas(bitmap, def.rows, def.cols, 10);
      var ctx = canvas.getContext('2d');
      state.imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      // use the canvas as a data URL for the preview
      state.name = 'Demo: ' + def.key;
      $preview.src = canvas.toDataURL();
      $preview.classList.add('shown');
      $drop.querySelector('span').innerHTML = 'Demo: <b>' + def.key + '</b>';
      startLatLng = map.getCenter();
      computeRoute();
    });
    $demos.appendChild(b);
  });

  // ---- events ----
  $res.addEventListener('input', scheduleCompute);
  $thr.addEventListener('input', scheduleCompute);
  $gm.addEventListener('input', scheduleCompute);
  $mode.addEventListener('change', computeRoute);
  $fit.addEventListener('click', fit);
  $download.addEventListener('click', function () {
    if (!state.lastRoute) return;
    var gpx = G.makeGpx(state.lastRoute.latlngs, { name: state.name, speedKmh: 8 });
    var blob = new Blob([gpx], { type: 'application/gpx+xml' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = (state.name || 'ruta').replace(/[^\w.-]+/g, '_') + '.gpx';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
    toast('GPX descargado. &#127881;');
  });

  $drop.addEventListener('click', showFilePicker);
  $file.addEventListener('change', function (e) {
    if (e.target.files && e.target.files[0]) handleFile(e.target.files[0]);
    e.target.value = '';
  });

  ['dragenter', 'dragover'].forEach(function (ev) {
    $drop.addEventListener(ev, function (e) {
      e.preventDefault(); e.stopPropagation();
      $drop.classList.add('hover');
    });
  });
  ['dragleave', 'drop'].forEach(function (ev) {
    $drop.addEventListener(ev, function (e) {
      e.preventDefault(); e.stopPropagation();
      $drop.classList.remove('hover');
    });
  });
  $drop.addEventListener('drop', function (e) {
    var file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (file) handleFile(file);
  });
  document.addEventListener('dragover', function (e) { e.preventDefault(); });
  document.addEventListener('drop', function (e) { e.preventDefault(); });

  window.addEventListener('paste', function (e) {
    var items = e.clipboardData && e.clipboardData.items;
    if (!items) return;
    for (var i = 0; i < items.length; i++) {
      if (items[i].type.indexOf('image/') === 0) {
        var f = items[i].getAsFile();
        if (f) { handleFile(f); break; }
      }
    }
  });

  $collapse.addEventListener('click', function () {
    var collapsed = $panel.classList.toggle('collapsed');
    $collapse.innerHTML = collapsed ? '+' : '&ndash;';
    setTimeout(function () { map.invalidateSize(); }, 160);
  });

  // ---- init ----
  syncSliders();
  $res.dispatchEvent(new Event('input'));
})();

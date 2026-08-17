# Map Route Drawer

Convierte cualquier imagen en una **ruta continua** sobre un mapa (OpenStreetMap + Leaflet)
y exportala como **GPX importable en Strava**.

100% estática: HTML + JS vanilla, sin build, sin servidor de backend.

## Uso

```bash
# servir la carpeta (cualquier servidor estático)
python3 -m http.server 8123
# y abrir http://localhost:8123
```

1. Arrastra, haz clic, o pega (`Ctrl+V`) una imagen.
2. Ajusta los controles del panel:
   - **Resolución de celdas** — Nº de celdas lado a lado en el grid (8–48). Más = trazo mas fino.
   - **Umbral de tinta** —Qué se considera «tinta». Más alto = más tinta.
   - **Granularidad (m/celda)** — Tamaño real de cada celda en metros → escala la ruta.
   - **Modo de tinta** — `Auto` / `Ink oscura` / `Ink clara` / `Transparencia (PNG)`.
3. **Encajar mapa** centra el mapa en la ruta.
4. **Descargar GPX** genera el archivo `.gpx`.

Hay tres **demos** (corazón, estrella, pato) para probar sin imagen.

Notas:
- Las imágenes JPEG no tienen canal alfa; `Transparencia` solo aplica a PNG con alpha.
- La ruta es un recorrido continuo (no se salta celdas) que pasa por todas las celdas de tinta.
- La ruta se centra en tu posición (geolocalización) o en Madrid si no la hay.
- GPX: 1 `<trk>` / 1 `<trkseg>`, velocidad por defecto 8 km/h, timestamps acumulativos.

## Cómo funciona

```
imagen → <canvas> → grid N×N de tinta
        → detección de modo (auto/dark/light/transparent)
        → trim de bordes vacíos
        → recorrido continuo (NN a partir de la celda superior-izquierda)
        → lat/lon (origen + m/celda)
        → polyline en Leaflet  +  GPX
```

## Estructura

```
index.html          UI + panel de control
css/style.css       estilos (panel oscuro, mapa, dropzone, toast)
js/image2route.js   núcleo puro (DOM-free): sampleGrid, detectMode, trimGrid,
                    buildPathCells, gridToLatLngs, distances, gridMeters...
js/gpx.js           makeGpx() → XML GPX 1.1
js/demoImages.js    patrones demo (heart/star/duck) + helpers
js/app.js           pegamento: arrastra/pega, sliders (debounce), mapa, descarga
assets/             imágenes de ejemplo
tests/run.mjs       tests de los módulos puros (Node, sin DOM)
```

## Tests

Los módulos lógicos son UMD y se prueban sin navegador:

```bash
node tests/run.mjs     # 53 tests
```

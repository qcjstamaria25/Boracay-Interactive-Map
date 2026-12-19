// ---------- Data ----------
// Coordinates are [longitude, latitude].
const places = [
    {
        id: "white", name: "White Beach", emoji: "🏖️", coords: [121.921256, 11.965549],
        desc: "Boracay's famous 4 km stretch of powdery white sand, split into Stations 1, 2 and 3.",
        tip: "Station 2 is the liveliest. Come at sunset for the best colors.",
        tags: "beach sunset swimming dining nightlife"
    },
    {
        id: "willys", name: "Willy's Rock", emoji: "🪨", coords: [121.918596, 11.968149],
        desc: "A small volcanic rock formation at Station 1 with a tiny shrine of the Virgin Mary on top.",
        tip: "Go at low tide and take photos in the morning for softer light.",
        tags: "rock landmark photo shrine"
    },
    {
        id: "luho", name: "Mount Luho", emoji: "⛰️", coords: [121.928802, 11.976602],
        desc: "The island's highest viewpoint, with a 360 degree view of Boracay and nearby islands.",
        tip: "Visit early in the morning. Bring cash for the small entrance fee.",
        tags: "viewpoint mountain hiking view"
    },
    {
        id: "puka", name: "Puka Shell Beach", emoji: "🐚", coords: [121.915254, 11.996611],
        desc: "A quieter beach on the north tip, known for its natural puka shells and golden sand.",
        tip: "Waves can be strong. Swim carefully and bring water and snacks.",
        tags: "beach shells quiet north"
    },
    {
        id: "bulabog", name: "Bulabog Beach", emoji: "🪁", coords: [121.928888, 11.965631],
        desc: "The east-side beach with steady winds, the island's hub for kiteboarding and windsurfing.",
        tip: "Best wind from November to March. Lessons are available on site.",
        tags: "kiteboarding windsurfing watersports east"
    }
];

// Each place uses three photos: images/<id>-1.jpg, -2.jpg, -3.jpg
places.forEach((p) => { p.photos = [1, 2, 3].map((n) => `images/${p.id}-${n}.jpg`); });

const COLORS = {
    primary: "#166534", sage: "#A7C4A0", bg: "#F5F7F0",
    land: "#E8EAD8", water: "#BFDBFE", road: "#FFFFFF", text: "#26352B"
};
const HOME = { center: [121.9230, 11.9810], zoom: 13.4, pitch: 60, bearing: -20 };

// ---------- State ----------
let selectedId = null;
let markers = {};
let rotating = false;
let touring = false;
let tourTimer = null;
let is3D = true;

// ---------- Elements ----------
const $ = (id) => document.getElementById(id);
const listEl = $("placeList");
const fromSel = $("fromSel");
const toSel = $("toSel");

// ---------- Map ----------
const map = new maplibregl.Map({
    container: "map",
    style: "https://tiles.openfreemap.org/styles/liberty",
    ...HOME,
    maxPitch: 75
});
map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), "top-right");
map.addControl(new maplibregl.GeolocateControl({ trackUserLocation: true }), "top-right");
map.addControl(new maplibregl.FullscreenControl(), "top-right");
map.addControl(new maplibregl.ScaleControl(), "bottom-right");

// Recolor the base map with the Nature & Green palette
function applyTheme() {
    map.getStyle().layers.forEach((layer) => {
        const id = layer.id;
        try {
            if (layer.type === "background") {
                map.setPaintProperty(id, "background-color", COLORS.land);
            } else if (layer.type === "fill") {
                if (/water/.test(id)) map.setPaintProperty(id, "fill-color", COLORS.water);
                else if (/building/.test(id)) map.setPaintProperty(id, "fill-color", "#CBD8C2");
                else if (/park|wood|forest|grass|landcover|national|nature|reserve/.test(id)) map.setPaintProperty(id, "fill-color", "#D3E0C5");
                else map.setPaintProperty(id, "fill-color", COLORS.land);
            } else if (layer.type === "fill-extrusion") {
                map.setPaintProperty(id, "fill-extrusion-color", COLORS.sage);
                map.setPaintProperty(id, "fill-extrusion-opacity", 0.85);
            } else if (layer.type === "line") {
                if (/water|boundary|admin/.test(id)) return;
                if (/casing/.test(id)) map.setPaintProperty(id, "line-color", "#C9CFB5");
                else if (/road|street|motorway|trunk|primary|secondary|tertiary|minor|service|path|bridge|tunnel|ferry|rail/.test(id)) {
                    map.setPaintProperty(id, "line-color", COLORS.road);
                }
            } else if (layer.type === "symbol") {
                map.setPaintProperty(id, "text-color", COLORS.text);
                map.setPaintProperty(id, "text-halo-color", COLORS.bg);
            }
        } catch (e) { /* some layers do not support a property; skip */ }
    });
}

// ---------- UI building ----------
function buildList(filter = "") {
    const q = filter.trim().toLowerCase();
    const results = places.filter((p) => (p.name + " " + p.tags).toLowerCase().includes(q));
    listEl.innerHTML = "";
    if (!results.length) {
        listEl.innerHTML = '<li class="empty">No places match your search.</li>';
        return;
    }
    results.forEach((p) => {
        const li = document.createElement("li");
        li.tabIndex = 0;
        li.dataset.id = p.id;
        li.className = p.id === selectedId ? "active" : "";
        li.innerHTML = `<span class="emoji">${p.emoji}</span><div><strong>${p.name}</strong><small>${p.tags.split(" ").slice(0, 3).join(", ")}</small></div>`;
        li.addEventListener("click", () => selectPlace(p.id));
        li.addEventListener("keydown", (e) => { if (e.key === "Enter") selectPlace(p.id); });
        listEl.appendChild(li);
    });
}

function buildSelects() {
    const options = places.map((p) => `<option value="${p.id}">${p.name}</option>`).join("");
    fromSel.innerHTML = '<option value="me">My location</option>' + options;
    toSel.innerHTML = options;
    fromSel.value = "white";
    toSel.value = "luho";
}

function createMarkers() {
    places.forEach((p) => {
        const el = document.createElement("div");
        el.className = "pin";
        el.title = p.name;
        el.innerHTML = `<span><b>${p.emoji}</b></span>`;
        const thumb = new Image();
        thumb.src = p.photos[0];
        thumb.alt = p.name;
        thumb.onerror = () => el.classList.add("noimg"); // no photo file yet: keep the emoji
        el.firstChild.appendChild(thumb);
        el.addEventListener("click", (e) => { e.stopPropagation(); selectPlace(p.id); });
        markers[p.id] = { el, marker: new maplibregl.Marker({ element: el, anchor: "bottom" }).setLngLat(p.coords).addTo(map) };
    });
}

// ---------- Selecting a place ----------
function selectPlace(id) {
    const p = places.find((x) => x.id === id);
    if (!p) return;
    selectedId = id;
    Object.keys(markers).forEach((k) => markers[k].el.classList.toggle("active", k === id));
    showInfo(p);
    toSel.value = id;
    buildList($("search").value);
    map.flyTo({ center: p.coords, zoom: 16, pitch: is3D ? 65 : 0, bearing: map.getBearing() + 25, duration: 2200, essential: true });
}

function showInfo(p) {
    const gallery = $("gallery");
    gallery.innerHTML = "";
    p.photos.forEach((_, i) => {
        const img = makeImg(p, i);
        img.addEventListener("click", () => openLightbox(p, i));
        gallery.appendChild(img);
    });
    $("infoTitle").textContent = p.emoji + " " + p.name;
    $("infoDesc").textContent = p.desc;
    $("infoTip").textContent = "Tip: " + p.tip;
    $("infoCard").hidden = false;
}

function closeInfo() {
    $("infoCard").hidden = true;
    selectedId = null;
    Object.values(markers).forEach((m) => m.el.classList.remove("active"));
    buildList($("search").value);
}

// ---------- View controls ----------
function resetView() {
    stopTour();
    stopRotate();
    closeInfo();
    is3D = true;
    $("btn3d").classList.add("on");
    map.flyTo({ ...HOME, duration: 2000 });
}

function toggle3D() {
    is3D = !is3D;
    $("btn3d").classList.toggle("on", is3D);
    $("btn3d").textContent = is3D ? "3D" : "2D";
    map.easeTo({ pitch: is3D ? 60 : 0, duration: 800 });
}

function rotateStep() {
    if (!rotating) return;
    map.rotateTo(map.getBearing() + 25, { duration: 2000, easing: (t) => t });
}
function startRotate() {
    rotating = true;
    $("btnRotate").classList.add("on");
    rotateStep();
}
function stopRotate() {
    rotating = false;
    $("btnRotate").classList.remove("on");
}
function toggleRotate() { rotating ? stopRotate() : startRotate(); }

// Guided tour through all places
function startTour() {
    if (touring) return stopTour();
    touring = true;
    stopRotate();
    $("btnTour").classList.add("on");
    $("btnTour").textContent = "Stop";
    let i = 0;
    selectPlace(places[i].id);
    tourTimer = setInterval(() => {
        i = (i + 1) % places.length;
        selectPlace(places[i].id);
    }, 6000);
}
function stopTour() {
    touring = false;
    clearInterval(tourTimer);
    $("btnTour").classList.remove("on");
    $("btnTour").textContent = "Tour";
}

// ---------- Directions ----------
function setRouteData(geometry) {
    map.getSource("route").setData({
        type: "FeatureCollection",
        features: geometry ? [{ type: "Feature", geometry, properties: {} }] : []
    });
}

function getCoords(value) {
    if (value !== "me") return Promise.resolve(places.find((p) => p.id === value).coords);
    return new Promise((resolve, reject) => {
        if (!navigator.geolocation) return reject(new Error("Location is not supported."));
        navigator.geolocation.getCurrentPosition(
            (pos) => resolve([pos.coords.longitude, pos.coords.latitude]),
            () => reject(new Error("Location permission was denied.")),
            { timeout: 8000 }
        );
    });
}

async function getRoute() {
    const info = $("routeInfo");
    if (fromSel.value === toSel.value) { info.textContent = "Choose two different places."; return; }
    info.textContent = "Finding route...";
    try {
        const [a, b] = await Promise.all([getCoords(fromSel.value), getCoords(toSel.value)]);
        const url = `https://router.project-osrm.org/route/v1/driving/${a.join(",")};${b.join(",")}?overview=full&geometries=geojson`;
        const res = await fetch(url);
        const data = await res.json();
        if (!data.routes || !data.routes.length) throw new Error("No route found.");
        const r = data.routes[0];
        setRouteData(r.geometry);
        info.textContent = `${(r.distance / 1000).toFixed(1)} km, about ${Math.max(1, Math.round(r.duration / 60))} min by road`;
        const bounds = r.geometry.coordinates.reduce((bd, c) => bd.extend(c), new maplibregl.LngLatBounds(a, a));
        map.fitBounds(bounds, { padding: 90, pitch: is3D ? 50 : 0, duration: 1800 });
    } catch (err) {
        info.textContent = err.message || "Could not get a route. Check your connection.";
    }
}

function clearRoute() {
    setRouteData(null);
    $("routeInfo").textContent = "";
}

// ---------- Events ----------
map.on("load", () => {
    applyTheme();
    map.addSource("route", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
    map.addLayer({
        id: "route-casing", type: "line", source: "route",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": "#FFFFFF", "line-width": 9 }
    });
    map.addLayer({
        id: "route-line", type: "line", source: "route",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": COLORS.primary, "line-width": 5 }
    });
    createMarkers();
    $("btn3d").classList.add("on");
});

map.on("moveend", rotateStep);
map.on("dragstart", () => { stopTour(); stopRotate(); });
map.on("click", () => { if (!touring) closeInfo(); });

$("search").addEventListener("input", (e) => buildList(e.target.value));
$("closeInfo").addEventListener("click", closeInfo);
$("btn3d").addEventListener("click", toggle3D);
$("btnRotate").addEventListener("click", toggleRotate);
$("btnTour").addEventListener("click", startTour);
$("btnReset").addEventListener("click", resetView);
$("goBtn").addEventListener("click", getRoute);
$("clearBtn").addEventListener("click", clearRoute);
$("infoRoute").addEventListener("click", () => {
    toSel.value = selectedId;
    if (fromSel.value === toSel.value) fromSel.value = "me";
    getRoute();
});

// Keyboard shortcuts: 1-5 jump to a place, T = 3D/2D, R = rotate, 0 = reset
document.addEventListener("keydown", (e) => {
    if (["INPUT", "SELECT", "TEXTAREA"].includes(e.target.tagName)) return;
    if (e.key >= "1" && e.key <= String(places.length)) selectPlace(places[e.key - 1].id);
    else if (e.key.toLowerCase() === "t") toggle3D();
    else if (e.key.toLowerCase() === "r") toggleRotate();
    else if (e.key === "0") resetView();
    else if (e.key === "Escape") closeInfo();
});

// ---------- Photos and lightbox ----------
// Shown when a photo file is missing, so you can see which file to add.
function placeholder(p, i) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="400"><rect width="600" height="400" fill="${COLORS.sage}"/><text x="300" y="190" font-size="90" text-anchor="middle">${p.emoji}</text><text x="300" y="260" font-size="22" text-anchor="middle" fill="${COLORS.text}" font-family="sans-serif">Add photo: ${p.photos[i]}</text></svg>`;
    return "data:image/svg+xml;utf8," + encodeURIComponent(svg);
}

function makeImg(p, i) {
    const img = new Image();
    img.alt = `${p.name} photo ${i + 1}`;
    img.onerror = () => { img.onerror = null; img.src = placeholder(p, i); };
    img.src = p.photos[i];
    return img;
}

let lbPlace = null;
let lbIndex = 0;

function openLightbox(p, i) {
    lbPlace = p;
    lbIndex = (i + p.photos.length) % p.photos.length;
    const img = $("lbImg");
    img.onerror = () => { img.onerror = null; img.src = placeholder(p, lbIndex); };
    img.src = p.photos[lbIndex];
    img.alt = `${p.name} photo ${lbIndex + 1}`;
    $("lbCaption").textContent = `${p.name} (${lbIndex + 1} of ${p.photos.length})`;
    $("lightbox").hidden = false;
}
function stepLightbox(d) { openLightbox(lbPlace, lbIndex + d); }
function closeLightbox() { $("lightbox").hidden = true; }

$("lbClose").addEventListener("click", closeLightbox);
$("lbPrev").addEventListener("click", () => stepLightbox(-1));
$("lbNext").addEventListener("click", () => stepLightbox(1));
$("lightbox").addEventListener("click", (e) => { if (e.target.id === "lightbox") closeLightbox(); });
document.addEventListener("keydown", (e) => {
    if ($("lightbox").hidden) return;
    if (e.key === "ArrowLeft") stepLightbox(-1);
    else if (e.key === "ArrowRight") stepLightbox(1);
    else if (e.key === "Escape") closeLightbox();
});

// Pins turn into photo bubbles when you zoom in close, like Google Maps
function updateZoomState() { document.body.classList.toggle("zoomed", map.getZoom() >= 15); }
map.on("zoom", updateZoomState);

// ---------- Start ----------
buildList();
buildSelects();
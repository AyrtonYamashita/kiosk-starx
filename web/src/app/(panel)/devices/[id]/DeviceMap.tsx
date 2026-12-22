"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import { useTheme } from "next-themes";
import { useHydrated } from "@/lib/client";
import type { RoutePointTuple } from "@/lib/api";
import { useRoute } from "./RouteContext";
import { clock, segments, type Stop } from "./routeMath";

/*
  Mapa de fundo da página do dispositivo (a tela toda, atrás do menu e dos cards).
  Estilos vetoriais do OpenFreeMap (esquema OpenMapTiles, sem chave): escuro = "dark", claro = "positron".
  Dá para trocar por outro provedor ou tiles próprios em NEXT_PUBLIC_MAP_STYLE_DARK / NEXT_PUBLIC_MAP_STYLE_LIGHT.
  As cores do marcador e do círculo de precisão vêm dos tokens (--blue).
*/
const STYLE = {
  dark: process.env.NEXT_PUBLIC_MAP_STYLE_DARK || "https://tiles.openfreemap.org/styles/dark",
  light: process.env.NEXT_PUBLIC_MAP_STYLE_LIGHT || "https://tiles.openfreemap.org/styles/positron",
};

// o worker é servido de public/vendor (copiado de node_modules no predev/prebuild): o bundler não o encontra sozinho
maplibregl.setWorkerUrl(`/vendor/maplibre-gl-worker.mjs?v=${maplibregl.getVersion()}`);

/** Polígono (64 lados) do círculo de precisão, em metros. */
function circle(lat: number, lon: number, meters: number): GeoJSON.Feature<GeoJSON.Polygon> {
  const pts: [number, number][] = [];
  const dLat = meters / 110_540;
  const dLon = meters / (111_320 * Math.cos((lat * Math.PI) / 180));
  for (let i = 0; i <= 64; i++) {
    const a = (i / 64) * 2 * Math.PI;
    pts.push([lon + dLon * Math.cos(a), lat + dLat * Math.sin(a)]);
  }
  return { type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [pts] } };
}

/** Trajeto em GeoJSON: os trechos (linhas), as paradas, o início e o fim. */
function routeGeo(points: RoutePointTuple[], stopList: Stop[]) {
  const segs = segments(points).filter((s) => s.length > 1);
  const line: GeoJSON.Feature<GeoJSON.MultiLineString> = { type: "Feature", properties: {}, geometry: { type: "MultiLineString", coordinates: segs.map((s) => s.map((p) => [p[2], p[1]])) } };
  const marks: GeoJSON.Feature<GeoJSON.Point>[] = stopList.map((s, i) => ({ type: "Feature", properties: { kind: "stop", label: String(i + 1), title: `${clock(s.from)}–${clock(s.to)}` }, geometry: { type: "Point", coordinates: [s.lon, s.lat] } }));
  if (points.length) {
    const a = points[0];
    const b = points[points.length - 1];
    marks.unshift({ type: "Feature", properties: { kind: "start", label: "", title: `Início ${clock(a[0])}` }, geometry: { type: "Point", coordinates: [a[2], a[1]] } });
    if (points.length > 1) marks.push({ type: "Feature", properties: { kind: "end", label: "", title: `Fim ${clock(b[0])}` }, geometry: { type: "Point", coordinates: [b[2], b[1]] } });
  }
  return { line, marks: { type: "FeatureCollection" as const, features: marks } };
}

const EMPTY: GeoJSON.FeatureCollection = { type: "FeatureCollection", features: [] };

/** Camadas da rota (criadas uma vez por estilo; os dados mudam com setData). Cores dos tokens. */
function ensureRouteLayers(m: maplibregl.Map) {
  if (m.getSource("rota")) return;
  const css = getComputedStyle(document.documentElement);
  const blue = css.getPropertyValue("--blue").trim();
  const surface = css.getPropertyValue("--surface").trim();
  const ink = css.getPropertyValue("--ink").trim();
  m.addSource("rota", { type: "geojson", data: EMPTY });
  m.addSource("rota-marcas", { type: "geojson", data: EMPTY });
  // contorno da cor do fundo: a linha aparece sobre ruas de qualquer cor
  m.addLayer({ id: "rota-casing", type: "line", source: "rota", layout: { "line-join": "round", "line-cap": "round" }, paint: { "line-color": surface, "line-width": 7 } });
  m.addLayer({ id: "rota-line", type: "line", source: "rota", layout: { "line-join": "round", "line-cap": "round" }, paint: { "line-color": blue, "line-width": 4 } });
  m.addLayer({
    id: "rota-marcas",
    type: "circle",
    source: "rota-marcas",
    paint: {
      "circle-radius": ["match", ["get", "kind"], "stop", 9, 6],
      "circle-color": ["match", ["get", "kind"], "start", surface, "end", ink, surface],
      "circle-stroke-color": ["match", ["get", "kind"], "start", ink, "end", surface, blue],
      "circle-stroke-width": ["match", ["get", "kind"], "stop", 2.5, 3],
    },
  });
  m.addLayer({
    id: "rota-numeros",
    type: "symbol",
    source: "rota-marcas",
    filter: ["==", ["get", "kind"], "stop"],
    layout: { "text-field": ["get", "label"], "text-size": 11, "text-font": ["Noto Sans Bold"], "text-allow-overlap": true },
    paint: { "text-color": ink },
  });
}

/** Espaço livre entre as colunas (o marcador fica no meio dele): mesma conta do CSS (.device-page). */
function padding(): maplibregl.PaddingOptions {
  if (window.innerWidth < 1280) return { top: 0, bottom: 0, left: 0, right: 0 };
  // esquerda: 24 + menu recolhido 78 + 16 + coluna 440 + 16; direita: 16 + coluna 440 + 24; embaixo: o card da posição
  return { top: 24, bottom: 160, left: 574, right: 480 };
}

/** Na rota, o card fica embaixo, no meio: o trajeto é enquadrado acima dele. */
function routePadding(): maplibregl.PaddingOptions {
  // celular: a folha do estado cobre os 72 px de baixo do mapa
  if (window.innerWidth < 768) return { top: 56, bottom: 96, left: 24, right: 24 };
  if (window.innerWidth < 1280) return { top: 32, bottom: 32, left: 32, right: 32 };
  return { top: 48, bottom: Math.min(460, window.innerHeight * 0.55), left: 574 + 24, right: 480 + 24 };
}

export function DeviceMap({ lat, lon, accuracyM }: { lat: number; lon: number; accuracyM: number | null }) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<maplibregl.Map | null>(null);
  const marker = useRef<maplibregl.Marker | null>(null);
  const { resolvedTheme } = useTheme();
  const style = useHydrated() ? (resolvedTheme === "dark" ? STYLE.dark : STYLE.light) : null;
  const pos = useRef({ lat, lon, accuracyM });
  const route = useRoute();
  const routeOn = route?.mode === "route";
  const geo = useMemo(() => (routeOn && route ? routeGeo(route.visible, route.stops) : null), [routeOn, route?.visible, route?.stops]); // eslint-disable-line react-hooks/exhaustive-deps
  const geoRef = useRef(geo);
  const cursorMarker = useRef<maplibregl.Marker | null>(null);
  const [styleNonce, setStyleNonce] = useState(0);
  const routeRef = useRef(routeOn);
  useLayoutEffect(() => {
    routeRef.current = routeOn;
  }, [routeOn]);
  useLayoutEffect(() => {
    geoRef.current = geo;
  }, [geo]);
  useLayoutEffect(() => {
    pos.current = { lat, lon, accuracyM };
  }, [lat, lon, accuracyM]);

  // cria o mapa (de novo ao trocar de tema: simples e sem estado extra)
  useEffect(() => {
    if (!el.current || !style) return;
    const { lat: la, lon: lo } = pos.current;
    const m = new maplibregl.Map({
      container: el.current,
      style,
      center: [lo, la],
      zoom: 16,
      attributionControl: false,
      dragRotate: false,
      pitchWithRotate: false,
      locale: {
        "CooperativeGesturesHandler.MobileHelpText": "Use dois dedos para mover o mapa",
        "CooperativeGesturesHandler.WindowsHelpText": "Use Ctrl + rolagem para dar zoom no mapa",
        "CooperativeGesturesHandler.MacHelpText": "Use ⌘ + rolagem para dar zoom no mapa",
      },
    });
    m.touchZoomRotate.disableRotation();
    // celular: o mapa vira um card no meio da página; um dedo rola a página, dois movem o mapa. No desktop o mapa é
    // o fundo da tela e continua com um dedo/mouse.
    const mobile = window.matchMedia("(max-width: 767.98px)");
    const syncGestures = () => (mobile.matches ? m.cooperativeGestures.enable() : m.cooperativeGestures.disable());
    syncGestures();
    mobile.addEventListener("change", syncGestures);
    m.setPadding(padding());
    m.addControl(new maplibregl.AttributionControl({ compact: true }), "bottom-left");
    map.current = m;

    const pin = document.createElement("div");
    pin.className = "device-pin";
    pin.setAttribute("aria-hidden", "true");
    marker.current = new maplibregl.Marker({ element: pin }).setLngLat([lo, la]).addTo(m);

    m.on("load", () => {
      const css = getComputedStyle(document.documentElement);
      const blue = css.getPropertyValue("--blue").trim();
      const { lat: a, lon: o, accuracyM: r } = pos.current;
      m.addSource("precisao", { type: "geojson", data: circle(a, o, Math.max(r ?? 0, 5)) });
      m.addLayer({ id: "precisao-fill", type: "fill", source: "precisao", paint: { "fill-color": blue, "fill-opacity": 0.14 } });
      m.addLayer({ id: "precisao-line", type: "line", source: "precisao", paint: { "line-color": blue, "line-opacity": 0.55, "line-width": 1.5 } });
      ensureRouteLayers(m);
      // avisa os efeitos da rota que o estilo está pronto (o tema troca o mapa inteiro)
      setStyleNonce((n) => n + 1);
    });
    // passar o mouse numa parada ou no início/fim mostra o horário
    const tip = new maplibregl.Popup({ closeButton: false, closeOnClick: false, className: "route-tip", offset: 12 });
    m.on("mousemove", "rota-marcas", (e) => {
      const f = e.features?.[0];
      if (!f) return;
      m.getCanvas().style.cursor = "pointer";
      tip.setLngLat((f.geometry as GeoJSON.Point).coordinates as [number, number]).setText(String(f.properties?.title ?? "")).addTo(m);
    });
    m.on("mouseleave", "rota-marcas", () => {
      m.getCanvas().style.cursor = "";
      tip.remove();
    });

    const onResize = () => m.setPadding(routeRef.current ? routePadding() : padding());
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      mobile.removeEventListener("change", syncGestures);
      marker.current = null;
      map.current = null;
      m.remove();
    };
  }, [style]);

  // rota: desenha o trajeto e esconde a última posição (o marcador e o círculo de precisão)
  useEffect(() => {
    const m = map.current;
    if (!m || !m.getSource("rota")) return;
    const g = geoRef.current;
    (m.getSource("rota") as maplibregl.GeoJSONSource).setData(g ? g.line : EMPTY);
    (m.getSource("rota-marcas") as maplibregl.GeoJSONSource).setData(g ? g.marks : EMPTY);
    for (const id of ["precisao-fill", "precisao-line"]) if (m.getLayer(id)) m.setLayoutProperty(id, "visibility", routeOn ? "none" : "visible");
    const pin = marker.current?.getElement();
    if (pin) pin.style.display = routeOn ? "none" : "";
  }, [geo, routeOn, styleNonce]);

  // enquadra a rota (ao carregar um dia ou mudar o horário); sem rota, volta à última posição
  const fitNonce = route?.fitNonce ?? 0;
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    const pts = routeOn ? (route?.visible ?? []) : [];
    // a rota tem o card embaixo; a última posição, as colunas dos lados (o padding soma com o do fitBounds)
    m.setPadding(routeOn ? routePadding() : padding());
    if (!routeOn) {
      m.easeTo({ center: [pos.current.lon, pos.current.lat], zoom: 16, duration: 500 });
      return;
    }
    if (!pts.length) return;
    const b = new maplibregl.LngLatBounds();
    for (const p of pts) b.extend([p[2], p[1]]);
    m.fitBounds(b, { padding: 24, maxZoom: 17, duration: 600 });
  }, [fitNonce, routeOn]); // eslint-disable-line react-hooks/exhaustive-deps

  // ponto da régua do tempo
  const cur = routeOn && route && route.cursor !== null ? route.visible[route.cursor] : null;
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    if (!cur) {
      cursorMarker.current?.remove();
      cursorMarker.current = null;
      return;
    }
    if (!cursorMarker.current) {
      const el = document.createElement("div");
      el.className = "device-pin route-cursor";
      el.setAttribute("aria-hidden", "true");
      cursorMarker.current = new maplibregl.Marker({ element: el });
    }
    cursorMarker.current.setLngLat([cur[2], cur[1]]).addTo(m);
    if (!m.getBounds().contains([cur[2], cur[1]])) m.easeTo({ center: [cur[2], cur[1]], duration: 300 });
  }, [cur, styleNonce]);

  // clicar numa parada da lista: centraliza nela
  const focus = route?.focus;
  useEffect(() => {
    if (focus) map.current?.easeTo({ center: [focus.lon, focus.lat], zoom: Math.max(map.current.getZoom(), 16), duration: 500 });
  }, [focus]);

  // posição nova (atualização da página): move o marcador e o círculo sem recriar o mapa
  useEffect(() => {
    const m = map.current;
    if (!m || routeOn) return;
    marker.current?.setLngLat([lon, lat]);
    const src = m.getSource("precisao") as maplibregl.GeoJSONSource | undefined;
    src?.setData(circle(lat, lon, Math.max(accuracyM ?? 0, 5)));
    m.easeTo({ center: [lon, lat], duration: 600 });
  }, [lat, lon, accuracyM, routeOn]);

  // a caixa de fora é fixa (tela toda; no celular, um card de 240 px na página); o maplibre põe position: relative no
  // próprio container, por isso o de dentro
  return (
    <div className="device-map">
      <div
        ref={el}
        className="device-map-canvas"
        role="img"
        aria-label={`Mapa da última posição do aparelho${accuracyM ? `, precisão de ${Math.round(accuracyM)} metros` : ""}`}
      />
    </div>
  );
}

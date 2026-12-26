"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import { useTheme } from "next-themes";
import { useHydrated } from "@/lib/client";
import { clock, segments, type Trip } from "./routeMath";
import s from "./device.module.css";

/*
  Mapa de fundo da ficha do aparelho. Estilos vetoriais do OpenFreeMap (sem chave): escuro = "dark", claro = "positron";
  dá para trocar em NEXT_PUBLIC_MAP_STYLE_DARK / NEXT_PUBLIC_MAP_STYLE_LIGHT. As cores do marcador, do círculo de
  precisão e do trajeto vêm dos tokens do Sentinel. O que cobre o mapa (cabeçalho e painel) marca data-map-cover, e o
  mapa centraliza no espaço que sobra.
*/
const STYLE = {
  dark:
    process.env.NEXT_PUBLIC_MAP_STYLE_DARK ||
    "https://tiles.openfreemap.org/styles/dark",
  light:
    process.env.NEXT_PUBLIC_MAP_STYLE_LIGHT ||
    "https://tiles.openfreemap.org/styles/positron",
};

maplibregl.setWorkerUrl(
  `/vendor/maplibre-gl-worker.mjs?v=${maplibregl.getVersion()}`,
);

const EMPTY: GeoJSON.FeatureCollection = {
  type: "FeatureCollection",
  features: [],
};

/** Polígono (64 lados) do círculo de precisão, em metros. */
function circle(
  lat: number,
  lon: number,
  meters: number,
): GeoJSON.Feature<GeoJSON.Polygon> {
  const pts: [number, number][] = [];
  const dLat = meters / 110_540;
  const dLon = meters / (111_320 * Math.cos((lat * Math.PI) / 180));
  for (let i = 0; i <= 64; i++) {
    const a = (i / 64) * 2 * Math.PI;
    pts.push([lon + dLon * Math.cos(a), lat + dLat * Math.sin(a)]);
  }
  return {
    type: "Feature",
    properties: {},
    geometry: { type: "Polygon", coordinates: [pts] },
  };
}

/** Trajeto em GeoJSON: os trechos (linhas), o início e o fim. */
function tripGeo(trip: Trip) {
  const line: GeoJSON.Feature<GeoJSON.MultiLineString> = {
    type: "Feature",
    properties: {},
    geometry: {
      type: "MultiLineString",
      coordinates: segments(trip.points)
        .filter((g) => g.length > 1)
        .map((g) => g.map((p) => [p[2], p[1]])),
    },
  };
  const a = trip.points[0];
  const b = trip.points[trip.points.length - 1];
  const marks: GeoJSON.FeatureCollection = {
    type: "FeatureCollection",
    features: [
      {
        type: "Feature",
        properties: { kind: "start", title: `Início ${clock(a[0])}` },
        geometry: { type: "Point", coordinates: [a[2], a[1]] },
      },
      {
        type: "Feature",
        properties: { kind: "end", title: `Fim ${clock(b[0])}` },
        geometry: { type: "Point", coordinates: [b[2], b[1]] },
      },
    ],
  };
  return { line, marks };
}

/** Espaço livre: desconta o cabeçalho e o painel que flutuam sobre o mapa (no celular, nada flutua). */
function insets(container: HTMLElement | null): maplibregl.PaddingOptions {
  const pad = { top: 24, right: 24, bottom: 24, left: 24 };
  const root = container?.closest<HTMLElement>("[data-device-page]");
  if (!root || window.matchMedia("(max-width: 767.98px)").matches) return pad;
  const r = root.getBoundingClientRect();
  root.querySelectorAll<HTMLElement>("[data-map-cover]").forEach((el) => {
    const b = el.getBoundingClientRect();
    if (el.dataset.mapCover === "top")
      pad.top = Math.max(pad.top, b.bottom - r.top + 16);
    if (el.dataset.mapCover === "right")
      pad.right = Math.max(pad.right, r.right - b.left + 16);
  });
  return pad;
}

export function DeviceMap({
  lat,
  lon,
  accuracyM,
  trip,
}: {
  lat: number;
  lon: number;
  accuracyM: number | null;
  trip: Trip | null;
}) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<maplibregl.Map | null>(null);
  const marker = useRef<maplibregl.Marker | null>(null);
  const { resolvedTheme } = useTheme();
  const style = useHydrated()
    ? resolvedTheme === "dark"
      ? STYLE.dark
      : STYLE.light
    : null;
  const pos = useRef({ lat, lon, accuracyM });
  const tripRef = useRef(trip);
  const [ready, setReady] = useState(0);
  useLayoutEffect(() => {
    pos.current = { lat, lon, accuracyM };
    tripRef.current = trip;
  }, [lat, lon, accuracyM, trip]);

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
        "CooperativeGesturesHandler.MobileHelpText":
          "Use dois dedos para mover o mapa",
        "CooperativeGesturesHandler.WindowsHelpText":
          "Use Ctrl + rolagem para dar zoom no mapa",
        "CooperativeGesturesHandler.MacHelpText":
          "Use ⌘ + rolagem para dar zoom no mapa",
      },
    });
    m.touchZoomRotate.disableRotation();
    const mobile = window.matchMedia("(max-width: 767.98px)");
    const syncGestures = () =>
      mobile.matches
        ? m.cooperativeGestures.enable()
        : m.cooperativeGestures.disable();
    syncGestures();
    mobile.addEventListener("change", syncGestures);
    m.setPadding(insets(el.current));
    m.addControl(
      new maplibregl.AttributionControl({ compact: true }),
      "bottom-left",
    );
    map.current = m;

    const pin = document.createElement("div");
    pin.className = s.pin;
    pin.setAttribute("aria-hidden", "true");
    marker.current = new maplibregl.Marker({ element: pin })
      .setLngLat([lo, la])
      .addTo(m);

    m.on("load", () => {
      const css = getComputedStyle(document.documentElement);
      const token = (n: string) => css.getPropertyValue(n).trim();
      const { lat: a, lon: o, accuracyM: r } = pos.current;
      m.addSource("precisao", {
        type: "geojson",
        data: circle(a, o, Math.max(r ?? 0, 5)),
      });
      m.addLayer({
        id: "precisao-fill",
        type: "fill",
        source: "precisao",
        paint: { "fill-color": token("--primary"), "fill-opacity": 0.16 },
      });
      m.addLayer({
        id: "precisao-line",
        type: "line",
        source: "precisao",
        paint: {
          "line-color": token("--primary"),
          "line-opacity": 0.6,
          "line-width": 1.5,
        },
      });
      m.addSource("trajeto", { type: "geojson", data: EMPTY });
      m.addSource("trajeto-pontas", { type: "geojson", data: EMPTY });
      m.addLayer({
        id: "trajeto-borda",
        type: "line",
        source: "trajeto",
        layout: { "line-join": "round", "line-cap": "round" },
        paint: { "line-color": token("--surface-raised"), "line-width": 8 },
      });
      m.addLayer({
        id: "trajeto-linha",
        type: "line",
        source: "trajeto",
        layout: { "line-join": "round", "line-cap": "round" },
        paint: { "line-color": token("--primary"), "line-width": 4 },
      });
      m.addLayer({
        id: "trajeto-pontas",
        type: "circle",
        source: "trajeto-pontas",
        paint: {
          "circle-radius": 7,
          "circle-color": [
            "match",
            ["get", "kind"],
            "start",
            token("--success"),
            token("--danger"),
          ],
          "circle-stroke-color": token("--surface-raised"),
          "circle-stroke-width": 3,
        },
      });
      // no celular o mapa é baixo: os créditos começam recolhidos (o botão "i" abre)
      if (mobile.matches)
        el.current
          ?.querySelector(".maplibregl-ctrl-attrib")
          ?.classList.remove("maplibregl-compact-show");
      setReady((n) => n + 1);
    });
    // passar o mouse no início ou no fim mostra o horário
    const tip = new maplibregl.Popup({
      closeButton: false,
      closeOnClick: false,
      className: s.mapTip,
      offset: 12,
    });
    m.on("mousemove", "trajeto-pontas", (e) => {
      const f = e.features?.[0];
      if (!f) return;
      m.getCanvas().style.cursor = "pointer";
      tip
        .setLngLat(
          (f.geometry as GeoJSON.Point).coordinates as [number, number],
        )
        .setText(String(f.properties?.title ?? ""))
        .addTo(m);
    });
    m.on("mouseleave", "trajeto-pontas", () => {
      m.getCanvas().style.cursor = "";
      tip.remove();
    });

    const onResize = () => m.setPadding(insets(el.current));
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      mobile.removeEventListener("change", syncGestures);
      marker.current = null;
      map.current = null;
      m.remove();
    };
  }, [style]);

  // trajeto escolhido: desenha e enquadra; sem trajeto, volta à última posição (marcador e círculo de precisão)
  useEffect(() => {
    const m = map.current;
    if (!m || !m.getSource("trajeto")) return;
    const g = trip ? tripGeo(trip) : null;
    (m.getSource("trajeto") as maplibregl.GeoJSONSource).setData(
      g ? g.line : EMPTY,
    );
    (m.getSource("trajeto-pontas") as maplibregl.GeoJSONSource).setData(
      g ? g.marks : EMPTY,
    );
    for (const id of ["precisao-fill", "precisao-line"])
      m.setLayoutProperty(id, "visibility", trip ? "none" : "visible");
    const pin = marker.current?.getElement();
    if (pin) pin.style.display = trip ? "none" : "";
    m.setPadding(insets(el.current));
    if (!trip) {
      m.easeTo({
        center: [pos.current.lon, pos.current.lat],
        zoom: 16,
        duration: 500,
      });
      return;
    }
    const b = new maplibregl.LngLatBounds();
    for (const p of trip.points) b.extend([p[2], p[1]]);
    m.fitBounds(b, { padding: 32, maxZoom: 17, duration: 600 });
  }, [trip, ready]);

  // posição nova (atualização da página): move o marcador e o círculo sem recriar o mapa
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    marker.current?.setLngLat([lon, lat]);
    (m.getSource("precisao") as maplibregl.GeoJSONSource | undefined)?.setData(
      circle(lat, lon, Math.max(accuracyM ?? 0, 5)),
    );
    if (!tripRef.current) m.easeTo({ center: [lon, lat], duration: 600 });
  }, [lat, lon, accuracyM]);

  // o maplibre põe position: relative no próprio container, por isso a caixa de dentro
  return (
    <div className={s.map}>
      <div
        ref={el}
        className={s.mapCanvas}
        role="img"
        aria-label={
          trip
            ? `Trajeto das ${clock(trip.from)} às ${clock(trip.to)} no mapa`
            : `Mapa da última posição do aparelho${accuracyM ? `, precisão de ${Math.round(accuracyM)} metros` : ""}`
        }
      />
    </div>
  );
}

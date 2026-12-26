"use client";

import dynamic from "next/dynamic";

/** O maplibre só roda no navegador: o mapa carrega depois da página. */
export const DeviceMapLazy = dynamic(
  () => import("./DeviceMap").then((m) => m.DeviceMap),
  { ssr: false },
);

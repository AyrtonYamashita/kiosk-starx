import type { MetadataRoute } from "next";

/** Manifesto do app: permite instalar o painel no celular (tela inicial, sem barra do navegador). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Sentinel MDM",
    short_name: "Sentinel MDM",
    description: "Painel dos aparelhos do Sentinel MDM",
    lang: "pt-BR",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#EEEEEE",
    theme_color: "#131313",
    icons: [
      { src: "/icon1.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon2.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}

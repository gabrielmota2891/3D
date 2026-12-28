import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "AnVai",
    short_name: "AnVai",
    description: "Estudio de imagen, vídeo, audio y 3D con todos los modelos de MuAPI.",
    lang: "es",
    start_url: "/",
    display: "standalone",
    background_color: "#101615",
    theme_color: "#101615",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}

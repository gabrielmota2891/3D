import type { Metadata, Viewport } from "next";
import "@fontsource-variable/bricolage-grotesque/standard.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "AnVai",
  description: "Estudio de imagen, vídeo, audio y 3D con todos los modelos de MuAPI.",
  robots: { index: false },
  appleWebApp: { title: "AnVai", capable: true },
};
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#e9edeb" },
    { media: "(prefers-color-scheme: dark)", color: "#101615" },
  ],
};

// Se aplica antes de pintar para que no haya un destello del tema equivocado.
const THEME = `try{var t=(JSON.parse(localStorage.getItem("anvai:v1")||"{}").prefs||{}).theme;if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}`;

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: THEME }} /></head>
      <body>{children}</body>
    </html>
  );
}

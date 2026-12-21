import "@fontsource-variable/dm-sans";
import "@fontsource-variable/oswald";
import "@fontsource/barlow-condensed/latin-700.css";
import "@fontsource/barlow-condensed/latin-800.css";
import "@fontsource/barlow-condensed/latin-800-italic.css";
import "./globals.css";
import "./portal.css";
import "./photos.css";
import "./gold.css";
import "./matchday.css";
import { eventTitle } from "../lib/event";

export const viewport = {themeColor:"#080f1a"};
export const metadata = {
  icons: {icon:"/club.webp",apple:"/club.webp"},
  title: eventTitle,
  description: `Sorteo de jugadores, camisetas y cruces para ${eventTitle}.`,
};

export default function RootLayout({ children }) {
  return <html lang="es-CL" data-scroll-behavior="smooth"><body>{children}</body></html>;
}

import "./globals.css";
import "./portal.css";
import "./photos.css";
import "./gold.css";
import { eventTitle } from "../lib/event";

export const metadata = {
  title: eventTitle,
  description: `Sorteo de jugadores, camisetas y cruces para ${eventTitle}.`,
};

export default function RootLayout({ children }) {
  return <html lang="es-CL"><body>{children}</body></html>;
}

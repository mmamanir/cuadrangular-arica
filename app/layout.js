import "./globals.css";

export const metadata = {
  title: "Cuadrangular Arica",
  description: "Sorteo de jugadores, camisetas y cruces del cuadrangular de fútbol de Arica.",
};

export default function RootLayout({ children }) {
  return <html lang="es-CL"><body>{children}</body></html>;
}

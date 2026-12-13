import type { Metadata } from "next";
// Fonts ship with the project, so building needs no internet connection.
import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";
import "./globals.css";

export const metadata: Metadata = {
  title: "Gestión de restaurante · pedidos, cocina y costos",
  description: "Menú digital, comandas, inventario y costos en tiempo real con recomendaciones de IA revisadas por el administrador.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" className={`${GeistSans.variable} ${GeistMono.variable} h-full antialiased`}>
      <body className="min-h-full bg-amber-50/40 text-stone-900">{children}</body>
    </html>
  );
}

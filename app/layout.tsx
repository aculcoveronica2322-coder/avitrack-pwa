import type { Metadata, Viewport } from "next";
import "./globals.css";
import Providers from "@/components/Providers";


export const metadata: Metadata = {
  title: "AviTrack",
  description: "Plataforma digital de necropsias avícolas",
  manifest: "/manifest.json",
  appleWebApp: { capable: true, title: "AviTrack", statusBarStyle: "default" },
};
export const viewport: Viewport = { themeColor: "#073b33" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" className="h-full antialiased">
      <body className="min-h-full flex flex-col bg-[#f5f7f6] text-zinc-900">
        <Providers>
          
          {children}
        </Providers>
      </body>
    </html>
  );
}

import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Clima a Dois",
  description: "Seu calendário particular do clima do casal.",
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR">
      <body className="antialiased">{children}</body>
    </html>
  );
}

import type { Metadata } from "next";
import "./globals.css";
import HeaderNav from "@/components/HeaderNav";

export const metadata: Metadata = {
  title: "Service Report App",
  description: "Field Service Report Web App",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="th">
      <body className="bg-slate-50 text-slate-800 selection:bg-blue-200">
        <header className="bg-gradient-to-r from-blue-700 to-blue-500 text-white px-3 sm:px-5 py-3 shadow-lg sticky top-0 z-40 flex flex-col sm:flex-row sm:justify-between sm:items-center gap-2 border-b border-blue-400">
          <h1 className="text-lg sm:text-xl font-extrabold tracking-tight whitespace-nowrap">SIS Service</h1>
          <HeaderNav />
        </header>
        {children}
      </body>
    </html>
  );
}

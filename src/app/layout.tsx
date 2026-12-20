import type { Metadata } from "next";
import localFont from "next/font/local";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryProvider } from "@/providers/query-provider";
import "./globals.css";

// Resolve the same Latin variable faces from the lockfile. A network call
// to Google during a build can change the generated URL between deployments.
const dmSans = localFont({
  src: "../../node_modules/@fontsource-variable/dm-sans/files/dm-sans-latin-wght-normal.woff2",
  variable: "--font-heading",
  weight: "400 700",
});

const inter = localFont({
  src: "../../node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2",
  variable: "--font-sans",
  weight: "400 600",
});

const jetbrainsMono = localFont({
  src: "../../node_modules/@fontsource-variable/jetbrains-mono/files/jetbrains-mono-latin-wght-normal.woff2",
  variable: "--font-mono",
  weight: "400 500",
});

export const metadata: Metadata = {
  title: "Chicagoland Dental Directory",
  description: "Find general dental offices across Chicagoland. Search the map, compare ZIP codes and save a shortlist.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body
        className={`${dmSans.variable} ${inter.variable} ${jetbrainsMono.variable} antialiased bg-[#FAFAF7]`}
      >
        <QueryProvider>
          <TooltipProvider delay={200}>{children}</TooltipProvider>
        </QueryProvider>
      </body>
    </html>
  );
}

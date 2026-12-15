import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { appearanceKey } from "@/config/appearance";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "PLōS",
  description: "Paper Learning Operating System",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="zh-Hant"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <head>
        <script async src="/appearance.js" blocking="render" data-storage-key={appearanceKey} />
      </head>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}

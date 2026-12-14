import type { Metadata, Viewport } from "next";
import { Figtree, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const sans = Figtree({ variable: "--font-figtree", subsets: ["latin", "latin-ext"] });
const mono = JetBrains_Mono({ variable: "--font-jetbrains", subsets: ["latin", "latin-ext"] });

export const metadata: Metadata = {
  title: "Aunt Penny · keeps the tab for your group chat",
  description:
    "Add Aunt Penny's number to your iMessage group. Tell her who paid for what, send a receipt, and she settles everyone in the fewest possible transfers.",
  metadataBase: new URL(process.env.PUBLIC_BASE_URL ?? "https://aunt-penny.vercel.app"),
  openGraph: { title: "Aunt Penny", description: "The aunt in your group chat who remembers who paid for what." },
};

export const viewport: Viewport = { themeColor: "#f6f5f1" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}

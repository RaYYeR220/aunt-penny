import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono, Manrope } from "next/font/google";
import "./globals.css";

const display = Manrope({ variable: "--font-manrope", subsets: ["latin", "latin-ext"] });
const chat = Inter({ variable: "--font-inter", subsets: ["latin", "latin-ext"] });
const mono = JetBrains_Mono({ variable: "--font-jetbrains", subsets: ["latin", "latin-ext"] });

export const metadata: Metadata = {
  title: "Aunt Penny · keeps the tab for your group chat",
  description:
    "Add Aunt Penny's number to your iMessage group. Tell her who paid for what, send a receipt, and she settles everyone in the fewest possible transfers.",
  metadataBase: new URL(process.env.PUBLIC_BASE_URL ?? "https://aunt-penny.vercel.app"),
  openGraph: { title: "Aunt Penny", description: "The aunt in your group chat who remembers who paid for what." },
};

export const viewport: Viewport = { themeColor: "#0a0a0b", colorScheme: "dark" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${display.variable} ${chat.variable} ${mono.variable} h-full antialiased`}>
      <head>
        {/* Merry Shipmas visitor counter: no keys, counts each browser once. */}
        <script defer src="https://app.merryshipmas.com/u.js" data-project="aunt-penny" />
      </head>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}

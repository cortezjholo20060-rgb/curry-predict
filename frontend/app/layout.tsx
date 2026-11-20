import type { Metadata, Viewport } from "next";
import Shell from "@/components/Shell";
import "./globals.css";

export const metadata: Metadata = {
  title: "CURRY PREDICT",
  description: "Predicting Stephen Curry's next-game points using matrix-based OLS regression.",
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#101827" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-dvh font-sans"><Shell>{children}</Shell></body>
    </html>
  );
}

import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Play Swap — GIWA Sepolia",
  description: "Play Swap testnet interface powered by Ammora SDK."
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}

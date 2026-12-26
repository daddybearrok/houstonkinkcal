import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Houston Kink Calendar — Development",
  description: "HKC 2.0 development foundation. The live calendar remains on the original site.",
  robots: { index: false, follow: false, nocache: true }
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}

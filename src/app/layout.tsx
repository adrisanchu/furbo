import type { Metadata, Viewport } from "next";
import { Barlow_Condensed, Chakra_Petch, Inter } from "next/font/google";
import { ServiceWorker } from "@/components/app/service-worker";
import { ThemeProvider } from "@/components/theme-provider";
import { Toaster } from "@/components/ui/sonner";
import { absoluteUrl } from "@/lib/app-url";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
const barlow = Barlow_Condensed({
  variable: "--font-barlow",
  subsets: ["latin"],
  weight: ["600", "700", "800"],
});
const chakra = Chakra_Petch({
  variable: "--font-chakra",
  subsets: ["latin"],
  weight: ["600", "700"],
});

export const metadata: Metadata = {
  // Absolute links in shared previews (og:image) point at the public origin, e.g. https://futgrup.com.
  metadataBase: new URL(absoluteUrl("/")),
  title: { default: "Futgrup", template: "%s · Futgrup" },
  description: "El partido con tus amigos, organizado en un minuto.",
  applicationName: "Futgrup",
  // Home-screen app on iOS (the manifest covers Android/desktop). A solid black
  // status bar keeps content below it: the layout doesn't pad for the notch.
  appleWebApp: { capable: true, title: "Futgrup", statusBarStyle: "black" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#0b0d10" },
    { media: "(prefers-color-scheme: light)", color: "#f5f6f4" },
  ],
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="es"
      suppressHydrationWarning
      className={`${inter.variable} ${barlow.variable} ${chakra.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">
        <ThemeProvider>
          {children}
          <Toaster position="top-center" />
          <ServiceWorker />
        </ThemeProvider>
      </body>
    </html>
  );
}

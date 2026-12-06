import type { Metadata, Viewport } from "next";
import { Inter, IBM_Plex_Mono } from "next/font/google";
import "./globals.css";
import { PRODUCT_INFO } from "@/lib/constants";
import { PwaProvider } from "@/components/pwa/PwaProvider";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
  weight: ["400", "500", "600", "700", "800"],
});

const ibmPlexMono = IBM_Plex_Mono({
  weight: ["400", "500", "600", "700"],
  subsets: ["latin"],
  variable: "--font-mono",
  display: "swap",
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#151A17",
};

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || "https://gitrium.dev"),
  applicationName: "Gitrium",
  title: `${PRODUCT_INFO.name} — ${PRODUCT_INFO.tagline}`,
  description: PRODUCT_INFO.description,
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    title: "Gitrium",
    statusBarStyle: "black-translucent",
  },
  formatDetection: {
    telephone: false,
  },
  keywords: [
    "developer intelligence",
    "code evidence",
    "github audit",
    "AST code analysis",
    "skill verification",
    "software engineering portfolio",
    "ADYK Gitrium",
  ],
  authors: [
    { name: "Rejiesh Ashwanth V", url: "https://www.linkedin.com/in/rejiesh-ashwanth-v-33ab1b37b" },
    { name: "ADYK Multi Venture Company", url: "https://www.linkedin.com/in/adyk-a-multi-venture-company-38782a431" },
  ],
  creator: "Rejiesh Ashwanth V",
  publisher: "ADYK Multi Venture Company",
  openGraph: {
    title: `${PRODUCT_INFO.name} — ${PRODUCT_INFO.tagline}`,
    description: PRODUCT_INFO.description,
    url: "https://gitrium.dev",
    siteName: PRODUCT_INFO.name,
    images: [
      {
        url: "/gitrium-official-logo.png",
        width: 1200,
        height: 630,
        alt: `${PRODUCT_INFO.name} — ${PRODUCT_INFO.tagline}`,
      },
    ],
    locale: "en_US",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: `${PRODUCT_INFO.name} — ${PRODUCT_INFO.tagline}`,
    description: PRODUCT_INFO.description,
    images: ["/gitrium-official-logo.png"],
  },
  icons: {
    icon: [
      { url: "/icons/icon-192x192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512x512.png", sizes: "512x512", type: "image/png" },
    ],
    shortcut: "/icons/icon-192x192.png",
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${inter.variable} ${ibmPlexMono.variable}`}>
      <body className="min-h-screen bg-[#F7F6F1] text-[#17201B] font-sans antialiased selection:bg-[#DDF4EA] selection:text-[#087453]">
        <PwaProvider>{children}</PwaProvider>
      </body>
    </html>
  );
}

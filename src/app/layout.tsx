import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { ThemeProvider } from "next-themes";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

/** основной шрифт всего сайта — Inter Tight (вариативный, latin + cyrillic) */
const interTight = localFont({
  src: [
    { path: "./fonts/inter-tight-latin.woff2", weight: "100 900", style: "normal" },
    { path: "./fonts/inter-tight-cyrillic.woff2", weight: "100 900", style: "normal" },
  ],
  variable: "--font-inter-tight",
  display: "swap",
  preload: true,
  fallback: ["system-ui", "arial", "sans-serif"],
});

/** акцентный шрифт — только слово «гардероб» и заголовки */
const playfair = localFont({
  src: [
    { path: "./fonts/playfair-latin.woff2", weight: "400 900", style: "normal" },
    { path: "./fonts/playfair-cyrillic.woff2", weight: "400 900", style: "normal" },
  ],
  variable: "--font-playfair",
  display: "swap",
  preload: false,
  fallback: ["georgia", "serif"],
});

export const metadata: Metadata = {
  title: "гардероб — твой цифровой гардероб",
  description:
    "загружай вещи, собирай образы и делись ими с друзьями по ссылке. умный гардероб: удаление фона, автотеги, конструктор образов.",
  applicationName: "гардероб",
  icons: {
    icon: "/icon.svg",
  },
  openGraph: {
    title: "гардероб — твой цифровой гардероб",
    description: "собирай образы из своих вещей и делись ими с друзьями.",
    locale: "ru_RU",
    type: "website",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#faf8f4" },
    { media: "(prefers-color-scheme: dark)", color: "#141210" },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="ru"
      suppressHydrationWarning
      className={`${interTight.variable} ${playfair.variable}`}
    >
      <body className="antialiased bg-background text-foreground min-h-screen flex flex-col">
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
        >
          {children}
          <Toaster
            position="bottom-right"
            richColors
            closeButton
            toastOptions={{
              className: "font-sans",
            }}
          />
        </ThemeProvider>
      </body>
    </html>
  );
}

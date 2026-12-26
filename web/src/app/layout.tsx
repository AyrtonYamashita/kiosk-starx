import type { Metadata } from "next";
import { Google_Sans, Google_Sans_Code } from "next/font/google";
import { ThemeProvider } from "@/components/brand/ThemeProvider";
import "@/ds/index.css";
import { A11Y_SCRIPT } from "@/lib/a11yPrefs";

// Sentinel MDM: Google Sans na interface e Google Sans Code nos dados técnicos (variáveis, 400 a 700)
const googleSans = Google_Sans({ subsets: ["latin"], variable: "--font-google-sans", display: "swap" });
const googleSansCode = Google_Sans_Code({ subsets: ["latin"], variable: "--font-google-sans-code", display: "swap" });

export const metadata: Metadata = {
  title: "Sentinel MDM",
  description: "Painel dos aparelhos do Sentinel MDM",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const fonts = [googleSans, googleSansCode].map((f) => f.variable).join(" ");
  return (
    <html lang="pt-BR" className={fonts} suppressHydrationWarning>
      <head>
        {/* preferências de acessibilidade deste navegador, antes de pintar (Minha conta > Acessibilidade) */}
        <script dangerouslySetInnerHTML={{ __html: A11Y_SCRIPT }} />
      </head>
      <body>
        <ThemeProvider>
          {children}
        </ThemeProvider>
      </body>
    </html>
  );
}

import type { Metadata } from "next";
import localFont from "next/font/local";
import { InlineScript } from "@/components/shared/inline-script";
import "./globals.css";

const nunito = localFont({
  src: [
    { path: "./fonts/Nunito_400Regular.ttf", weight: "400", style: "normal" },
    { path: "./fonts/Nunito_500Medium.ttf", weight: "500", style: "normal" },
    { path: "./fonts/Nunito_600SemiBold.ttf", weight: "600", style: "normal" },
    { path: "./fonts/Nunito_700Bold.ttf", weight: "700", style: "normal" },
    { path: "./fonts/Nunito_800ExtraBold.ttf", weight: "800", style: "normal" },
    { path: "./fonts/Nunito_900Black.ttf", weight: "900", style: "normal" },
  ],
  variable: "--font-nunito",
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "Eventis Admin", template: "%s · Eventis Admin" },
  description: "Eventis platform administration console",
  robots: { index: false, follow: false },
};

const themeScript = `(function(){try{var t=localStorage.getItem("eventis-admin-theme");var d=t?t==="dark":true;document.documentElement.classList.toggle("dark",d)}catch(e){document.documentElement.classList.add("dark")}})()`;

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${nunito.variable} ${nunito.className} dark h-full`}
      suppressHydrationWarning
    >
      <head>
        <InlineScript html={themeScript} />
      </head>
      <body
        className="min-h-full bg-background font-sans text-foreground antialiased"
        suppressHydrationWarning
      >
        {children}
      </body>
    </html>
  );
}

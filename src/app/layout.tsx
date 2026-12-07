import type { Metadata } from "next";
import { Lora, Source_Sans_3 } from "next/font/google";
import "./globals.css";
import { AppChrome } from "@/components/AppChrome";
import { currentAccount } from "@/lib/auth";

const headingFont = Lora({
  variable: "--font-heading",
  subsets: ["latin"],
});

const bodyFont = Source_Sans_3({
  variable: "--font-body",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    default: "Love & Good Works",
    template: "%s | Love & Good Works",
  },
  description:
    "Love & Good Works is focused on Jesus Christ, prayer, Scripture study, and Christian community.",
  icons: {
    icon: [
      { url: "/icon.png?v=2", sizes: "32x32", type: "image/png" },
      { url: "/favicon-16x16.png?v=2", sizes: "16x16", type: "image/png" },
    ],
    shortcut: "/icon.png?v=2",
    apple: [{ url: "/apple-touch-icon.png?v=2", sizes: "180x180", type: "image/png" }],
  },
};

export const dynamic = "force-dynamic";

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const account = await currentAccount();
  const approved = account?.profile?.status === "approved";

  return (
    <html lang="en">
      <body className={`${headingFont.variable} ${bodyFont.variable}`}>
        <AppChrome signedIn={!!account} approved={approved} admin={approved && account.profile.is_admin}>{children}</AppChrome>
      </body>
    </html>
  );
}

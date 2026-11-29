import { Geist } from "next/font/google";
import { Analytics } from "@/plugins/analytics/Analytics";
import { buildMetadata, JsonLd } from "@/plugins/seo";
import { Footer, Navbar } from "@/plugins/ui";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });

export const metadata = buildMetadata();

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={geistSans.variable}>
      <body>
        <Navbar />
        <main>{children}</main>
        <Footer />
        <JsonLd />
        <Analytics />
      </body>
    </html>
  );
}

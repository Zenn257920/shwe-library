import type { Metadata } from "next";
import { Noto_Sans_Myanmar } from "next/font/google";
import "./globals.css";

const myanmar = Noto_Sans_Myanmar({
  subsets: ["myanmar"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-myanmar",
});

export const metadata: Metadata = {
  title: "ရွှေစာကြည့်တိုက်",
  description: "မြန်မာ Wikipedia ဆောင်းပါးများကို စာအုပ်အဖြစ် လမ်းလျှောက်ဖတ်နိုင်သော 3D စာကြည့်တိုက်",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="my" className={myanmar.variable}>
      <body>{children}</body>
    </html>
  );
}

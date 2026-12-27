import "@fontsource-variable/geist";
import "@fontsource-variable/plus-jakarta-sans";
import "@fontsource-variable/manrope";
import "./style.css";
export const metadata = {
  title: "kitna-re • Personal Money & Udhaar Tracker",
  description: "Track money lent, borrowed and repaid, even offline.",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/mark.svg", apple: "/192.png" },
};
export const viewport = { themeColor: "#b9f65a", viewportFit: "cover" };
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

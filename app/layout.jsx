export const metadata = {
  title: "Smart Job Brief | Here4Homes.uk",
  description: "Turn a homeowner's own words into a clear, safely validated test job brief.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en-GB">
      <body>{children}</body>
    </html>
  );
}

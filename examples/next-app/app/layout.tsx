export const metadata = {
  title: "webpay-next demo",
  description: "Demo de webpay-next en Next.js App Router",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  );
}

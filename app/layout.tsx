import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Summit — AI Meeting Intelligence',
  description: 'Turn meetings into structured, searchable organizational memory.',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-background antialiased">{children}</body>
    </html>
  );
}

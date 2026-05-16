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
      <body style={{ margin: 0, padding: 0, background: '#fff', color: '#000', fontFamily: "'Inter', system-ui, sans-serif" }}>
        {children}
      </body>
    </html>
  );
}

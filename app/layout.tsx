import type { Metadata } from 'next';
import './globals.css';
import './orb.css';

export const metadata: Metadata = {
  title: 'Summit — AI Meeting Intelligence',
  description: 'Turn meetings into structured, searchable organizational memory.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <script src="https://unpkg.com/three@0.160.0/build/three.min.js" crossOrigin="anonymous" />
      </head>
      <body>
        {children}
      </body>
    </html>
  );
}

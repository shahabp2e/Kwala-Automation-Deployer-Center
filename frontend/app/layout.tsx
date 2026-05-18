import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Kwala Workflow Deployer',
  description: 'Deploy and monitor Kwala blockchain workflows',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

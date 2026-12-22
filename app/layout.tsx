import { Analytics } from '@vercel/analytics/next'
import type { Metadata, Viewport } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'Жалюзи — расчет заказа',
  description: 'Внутренний калькулятор стоимости жалюзи ЧПУП «Домсервис», г. Речица.',
  applicationName: 'Жалюзи — Домсервис',
  manifest: '/manifest.json',
  appleWebApp: { capable: true, statusBarStyle: 'default', title: 'Жалюзи' },
  icons: { icon: '/icon.svg' },
}

export const viewport: Viewport = {
  themeColor: '#f3f6f8',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="ru" className="bg-background light"><body className="antialiased">{children}{process.env.NODE_ENV === 'production' && <Analytics />}</body></html>
}

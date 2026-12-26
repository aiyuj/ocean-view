import type { Metadata, Viewport } from 'next';
import { Analytics } from '@vercel/analytics/next';
import './globals.css';

const SITE = 'https://ocean-view-indol.vercel.app';
// 이름 일치: 이 title ↔ 앱인토스 콘솔 한글명 "오션뷰 숙소 최저가"
export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: { default: '오션뷰 숙소 최저가', template: '%s | 오션뷰 숙소 최저가' },
  description: '바다 보이는 방만 모았어요. 부산·강릉·속초·여수·제주·포항·거제·양양, 이번 주말·1/1 해돋이·연말에 지금 예약 가능한 오션뷰 숙소를 싼 순으로.',
  openGraph: { title: '오션뷰 숙소 최저가', description: '바다 보이는 방만, 지금 예약 가능한 것 싼 순', type: 'website', locale: 'ko_KR', siteName: '오션뷰 숙소 최저가', url: '/', images: [{ url: '/brand/thumbnail.png', width: 1932, height: 828 }] },
  alternates: { canonical: '/' },
  robots: { index: true, follow: true },
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#f6f7fb' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <body className="mx-auto min-h-dvh max-w-[520px] px-4 pb-10">
        {children}
        <Analytics />
      </body>
    </html>
  );
}

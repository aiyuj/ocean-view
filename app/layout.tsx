import type { Metadata, Viewport } from 'next';
import { Analytics } from '@vercel/analytics/next';
import './globals.css';
import { APP_NAME, AREAS_TEXT, REGION, SITE } from '@/lib/site';

// 이름 일치: 이 title(APP_NAME) ↔ 앱인토스 콘솔 한글명
export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: { default: APP_NAME, template: `%s | ${APP_NAME}` },
  description: `지금 예약 가능한 ${REGION} 호텔을 싼 순으로. ${AREAS_TEXT}, 이번 주말·다음 주말 1박 2인 최저가와 오션뷰 호텔만 따로 보기.`,
  openGraph: { title: APP_NAME, description: `지금 예약 가능한 ${REGION} 호텔, 싼 순으로`, type: 'website', locale: 'ko_KR', siteName: APP_NAME, url: '/', images: [{ url: '/brand/thumbnail.png', width: 1932, height: 828 }] },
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

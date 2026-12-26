import { defineConfig } from '@apps-in-toss/web-framework/config';
// 이름 일치: app/layout.tsx title "빈방 최저가" ↔ 콘솔 한글명
export default defineConfig({ appName: 'ocean-view', permissions: [], navigationBar: { withBackButton: true, withHomeButton: true }, webBundleDir: 'out' });

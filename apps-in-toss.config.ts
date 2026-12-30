import { defineConfig } from '@apps-in-toss/web-framework/config';
// 이름 일치: lib/site.ts APP_NAME "제주 호텔 최저가" = layout title = 콘솔 한글명
export default defineConfig({ appName: 'ocean-view', permissions: [], navigationBar: { withBackButton: true, withHomeButton: true }, webBundleDir: 'out' });

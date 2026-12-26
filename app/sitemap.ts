import type { MetadataRoute } from 'next';
export const dynamic = 'force-static';
export default function sitemap(): MetadataRoute.Sitemap { return [{ url: 'https://ocean-view-indol.vercel.app/', lastModified: new Date(), changeFrequency: 'daily', priority: 1 }]; }

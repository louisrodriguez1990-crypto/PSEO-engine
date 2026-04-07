import type { GeneratedPage, ClusterDraft } from '@/types'

const today = new Date().toISOString().split('T')[0]

function xmlEscape(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

interface SitemapEntry {
  loc: string
  lastmod: string
  changefreq: 'daily' | 'weekly' | 'monthly'
  priority: number
}

function buildEntry(e: SitemapEntry): string {
  return `  <url>
    <loc>${xmlEscape(e.loc)}</loc>
    <lastmod>${e.lastmod}</lastmod>
    <changefreq>${e.changefreq}</changefreq>
    <priority>${e.priority.toFixed(1)}</priority>
  </url>`
}

export function buildSitemap(
  pages: GeneratedPage[],
  clusters: ClusterDraft[],
  domain: string,
): string {
  const entries: SitemapEntry[] = []

  // Root index
  entries.push({
    loc: `${domain}/`,
    lastmod: today,
    changefreq: 'weekly',
    priority: 1.0,
  })

  // Cluster hub pages
  for (const cluster of clusters) {
    entries.push({
      loc: `${domain}/${cluster.slug}/`,
      lastmod: today,
      changefreq: 'weekly',
      priority: 0.8,
    })
  }

  // Leaf pages
  for (const page of pages) {
    entries.push({
      loc: `${domain}/${page.brief.cluster_slug}/${page.brief.page_slug}/`,
      lastmod: today,
      changefreq: 'monthly',
      priority: 0.6,
    })
  }

  const urlEntries = entries.map(buildEntry).join('\n')

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
        xsi:schemaLocation="http://www.sitemaps.org/schemas/sitemap/0.9
        http://www.sitemaps.org/schemas/sitemap/0.9/sitemap.xsd">
${urlEntries}
</urlset>`
}

export function buildRobotsTxt(domain: string): string {
  return `User-agent: *
Allow: /

Sitemap: ${domain}/sitemap.xml
`
}

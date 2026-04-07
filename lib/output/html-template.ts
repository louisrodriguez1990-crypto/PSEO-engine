import type { GeneratedPage } from '@/types'

const INLINE_CSS = `
*,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
body{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Oxygen,sans-serif;line-height:1.7;color:#1a1a1a;background:#fff;font-size:17px}
a{color:#0066cc;text-decoration:none}a:hover{text-decoration:underline}
.container{max-width:800px;margin:0 auto;padding:24px 20px}
header{border-bottom:1px solid #e5e7eb;padding-bottom:16px;margin-bottom:32px}
.breadcrumb{font-size:14px;color:#6b7280;margin-bottom:8px}
.breadcrumb a{color:#6b7280}
.breadcrumb span{margin:0 6px}
article{margin-bottom:48px}
h1{font-size:2rem;line-height:1.25;color:#111;margin-bottom:24px;font-weight:700}
h2{font-size:1.4rem;color:#111;margin:32px 0 12px;font-weight:600}
h3{font-size:1.1rem;color:#111;margin:24px 0 8px;font-weight:600}
p{margin-bottom:16px;color:#374151}
.answer-box{background:#f0f7ff;border-left:4px solid #0066cc;border-radius:4px;padding:20px 24px;margin-bottom:32px}
.answer-box p{margin:0;font-weight:500;color:#1a1a1a;font-size:1.05rem}
.faq{margin-top:40px;border-top:1px solid #e5e7eb;padding-top:32px}
.faq h2{margin-top:0}
details{border:1px solid #e5e7eb;border-radius:6px;margin-bottom:8px;overflow:hidden}
details[open]{border-color:#0066cc}
summary{padding:16px 20px;cursor:pointer;font-weight:600;color:#111;list-style:none;background:#f9fafb}
summary::-webkit-details-marker{display:none}
summary::after{content:'▼';float:right;font-size:12px;color:#6b7280;transition:transform 0.2s}
details[open] summary::after{transform:rotate(180deg)}
.faq-answer{padding:16px 20px;background:#fff;color:#374151}
.faq-answer p{margin:0}
.related-pages{margin-top:40px;padding:24px;background:#f9fafb;border-radius:8px}
.related-pages h3{margin-top:0;margin-bottom:16px;color:#111}
.related-pages ul{list-style:none;display:flex;flex-wrap:wrap;gap:8px}
.related-pages li a{display:inline-block;padding:6px 14px;background:#fff;border:1px solid #e5e7eb;border-radius:20px;font-size:14px;color:#0066cc;transition:border-color 0.15s}
.related-pages li a:hover{border-color:#0066cc;text-decoration:none}
footer{border-top:1px solid #e5e7eb;padding-top:24px;font-size:14px;color:#6b7280}
@media(max-width:640px){h1{font-size:1.5rem}body{font-size:16px}.container{padding:16px}}
`.trim()

interface Breadcrumb {
  name: string
  url: string
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function buildArticleSchema(page: GeneratedPage, canonicalUrl: string): string {
  const now = new Date().toISOString().split('T')[0]
  return JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: page.title_tag,
    description: page.meta_description,
    url: canonicalUrl,
    datePublished: now,
    dateModified: now,
    author: { '@type': 'Organization', name: 'pSEO Engine' },
    publisher: { '@type': 'Organization', name: 'pSEO Engine' },
  })
}

function buildFaqSchema(faqs: Array<{ question: string; answer: string }>): string {
  return JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map((faq) => ({
      '@type': 'Question',
      name: faq.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: faq.answer,
      },
    })),
  })
}

function buildSpeakableSchema(canonicalUrl: string): string {
  return JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    url: canonicalUrl,
    speakable: {
      '@type': 'SpeakableSpecification',
      cssSelector: ['.answer-box', 'h1', '.faq-answer'],
    },
  })
}

function buildBreadcrumbSchema(breadcrumbs: Breadcrumb[]): string {
  return JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: breadcrumbs.map((crumb, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: crumb.name,
      item: crumb.url,
    })),
  })
}

function buildFaqHtml(faqs: Array<{ question: string; answer: string }>): string {
  if (!faqs || faqs.length === 0) return ''
  const items = faqs
    .map(
      (faq) => `  <details>
    <summary>${escapeHtml(faq.question)}</summary>
    <div class="faq-answer"><p>${escapeHtml(faq.answer)}</p></div>
  </details>`,
    )
    .join('\n')
  return `<section class="faq">
  <h2>Frequently Asked Questions</h2>
${items}
</section>`
}

export function buildHtmlPage(
  page: GeneratedPage,
  canonicalUrl: string,
  locale: string,
  breadcrumbs: Breadcrumb[],
): string {
  const effectiveFaqs = page.faqs?.length ? page.faqs : page.brief.faq_pairs

  const articleSchema = buildArticleSchema(page, canonicalUrl)
  const faqSchema = effectiveFaqs.length ? buildFaqSchema(effectiveFaqs) : null
  const speakableSchema = buildSpeakableSchema(canonicalUrl)
  const breadcrumbSchema = buildBreadcrumbSchema(breadcrumbs)

  const breadcrumbHtml = breadcrumbs
    .map((b, i) =>
      i < breadcrumbs.length - 1
        ? `<a href="${escapeHtml(b.url)}">${escapeHtml(b.name)}</a><span>›</span>`
        : `<span>${escapeHtml(b.name)}</span>`,
    )
    .join(' ')

  // Inject FAQ section if not already in HTML
  let bodyContent = page.html ?? ''
  if (!bodyContent.includes('class="faq"') && effectiveFaqs.length) {
    bodyContent = bodyContent + '\n' + buildFaqHtml(effectiveFaqs)
  }

  return `<!DOCTYPE html>
<html lang="${locale}">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(page.title_tag)}</title>
  <meta name="description" content="${escapeHtml(page.meta_description)}">
  <link rel="canonical" href="${escapeHtml(canonicalUrl)}">
  <style>${INLINE_CSS}</style>
  <script type="application/ld+json">${articleSchema}</script>
  ${faqSchema ? `<script type="application/ld+json">${faqSchema}</script>` : ''}
  <script type="application/ld+json">${speakableSchema}</script>
  <script type="application/ld+json">${breadcrumbSchema}</script>
</head>
<body>
  <div class="container">
    <header>
      <nav class="breadcrumb" aria-label="Breadcrumb">
        ${breadcrumbHtml}
      </nav>
    </header>
    <article>
      ${bodyContent}
    </article>
    <footer>
      <p>© ${new Date().getFullYear()} — Generated content for informational purposes.</p>
    </footer>
  </div>
</body>
</html>`
}

export function buildHubPage(
  clusterSlug: string,
  clusterTheme: string,
  pages: GeneratedPage[],
  domain: string,
  locale: string,
): string {
  const canonicalUrl = `${domain}/${clusterSlug}/`
  const title = `${clusterTheme} — Complete Guide`
  const description = `Explore ${pages.length} articles about ${clusterTheme}. Find answers to your questions.`
  const now = new Date().toISOString().split('T')[0]

  const pageLinks = pages
    .map(
      (p) =>
        `<li><a href="${escapeHtml(`/${clusterSlug}/${p.brief.page_slug}/`)}">${escapeHtml(p.title_tag)}</a></li>`,
    )
    .join('\n      ')

  const breadcrumbSchema = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: domain },
      { '@type': 'ListItem', position: 2, name: clusterTheme, item: canonicalUrl },
    ],
  })

  return `<!DOCTYPE html>
<html lang="${locale}">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(title)}</title>
  <meta name="description" content="${escapeHtml(description)}">
  <link rel="canonical" href="${escapeHtml(canonicalUrl)}">
  <style>${INLINE_CSS}</style>
  <script type="application/ld+json">${breadcrumbSchema}</script>
</head>
<body>
  <div class="container">
    <header>
      <nav class="breadcrumb"><a href="/">Home</a><span>›</span><span>${escapeHtml(clusterTheme)}</span></nav>
    </header>
    <article>
      <h1>${escapeHtml(title)}</h1>
      <p>Explore all articles on ${escapeHtml(clusterTheme)} — last updated ${now}.</p>
      <ul style="list-style:none;margin-top:24px;display:grid;gap:8px;">
        ${pageLinks}
      </ul>
    </article>
    <footer><p>© ${new Date().getFullYear()}</p></footer>
  </div>
</body>
</html>`
}

export function buildSiteIndexPage(
  clusters: Array<{ slug: string; theme: string; pageCount: number }>,
  domain: string,
  niche: string,
  locale: string,
): string {
  const clusterLinks = clusters
    .map(
      (c) =>
        `<li><a href="/${escapeHtml(c.slug)}/">${escapeHtml(c.theme)}</a> <span style="color:#6b7280;font-size:14px">(${c.pageCount} articles)</span></li>`,
    )
    .join('\n      ')

  return `<!DOCTYPE html>
<html lang="${locale}">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(niche)} — Complete Resource Hub</title>
  <meta name="description" content="Comprehensive guides and answers about ${escapeHtml(niche)}. Browse ${clusters.length} topic clusters.">
  <link rel="canonical" href="${escapeHtml(domain)}/">
  <style>${INLINE_CSS}</style>
</head>
<body>
  <div class="container">
    <header>
      <h1 style="font-size:2.2rem;margin-bottom:8px">${escapeHtml(niche)}</h1>
      <p style="color:#6b7280">Complete resource hub — ${clusters.reduce((s, c) => s + c.pageCount, 0).toLocaleString()} articles across ${clusters.length} topics</p>
    </header>
    <main>
      <ul style="list-style:none;display:grid;gap:12px;margin-top:32px">
        ${clusterLinks}
      </ul>
    </main>
    <footer style="margin-top:48px"><p>© ${new Date().getFullYear()}</p></footer>
  </div>
</body>
</html>`
}

import { expandKeywords } from '@/lib/seo/dataforseo'
import { filterKeywords, slugify, DEFAULT_THRESHOLDS } from '@/lib/seo/keyword-scorer'
import { callLLM, parseJsonResponse } from '@/lib/llm/openrouter'
import { GAP_ANALYSIS_SYSTEM, CLUSTERING_SYSTEM } from '@/lib/llm/prompts'
import { batchGeneratePages, batchGenerateBriefs } from '@/lib/llm/batch'
import { buildZip } from '@/lib/output/zip-builder'
import { pushToGitHub } from '@/lib/output/github-push'
import {
  initStatus,
  updateStep,
  completeStep,
  failStep,
  markPipelineComplete,
  setStepProgress,
  addTokenUsage,
  storeKeywords,
  getKeywords,
  storeScoredKeywords,
  getScoredKeywords,
  storeGaps,
  getGaps,
  storeClusters,
  getClusters,
  storeBriefs,
  getBriefs,
  storePages,
  getAllPages,
} from '@/lib/pipeline/progress'
import type {
  Project,
  GapAnalysisOutput,
  ClusterDraft,
  PageBrief,
  GeneratedPage,
} from '@/types'

// ─── Internal Link Mesh ───────────────────────────────────────────────────────

function buildInternalLinks(
  pages: GeneratedPage[],
  clusters: ClusterDraft[],
  domain: string,
): GeneratedPage[] {
  // Build index: keyword → page indices
  const kwIndex = new Map<string, number[]>()
  for (let i = 0; i < pages.length; i++) {
    const p = pages[i]
    const kws = [p.brief.primary_kw, ...(p.brief.secondary_kws ?? [])]
    for (const kw of kws) {
      const key = kw.toLowerCase()
      if (!kwIndex.has(key)) kwIndex.set(key, [])
      kwIndex.get(key)!.push(i)
    }
  }

  // Track incoming link counts
  const incomingCount = new Array<number>(pages.length).fill(0)

  // For each page, find 3-5 related pages
  const updatedPages = pages.map((page, idx) => {
    const myKws = new Set([page.brief.primary_kw, ...(page.brief.secondary_kws ?? [])].map((k) => k.toLowerCase()))

    // Score other pages by keyword overlap
    const scores = new Map<number, number>()
    for (const kw of myKws) {
      for (const otherIdx of kwIndex.get(kw) ?? []) {
        if (otherIdx !== idx) {
          scores.set(otherIdx, (scores.get(otherIdx) ?? 0) + 1)
        }
      }
    }

    // Also boost same-cluster pages
    for (let i = 0; i < pages.length; i++) {
      if (i !== idx && pages[i].brief.cluster_slug === page.brief.cluster_slug) {
        scores.set(i, (scores.get(i) ?? 0) + 0.5)
      }
    }

    // Take top 5
    const topRelated = Array.from(scores.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([relIdx]) => relIdx)

    for (const relIdx of topRelated) {
      incomingCount[relIdx]++
    }

    // Build nav HTML
    const navLinks = topRelated
      .map((relIdx) => {
        const rel = pages[relIdx]
        const href = `/${rel.brief.cluster_slug}/${rel.brief.page_slug}/`
        return `<li><a href="${href}">${rel.title_tag.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}</a></li>`
      })
      .join('\n          ')

    const navHtml = `<nav class="related-pages">
      <h3>Related Topics</h3>
      <ul>
        ${navLinks}
      </ul>
    </nav>`

    // Replace placeholder or append
    let html = page.html ?? ''
    if (html.includes('<!-- INTERNAL_LINKS_PLACEHOLDER -->')) {
      html = html.replace('<!-- INTERNAL_LINKS_PLACEHOLDER -->', navLinks)
    } else if (html.includes('class="related-pages"')) {
      html = html.replace(/<nav class="related-pages">[\s\S]*?<\/nav>/, navHtml)
    } else {
      html = html + '\n' + navHtml
    }

    return { ...page, html }
  })

  // Ensure no orphan pages (< 2 incoming links)
  // Add them to their cluster hub via a special marker we handle in zip-builder
  for (let i = 0; i < updatedPages.length; i++) {
    if (incomingCount[i] < 2) {
      // Find another page in same cluster and add reciprocal link
      const clusterPages = updatedPages
        .map((p, idx) => ({ p, idx }))
        .filter(({ p, idx }) => idx !== i && p.brief.cluster_slug === updatedPages[i].brief.cluster_slug)
        .slice(0, 2)

      for (const { p: otherPage, idx: otherIdx } of clusterPages) {
        const href = `/${updatedPages[i].brief.cluster_slug}/${updatedPages[i].brief.page_slug}/`
        const linkEl = `<li><a href="${href}">${updatedPages[i].title_tag.replace(/</g, '&lt;')}</a></li>`
        let otherHtml = updatedPages[otherIdx].html
        if (otherHtml.includes('<ul>') && otherHtml.includes('class="related-pages"')) {
          otherHtml = otherHtml.replace('</ul>', linkEl + '\n      </ul>')
          updatedPages[otherIdx] = { ...updatedPages[otherIdx], html: otherHtml }
        }
        incomingCount[i]++
        if (incomingCount[i] >= 2) break
      }
    }
  }

  return updatedPages
}

// ─── Pipeline ─────────────────────────────────────────────────────────────────

export async function runPipeline(project: Project): Promise<void> {
  const { id: projectId } = project
  const thresholds = project.thresholds ?? DEFAULT_THRESHOLDS
  const domain = project.domain.replace(/\/$/, '')

  await initStatus(projectId)

  // ── Step 1: Fetch Keywords ─────────────────────────────────────────────────
  let keywords = await getKeywords(projectId)
  if (!keywords) {
    await updateStep(projectId, 'fetch-keywords', 'running', 'Fetching keywords from DataForSEO...')
    try {
      const competitorDomain = project.competitorUrls?.[0]
      keywords = await expandKeywords(project.seedKeywords, competitorDomain)
      await storeKeywords(projectId, keywords)
      await completeStep(projectId, 'fetch-keywords', `Found ${keywords.length} raw keywords`)
    } catch (err) {
      await failStep(projectId, 'fetch-keywords', String(err))
      throw err
    }
  } else {
    await completeStep(projectId, 'fetch-keywords', `Loaded ${keywords.length} keywords from cache`)
  }

  // ── Step 2: Score & Filter ─────────────────────────────────────────────────
  let scored = await getScoredKeywords(projectId)
  if (!scored) {
    await updateStep(projectId, 'score-filter', 'running', 'Scoring and filtering keywords...')
    try {
      scored = filterKeywords(keywords, thresholds)
      await storeScoredKeywords(projectId, scored)
      await completeStep(projectId, 'score-filter', `${scored.length} keywords after filtering`)
    } catch (err) {
      await failStep(projectId, 'score-filter', String(err))
      throw err
    }
  } else {
    await completeStep(projectId, 'score-filter', `Loaded ${scored.length} scored keywords from cache`)
  }

  // ── Step 3: Gap Analysis ───────────────────────────────────────────────────
  let gapData = await getGaps(projectId)
  if (!gapData) {
    await updateStep(projectId, 'gap-analysis', 'running', 'Running LLM gap analysis...')
    try {
      const topKeywords = scored.slice(0, 200) // cap to avoid huge prompts
      const response = await callLLM({
        taskType: 'analysis',
        systemPrompt: GAP_ANALYSIS_SYSTEM,
        userMessage: JSON.stringify({
          niche: project.niche,
          competitors: project.competitorUrls,
          keywords: topKeywords.map((k) => ({
            keyword: k.keyword,
            search_volume: k.search_volume,
            keyword_difficulty: k.keyword_difficulty,
            opportunityScore: k.opportunityScore,
          })),
        }),
        jsonMode: true,
        maxTokens: 4096,
      })
      await addTokenUsage(projectId, response.usage.prompt_tokens, response.usage.completion_tokens)
      gapData = parseJsonResponse<GapAnalysisOutput>(response.content)
      await storeGaps(projectId, gapData)
      await completeStep(projectId, 'gap-analysis', `Found ${gapData.gaps.length} gaps, ${gapData.clusters.length} clusters`)
    } catch (err) {
      await failStep(projectId, 'gap-analysis', String(err))
      throw err
    }
  } else {
    await completeStep(projectId, 'gap-analysis', `Loaded gap analysis from cache`)
  }

  // ── Step 4: Clustering ─────────────────────────────────────────────────────
  let clusters = await getClusters(projectId)
  if (!clusters) {
    await updateStep(projectId, 'clustering', 'running', 'Clustering keywords with LLM...')
    try {
      const allKeywordsForClustering = [
        ...gapData.gaps.map((g) => g.keyword),
        ...scored.slice(0, 500).map((k) => k.keyword),
      ]
      const uniqueKws = Array.from(new Set(allKeywordsForClustering)).slice(0, 800)

      const response = await callLLM({
        taskType: 'clustering',
        systemPrompt: CLUSTERING_SYSTEM,
        userMessage: JSON.stringify({ niche: project.niche, keywords: uniqueKws }),
        jsonMode: true,
        maxTokens: 4096,
      })
      await addTokenUsage(projectId, response.usage.prompt_tokens, response.usage.completion_tokens)

      let rawClusters = parseJsonResponse<ClusterDraft[]>(response.content)

      // Ensure unique slugs
      const seenSlugs = new Set<string>()
      rawClusters = rawClusters.map((c) => {
        let slug = c.slug || slugify(c.theme)
        let suffix = 1
        while (seenSlugs.has(slug)) slug = `${c.slug}-${suffix++}`
        seenSlugs.add(slug)
        return { ...c, slug }
      })

      clusters = rawClusters
      await storeClusters(projectId, clusters)
      await completeStep(projectId, 'clustering', `${clusters.length} clusters created`)
    } catch (err) {
      await failStep(projectId, 'clustering', String(err))
      throw err
    }
  } else {
    await completeStep(projectId, 'clustering', `Loaded ${clusters.length} clusters from cache`)
  }

  // ── Step 5: Brief Generation ───────────────────────────────────────────────
  let briefs = await getBriefs(projectId)
  if (!briefs) {
    await updateStep(projectId, 'brief-generation', 'running', 'Generating page briefs...')
    try {
      // Build keyword-to-cluster mapping
      const kwClusterMap: Array<{ keyword: string; clusterSlug: string; clusterTheme: string }> = []
      for (const cluster of clusters) {
        for (const kw of cluster.keywords) {
          kwClusterMap.push({ keyword: kw, clusterSlug: cluster.slug, clusterTheme: cluster.theme })
        }
      }

      briefs = await batchGenerateBriefs(
        kwClusterMap,
        project.niche,
        projectId,
        async (done, total) => {
          await setStepProgress(projectId, done, total)
        },
      )
      await storeBriefs(projectId, briefs)
      await completeStep(projectId, 'brief-generation', `${briefs.length} briefs generated`)
    } catch (err) {
      await failStep(projectId, 'brief-generation', String(err))
      throw err
    }
  } else {
    await completeStep(projectId, 'brief-generation', `Loaded ${briefs.length} briefs from cache`)
  }

  // ── Step 6: Page Generation ────────────────────────────────────────────────
  let pages = await getAllPages(projectId)
  if (pages.length === 0) {
    await updateStep(projectId, 'page-generation', 'running', 'Generating HTML pages with LLM...')
    try {
      pages = await batchGeneratePages(
        briefs,
        projectId,
        async (done, total) => {
          await setStepProgress(projectId, done, total)
        },
      )
      await storePages(projectId, pages)
      await completeStep(projectId, 'page-generation', `${pages.length} pages generated`)
    } catch (err) {
      await failStep(projectId, 'page-generation', String(err))
      throw err
    }
  } else {
    await completeStep(projectId, 'page-generation', `Loaded ${pages.length} pages from cache`)
  }

  // ── Step 7: Internal Links ─────────────────────────────────────────────────
  await updateStep(projectId, 'internal-links', 'running', 'Building internal link mesh...')
  try {
    pages = buildInternalLinks(pages, clusters, domain)
    await storePages(projectId, pages)
    await completeStep(projectId, 'internal-links', 'Internal link mesh complete')
  } catch (err) {
    await failStep(projectId, 'internal-links', String(err))
    throw err
  }

  // ── Step 8: Build Zip ──────────────────────────────────────────────────────
  let zipBuffer: Buffer
  await updateStep(projectId, 'build-zip', 'running', 'Packaging HTML files into zip...')
  try {
    zipBuffer = await buildZip(pages, clusters, domain, project.niche, project.locale)
    await completeStep(projectId, 'build-zip', `Zip created (${(zipBuffer.length / 1024 / 1024).toFixed(1)} MB)`)
  } catch (err) {
    await failStep(projectId, 'build-zip', String(err))
    throw err
  }

  // ── Step 9: Push to GitHub ─────────────────────────────────────────────────
  await updateStep(projectId, 'push-github', 'running', 'Pushing to GitHub...')
  let githubUrl: string
  try {
    const repoName = `pseo-${project.niche.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40)}-${projectId.slice(0, 8)}`
    githubUrl = await pushToGitHub(zipBuffer, repoName, pages.length)
    await completeStep(projectId, 'push-github', `Pushed to ${githubUrl}`)
  } catch (err) {
    await failStep(projectId, 'push-github', String(err))
    throw err
  }

  // ── Step 10: Deploy ────────────────────────────────────────────────────────
  await updateStep(projectId, 'deploy', 'running', 'Triggering Vercel deploy...')
  try {
    const hookUrl = process.env.VERCEL_DEPLOY_HOOK_URL
    if (hookUrl) {
      const deployRes = await fetch(hookUrl, { method: 'POST' })
      if (!deployRes.ok) {
        console.warn('[orchestrator] Vercel deploy hook returned', deployRes.status)
      }
    }
    await completeStep(projectId, 'deploy', 'Deploy triggered')
  } catch (err) {
    // Deploy failure is non-fatal
    await completeStep(projectId, 'deploy', `Deploy hook failed (non-fatal): ${String(err)}`)
  }

  await markPipelineComplete(projectId, githubUrl)
}

import { redis } from '@/lib/redis'
import type {
  PipelineStatus,
  PipelineStepName,
  StepStatus,
  Project,
  KeywordData,
  ScoredKeyword,
  GapAnalysisOutput,
  ClusterDraft,
  PageBrief,
  GeneratedPage,
} from '@/types'

const TTL = 604800 // 7 days in seconds

// ─── Redis Key Schema ─────────────────────────────────────────────────────────

export const KEYS = {
  project:  (id: string) => `project:${id}`,
  status:   (id: string) => `project:${id}:status`,
  keywords: (id: string) => `project:${id}:keywords`,
  scored:   (id: string) => `project:${id}:scored`,
  gaps:     (id: string) => `project:${id}:gaps`,
  clusters: (id: string) => `project:${id}:clusters`,
  briefs:   (id: string) => `project:${id}:briefs`,
  pages:    (id: string, batch?: number) =>
    batch !== undefined ? `project:${id}:pages:${batch}` : `project:${id}:pages`,
  pageCount: (id: string) => `project:${id}:pages:count`,
  deploy:   (id: string) => `project:${id}:deploy`,
}

// ─── Step name → index map ────────────────────────────────────────────────────

const STEP_NAMES: PipelineStepName[] = [
  'fetch-keywords',
  'score-filter',
  'gap-analysis',
  'clustering',
  'brief-generation',
  'page-generation',
  'internal-links',
  'build-zip',
  'push-github',
  'deploy',
]

function buildDefaultStatus(projectId: string): PipelineStatus {
  return {
    jobId: projectId,
    steps: STEP_NAMES.map((name) => ({ name, status: 'pending' as StepStatus })),
    currentStep: null,
    done: 0,
    total: 0,
    tokensUsed: 0,
    estimatedCost: 0,
    startedAt: new Date().toISOString(),
  }
}

// ─── Core helpers ─────────────────────────────────────────────────────────────

export async function initStatus(projectId: string): Promise<void> {
  const status = buildDefaultStatus(projectId)
  await redis.set(KEYS.status(projectId), JSON.stringify(status), { ex: TTL })
}

export async function getStatus(projectId: string): Promise<PipelineStatus | null> {
  const raw = await redis.get<string>(KEYS.status(projectId))
  if (!raw) return null
  try {
    return typeof raw === 'string' ? JSON.parse(raw) : (raw as PipelineStatus)
  } catch {
    return null
  }
}

async function saveStatus(projectId: string, status: PipelineStatus): Promise<void> {
  await redis.set(KEYS.status(projectId), JSON.stringify(status), { ex: TTL })
}

export async function updateStep(
  projectId: string,
  stepName: PipelineStepName,
  status: StepStatus,
  message?: string,
  error?: string,
): Promise<void> {
  const s = (await getStatus(projectId)) ?? buildDefaultStatus(projectId)
  const idx = s.steps.findIndex((st) => st.name === stepName)
  if (idx !== -1) {
    s.steps[idx] = { name: stepName, status, message, error }
  }
  s.currentStep = status === 'running' ? stepName : s.currentStep
  if (status === 'complete' || status === 'failed') {
    // advance currentStep to next pending
    const nextPending = s.steps.find((st) => st.status === 'pending')
    s.currentStep = nextPending?.name ?? null
  }
  if (error) s.errorMessage = error
  await saveStatus(projectId, s)
}

export async function setStepProgress(
  projectId: string,
  done: number,
  total: number,
): Promise<void> {
  const s = (await getStatus(projectId)) ?? buildDefaultStatus(projectId)
  s.done = done
  s.total = total
  await saveStatus(projectId, s)
}

export async function addTokenUsage(
  projectId: string,
  promptTokens: number,
  completionTokens: number,
): Promise<void> {
  const s = (await getStatus(projectId)) ?? buildDefaultStatus(projectId)
  s.tokensUsed = (s.tokensUsed ?? 0) + promptTokens + completionTokens
  // Rough DeepSeek cost: $0.27/M input + $1.10/M output
  const inputCost = (promptTokens / 1_000_000) * 0.27
  const outputCost = (completionTokens / 1_000_000) * 1.10
  s.estimatedCost = (s.estimatedCost ?? 0) + inputCost + outputCost
  await saveStatus(projectId, s)
}

export async function completeStep(
  projectId: string,
  stepName: PipelineStepName,
  message?: string,
): Promise<void> {
  await updateStep(projectId, stepName, 'complete', message)
}

export async function failStep(
  projectId: string,
  stepName: PipelineStepName,
  error: string,
): Promise<void> {
  await updateStep(projectId, stepName, 'failed', undefined, error)
  const s = (await getStatus(projectId)) ?? buildDefaultStatus(projectId)
  s.errorMessage = error
  s.completedAt = new Date().toISOString()
  await saveStatus(projectId, s)
}

export async function markPipelineComplete(
  projectId: string,
  githubRepo?: string,
  vercelUrl?: string,
): Promise<void> {
  const s = (await getStatus(projectId)) ?? buildDefaultStatus(projectId)
  s.completedAt = new Date().toISOString()
  s.currentStep = null
  if (githubRepo) s.githubRepo = githubRepo
  if (vercelUrl) s.vercelUrl = vercelUrl
  await saveStatus(projectId, s)
}

// ─── Data storage helpers ─────────────────────────────────────────────────────

export async function storeProject(project: Project): Promise<void> {
  await redis.set(KEYS.project(project.id), JSON.stringify(project), { ex: TTL })
}

export async function getProject(projectId: string): Promise<Project | null> {
  const raw = await redis.get<string>(KEYS.project(projectId))
  if (!raw) return null
  try {
    return typeof raw === 'string' ? JSON.parse(raw) : (raw as Project)
  } catch {
    return null
  }
}

export async function storeKeywords(projectId: string, keywords: KeywordData[]): Promise<void> {
  await redis.set(KEYS.keywords(projectId), JSON.stringify(keywords), { ex: TTL })
}

export async function getKeywords(projectId: string): Promise<KeywordData[] | null> {
  const raw = await redis.get<string>(KEYS.keywords(projectId))
  if (!raw) return null
  try {
    return typeof raw === 'string' ? JSON.parse(raw) : (raw as KeywordData[])
  } catch {
    return null
  }
}

export async function storeScoredKeywords(
  projectId: string,
  keywords: ScoredKeyword[],
): Promise<void> {
  await redis.set(KEYS.scored(projectId), JSON.stringify(keywords), { ex: TTL })
}

export async function getScoredKeywords(projectId: string): Promise<ScoredKeyword[] | null> {
  const raw = await redis.get<string>(KEYS.scored(projectId))
  if (!raw) return null
  try {
    return typeof raw === 'string' ? JSON.parse(raw) : (raw as ScoredKeyword[])
  } catch {
    return null
  }
}

export async function storeGaps(projectId: string, data: GapAnalysisOutput): Promise<void> {
  await redis.set(KEYS.gaps(projectId), JSON.stringify(data), { ex: TTL })
}

export async function getGaps(projectId: string): Promise<GapAnalysisOutput | null> {
  const raw = await redis.get<string>(KEYS.gaps(projectId))
  if (!raw) return null
  try {
    return typeof raw === 'string' ? JSON.parse(raw) : (raw as GapAnalysisOutput)
  } catch {
    return null
  }
}

export async function storeClusters(projectId: string, clusters: ClusterDraft[]): Promise<void> {
  await redis.set(KEYS.clusters(projectId), JSON.stringify(clusters), { ex: TTL })
}

export async function getClusters(projectId: string): Promise<ClusterDraft[] | null> {
  const raw = await redis.get<string>(KEYS.clusters(projectId))
  if (!raw) return null
  try {
    return typeof raw === 'string' ? JSON.parse(raw) : (raw as ClusterDraft[])
  } catch {
    return null
  }
}

export async function storeBriefs(projectId: string, briefs: PageBrief[]): Promise<void> {
  await redis.set(KEYS.briefs(projectId), JSON.stringify(briefs), { ex: TTL })
}

export async function getBriefs(projectId: string): Promise<PageBrief[] | null> {
  const raw = await redis.get<string>(KEYS.briefs(projectId))
  if (!raw) return null
  try {
    return typeof raw === 'string' ? JSON.parse(raw) : (raw as PageBrief[])
  } catch {
    return null
  }
}

// Pages are stored in batches of 50 due to Redis value size limits
const PAGE_BATCH_SIZE = 50

export async function appendPages(projectId: string, pages: GeneratedPage[]): Promise<void> {
  // Get current batch count
  const countRaw = await redis.get<string>(KEYS.pageCount(projectId))
  const currentCount = countRaw ? parseInt(typeof countRaw === 'string' ? countRaw : String(countRaw), 10) : 0
  const batchIndex = Math.floor(currentCount / PAGE_BATCH_SIZE)

  // Load existing batch if partially filled
  let currentBatch: GeneratedPage[] = []
  if (currentCount % PAGE_BATCH_SIZE !== 0) {
    const batchRaw = await redis.get<string>(KEYS.pages(projectId, batchIndex))
    if (batchRaw) {
      try {
        currentBatch = typeof batchRaw === 'string' ? JSON.parse(batchRaw) : (batchRaw as GeneratedPage[])
      } catch {
        currentBatch = []
      }
    }
  }

  // Add new pages, splitting into batches
  let allPages = [...currentBatch, ...pages]
  let batchIdx = batchIndex
  let offset = 0

  while (offset < allPages.length) {
    const available = PAGE_BATCH_SIZE - (batchIdx === batchIndex ? currentBatch.length : 0)
    const slice = allPages.slice(offset, offset + available)
    await redis.set(KEYS.pages(projectId, batchIdx), JSON.stringify(slice), { ex: TTL })
    offset += available
    batchIdx++
    // reset available for next batches
    allPages = allPages.slice(0) // keep full array, offset handles position
    if (offset >= allPages.length) break
  }

  const newCount = currentCount + pages.length
  await redis.set(KEYS.pageCount(projectId), String(newCount), { ex: TTL })
}

export async function getAllPages(projectId: string): Promise<GeneratedPage[]> {
  const countRaw = await redis.get<string>(KEYS.pageCount(projectId))
  if (!countRaw) return []
  const count = parseInt(typeof countRaw === 'string' ? countRaw : String(countRaw), 10)
  const batchCount = Math.ceil(count / PAGE_BATCH_SIZE)
  const pages: GeneratedPage[] = []

  for (let i = 0; i < batchCount; i++) {
    const raw = await redis.get<string>(KEYS.pages(projectId, i))
    if (raw) {
      try {
        const batch: GeneratedPage[] = typeof raw === 'string' ? JSON.parse(raw) : (raw as GeneratedPage[])
        pages.push(...batch)
      } catch {
        // skip malformed batch
      }
    }
  }

  return pages
}

export async function storePages(projectId: string, pages: GeneratedPage[]): Promise<void> {
  // Clear existing batches first
  await redis.set(KEYS.pageCount(projectId), '0', { ex: TTL })
  await appendPages(projectId, pages)
}

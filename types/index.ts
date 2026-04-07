// ─── SEO / Keyword Types ─────────────────────────────────────────────────────

export interface KeywordData {
  keyword: string
  search_volume: number
  keyword_difficulty: number
  cpc: number
  competition: number
  serp_features: string[]
}

export interface ScoredKeyword extends KeywordData {
  opportunityScore: number
  wordCount: number
  has_featured_snippet: boolean
}

export interface FilterThresholds {
  maxKD: number        // default 25
  minVolume: number    // default 30
  minOpportunity: number // default 2.0
}

// ─── LLM / Gap Analysis Types ────────────────────────────────────────────────

export interface Gap {
  keyword: string
  intent: string
  opportunity_score: number  // 1-10
  reason: string
  suggested_angle: string
  aeo_potential: string
}

export interface ClusterDraft {
  slug: string
  theme: string
  keywords: string[]
}

export interface GapAnalysisOutput {
  gaps: Gap[]
  clusters: ClusterDraft[]
}

// ─── Page Generation Types ────────────────────────────────────────────────────

export interface PageBrief {
  primary_kw: string
  secondary_kws: string[]
  h1: string
  h2_suggestions: string[]
  faq_pairs: Array<{ question: string; answer: string }>
  word_count_target: number
  intent: string
  cluster_slug: string
  page_slug: string
}

export interface GeneratedPage {
  html: string
  title_tag: string
  meta_description: string
  faqs: Array<{ question: string; answer: string }>
  brief: PageBrief
}

// ─── Pipeline / Job Types ─────────────────────────────────────────────────────

export type PipelineStepName =
  | 'fetch-keywords'
  | 'score-filter'
  | 'gap-analysis'
  | 'clustering'
  | 'brief-generation'
  | 'page-generation'
  | 'internal-links'
  | 'build-zip'
  | 'push-github'
  | 'deploy'

export type StepStatus = 'pending' | 'running' | 'complete' | 'failed'

export interface PipelineStep {
  name: PipelineStepName
  status: StepStatus
  progress?: number   // 0-100
  message?: string
  error?: string
}

export interface PipelineStatus {
  jobId: string
  steps: PipelineStep[]
  currentStep: PipelineStepName | null
  done: number
  total: number
  tokensUsed: number
  estimatedCost: number
  githubRepo?: string
  vercelUrl?: string
  startedAt?: string
  completedAt?: string
  errorMessage?: string
}

// ─── Project Types ────────────────────────────────────────────────────────────

export interface Project {
  id: string
  niche: string
  seedKeywords: string[]
  locale: string
  domain: string
  competitorUrls: string[]
  createdAt: string
  jobId?: string
  thresholds?: FilterThresholds
}

// ─── LLM Task Types ───────────────────────────────────────────────────────────

export type LLMTaskType = 'analysis' | 'clustering' | 'generation'

export interface LLMResponse {
  content: string
  usage: {
    prompt_tokens: number
    completion_tokens: number
    total_tokens: number
  }
}

// ─── Output Types ─────────────────────────────────────────────────────────────

export interface DeployResult {
  githubRepoUrl: string
  vercelDeploymentUrl?: string
  deployedAt: string
}

export interface ZipFile {
  path: string
  content: string | Buffer
}

import { Octokit } from '@octokit/rest'
import AdmZip from 'adm-zip'

// Semaphore for concurrent blob uploads
class Semaphore {
  private queue: Array<() => void> = []
  private running = 0
  constructor(private readonly concurrency: number) {}
  async acquire(): Promise<void> {
    if (this.running < this.concurrency) { this.running++; return }
    return new Promise<void>((resolve) => { this.queue.push(() => { this.running++; resolve() }) })
  }
  release(): void {
    this.running--
    const next = this.queue.shift()
    if (next) next()
  }
}

interface FileEntry {
  path: string
  content: Buffer
}

async function extractZipFiles(zipBuffer: Buffer): Promise<FileEntry[]> {
  const zip = new AdmZip(zipBuffer)
  const entries = zip.getEntries()
  const files: FileEntry[] = []
  for (const entry of entries) {
    if (!entry.isDirectory) {
      files.push({
        path: entry.entryName,
        content: entry.getData(),
      })
    }
  }
  return files
}

export async function pushToGitHub(
  zipBuffer: Buffer,
  repoName: string,
  pageCount: number,
): Promise<string> {
  const octokit = new Octokit({ auth: process.env.GITHUB_TOKEN })
  const owner = process.env.GITHUB_OWNER!

  // ── 1. Ensure repo exists ─────────────────────────────────────────────────
  let isNewRepo = false
  try {
    await octokit.repos.get({ owner, repo: repoName })
  } catch (err: unknown) {
    const status = (err as { status?: number }).status
    if (status === 404) {
      await octokit.repos.createForAuthenticatedUser({
        name: repoName,
        private: false,
        auto_init: false,
        description: `pSEO Engine — ${pageCount.toLocaleString()} auto-generated pages`,
      })
      isNewRepo = true
    } else {
      throw err
    }
  }

  // ── 2. Extract files from zip ─────────────────────────────────────────────
  const files = await extractZipFiles(zipBuffer)
  console.log(`[github-push] Uploading ${files.length} files to ${owner}/${repoName}`)

  // ── 3. Create git blobs concurrently ──────────────────────────────────────
  const sem = new Semaphore(20)
  const treeItems = await Promise.all(
    files.map((file) =>
      (async () => {
        await sem.acquire()
        try {
          const { data: blob } = await octokit.git.createBlob({
            owner,
            repo: repoName,
            content: file.content.toString('base64'),
            encoding: 'base64',
          })
          return {
            path: file.path,
            mode: '100644' as const,
            type: 'blob' as const,
            sha: blob.sha,
          }
        } finally {
          sem.release()
        }
      })(),
    ),
  )

  // ── 4. Get base tree SHA (if repo has commits) ────────────────────────────
  let baseTreeSha: string | undefined
  let parentCommitSha: string | undefined

  if (!isNewRepo) {
    try {
      const { data: ref } = await octokit.git.getRef({ owner, repo: repoName, ref: 'heads/main' })
      const { data: commit } = await octokit.git.getCommit({
        owner,
        repo: repoName,
        commit_sha: ref.object.sha,
      })
      baseTreeSha = commit.tree.sha
      parentCommitSha = ref.object.sha
    } catch {
      // No commits yet — proceed without base tree
    }
  }

  // ── 5. Create tree ────────────────────────────────────────────────────────
  const { data: tree } = await octokit.git.createTree({
    owner,
    repo: repoName,
    tree: treeItems,
    ...(baseTreeSha ? { base_tree: baseTreeSha } : {}),
  })

  // ── 6. Create commit ──────────────────────────────────────────────────────
  const { data: commit } = await octokit.git.createCommit({
    owner,
    repo: repoName,
    message: `pSEO deploy: ${pageCount.toLocaleString()} pages`,
    tree: tree.sha,
    parents: parentCommitSha ? [parentCommitSha] : [],
  })

  // ── 7. Update or create ref ───────────────────────────────────────────────
  if (parentCommitSha) {
    await octokit.git.updateRef({
      owner,
      repo: repoName,
      ref: 'heads/main',
      sha: commit.sha,
      force: true,
    })
  } else {
    await octokit.git.createRef({
      owner,
      repo: repoName,
      ref: 'refs/heads/main',
      sha: commit.sha,
    })
  }

  return `https://github.com/${owner}/${repoName}`
}

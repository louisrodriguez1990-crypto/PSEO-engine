import type { LLMTaskType, LLMResponse } from '@/types'

const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions'

const MODEL_MAP: Record<LLMTaskType | 'fallback', string> = {
  analysis:   'anthropic/claude-sonnet-4',
  clustering: 'deepseek/deepseek-chat-v3-0324',
  generation: 'deepseek/deepseek-chat-v3-0324',
  fallback:   'google/gemini-2.0-flash-001',
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

interface CallLLMOptions {
  taskType: LLMTaskType
  systemPrompt: string
  userMessage: string
  jsonMode?: boolean
  maxTokens?: number
}

export async function callLLM(opts: CallLLMOptions): Promise<LLMResponse> {
  const { taskType, systemPrompt, userMessage, jsonMode = false, maxTokens = 4096 } = opts

  let lastError: Error | null = null

  for (let attempt = 0; attempt < 3; attempt++) {
    // On 3rd attempt, use fallback model
    const model = attempt < 2 ? MODEL_MAP[taskType] : MODEL_MAP.fallback

    try {
      const body: Record<string, unknown> = {
        model,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userMessage },
        ],
        max_tokens: maxTokens,
        temperature: taskType === 'generation' ? 0.7 : 0.3,
      }

      if (jsonMode) {
        body.response_format = { type: 'json_object' }
      }

      const res = await fetch(OPENROUTER_URL, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`,
          'Content-Type': 'application/json',
          'HTTP-Referer': 'https://pseo-engine.vercel.app',
          'X-Title': 'pSEO Engine',
        },
        body: JSON.stringify(body),
      })

      if (!res.ok) {
        const errText = await res.text()
        throw new Error(`OpenRouter ${res.status}: ${errText}`)
      }

      const data = await res.json() as {
        choices: Array<{ message: { content: string } }>
        usage: { prompt_tokens: number; completion_tokens: number; total_tokens: number }
      }

      const content = data.choices?.[0]?.message?.content ?? ''
      return {
        content,
        usage: data.usage ?? { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 },
      }
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err))
      if (attempt < 2) {
        await sleep(200 * Math.pow(2, attempt)) // 200ms, 400ms
      }
    }
  }

  throw lastError ?? new Error('LLM call failed after 3 attempts')
}

export function parseJsonResponse<T>(content: string): T {
  // Strip potential markdown code fences DeepSeek sometimes adds
  let cleaned = content.trim()
  if (cleaned.startsWith('```')) {
    cleaned = cleaned.replace(/^```(?:json)?\n?/, '').replace(/\n?```$/, '')
  }
  return JSON.parse(cleaned) as T
}

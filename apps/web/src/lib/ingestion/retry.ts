import { RateLimitError } from './rentcast.adapter'

interface RetryOptions {
  provider: string
  maxAttempts: number
  baseDelayMs: number
}

/**
 * Wraps a provider fetch in retry logic with exponential backoff.
 * Handles 429 RateLimitError by respecting Retry-After if present.
 */
export async function withRetry<T>(
  fn: () => Promise<T>,
  options: RetryOptions
): Promise<T> {
  const { maxAttempts, baseDelayMs, provider } = options
  let lastError: Error | null = null

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn()
    } catch (err) {
      lastError = err as Error

      if (err instanceof RateLimitError) {
        const retryAfterMs = err.retryAfter
          ? parseInt(err.retryAfter, 10) * 1000
          : backoffMs(attempt, baseDelayMs)

        console.warn(
          `[${provider}] Rate limited. Retry ${attempt}/${maxAttempts} after ${retryAfterMs}ms`
        )
        await sleep(retryAfterMs)
        continue
      }

      if (attempt < maxAttempts) {
        const delay = backoffMs(attempt, baseDelayMs)
        console.warn(
          `[${provider}] Attempt ${attempt} failed: ${lastError.message}. Retrying in ${delay}ms`
        )
        await sleep(delay)
      }
    }
  }

  throw new IngestionError(provider, lastError?.message ?? 'Unknown error', maxAttempts)
}

function backoffMs(attempt: number, baseDelayMs: number): number {
  // Exponential backoff with jitter: 2^attempt * base + random up to base
  return Math.pow(2, attempt) * baseDelayMs + Math.random() * baseDelayMs
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

export class IngestionError extends Error {
  constructor(
    public provider: string,
    public cause: string,
    public attemptsExhausted: number
  ) {
    super(`Ingestion failed for ${provider} after ${attemptsExhausted} attempts: ${cause}`)
    this.name = 'IngestionError'
  }
}

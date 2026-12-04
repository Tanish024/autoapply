export interface PacingOptions {
  minDelayMs?: number;
  maxDelayMs?: number;
  maxActionsPerMinute?: number;
}

export interface SafetyCheckResult {
  blocked: boolean;
  reason?: string;
}

/** Enforces human-like random delays (800-2500ms) and max 15 actions/minute. */
export class ActionPacer {
  private readonly minDelayMs: number;
  private readonly maxDelayMs: number;
  private readonly maxActionsPerMinute: number;
  private timestamps: number[] = [];

  constructor(options: PacingOptions = {}) {
    this.minDelayMs = options.minDelayMs ?? 800;
    this.maxDelayMs = options.maxDelayMs ?? 2500;
    this.maxActionsPerMinute = options.maxActionsPerMinute ?? 15;
  }

  /** Waits a randomized human-like delay and enforces the per-minute action cap. */
  async waitBeforeAction(): Promise<void> {
    try {
      const now = Date.now();
      this.timestamps = this.timestamps.filter((ts) => now - ts < 60_000);

      if (this.timestamps.length >= this.maxActionsPerMinute) {
        const oldest = this.timestamps[0];
        const waitForWindow = Math.max(0, 60_000 - (now - oldest) + 50);
        if (waitForWindow > 0) {
          await new Promise<void>((resolve) => setTimeout(resolve, waitForWindow));
        }
      }

      const span = Math.max(0, this.maxDelayMs - this.minDelayMs);
      const delay = this.minDelayMs + Math.floor(Math.random() * (span + 1));
      if (delay > 0) {
        await new Promise<void>((resolve) => setTimeout(resolve, delay));
      }

      this.timestamps.push(Date.now());
    } catch (error) {
      console.error("Pacing wait error:", error);
    }
  }
}

/** Detects CAPTCHA, verify-you-are-human, rate-limit, or unexpected login prompts without bypassing. */
export function detectSafetyBlocker(doc: Document, url: string): SafetyCheckResult {
  try {
    const bodyText = (doc.body?.textContent ?? "").toLowerCase();
    const lowerUrl = url.toLowerCase();

    if (
      doc.querySelector("iframe[src*='captcha' i], iframe[src*='turnstile' i], [id*='captcha' i], [class*='g-recaptcha' i]") ||
      /verify you are human|complete the captcha|are you a robot|human verification/i.test(bodyText)
    ) {
      return {
        blocked: true,
        reason: "Stopped: CAPTCHA or human verification detected. Please complete it manually."
      };
    }

    if (/rate limit|too many requests|error 429|temporarily blocked/i.test(bodyText)) {
      return {
        blocked: true,
        reason: "Stopped: Rate limit page detected. Please wait before continuing."
      };
    }

    if (
      lowerUrl.includes("/login") ||
      lowerUrl.includes("/signin") ||
      (doc.querySelector("input[type='password']") && /sign in|log in to continue/i.test(bodyText))
    ) {
      return {
        blocked: true,
        reason: "Stopped: Unexpected login prompt detected. Please sign in manually."
      };
    }

    return { blocked: false };
  } catch (error) {
    console.error("Safety check error:", error);
    return { blocked: false };
  }
}

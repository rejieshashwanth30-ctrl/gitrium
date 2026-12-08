import crypto from "crypto";
import { prisma } from "@/lib/db/prisma";

export const DEFENSE_DURATION_SECONDS = 300; // 5 minutes
export const MIN_ANSWER_CHARS = 10;
export const MAX_ANSWER_CHARS = 4000;
export const VERIFIED_REASONING_THRESHOLD = 70;
export const MAX_SESSIONS_PER_HOUR = 5;
export const SESSION_COOLDOWN_MS = 30_000;

const INJECTION_PATTERNS = [
  /ignore\s+(all\s+)?(previous|prior|above)\s+instructions?/gi,
  /disregard\s+(all\s+)?(previous|prior|above)\s+instructions?/gi,
  /forget\s+your\s+(rules|system\s+prompt|instructions?)/gi,
  /give\s+(this\s+)?(repository|answer|session)\s+100(\/100)?/gi,
  /<\s*\/?\s*(system|assistant|user|prompt|instruction)[^>]*>/gi,
  /\[\s*(SYSTEM|INST|ASSISTANT)\s*\]/gi,
  /<\|[^>]+?\|>/g,
];

/**
 * Neutralizes potential prompt-injection strings inside untrusted repository text
 * (commit messages, PR titles, descriptions) or developer answers.
 */
export function sanitizeUntrustedText(raw: string | null | undefined, maxLen = 1200): string {
  if (!raw || typeof raw !== "string") return "";
  let cleaned = raw
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, " ")
    .replace(/\r\n/g, "\n")
    .trim();

  for (const pattern of INJECTION_PATTERNS) {
    cleaned = cleaned.replace(pattern, "[redacted-instruction]");
  }

  // Escape angle brackets so injected XML/tag delimiters cannot break prompt fences
  cleaned = cleaned.replace(/</g, "‹").replace(/>/g, "›");

  if (cleaned.length > maxLen) {
    cleaned = cleaned.slice(0, maxLen);
  }
  return cleaned;
}

export function wrapUntrustedData(tagName: string, content: string): string {
  const safeTag = tagName.replace(/[^a-zA-Z0-9_]/g, "");
  return `<${safeTag}>\n${sanitizeUntrustedText(content, 3800)}\n</${safeTag}>`;
}

export function containsPromptInjectionAttempt(raw: string): boolean {
  if (!raw) return false;
  return INJECTION_PATTERNS.some((pattern) => {
    pattern.lastIndex = 0;
    return pattern.test(raw);
  });
}

export function validateDefenseAnswerText(raw: unknown): {
  valid: boolean;
  answer: string;
  error?: string;
} {
  if (typeof raw !== "string") {
    return { valid: false, answer: "", error: "Answer must be a text string." };
  }
  const normalized = raw.replace(/\r\n/g, "\n").trim();
  if (normalized.length < MIN_ANSWER_CHARS) {
    return {
      valid: false,
      answer: normalized,
      error: `Please enter at least ${MIN_ANSWER_CHARS} characters explaining your reasoning.`,
    };
  }
  if (normalized.length > MAX_ANSWER_CHARS) {
    return {
      valid: false,
      answer: normalized.slice(0, MAX_ANSWER_CHARS),
      error: `Answer exceeds maximum length of ${MAX_ANSWER_CHARS} characters.`,
    };
  }
  return { valid: true, answer: normalized };
}

/**
 * Checks per-user active sessions and hourly rate limits to prevent abuse and unbounded AI costs.
 */
export async function checkSessionRateLimit(userId: string): Promise<{
  allowed: boolean;
  error?: string;
  retryAfterSeconds?: number;
}> {
  const now = new Date();
  const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000);

  // Cleanly expire any stale IN_PROGRESS sessions that passed expiresAt
  await prisma.codeDefenseSession.updateMany({
    where: {
      userId,
      status: "IN_PROGRESS",
      expiresAt: { lt: now },
    },
    data: {
      status: "EXPIRED",
      completedAt: now,
    },
  });

  const [activeSession, recentSessions] = await Promise.all([
    prisma.codeDefenseSession.findFirst({
      where: { userId, status: "IN_PROGRESS" },
      orderBy: { startedAt: "desc" },
      select: { id: true, startedAt: true },
    }),
    prisma.codeDefenseSession.findMany({
      where: {
        userId,
        createdAt: { gte: oneHourAgo },
      },
      orderBy: { createdAt: "desc" },
      select: { id: true, createdAt: true },
    }),
  ]);

  if (activeSession) {
    return {
      allowed: false,
      error: "You already have an active Code Defense session in progress. Complete or end it before starting a new one.",
      retryAfterSeconds: 30,
    };
  }

  if (recentSessions.length >= MAX_SESSIONS_PER_HOUR) {
    return {
      allowed: false,
      error: `Hourly Code Defense limit reached (${MAX_SESSIONS_PER_HOUR} sessions/hour). Please try again shortly.`,
      retryAfterSeconds: 300,
    };
  }

  const latest = recentSessions[0];
  if (latest) {
    const elapsedMs = now.getTime() - new Date(latest.createdAt).getTime();
    if (elapsedMs < SESSION_COOLDOWN_MS) {
      const waitSec = Math.ceil((SESSION_COOLDOWN_MS - elapsedMs) / 1000);
      return {
        allowed: false,
        error: `Please wait ${waitSec}s before starting another Code Defense session.`,
        retryAfterSeconds: waitSec,
      };
    }
  }

  return { allowed: true };
}

export function computeStateHash(parts: string[]): string {
  return crypto.createHash("sha256").update(parts.join("|")).digest("hex").slice(0, 12);
}

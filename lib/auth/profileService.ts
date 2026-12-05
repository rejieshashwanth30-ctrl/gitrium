import { prisma } from "@/lib/db/prisma";
import { User } from "@supabase/supabase-js";

export interface UserProfileData {
  id: string;
  userId: string;
  username: string;
  displayName: string;
  email: string;
  avatarUrl: string | null;
  bio: string | null;
  location: string | null;
  website: string | null;
  company: string | null;
  githubUsername: string | null;
  githubConnected: boolean;
  isVerified: boolean;
  tier: string;
}

interface CacheEntry {
  profile: UserProfileData;
  expiresAt: number;
}

// In-memory request/short-lived cache to prevent duplicate remote DB roundtrips
const profileCache = new Map<string, CacheEntry>();
const CACHE_TTL_MS = 30_000; // 30 seconds

export function invalidateUserProfileCache(idOrUserId?: string) {
  if (!idOrUserId) {
    profileCache.clear();
    return;
  }
  profileCache.delete(idOrUserId);
  profileCache.forEach((entry, key) => {
    if (entry.profile.id === idOrUserId || entry.profile.userId === idOrUserId) {
      profileCache.delete(key);
    }
  });
}

async function resolveUniqueUsername(base: string, supabaseUserId: string): Promise<string> {
  const sanitized = base.replace(/[^a-zA-Z0-9_-]/g, "").toLowerCase() || `dev_${supabaseUserId.slice(0, 8)}`;
  const existing = await prisma.userProfile.findUnique({
    where: { username: sanitized },
    select: { userId: true },
  });
  if (!existing || existing.userId === supabaseUserId) {
    return sanitized;
  }
  return `${sanitized}_${supabaseUserId.slice(0, 6).toLowerCase()}`;
}

/**
 * Self-healing profile resolver:
 * Guarantees that every authenticated Supabase user has a corresponding
 * Gitrium profile in the database without returning forged fallback IDs.
 */
export async function ensureUserProfile(supabaseUser: User): Promise<UserProfileData | null> {
  if (!supabaseUser || !supabaseUser.id) return null;

  const now = Date.now();
  const cached = profileCache.get(supabaseUser.id);
  if (cached && cached.expiresAt > now) {
    return cached.profile;
  }

  try {
    const existing = await prisma.userProfile.findUnique({
      where: { userId: supabaseUser.id },
    });

    if (existing) {
      profileCache.set(supabaseUser.id, { profile: existing, expiresAt: now + CACHE_TTL_MS });
      return existing;
    }

    // Derive initial profile information from metadata or email
    const metadata = supabaseUser.user_metadata || {};
    const email = supabaseUser.email || `${supabaseUser.id}@gitrium.local`;
    const baseUsername =
      metadata.user_name ||
      metadata.preferred_username ||
      email.split("@")[0] ||
      `dev_${supabaseUser.id.substring(0, 8)}`;

    const uniqueUsername = await resolveUniqueUsername(baseUsername, supabaseUser.id);

    const displayName =
      metadata.full_name ||
      metadata.display_name ||
      metadata.name ||
      uniqueUsername.charAt(0).toUpperCase() + uniqueUsername.slice(1);

    const avatarUrl = metadata.avatar_url || null;

    // Safe upsert to handle concurrent requests; never pre-mark githubConnected until token verified
    const profile = await prisma.userProfile.upsert({
      where: { userId: supabaseUser.id },
      update: {
        email,
        updatedAt: new Date(),
      },
      create: {
        userId: supabaseUser.id,
        username: uniqueUsername,
        displayName,
        email,
        avatarUrl,
        githubUsername: null,
        githubConnected: false,
        isVerified: false,
        tier: "Free",
      },
    });

    profileCache.set(supabaseUser.id, { profile, expiresAt: Date.now() + CACHE_TTL_MS });
    return profile;
  } catch (error) {
    console.error("Profile resolution error:", error instanceof Error ? error.message : String(error));
    return null;
  }
}


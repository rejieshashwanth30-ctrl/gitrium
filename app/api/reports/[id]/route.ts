import { NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";
import { ensureUserProfile } from "@/lib/auth/profileService";
import { prisma } from "@/lib/db/prisma";
import { generateAIInterpretation, enrichEvidenceSnapshot } from "@/lib/intelligence/aiLayer";
import { computeIntegritySummaryFromRepos } from "@/lib/analysis/integrityAnalysis";
import crypto from "crypto";

export const dynamic = "force-dynamic";

/**
 * GET /api/reports/[id]
 * Returns report details. Supports looking up by Report.id OR by Repository.id / Repository.name.
 * IDOR Protected: User can only access their own reports and repositories.
 */
export async function GET(
  request: Request,
  { params }: { params: { id: string } }
) {
  try {
    const supabase = createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const profile = await ensureUserProfile(user);
    if (!profile) {
      return NextResponse.json({ error: "Profile not found" }, { status: 404 });
    }

    const reportIdentifier = params.id;

    // 1. Try finding an existing Report by ID
    let report: any = await prisma.report.findFirst({
      where: {
        id: reportIdentifier,
        userId: profile.id, // Strict IDOR ownership check
      },
      include: {
        repository: {
          include: {
            languages: true,
            technologies: true,
            commits: { take: 25, orderBy: { authorDate: "desc" } },
          },
        },
      },
    });

    // 2. If not found by Report.id, check if reportIdentifier is a Repository.id or name
    if (!report) {
      const repoIdentifier = decodeURIComponent(reportIdentifier);
      const repo = await prisma.repository.findFirst({
        where: {
          userId: profile.id, // Strict IDOR ownership check
          OR: [
            { id: repoIdentifier },
            { name: { equals: repoIdentifier, mode: "insensitive" } },
            { fullName: { equals: repoIdentifier, mode: "insensitive" } },
            { name: { contains: repoIdentifier, mode: "insensitive" } },
          ],
        },
        include: {
          languages: true,
          technologies: true,
          commits: { take: 25, orderBy: { authorDate: "desc" } },
          pullRequests: { take: 10, orderBy: { createdAt: "desc" } },
        },
      });

      if (repo) {
        // Find existing report for this repo or synthesize a new scoped report
        report = await prisma.report.findFirst({
          where: {
            userId: profile.id,
            repositoryId: repo.id,
          },
          include: {
            repository: {
              include: {
                languages: true,
                technologies: true,
                commits: { take: 25, orderBy: { authorDate: "desc" } },
              },
            },
          },
        });

        if (!report) {
          const totalCommits = repo.commitCount || repo.commits.length;
          const totalPRs = repo.prCount ?? repo.pullRequests?.length ?? 0;
          const repoTechNames = (repo.technologies || []).map((t: any) => t.name);
          const integritySummary = computeIntegritySummaryFromRepos([repo]);

          const ai = await generateAIInterpretation(enrichEvidenceSnapshot({
            userId: profile.id,
            evidenceVersion: "v2.0_personalized",
            developerName: profile.displayName || profile.username || "Developer",
            githubUsername: profile.username || undefined,
            repositories: [
              {
                id: repo.id,
                name: repo.name,
                fullName: repo.fullName,
                language: repo.primaryLanguage,
                stars: repo.stars || 0,
                commitCount: totalCommits,
                prCount: totalPRs,
                technologies: repoTechNames,
                complexity: repo.complexity || "Standard",
                evidenceStrength: repo.evidenceStrength || "Moderate Evidence",
              },
            ],
            skills: repo.technologies.map((t: any) => ({
              name: t.name,
              category: t.category || "General",
              proficiencyScore: Math.min(95, Math.max(30, totalCommits * 3)),
              evidenceStrength: totalCommits >= 25 ? "Strong Evidence" : totalCommits >= 5 ? "Moderate Evidence" : "Limited Evidence",
              evidenceCount: totalCommits,
              projectCount: 1,
            })),
            integrityScore: integritySummary.overallScore,
            totalCommits,
            totalPRs,
            testingDetected: repoTechNames.some((t: string) => ["Jest", "Vitest", "PyTest", "Cypress"].includes(t)),
            uniqueLanguages: [repo.primaryLanguage].filter(Boolean) as string[],
            uniqueTechnologies: repoTechNames,
            lastActivity: new Date().toISOString(),
          }));

          const reportHash = crypto
            .createHash("sha256")
            .update(`${profile.id}-${repo.id}-${Date.now()}`)
            .digest("hex");

          report = await prisma.report.create({
            data: {
              userId: profile.id,
              repositoryId: repo.id,
              title: `Code Evidence Audit — ${repo.name}`,
              status: "verified",
              reportHash,
              summary: ai.summary || "Deterministic evidence audit compiled successfully.",
              fullData: {
                developerName: profile.displayName || profile.username,
                overallEvidenceScore: integritySummary.overallScore,
                overallScore: integritySummary.overallScore,
                integritySignals: integritySummary.signals,
                repositoryScope: [
                  {
                    id: repo.id,
                    name: repo.name,
                    fullName: repo.fullName,
                    primaryLanguage: repo.primaryLanguage,
                    commitCount: totalCommits,
                    prCount: totalPRs,
                    languages: repo.languages,
                    technologies: repo.technologies,
                  },
                ],
                skills: repo.technologies.map((t) => ({
                  name: t.name,
                  category: t.category,
                  proficiencyScore: Math.min(95, Math.max(30, totalCommits * 3)),
                  evidenceStrength: totalCommits >= 25 ? "Strong Evidence" : totalCommits >= 5 ? "Moderate Evidence" : "Limited Evidence",
                })),
                ai: ai as any,
                totalCommits,
                totalPRs,
                generatedAt: new Date().toISOString(),
              } as any,
            },
            include: {
              repository: {
                include: {
                  languages: true,
                  technologies: true,
                  commits: { take: 25, orderBy: { authorDate: "desc" } },
                },
              },
            },
          });
        }
      }
    }

    // 3. Handle aggregate / multi-repository request
    if (!report && (reportIdentifier === "aggregate" || reportIdentifier === "all")) {
      report = await prisma.report.findFirst({
        where: {
          userId: profile.id,
          repositoryId: null,
        },
        orderBy: { createdAt: "desc" },
      });

      if (!report) {
        const selectedRepos = await prisma.repository.findMany({
          where: { userId: profile.id, isSelected: true },
          include: {
            languages: true,
            technologies: true,
            commits: { take: 10, orderBy: { authorDate: "desc" } },
          },
        });

        if (selectedRepos.length > 0) {
          const totalCommits = selectedRepos.reduce(
            (sum, r) => sum + (r.commitCount || r.commits.length),
            0
          );
          const targetTechNames = new Set(
            selectedRepos.flatMap((r) => [
              (r.primaryLanguage || "").toLowerCase(),
              ...(r.languages || []).map((l: any) => l.name.toLowerCase()),
              ...(r.technologies || []).map((t: any) => t.name.toLowerCase()),
            ]).filter(Boolean)
          );

          const allUserSkills = await prisma.skill.findMany({
            where: { userId: profile.id },
            orderBy: { proficiencyScore: "desc" },
          });

          const matchedSkills = allUserSkills.filter((s) =>
            targetTechNames.has(s.name.toLowerCase())
          );

          const skills = matchedSkills.length > 0
            ? matchedSkills
            : selectedRepos.flatMap((r) =>
                (r.technologies || []).map((t: any) => ({
                  id: t.id,
                  name: t.name,
                  category: t.category,
                  proficiencyScore: 85,
                  evidenceStrength: "Strong Evidence",
                }))
              );

          const allTargetTechNames = Array.from(new Set(selectedRepos.flatMap((r) => (r.technologies || []).map((t: any) => t.name))));
          const aggIntegritySummary = computeIntegritySummaryFromRepos(selectedRepos);
          const aggTotalPRs = selectedRepos.reduce((sum, r) => sum + (r.prCount || 0), 0);
          const ai = await generateAIInterpretation(enrichEvidenceSnapshot({
            userId: profile.id,
            evidenceVersion: "v2.0_personalized",
            developerName: profile.displayName || profile.username || "Developer",
            githubUsername: profile.username || undefined,
            repositories: selectedRepos.map((r) => ({
              id: r.id,
              name: r.name,
              fullName: r.fullName,
              language: r.primaryLanguage,
              stars: r.stars || 0,
              commitCount: r.commitCount || r.commits.length,
              prCount: r.prCount || 0,
              technologies: (r.technologies || []).map((t: any) => t.name),
              complexity: r.complexity || "Standard",
              evidenceStrength: r.evidenceStrength || "Moderate Evidence",
            })),
            skills: skills.map((s: any) => ({
              name: s.name,
              category: s.category || "General",
              proficiencyScore: s.proficiencyScore ?? 0,
              evidenceStrength: s.evidenceStrength || "Limited Evidence",
              evidenceCount: s.evidenceCount ?? 0,
              projectCount: s.projectCount || 1,
            })),
            integrityScore: aggIntegritySummary.overallScore,
            totalCommits,
            totalPRs: aggTotalPRs,
            testingDetected: allTargetTechNames.some((t: string) => ["Jest", "Vitest", "PyTest", "Cypress"].includes(t)),
            uniqueLanguages: Array.from(new Set(selectedRepos.map((r) => r.primaryLanguage).filter(Boolean))) as string[],
            uniqueTechnologies: allTargetTechNames,
            lastActivity: new Date().toISOString(),
          }));

          const reportHash = crypto
            .createHash("sha256")
            .update(`${profile.id}-${Date.now()}-aggregate`)
            .digest("hex");

          report = await prisma.report.create({
            data: {
              userId: profile.id,
              repositoryId: null,
              title: `Comprehensive Evidence Audit (${selectedRepos.length} Repositories)`,
              status: "verified",
              reportHash,
              summary: ai.summary || "Deterministic evidence audit compiled successfully.",
              fullData: {
                developerName: profile.displayName || profile.username,
                overallEvidenceScore: aggIntegritySummary.overallScore,
                overallScore: aggIntegritySummary.overallScore,
                integritySignals: aggIntegritySummary.signals,
                repositoryScope: selectedRepos.map((r) => ({
                  id: r.id,
                  name: r.name,
                  fullName: r.fullName,
                  primaryLanguage: r.primaryLanguage,
                  commitCount: r.commitCount || r.commits.length,
                  prCount: r.prCount || 0,
                  languages: r.languages,
                  technologies: r.technologies,
                })),
                skills: skills.slice(0, 8),
                ai: ai as any,
                totalCommits,
                totalPRs: aggTotalPRs,
                generatedAt: new Date().toISOString(),
              } as any,
            },
          });
        }
      }
    }

    if (!report) {
      return NextResponse.json({ error: "Report not found" }, { status: 404 });
    }

    return NextResponse.json({ report });
  } catch (error) {
    console.error("Report detail API error:", error);
    return NextResponse.json(
      { error: "Failed to fetch report details" },
      { status: 500 }
    );
  }
}

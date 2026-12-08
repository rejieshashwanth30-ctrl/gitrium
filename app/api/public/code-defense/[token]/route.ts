import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { serializePublicDefenseVerification } from "@/lib/code-defense/sessionService";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: { token: string } }
) {
  try {
    const token = typeof params?.token === "string" ? params.token.trim() : "";
    if (!token) {
      return NextResponse.json({ error: "Verification record not found." }, { status: 404 });
    }

    const session = await prisma.codeDefenseSession.findFirst({
      where: {
        shareToken: token,
        isPubliclyShared: true,
        status: { in: ["COMPLETED", "EXPIRED"] },
      },
      select: {
        shareToken: true,
        repositoryName: true,
        repositoryIsPrivate: true,
        repositoryCommitSha: true,
        analysisVersion: true,
        verifiedReasoning: true,
        overallScore: true,
        architectureScore: true,
        reasoningScore: true,
        evidenceAlignmentScore: true,
        tradeoffScore: true,
        repositoryUnderstandingScore: true,
        summary: true,
        verifiedStrengths: true,
        completedAt: true,
      },
    });

    if (!session) {
      return NextResponse.json(
        { error: "Public verification record not found or sharing is disabled." },
        { status: 404 }
      );
    }

    return NextResponse.json({
      verification: serializePublicDefenseVerification(session),
    });
  } catch (error) {
    console.error(
      "[Public Code Defense API] GET error:",
      error instanceof Error ? error.message : String(error)
    );
    return NextResponse.json(
      { error: "Failed to load verification record." },
      { status: 500 }
    );
  }
}

import { NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";
import { invalidateUserProfileCache } from "@/lib/auth/profileService";

export async function POST(request: Request) {
  try {
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (user?.id) {
      invalidateUserProfileCache(user.id);
    }

    await supabase.auth.signOut();

    const accept = request.headers.get("accept") || "";
    if (accept.includes("application/json")) {
      return NextResponse.json({ success: true });
    }

    const { origin } = new URL(request.url);
    return NextResponse.redirect(`${origin}/login`, { status: 303 });
  } catch (error) {
    console.error("Logout error:", error instanceof Error ? error.message : String(error));
    return NextResponse.json({ error: "Failed to sign out" }, { status: 500 });
  }
}


import { type NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { MIN_PASSWORD_LENGTH, RESET_COOKIE } from "@/lib/supabase/reset";

/**
 * 0404: saves the new password chosen on /auth/reset. No current password is asked for: the person
 * proved they own the email by opening the reset link, which signed them in and set RESET_COOKIE
 * (15 minutes, this path only). Without that cookie nothing is changed. The cookie is cleared once
 * the password is saved, so it works once.
 */
export const dynamic = "force-dynamic";

const EXPIRED = "This reset link has expired. Please ask for a new one from the sign-in page.";

export async function POST(req: NextRequest) {
  if (req.cookies.get(RESET_COOKIE)?.value !== "1") return NextResponse.json({ error: EXPIRED }, { status: 403 });
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: EXPIRED }, { status: 401 });

  const body = (await req.json().catch(() => ({}))) as { password?: unknown };
  const password = typeof body.password === "string" ? body.password : "";
  if (password.length < MIN_PASSWORD_LENGTH) return NextResponse.json({ error: `Please use at least ${MIN_PASSWORD_LENGTH} characters.` }, { status: 400 });
  if (password.length > 200) return NextResponse.json({ error: "That password is too long (200 characters at most)." }, { status: 400 });

  const { error } = await supabase.auth.updateUser({ password });
  /* Supabase checks the project's own password rules (and refuses the old password); its message says which */
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  const res = NextResponse.json({ ok: true });
  res.cookies.set(RESET_COOKIE, "", { path: "/auth/reset", maxAge: 0 });
  return res;
}

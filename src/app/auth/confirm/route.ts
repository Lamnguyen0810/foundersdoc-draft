import { type NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { isSupabaseConfigured, supabasePublishableKey, supabaseUrl } from "@/lib/supabase/config";
import { RESET_COOKIE } from "@/lib/supabase/reset";

/**
 * Where Supabase's email links land.
 *
 * "Send password recovery" and "Send magic link" in the Supabase dashboard both
 * email a one-time token and send the person to this address. Without this route
 * those buttons produce a link that goes nowhere — which is exactly what they did
 * before this file existed.
 *
 * The token is exchanged for a session HERE, on the server, so the session cookie
 * is set the normal way and the page the user lands on is already signed in. A
 * recovery link then drops them on /auth/reset to choose a new password (0404).
 *
 * The token is single-use and short-lived: opening the link twice fails, which is
 * correct — a reset link sitting in an inbox should not stay live.
 */
export const dynamic = "force-dynamic";

type OtpType = "recovery" | "magiclink" | "email" | "invite" | "signup" | "email_change";

const ALLOWED: OtpType[] = ["recovery", "magiclink", "email", "invite", "signup", "email_change"];

function fail(req: NextRequest, reason: string) {
  const url = new URL("/login", req.url);
  url.searchParams.set("error", reason);
  return NextResponse.redirect(url);
}

export async function GET(req: NextRequest) {
  if (!isSupabaseConfigured()) return fail(req, "not-configured");

  const params = req.nextUrl.searchParams;
  const tokenHash = params.get("token_hash");
  const type = params.get("type") as OtpType | null;

  // `next` decides where they land afterwards. A recovery link must end on the
  // page where a password is chosen; everything else goes to the workspace.
  const rawNext = params.get("next") ?? (type === "recovery" ? "/settings" : "/draft");
  /* 0404: a password-reset link (the "Forgot password?" email asks for next=/settings) now ends on
     /auth/reset, where a new password is chosen WITHOUT the old one. /settings asked for the current
     password, which is exactly what someone resetting it doesn't have. The email's address is left as
     it was, so links already sent (and Supabase's allowed redirect list) keep working. */
  const recovery = type === "recovery" || rawNext === "/settings";
  const next = recovery ? "/auth/reset" : rawNext.startsWith("/") && !rawNext.startsWith("//") ? rawNext : "/draft";

  const code = params.get("code");
  if (!code && (!tokenHash || !type || !ALLOWED.includes(type))) return fail(req, "bad-link");

  // Build the response first so the client can write the session cookie onto it.
  const response = NextResponse.redirect(new URL(next, req.url));

  const supabase = createServerClient(supabaseUrl()!, supabasePublishableKey()!, {
    cookies: {
      getAll() {
        return req.cookies.getAll();
      },
      setAll(cookiesToSet) {
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
      },
    },
  });

  /* Supabase's default email template sends ?code= (opened in the same
     browser that signed up); the template recommended in the setup notes
     sends ?token_hash=&type= and works on any device. Both are accepted. */
  const { error } = code
    ? await supabase.auth.exchangeCodeForSession(code)
    : await supabase.auth.verifyOtp({ type: type!, token_hash: tokenHash! });
  if (error) {
    // Expired, already used, or tampered with. Say which, without saying whether
    // the address exists.
    /* 0264: an ESOP dashboard link goes back to "type your email" for a new one, not to a password form */
    if (next.startsWith("/esop/")) return NextResponse.redirect(new URL("/esop/access?error=link-expired", req.url));
    return fail(req, "link-expired");
  }

  /* 0404: proof, for the next 15 minutes and on the reset page only, that this browser opened a
     reset link just now. Without it /auth/reset sends a signed-in person to Settings instead. */
  if (recovery) {
    response.cookies.set(RESET_COOKIE, "1", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/auth/reset", maxAge: 15 * 60 });
  }
  return response;
}

import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getUser } from "@/lib/supabase/server";
import { supabasePublishableKey, supabaseUrl } from "@/lib/supabase/config";
import { MIN_PASSWORD_LENGTH, RESET_COOKIE } from "@/lib/supabase/reset";
import LoginBackdrop from "../../login/LoginBackdrop";
import ResetForm from "./ResetForm";

export const metadata = { title: "Choose a new password — Founders Doc" };
export const dynamic = "force-dynamic";

/**
 * 0404: where a "Forgot password?" email lands. The link has already signed the person in
 * (/auth/confirm), so they only choose a new password: no old password, which they don't have.
 * Opened without a fresh reset link, a signed-in person goes to Settings (which does ask for the
 * current password); a signed-out one is told the link has expired.
 */
export default async function ResetPage() {
  if (!supabaseUrl() || !supabasePublishableKey()) redirect("/login");
  const [user, jar] = await Promise.all([getUser(), cookies()]);
  const fresh = jar.get(RESET_COOKIE)?.value === "1";
  if (user && !fresh) redirect("/settings");

  return (
    <div className="login-stage">
      <LoginBackdrop />
      <div className="login-scrim" aria-hidden="true" />
      <div className="login-modal" role="dialog" aria-modal="true" aria-labelledby="reset-title">
        <p className="kicker">Founders Doc</p>
        {user ? (
          <>
            <h1 id="reset-title">Choose a new password</h1>
            <p className="sub">
              For <b>{user.email}</b>. You don&rsquo;t need your old password.
            </p>
            <ResetForm minLength={MIN_PASSWORD_LENGTH} />
          </>
        ) : (
          <>
            <h1 id="reset-title">This reset link has expired</h1>
            <p className="sub">Reset links work once and only for a short time. Please ask for a new one: on the sign-in page, choose &ldquo;Forgot password?&rdquo;.</p>
            <p style={{ marginTop: 16 }}>
              <Link className="btn btn-gold" href="/login">
                Go to sign in
              </Link>
            </p>
          </>
        )}
      </div>
    </div>
  );
}

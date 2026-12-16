/** 0404: set by /auth/confirm when a password-reset link is opened; read by /auth/reset. */
export const RESET_COOKIE = "fd_reset";
/** Keep in step with Supabase → Authentication → Policies → Password requirements. */
export const MIN_PASSWORD_LENGTH = 12;

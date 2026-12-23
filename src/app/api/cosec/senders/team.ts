import "server-only";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getUser, isAdmin } from "@/lib/supabase/server";
import { previewAsClient } from "@/lib/cosec/demo-store";

/** 0433: the signed-in team member's login (lower case), or null. In the local preview: preview@example.com. */
export async function teamLogin(): Promise<string | null> {
  if (!isSupabaseConfigured()) return previewAsClient() ? null : "preview@example.com";
  const user = await getUser();
  if (!user?.email || !(await isAdmin())) return null;
  return user.email.trim().toLowerCase();
}

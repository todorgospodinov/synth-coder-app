import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { setupTokenMatches } from "./admin-token.server";
import { MIN_PASSWORD_LENGTH } from "./access-rules";

/** Server-only: true if any user has app_metadata.is_admin === true. */
async function anyAdminExists(): Promise<boolean> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  for (let page = 1; ; page++) {
    const { data, error } = await supabaseAdmin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw new Error("Could not check existing admins.");
    if (data.users.some((u) => u.app_metadata?.["is_admin"] === true)) return true;
    if (data.users.length < 1000) return false;
  }
}

/** Public: only reveals whether setup is still needed (a boolean). */
export const getAdminSetupStatus = createServerFn({ method: "GET" }).handler(async () => {
  if (!process.env["ADMIN_SETUP_TOKEN"]) return { adminExists: true };
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin.from("admin_bootstrap").select("claimed, admin_exists, checked_at").eq("id", true).single();
  if (error || !data || data.claimed || data.admin_exists) return { adminExists: true };
  if (data.checked_at && Date.now() - Date.parse(data.checked_at) < 60_000) return { adminExists: false };
  const adminExists = await anyAdminExists();
  await supabaseAdmin.from("admin_bootstrap").update({ admin_exists: adminExists, checked_at: new Date().toISOString() }).eq("id", true);
  return { adminExists };
});

const Input = z.object({
  fullName: z.string().trim().min(1).max(100),
  email: z.string().trim().email().max(255),
  password: z.string().min(MIN_PASSWORD_LENGTH).max(72),
  setupToken: z.string().min(1).max(1024),
});

/** One-time: creates the first admin, refused once any admin exists. */
export const createFirstAdmin = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => Input.parse(d))
  .handler(async ({ data }) => {
    if (!(await setupTokenMatches(data.setupToken, process.env["ADMIN_SETUP_TOKEN"]))) throw new Error("Admin setup is unavailable or the setup token is invalid.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: claimed, error: claimError } = await supabaseAdmin.rpc("claim_admin_bootstrap");
    if (claimError || !claimed) throw new Error("Admin setup has already been claimed or completed.");
    // Never release a claim after an uncertain auth result: fail closed across concurrent workers.
    if (await anyAdminExists()) throw new Error("An admin already exists. This setup can only run once.");
    const { error } = await supabaseAdmin.auth.admin.createUser({
      email: data.email,
      password: data.password,
      email_confirm: true,
      user_metadata: { full_name: data.fullName },
      app_metadata: { is_admin: true },
    });
    if (error) throw new Error("Could not create the admin. Setup remains locked for safety; check the account before retrying.");
    await supabaseAdmin.from("admin_bootstrap").update({ admin_exists: true, checked_at: new Date().toISOString() }).eq("id", true);
    return { ok: true };
  });

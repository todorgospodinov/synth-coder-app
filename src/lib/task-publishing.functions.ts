import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { hasAdminClaim, scopeOwnedTask } from "./access-rules";

export type TaskStatus = "for_review" | "published" | "rejected";
export type OwnedTask = { id: string; title: string; statement: string; status: TaskStatus; created_at: string; author_id: string | null; language: string };

const COLS = "id, title, statement, status, created_at, author_id, language";

/** Signed-in user submits a task; always lands in "for_review", owned by the caller. */
export const submitTask = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({
      title: z.string().trim().min(3).max(150),
      statement: z.string().trim().min(10).max(8000),
      code: z.string().max(20000),
  language: z.enum(["python", "java", "sql"]).default("python"),
    }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { data: row, error } = await context.supabase
      .from("tasks")
      .insert({ ...data, author_id: context.userId, status: "for_review", is_published: false })
      .select("id")
      .single();
    if (error) throw new Error("Could not submit the task.");
    return row;
  });

/** The caller's own tasks in every state. */
export const listMyTasks = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<OwnedTask[]> => {
    const { data, error } = await context.supabase
      .from("tasks").select(COLS).eq("author_id", context.userId).order("created_at", { ascending: false });
    if (error) throw new Error("Could not load your tasks.");
    return data as OwnedTask[];
  });

function assertAdmin(claims: unknown) {
  const meta = (claims as { app_metadata?: { is_admin?: unknown } } | undefined)?.app_metadata;
  if (meta?.is_admin !== true) throw new Error("Forbidden");
}

/** Admin: all tasks with author emails. */
export const adminListTasks = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<(OwnedTask & { author_email: string | null })[]> => {
    assertAdmin(context.claims);
    // RLS "Admins read all tasks" (JWT app_metadata.is_admin) lets the admin's own session see every row.
    const { data, error } = await context.supabase.from("tasks").select(COLS).order("created_at", { ascending: false }).limit(1000);
    if (error) throw new Error("Could not load tasks.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const authorIds = [...new Set((data ?? []).flatMap((t) => t.author_id ? [t.author_id] : []))];
    const emails = new Map<string, string | null>();
    // Bounded batches resolve only authors of returned tasks, including users beyond the first 1000.
    for (let i = 0; i < authorIds.length; i += 10) {
      await Promise.all(authorIds.slice(i, i + 10).map(async (id) => {
        const { data: author, error: authorError } = await supabaseAdmin.auth.admin.getUserById(id);
        if (authorError) throw new Error("Could not load task authors.");
        emails.set(id, author.user?.email ?? null);
      }));
    }
    return (data as OwnedTask[]).map((t) => ({ ...t, author_email: t.author_id ? emails.get(t.author_id) ?? null : null }));
  });

/** Admin: publish or reject a task. */
export const adminSetTaskStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ id: z.string().uuid(), status: z.enum(["published", "rejected"]) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    assertAdmin(context.claims);
    // RLS "Admins update task status" permits this for admins using their own session.
    const { error } = await context.supabase
      .from("tasks")
      .update({ status: data.status, is_published: data.status === "published", updated_at: new Date().toISOString() })
      .eq("id", data.id);
    if (error) throw new Error("Could not update the task.");
    return { ok: true };
  });

const taskInput = z.object({
  title: z.string().trim().min(3).max(150),
  statement: z.string().trim().min(10).max(8000),
  code: z.string().max(20000),
  language: z.enum(["python", "java", "sql"]).default("python"),
});

/** One of the caller's own tasks (any state), for editing. Admins may load any task. */
export const getMyTask = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const query = context.supabase.from("tasks").select("id, title, statement, code, status, author_id, language").eq("id", data.id);
    const { data: row, error } = await scopeOwnedTask(query, context.userId, context.claims).maybeSingle();
    if (error) throw new Error("Could not load the task.");
    if (!row || (!hasAdminClaim(context.claims) && row.author_id !== context.userId)) throw new Error("Task not found.");
    return row;
  });

/** Edit a task. A DB trigger sends it back to "for_review" unless the caller is an admin. */
export const updateMyTask = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => taskInput.extend({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { id, ...fields } = data;
    const { data: rows, error } = await context.supabase.from("tasks").update(fields).eq("id", id).select("id");
    if (error || !rows?.length) throw new Error("Could not save the task.");
    return { ok: true };
  });

/** Delete own task (admins: any task) — enforced by RLS. */
export const deleteMyTask = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase.from("tasks").delete().eq("id", data.id).select("id");
    if (error || !rows?.length) throw new Error("Could not delete the task.");
    return { ok: true };
  });

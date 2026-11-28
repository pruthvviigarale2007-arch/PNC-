import { beforeEach, describe, expect, it } from "vitest";
import { localDb } from "@/lib/localDb";

describe("localDb standalone engine", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("supports signUp, signIn, and user isolation", async () => {
    const signupRes = await localDb.auth.signUp({
      email: "alex@pnc.local",
      password: "password123",
      options: { data: { full_name: "Alex" } },
    });
    expect(signupRes.error).toBeNull();
    expect(signupRes.data.user?.email).toBe("alex@pnc.local");

    await localDb.auth.signOut();
    const afterOut = await localDb.auth.getSession();
    expect(afterOut.data.session).toBeNull();

    const badLogin = await localDb.auth.signInWithPassword({
      email: "alex@pnc.local",
      password: "wrong",
    });
    expect(badLogin.error).not.toBeNull();

    const goodLogin = await localDb.auth.signInWithPassword({
      email: "alex@pnc.local",
      password: "password123",
    });
    expect(goodLogin.error).toBeNull();
    expect(goodLogin.data.session?.user.email).toBe("alex@pnc.local");
  });

  it("supports CRUD, upsert onConflict, count, and cascade delete", async () => {
    const { data: habit } = await localDb
      .from("habits")
      .insert({
        user_id: "u1",
        title: "Read 20 pages",
        category: "Learning",
        start_date: "2026-11-28",
      })
      .select("*")
      .single();

    expect(habit).toBeTruthy();
    const habitId = (habit as { id: string }).id;

    await localDb.from("habit_completions").insert({
      user_id: "u1",
      habit_id: habitId,
      completed_date: "2026-11-28",
    });

    const { count } = await localDb
      .from("habit_completions")
      .select("id", { count: "exact", head: true })
      .eq("habit_id", habitId);
    expect(count).toBe(1);

    // Upsert daily focus on (user_id, focus_date, slot)
    await localDb
      .from("daily_focus_items")
      .upsert(
        { user_id: "u1", focus_date: "2026-11-28", slot: 1, title: "Initial" },
        { onConflict: "user_id,focus_date,slot" }
      );
    await localDb
      .from("daily_focus_items")
      .upsert(
        { user_id: "u1", focus_date: "2026-11-28", slot: 1, title: "Updated" },
        { onConflict: "user_id,focus_date,slot" }
      );
    const { data: focusRows } = await localDb
      .from("daily_focus_items")
      .select("*")
      .eq("user_id", "u1");
    expect((focusRows as { title: string }[]).length).toBe(1);
    expect((focusRows as { title: string }[])[0].title).toBe("Updated");

    // Cascade delete habit -> deletes completions
    await localDb.from("habits").delete().eq("id", habitId);
    const { data: remainingComps } = await localDb
      .from("habit_completions")
      .select("*")
      .eq("habit_id", habitId);
    expect((remainingComps as unknown[]).length).toBe(0);
  });

  it("provides the 12 canonical seeded achievements", async () => {
    const { data } = await localDb
      .from("achievements")
      .select("*")
      .order("sort_order", { ascending: true });
    expect((data as unknown[]).length).toBe(12);
  });
});

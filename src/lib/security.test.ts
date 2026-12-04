import { describe, expect, test } from "bun:test";
import { setupTokenMatches } from "./admin-token.server";
import { scopeOwnedTask, MIN_PASSWORD_LENGTH } from "./access-rules";

describe("first-admin setup token", () => {
  test("missing configuration denies setup", async () => expect(await setupTokenMatches("test-only-token", undefined)).toBe(false));
  test("only an exact token matches", async () => {
    expect(await setupTokenMatches("test-only-token", "test-only-token")).toBe(true);
    expect(await setupTokenMatches("Test-only-token", "test-only-token")).toBe(false);
  });
});
describe("getMyTask scope", () => {
  test("normal users must query their own author id", () => {
    const constraints: string[][] = [];
    const query = { eq: (column: string, value: string) => { constraints.push([column, value]); return query; } };
    scopeOwnedTask(query, "owner-id", { app_metadata: { is_admin: false } });
    expect(constraints).toEqual([["author_id", "owner-id"]]);
  });
  test("admins can read any task", () => {
    const query = { eq: () => { throw new Error("Admin scope should not filter ownership"); } };
    expect(scopeOwnedTask(query, "admin-id", { app_metadata: { is_admin: true } })).toBe(query);
  });
});
test("password minimum is eight", () => expect(MIN_PASSWORD_LENGTH).toBe(8));
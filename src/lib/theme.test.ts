import { test } from "node:test";
import { strict as assert } from "node:assert";
import { oppositeTheme, resolveTheme } from "./theme";

test("manual selection is restored, with dark as a browser-independent default", () => {
  assert.equal(resolveTheme("light"), "light");
  assert.equal(resolveTheme("dark"), "dark");
  assert.equal(resolveTheme(null), "dark");
  assert.equal(resolveTheme("system"), "dark");
});

test("the button switches in both directions", () => {
  assert.equal(oppositeTheme("dark"), "light");
  assert.equal(oppositeTheme("light"), "dark");
});
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { convert, SWAPS } from "./build.mjs";

const source = readFileSync(new URL("../index.html", import.meta.url), "utf8");

test("the store version drops the browser-only parts", () => {
  const html = convert(source);
  for (const gone of ["manifest.webmanifest", "fonts.googleapis.com", `register("sw.js")`, "Check for updates", "Clearing your browser data"])
    assert.ok(!html.includes(gone), gone + " is still there");
});

test("the 999 and Samaritans numbers are still there", () => {
  const html = convert(source);
  for (const kept of [`"tel":"999"`, `"tel":"116123"`]) assert.ok(html.includes(kept), kept + " is missing");
});

test("a changed index.html stops the build", () => {
  for (const [name, from] of SWAPS) assert.throws(() => convert(source.replace(from, "")), new RegExp(name));
});

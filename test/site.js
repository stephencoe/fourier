import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
test("Pages assets resolve under project path", () => {
  const html = readFileSync("dist/index.html", "utf8");
  const paths = [...html.matchAll(/(?:href|src)="([^"]+)"/g)];
  assert.equal(paths.length, 2);
  for (const [, path] of paths) {
    assert.ok(
      new URL(path, "https://example.org/fourier/").pathname.startsWith(
        "/fourier/",
      ),
    );
    assert.ok(statSync("dist/" + path).size);
  }
});

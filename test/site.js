import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
for (const page of ["index", "review"]) {
  test(`Pages assets for ${page} resolve under the project path`, () => {
    const html = readFileSync(`dist/${page}.html`, "utf8");
    const assets = [...html.matchAll(/(?:href|src)="(\.\/[^"]+\.(?:css|js))"/g)];
    assert.ok(assets.some(([, path]) => path === "./design.css"));
    assert.ok(assets.some(([, path]) => path.endsWith(".js")));
    for (const [, path] of assets) {
      assert.ok(
        new URL(path, "https://example.org/fourier/").pathname.startsWith("/fourier/"),
      );
      assert.ok(statSync("dist/" + path).size);
    }
  });
}

test("both entry points use the fixed coral identity", () => {
  for (const page of ["index", "review"]) {
    const html = readFileSync(`dist/${page}.html`, "utf8");
    assert.match(html, /name="color-scheme" content="light"/);
    assert.doesNotMatch(html, /id="theme"/);
  }
  const css = readFileSync("dist/design.css", "utf8");
  assert.match(css, /--panel: var\(--coral\)/);
  assert.match(css, /--scope: var\(--ink\)/);
  assert.doesNotMatch(css, /light-dark\(|data-theme|prefers-color-scheme/);
});

// Runs the tests in Node 18+: `node tests/run-node.js`. Used by CI on every pull request.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const core = path.join(__dirname, "..", "app", "js", "core");
const C = Object.assign({}, ...fs.readdirSync(core).filter(f => f.endsWith(".js")).map(f => require(path.join(core, f))));

require("./core.spec.js")({
  test: (name, fn) => test(name, fn),
  eq: (a, b) => assert.deepStrictEqual(a, b),
  ok: (v, msg) => assert.ok(v, msg),
  throws: (fn, code) => assert.throws(fn, e => e.code === code)
}, C);

// The staff phone app must cache every script it loads, or it won't open offline; the website must not be installable
test("phone app: every script in mobile/index.html is cached by its service worker", () => {
  const root = path.join(__dirname, ".."), mobile = path.join(root, "mobile");
  const html = fs.readFileSync(path.join(mobile, "index.html"), "utf8"), sw = fs.readFileSync(path.join(mobile, "sw.js"), "utf8");
  const scripts = [...html.matchAll(/<script src="([^"]+)"/g)].map(m => m[1]);
  assert.ok(scripts.length > 10);
  scripts.forEach(s => { assert.ok(sw.includes(`"${s}"`), `${s} is missing from SHELL in mobile/sw.js`); assert.ok(fs.existsSync(path.join(mobile, s)), `${s} does not exist`); });
  assert.ok(html.includes('data-surface="mobile"'), "mobile/index.html must set data-surface");
});
test("website and phone app load the same scripts in the same order", () => {
  const root = path.join(__dirname, "..");
  const list = f => [...fs.readFileSync(path.join(root, f), "utf8").matchAll(/<script src="([^"]+)"/g)].map(m => m[1].replace("../app/", ""));
  assert.deepStrictEqual(list("mobile/index.html"), list("app/index.html"));
  assert.ok(!fs.readFileSync(path.join(root, "app/index.html"), "utf8").includes('rel="manifest"'), "the website should not be installable");
});

// Core must stay free of the page, storage and the network (clean architecture dependency rule)
test("architecture: core files don't use the page, storage or the network", () => {
  fs.readdirSync(core).forEach(f => {
    const src = fs.readFileSync(path.join(core, f), "utf8").replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
    for (const bad of ["document.", "window.", "localStorage", "fetch(", "Store.", "state.", "render("]) assert.ok(!src.includes(bad), `${f} uses ${bad}`);
  });
});

// Admission for /dsh-purge/community must follow the same rules as every other
// /dsh-purge/* route.
//
// This route is registered separately inside apply() and does not go through
// installWebServer's registerPluginRoute wrapper, so it once missed the rule
// "the listener's bound address also counts as local": under a non-loopback bind
// only this route returned 403 while the others were fine. The tests below pin
// three things at once: the bound address is reachable, loopback is reachable,
// and rebinding is refused.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Readable } from "node:stream";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Context, Service } from "@deepseek-ai/cordis";
import { allowPluginRequest } from "../lib/index.js";

const BIND = "192.168.1.50";

/**
 * Call the admission function directly to show the difference between "passing the
 * bound address" and "not passing it".
 *
 * This is the core regression assertion: without the third argument (= what the old
 * code did) the bound address is refused, and with it the request is allowed. Both
 * must be compared in one test, otherwise fixing one side would go unnoticed.
 */
const decide = (headers, trusted) => {
  const res = { writeHead(code) { this.code = code; }, end() {} };
  const request = { headers };
  const allowed = trusted === undefined
    ? allowPluginRequest(request, res)
    : allowPluginRequest(request, res, trusted);
  return allowed;
};

test("the bound address is allowed when trustedHostnames(bind) is passed and refused when it is not", () => {
  const withBind = new Set([BIND]);
  const headers = { host: `${BIND}:43120` };

  assert.equal(decide(headers), false, "without the bind address it must refuse (the old community route behaviour)");
  assert.equal(decide(headers, withBind), true, "only with the bind address does it allow (the behaviour of the other routes)");
});

test("any Host other than loopback or the bound address is refused", () => {
  const withBind = new Set([BIND]);
  for (const host of ["127.0.0.1:43120", "localhost:43120", "[::1]:43120"]) {
    assert.equal(decide({ host }, withBind), true, host);
  }
  for (const host of ["10.0.0.9:43120", "rebind.evil.example:43120", "example.com"]) {
    assert.equal(decide({ host }, withBind), false, host);
  }
});

/**
 * Start a minimal host so apply() registers the real routes, then drive them one by one.
 *
 * apply() also depends on several host services; here we only need the web part to
 * mount its routes. When the other services are missing apply throws, but the routes
 * have usually been registered by then — hence the try wrapper.
 */
async function bootRoutes(t, hostEntries = []) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "purge-community-route-"));
  const savedHome = process.env.DSH_HOME;
  const savedTrusted = process.env.PURGE_TRUSTED_HOSTS;
  process.env.DSH_HOME = home;
  delete process.env.PURGE_TRUSTED_HOSTS;

  const { apply } = await import("../lib/index.js");

  class Web extends Service {
    constructor(ctx) {
      super(ctx, "webServer");
      this.routes = new Map();
      this.host = BIND;
      this.port = 43120;
    }
    register(spec) {
      this.routes.set(spec.path, spec);
      return () => this.routes.delete(spec.path);
    }
  }

  const ctx = new Context();
  class Connection extends Service {
    constructor(ctx) {
      super(ctx, "connection");
      this.trustedHosts = hostEntries;
    }
    admit(request) {
      return request.headers.cookie === 'fixture-owner'
        ? {peer:{principal:{kind:'owner'}}} : {rejection:401};
    }
  }
  await ctx.plugin(Connection);
  await ctx.plugin(Web);
  try { apply(ctx, { enabled: false }); } catch { /* only whether the web route is mounted matters */ }
  await new Promise((resolve) => setTimeout(resolve, 200));

  t.after(async () => {
    await ctx.fiber.dispose().catch(() => {});
    fs.rmSync(home, { recursive: true, force: true });
    if (savedHome === undefined) delete process.env.DSH_HOME;
    else process.env.DSH_HOME = savedHome;
    if (savedTrusted === undefined) delete process.env.PURGE_TRUSTED_HOSTS;
    else process.env.PURGE_TRUSTED_HOSTS = savedTrusted;
  });

  const call = async (routePath, headers, authenticated = true) => {
    const spec = ctx.webServer.routes.get(routePath);
    if (!spec) return { registered: false };
    const res = {
      headers: {},
      setHeader() {},
      writeHead(code) { this.code = code; },
      end(body) { this.body = body; },
    };
    const request = Object.assign(Readable.from([]), {
      method: "GET", headers: {...(authenticated ? {cookie:'fixture-owner'} : {}), ...headers},
    });
    try {
      await spec.handler(request, res);
    } catch (error) {
      return { registered: true, threw: String(error?.message || error) };
    }
    return { registered: true, code: res.code, body: String(res.body || "") };
  };

  return { ctx, call, home };
}

test("/dsh-purge/community no longer returns 403 under a non-loopback bind", async (t) => {
  const { ctx, call } = await bootRoutes(t);
  const spec = ctx.webServer.routes.get("/dsh-purge/community");
  if (!spec) return t.skip("this environment did not register the community route, skipping");

  const result = await call("/dsh-purge/community", { host: `${BIND}:43120` });
  // 401/403 are admission refusals; any other status code (including a request-layer
  // 400/500) proves the request was let through to the handler.
  assert.notEqual(result.code, 403, "a request to the community route via the bind address must not be denied by admission");
  assert.notEqual(result.code, 401);
});

test("/dsh-purge/community still refuses DNS rebinding", async (t) => {
  const { ctx, call } = await bootRoutes(t);
  const spec = ctx.webServer.routes.get("/dsh-purge/community");
  if (!spec) return t.skip("this environment did not register the community route, skipping");

  const result = await call("/dsh-purge/community", {
    host: "rebind.evil.example:43120",
    origin: "http://rebind.evil.example:43120",
    "sec-fetch-site": "same-origin",
  });
  assert.equal(result.code, 403);
});

test('the independent community route also requires an authenticated owner',async t=>{
  const {ctx,call}=await bootRoutes(t);
  const headers={host:`${BIND}:43120`};
  assert.equal((await call('/dsh-purge/community',headers,false)).code,401);
  ctx.get('connection').admit=()=>({peer:{principal:{kind:'operator'}}});
  assert.equal((await call('/dsh-purge/community',headers)).code,403);
  ctx.get('connection').admit=()=>{throw Error('PRIVATE_FIXTURE');};
  const unavailable=await call('/dsh-purge/community',headers);
  assert.equal(unavailable.code,503);
  assert.doesNotMatch(unavailable.body,/PRIVATE_FIXTURE/);
});

test("registered routes use the same host and environment allowlists", async (t) => {
  const {call} = await bootRoutes(t, ["host.example"]);
  process.env.PURGE_TRUSTED_HOSTS = "one.example,two.example";
  for (const route of ["/dsh-purge/community", "/dsh-purge/skills", "/dsh-purge/rules"]) {
    for (const host of ["one.example", "two.example", "host.example"]) {
      const result = await call(route, {host, origin: "https://" + host});
      assert.ok(result.registered, route);
      assert.ok(result.code >= 200 && result.code !== 403, JSON.stringify({route, host, result}));
    }
    assert.equal((await call(route, {host: "unknown.example"})).code, 403);
  }
});

test("settings route reports corrupt tuning without leaking contents or replacing it", async t => {
  const { call, home } = await bootRoutes(t, ["localhost"]);
  const dir = path.join(home, "dsh-purge");
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, "tuning.json");
  const invalid = '{"private-setting":';
  fs.writeFileSync(file, invalid);
  const result = await call("/dsh-purge/boost", { host: `${BIND}:43120` });
  assert.equal(result.code, 500);
  const response = JSON.parse(result.body);
  assert.equal(response.ok, false);
  assert.match(response.error, /tuning\.json/);
  assert.doesNotMatch(response.error, /private-setting/);
  assert.equal(fs.readFileSync(file, "utf8"), invalid);
});

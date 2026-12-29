import { test } from "node:test";
import assert from "node:assert/strict";
import { CloudflareImageGenerator } from "../src/image-generator.ts";

const id = "a".repeat(32);
const jpeg = Buffer.from([255, 216, 255, 217]);
const response = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status });
const generator = (body: unknown, status = 200) =>
  new CloudflareImageGenerator(id, "test-token", async () => response(body, status));

test("sends prompt and decodes JPEG", async () => {
  const g = new CloudflareImageGenerator(id, "test-token", async (url, init) => {
    assert.equal(url, `https://api.cloudflare.com/client/v4/accounts/${id}/ai/run/@cf/black-forest-labs/flux-1-schnell`);
    assert.equal(init?.method, "POST");
    assert.equal(new Headers(init?.headers).get("Authorization"), "Bearer test-token");
    assert.deepEqual(JSON.parse(String(init?.body)), { prompt: "test", steps: 4 });
    return response({ success: true, result: { image: jpeg.toString("base64") } });
  });
  assert.deepEqual(await g.generate("test"), jpeg);
});
test("rejects missing credentials", () => assert.throws(() => new CloudflareImageGenerator(id, "")));
test("rejects empty prompt", async () => {
  const g = new CloudflareImageGenerator(id, "test", async () => { throw new Error("unexpected request"); });
  await assert.rejects(g.generate(" "), /Prompt is empty/);
});
test("rejects HTTP errors", async () => assert.rejects(generator({}, 429).generate("test"), /429/));
test("rejects unsuccessful response", async () => assert.rejects(generator({ success: false }).generate("test"), /successful image/));
test("rejects invalid Base64", async () => assert.rejects(generator({ success: true, result: { image: "!!!" } }).generate("test"), /Base64/));
test("rejects non-JPEG", async () => assert.rejects(generator({ success: true, result: { image: "YWJj" } }).generate("test"), /JPEG/));

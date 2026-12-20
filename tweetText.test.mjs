import test from "node:test";
import assert from "node:assert/strict";
import { fetchTweetText } from "./lib/tweetText.ts";

const id = "1890123456789012345";
const link = `https://x.com/author/status/${id}?s=20&tweet_ids=123`;

test.beforeEach((t) => {
  const saved = process.env;
  process.env = { TWITTER_IO_API_SECRET: "original" };
  t.after(() => { process.env = saved; });
});

test("index only the requested text, without URL tracking parameters", async (t) => {
  process.env.TWEET_LOOKUP_ORIGIN = "https://read.example";
  process.env.TWEET_LOOKUP_KEY = "dedicated";
  t.mock.method(globalThis, "fetch", async (url, init) => {
    assert.equal(url.href, "https://read.example/twitter/tweets?tweet_ids=" + id);
    assert.equal(init.headers["X-API-Key"], "dedicated");
    assert.equal(init.redirect, "error");
    return Response.json({ tweets: [{ id: "123", text: "other" }, { id, text: "index me" }] });
  });
  assert.equal(await fetchTweetText(link), "index me");
});

test("an omitted ID never yields a bogus index entry", async (t) => {
  t.mock.method(globalThis, "fetch", async () => Response.json({ tweets: [] }));
  await assert.rejects(fetchTweetText(link), /No text/);
});

test("reject a non-post or incomplete provider settings before fetch", async (t) => {
  const fn = t.mock.method(globalThis, "fetch", () => assert.fail());
  await assert.rejects(fetchTweetText("https://x.com/example"), /link/);
  process.env.TWEET_LOOKUP_ORIGIN = "https://read.example";
  await assert.rejects(fetchTweetText(link), /together/);
  assert.equal(fn.mock.callCount(), 0);
});

test("the original key stays on the legacy host and 410 propagates", async (t) => {
  t.mock.method(globalThis, "fetch", async (url, init) => {
    assert.equal(url.hostname, "api.twitterapi.io");
    assert.equal(init.headers["X-API-Key"], "original");
    return new Response(null, { status: 410 });
  });
  await assert.rejects(fetchTweetText("https://twitter.com/author/status/42/"), /410/);
});

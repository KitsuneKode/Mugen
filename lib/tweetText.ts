// Server-only. A compatible lookup must have its own HTTPS origin and key.
export async function fetchTweetText(link: string) {
  const { hostname, pathname } = new URL(link);
  const id = pathname.match(/\/status\/(\d+)(?:\/|$)/)?.[1];
  if (!id || !/(^|\.)(x\.com|twitter\.com)$/i.test(hostname)) {
    throw new Error("Expected a link to an X post");
  }

  const origin = process.env.TWEET_LOOKUP_ORIGIN?.trim();
  const key = process.env.TWEET_LOOKUP_KEY?.trim();
  if (Boolean(origin) !== Boolean(key)) {
    throw new Error("Set TWEET_LOOKUP_ORIGIN and TWEET_LOOKUP_KEY together");
  }
  const base = new URL(origin || "https://api.twitterapi.io");
  if (base.protocol !== "https:" || base.href !== base.origin + "/") {
    throw new Error("Invalid tweet lookup origin");
  }
  const apiKey = key || process.env.TWITTER_IO_API_SECRET;
  if (!apiKey) throw new Error("Missing tweet lookup key");

  const url = new URL("/twitter/tweets", base);
  url.searchParams.set("tweet_ids", id);
  const response = await fetch(url, {
    headers: { "X-API-Key": apiKey },
    redirect: "error",
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`Tweet lookup failed (HTTP ${response.status})`);

  // Unavailable posts may be omitted even on a successful batch request.
  const { tweets } = await response.json();
  const post = Array.isArray(tweets) && tweets.find((tweet) => tweet?.id === id);
  if (typeof post?.text !== "string" || !post.text.trim()) {
    throw new Error("No text found for the requested post");
  }
  return post.text;
}

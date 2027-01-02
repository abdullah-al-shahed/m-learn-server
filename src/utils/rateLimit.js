const RateLimit = require("../models/RateLimit");

const getRetryAfterSec = (expiresAt, now) => {
  const ms = new Date(expiresAt).getTime() - now.getTime();
  return Math.max(1, Math.ceil(ms / 1000));
};

const hit = async (key, windowSec) => {
  const now = new Date();
  const expiresAt = new Date(now.getTime() + windowSec * 1000);
  const run = () =>
    RateLimit.findOneAndUpdate(
      { key },
      { $inc: { count: 1 }, $setOnInsert: { expiresAt } },
      { upsert: true, returnDocument: "after" }
    );

  try {
    let doc = await run();
    // If the window expired but TTL has not removed the document yet, start fresh.
    if (doc.expiresAt <= now) {
      await RateLimit.deleteOne({ key, expiresAt: doc.expiresAt });
      doc = await run();
    }
    return { count: doc.count, retryAfterSec: getRetryAfterSec(doc.expiresAt, now) };
  } catch (error) {
    // Rare duplicate-key race on upsert: retry once.
    if (error && error.code === 11000) {
      try {
        const doc = await run();
        return { count: doc.count, retryAfterSec: getRetryAfterSec(doc.expiresAt, new Date()) };
      } catch (retryError) {
        console.error("Rate limit hit retry error:", retryError.message);
        return { count: 0, retryAfterSec: 0 };
      }
    }
    console.error("Rate limit hit error:", error.message);
    return { count: 0, retryAfterSec: 0 };
  }
};

const peek = async (key) => {
  try {
    const doc = await RateLimit.findOne({ key }).select("count expiresAt");
    if (!doc) return { count: 0, retryAfterSec: 0 };
    if (doc.expiresAt <= new Date()) return { count: 0, retryAfterSec: 0 };
    return { count: doc.count, retryAfterSec: getRetryAfterSec(doc.expiresAt, new Date()) };
  } catch (error) {
    console.error("Rate limit peek error:", error.message);
    return { count: 0, retryAfterSec: 0 };
  }
};

const reset = async (key) => {
  try {
    await RateLimit.deleteOne({ key });
  } catch (error) {
    console.error("Rate limit reset error:", error.message);
  }
};

module.exports = { hit, peek, reset };

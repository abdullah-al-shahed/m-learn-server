const jwt = require("jsonwebtoken");
const Visit = require("../models/Visit");
const User = require("../models/User");
const dhakaDay = require("../utils/dhakaDay");
const touchLastActive = require("../utils/touchLastActive");
const { hit } = require("../utils/rateLimit");

const TRACK_NEW_VISITOR_LIMIT = 100;
const TRACK_NEW_VISITOR_WINDOW_SEC = 60 * 60;

const getClientIp = (req) => req.ip || "unknown";

// Public: a browser says "I'm here" (called every ~30s from the site)
const trackVisit = async (req, res) => {
  try {
    const { visitorId } = req.body || {};
    if (typeof visitorId !== "string" || !/^[A-Za-z0-9_-]{8,64}$/.test(visitorId)) {
      return res.status(400).json({ message: "Invalid visitor id" });
    }

    const now = new Date();
    const day = dhakaDay();

    // Update existing visitor heartbeat without rate-limit DB writes.
    const existing = await Visit.updateOne(
      { visitorId, day },
      { $set: { lastSeen: now } }
    );

    if (!existing.matchedCount) {
      const ip = getClientIp(req);
      const limit = await hit(`track:ip:${ip}`, TRACK_NEW_VISITOR_WINDOW_SEC);
      if (limit.count > TRACK_NEW_VISITOR_LIMIT) {
        return res.json({ ok: true });
      }

      try {
        await Visit.create({ visitorId, day, firstSeen: now, lastSeen: now });
      } catch (createError) {
        // Two requests from the same visitor can race to create the row. That's fine.
        if (createError.code !== 11000) throw createError;
      }
    }

    // Optional signed-in heartbeat: refresh lastActiveAt with the same throttle
    try {
      const header = req.headers.authorization || "";
      const token = header.startsWith("Bearer ") ? header.split(" ")[1] : null;
      if (token) {
        const decoded = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ["HS256"] });
        const user = await User.findById(decoded.id);
        if (user && !user.isBlocked && (decoded.tv ?? 0) === (user.tokenVersion ?? 0)) {
          await touchLastActive(user);
        }
      }
    } catch (error) {
      // Invalid, expired, or missing tokens are ignored; public tracking still succeeds
    }

    res.json({ ok: true });
  } catch (error) {
    // Two requests from the same visitor can race to create the row. That's fine.
    if (error.code === 11000) return res.json({ ok: true });
    console.error("Track visit error:", error);
    res.status(500).json({ message: "Something went wrong" });
  }
};

module.exports = { trackVisit };

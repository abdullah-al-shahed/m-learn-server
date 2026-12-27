const Visit = require("../models/Visit");
const dhakaDay = require("../utils/dhakaDay");

// Public: a browser says "I'm here" (called every ~30s from the site)
const trackVisit = async (req, res) => {
  try {
    const { visitorId } = req.body || {};
    if (typeof visitorId !== "string" || !/^[A-Za-z0-9-]{8,64}$/.test(visitorId)) {
      return res.status(400).json({ message: "Invalid visitor id" });
    }

    const now = new Date();
    await Visit.updateOne(
      { visitorId, day: dhakaDay() },
      { $set: { lastSeen: now }, $setOnInsert: { firstSeen: now } },
      { upsert: true }
    );

    res.json({ ok: true });
  } catch (error) {
    // Two requests from the same visitor can race to create the row. That's fine.
    if (error.code === 11000) return res.json({ ok: true });
    console.error("Track visit error:", error);
    res.status(500).json({ message: "Something went wrong" });
  }
};

module.exports = { trackVisit };
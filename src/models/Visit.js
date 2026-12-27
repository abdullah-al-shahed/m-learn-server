const mongoose = require("mongoose");

const visitSchema = new mongoose.Schema({
  visitorId: { type: String, required: true },
  day: { type: String, required: true }, // Bangladesh date, e.g. "2026-12-27"
  firstSeen: { type: Date, required: true },
  lastSeen: { type: Date, required: true },
});

// One row per visitor per day
visitSchema.index({ visitorId: 1, day: 1 }, { unique: true });
visitSchema.index({ day: 1 });
// Old rows delete themselves after 90 days
visitSchema.index({ lastSeen: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 90 });

module.exports = mongoose.model("Visit", visitSchema);
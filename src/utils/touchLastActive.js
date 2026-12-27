const User = require("../models/User");

// At most one lastActiveAt write per user per minute
const THROTTLE_MS = 60 * 1000;

const touchLastActive = async (user) => {
  const now = new Date();
  const previous = user.lastActiveAt ? new Date(user.lastActiveAt).getTime() : 0;
  if (previous && now.getTime() - previous < THROTTLE_MS) return;

  await User.updateOne({ _id: user._id }, { $set: { lastActiveAt: now } });
};

module.exports = touchLastActive;

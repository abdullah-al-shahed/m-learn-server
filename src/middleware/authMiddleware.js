const jwt = require("jsonwebtoken");
const User = require("../models/User");
const BLOCKED_ACCOUNT_RESPONSE = require("../utils/blockedAccount");
const touchLastActive = require("../utils/touchLastActive");

// Checks the token and attaches the logged-in user to req.user
const protect = async (req, res, next) => {
  try {
    const header = req.headers.authorization || "";
    const token = header.startsWith("Bearer ") ? header.split(" ")[1] : null;

    if (!token) {
      return res.status(401).json({ message: "Not signed in" });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    const user = await User.findById(decoded.id);
    if (!user) {
      return res.status(401).json({ message: "User no longer exists" });
    }

    if (user.isBlocked) {
      return res.status(403).json(BLOCKED_ACCOUNT_RESPONSE);
    }

    // Track when the user was last active (throttled, non-blocking)
    touchLastActive(user).catch((error) => {
      console.error("Touch lastActiveAt error:", error.message);
    });

    req.user = user;
    next();
  } catch (error) {
    return res.status(401).json({ message: "Invalid or expired token" });
  }
};

// Allows only the given roles, e.g. authorize("admin")
const authorize = (...roles) => {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      return res
        .status(403)
        .json({ message: "You do not have permission to do this" });
    }
    next();
  };
};

module.exports = { protect, authorize };
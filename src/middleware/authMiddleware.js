const jwt = require("jsonwebtoken");
const User = require("../models/User");
const BLOCKED_ACCOUNT_RESPONSE = require("../utils/blockedAccount");
const touchLastActive = require("../utils/touchLastActive");

const MUST_CHANGE_PASSWORD_ALLOWED = [
  { method: "GET", path: "/api/auth/me" },
  { method: "PATCH", path: "/api/auth/password" },
];

const isMustChangePasswordAllowed = (req) => {
  const path = (req.originalUrl || "").split("?")[0];
  return MUST_CHANGE_PASSWORD_ALLOWED.some(
    (entry) => entry.method === req.method && entry.path === path
  );
};

// Checks the token and attaches the logged-in user to req.user
const protect = async (req, res, next) => {
  try {
    const header = req.headers.authorization || "";
    const token = header.startsWith("Bearer ") ? header.split(" ")[1] : null;

    if (!token) {
      return res.status(401).json({ message: "Not signed in" });
    }

    let decoded;
    try {
      decoded = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ["HS256"] });
    } catch (error) {
      return res.status(401).json({ message: "Invalid or expired token" });
    }

    const user = await User.findById(decoded.id);
    if (!user) {
      return res.status(401).json({ message: "User no longer exists" });
    }

    if ((decoded.tv ?? 0) !== (user.tokenVersion ?? 0)) {
      return res.status(401).json({ message: "Invalid or expired token" });
    }

    if (user.isBlocked) {
      return res.status(403).json(BLOCKED_ACCOUNT_RESPONSE);
    }

    if (user.mustChangePassword === true && user.role !== "admin") {
      if (!isMustChangePasswordAllowed(req)) {
        return res.status(403).json({
          message: "Password change required",
          code: "MUST_CHANGE_PASSWORD",
        });
      }
    }

    // Track when the user was last active (throttled, non-blocking)
    touchLastActive(user).catch((error) => {
      console.error("Touch lastActiveAt error:", error.message);
    });

    req.user = user;
    next();
  } catch (error) {
    return next(error);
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

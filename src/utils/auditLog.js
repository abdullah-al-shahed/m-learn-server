// Structured single-line audit log for sensitive admin actions (never pass secrets/passwords/tokens)
const auditLog = (req, action, targetId, extra) => {
  const entry = {
    audit: action,
    by: req && req.user && req.user._id ? String(req.user._id) : null,
    target: targetId !== undefined && targetId !== null ? String(targetId) : null,
    at: new Date().toISOString(),
  };
  if (extra && typeof extra === "object" && !Array.isArray(extra)) {
    for (const [key, value] of Object.entries(extra)) {
      if (key === "audit" || key === "by" || key === "target" || key === "at") continue;
      if (key === "password" || key === "temporaryPassword" || key === "token") continue;
      entry[key] = value;
    }
  }
  console.log(JSON.stringify(entry));
};

module.exports = { auditLog };

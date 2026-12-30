require("dotenv").config();
const app = require("./app");
const connectDB = require("./config/db");
const { finalizeExpiredAttempts } = require("./utils/attemptFinalize");

const PORT = process.env.PORT || 5000;

const start = async () => {
  try {
    await connectDB();
  } catch (error) {
    console.error("MongoDB connection failed:", error.message);
    process.exit(1);
  }

  app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });

  // Every minute, submit attempts whose time has run out
  setInterval(() => {
    finalizeExpiredAttempts().catch((error) =>
      console.error("Auto-submit error:", error.message)
    );
  }, 60 * 1000);
};

start();

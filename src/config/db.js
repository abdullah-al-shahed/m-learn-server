const mongoose = require("mongoose");

const connectDB = async () => {
  if (mongoose.connection.readyState === 1) return mongoose.connection;

  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error("MONGODB_URI is not set");
  }

  if (!global.__mLearnMongoosePromise) {
    global.__mLearnMongoosePromise = mongoose
      .connect(uri, { serverSelectionTimeoutMS: 10000, maxPoolSize: 5 })
      .then((conn) => {
        console.log(`MongoDB connected: ${conn.connection.host}`);
        return conn;
      })
      .catch((error) => {
        global.__mLearnMongoosePromise = null;
        throw error;
      });
  }

  return global.__mLearnMongoosePromise;
};

module.exports = connectDB;

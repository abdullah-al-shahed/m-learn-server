const Counter = require("../models/Counter");

// Returns the next ID like "MLA-0001"
const generateStudentId = async () => {
  const counter = await Counter.findOneAndUpdate(
    { _id: "studentId" },
    { $inc: { seq: 1 } },
    { returnDocument: "after", upsert: true }
  );
  return `MLA-${String(counter.seq).padStart(4, "0")}`;
};

module.exports = generateStudentId;
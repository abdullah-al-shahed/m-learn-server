require("dotenv").config();
const mongoose = require("mongoose");
const User = require("./models/User");
const generateStudentId = require("./utils/generateStudentId");

const run = async () => {
  await mongoose.connect(process.env.MONGODB_URI);

  // oldest accounts get the smallest numbers
  const students = await User.find({ role: "student", studentId: null }).sort({ _id: 1 });

  for (const student of students) {
    const studentId = await generateStudentId();
    await User.updateOne({ _id: student._id }, { $set: { studentId } });
    console.log(`${student.name} -> ${studentId}`);
  }

  console.log(`Done. ${students.length} student(s) updated.`);
  await mongoose.disconnect();
};

run().catch((error) => {
  console.error("Backfill failed:", error);
  process.exit(1);
});
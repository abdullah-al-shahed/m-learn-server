require("dotenv").config();
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");

const User = require("./models/User");
const Course = require("./models/Course");
const Lesson = require("./models/Lesson");
const Enrollment = require("./models/Enrollment");
const Exam = require("./models/Exam");
const Question = require("./models/Question");
const Attempt = require("./models/Attempt");
const generateStudentId = require("./utils/generateStudentId");

const DEMO_PASSWORD = "Demo@1234";

const DEMO_STUDENTS = [
  { name: "Rahim Uddin", email: "demo1@demo.local", phone: "01700000001" },
  { name: "Karim Hossain", email: "demo2@demo.local", phone: "01700000002" },
  { name: "Nusrat Jahan", email: "demo3@demo.local", phone: "01700000003" },
  { name: "Sadia Akter", email: "demo4@demo.local", phone: "01700000004" },
  { name: "Tanvir Ahmed", email: "demo5@demo.local", phone: "01700000005" },
];

// These are placeholder videos (free Blender open movies).
// Replace the youtubeId values with Mamun Sir's real video IDs any time.
const DEMO_COURSES = [
  {
    title: "Demo: Mathematics Class 9",
    subject: "Mathematics",
    level: "Class 9",
    fee: 500,
    description: "Sample course to preview the site. Algebra, geometry and practice tests.",
    lessons: [
      { title: "Lesson 1: Introduction to Algebra", youtubeId: "aqz-KE-bpKQ" },
      { title: "Lesson 2: Solving Equations", youtubeId: "eRsGyueVLvQ" },
      { title: "Lesson 3: Geometry Basics", youtubeId: "R6MlUcmOul8" },
    ],
  },
  {
    title: "Demo: English Grammar Class 10",
    subject: "English",
    level: "Class 10",
    fee: 400,
    description: "Sample course to preview the site. Tenses, articles and sentence structure.",
    lessons: [
      { title: "Lesson 1: Tenses Overview", youtubeId: "eRsGyueVLvQ" },
      { title: "Lesson 2: Articles and Prepositions", youtubeId: "R6MlUcmOul8" },
      { title: "Lesson 3: Sentence Structure", youtubeId: "aqz-KE-bpKQ" },
    ],
  },
  {
    title: "Demo: Physics HSC",
    subject: "Physics",
    level: "HSC",
    fee: 700,
    description: "Sample course to preview the site. Motion, force and energy.",
    lessons: [
      { title: "Lesson 1: Motion in a Straight Line", youtubeId: "R6MlUcmOul8" },
      { title: "Lesson 2: Newton's Laws", youtubeId: "aqz-KE-bpKQ" },
      { title: "Lesson 3: Work and Energy", youtubeId: "eRsGyueVLvQ" },
    ],
  },
];

const DEMO_EXAM = {
  courseTitle: "Demo: Mathematics Class 9",
  title: "Demo: Algebra Test",
  durationMin: 15,
  passMarks: 4,
  questions: [
    {
      text: "What is 12 x 8?",
      type: "mcq",
      options: ["86", "96", "108", "112"],
      correctAnswer: "1",
      marks: 2,
    },
    {
      text: "What is the square root of 144?",
      type: "mcq",
      options: ["10", "12", "14", "16"],
      correctAnswer: "1",
      marks: 2,
    },
    { text: "A triangle has four sides.", type: "truefalse", options: [], correctAnswer: "false", marks: 1 },
    { text: "7 is a prime number.", type: "truefalse", options: [], correctAnswer: "true", marks: 1 },
    {
      text: "Explain in one sentence what a prime number is.",
      type: "short",
      options: [],
      correctAnswer: "A number greater than 1 that is divisible only by 1 and itself.",
      marks: 4,
    },
  ],
};

async function seed() {
  const admin = await User.findOne({ role: "admin" });
  if (!admin) {
    throw new Error("No admin account found. Run `npm run seed` or make an admin first.");
  }

  // Students
  for (const data of DEMO_STUDENTS) {
    const exists = await User.findOne({ email: data.email });
    if (exists) {
      console.log(`Student exists: ${data.email}`);
      continue;
    }

    const user = await User.create({
      ...data,
      guardianPhone: "01800000000",
      password: DEMO_PASSWORD,
      role: "student",
      studentId: await generateStudentId(),
    });

    // Make sure the stored password is hashed, whichever place does the hashing
    const saved = await User.findById(user._id).select("+password");
    const hashed = await bcrypt.compare(DEMO_PASSWORD, saved.password);
    if (!hashed) {
      await User.updateOne(
        { _id: user._id },
        { $set: { password: await bcrypt.hash(DEMO_PASSWORD, 10) } }
      );
    }

    console.log(`Student created: ${user.name} (${saved.studentId})`);
  }

  // Courses and lessons
  const courseByTitle = {};
  for (const data of DEMO_COURSES) {
    let course = await Course.findOne({ title: data.title });
    if (!course) {
      const { lessons, ...courseFields } = data;
      course = await Course.create({
        ...courseFields,
        status: "active",
        createdBy: admin._id,
      });
      console.log(`Course created: ${course.title}`);
    } else {
      console.log(`Course exists: ${course.title}`);
    }
    courseByTitle[course.title] = course;

    for (let i = 0; i < data.lessons.length; i++) {
      const lesson = data.lessons[i];
      const lessonExists = await Lesson.findOne({ course: course._id, title: lesson.title });
      if (!lessonExists) {
        await Lesson.create({
          course: course._id,
          title: lesson.title,
          youtubeId: lesson.youtubeId,
          order: i + 1,
        });
      }
    }
  }

  // Demo exam, open for the next 30 days
  const examCourse = courseByTitle[DEMO_EXAM.courseTitle];
  const examExists = await Exam.findOne({ title: DEMO_EXAM.title, course: examCourse._id });
  if (!examExists) {
    const totalMarks = DEMO_EXAM.questions.reduce((sum, q) => sum + q.marks, 0);
    const now = new Date();
    const exam = await Exam.create({
      title: DEMO_EXAM.title,
      course: examCourse._id,
      startAt: now,
      endAt: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000),
      durationMin: DEMO_EXAM.durationMin,
      totalMarks,
      passMarks: DEMO_EXAM.passMarks,
      attemptLimit: 2,
      isPublished: true,
    });
    for (const q of DEMO_EXAM.questions) {
      await Question.create({ ...q, exam: exam._id });
    }
    console.log(`Exam created: ${exam.title} (${totalMarks} marks)`);
  } else {
    console.log(`Exam exists: ${DEMO_EXAM.title}`);
  }

  console.log("\nDemo data ready.");
  console.log(`Student login: demo1@demo.local  /  password: ${DEMO_PASSWORD}`);
}

// Removes only the demo data created above
async function clearDemo() {
  const students = await User.find({ email: /@demo\.local$/ }).select("_id");
  const studentIds = students.map((s) => s._id);

  const courses = await Course.find({ title: { $in: DEMO_COURSES.map((c) => c.title) } }).select("_id");
  const courseIds = courses.map((c) => c._id);

  const exams = await Exam.find({ course: { $in: courseIds } }).select("_id");
  const examIds = exams.map((e) => e._id);

  await Attempt.deleteMany({ $or: [{ student: { $in: studentIds } }, { exam: { $in: examIds } }] });
  await Question.deleteMany({ exam: { $in: examIds } });
  await Exam.deleteMany({ _id: { $in: examIds } });
  await Enrollment.deleteMany({
    $or: [{ student: { $in: studentIds } }, { course: { $in: courseIds } }],
  });
  await Lesson.deleteMany({ course: { $in: courseIds } });
  await Course.deleteMany({ _id: { $in: courseIds } });
  await User.deleteMany({ _id: { $in: studentIds } });

  console.log(
    `Removed ${studentIds.length} student(s), ${courseIds.length} course(s), ${examIds.length} exam(s).`
  );
}

const run = async () => {
  if (process.env.NODE_ENV === "production") {
    console.error("Refusing to run demo seed script in production.");
    process.exit(1);
  }

  await mongoose.connect(process.env.MONGODB_URI);

  if (process.argv.includes("--clear")) {
    await clearDemo();
  } else {
    await seed();
  }

  await mongoose.disconnect();
};

run().catch((error) => {
  console.error("Demo seed failed:", error.message);
  process.exit(1);
});
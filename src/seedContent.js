require("dotenv").config();
const mongoose = require("mongoose");

const Review = require("./models/Review");
const Faq = require("./models/Faq");
const Notice = require("./models/Notice");

const SAMPLE_REVIEWS = [
  {
    name: "Sample Parent 1",
    role: "Guardian of Class 9",
    text: "This is a sample review to be replaced from the admin panel with a real guardian's feedback.",
    rating: 5,
    type: "guardian",
    order: 1,
  },
  {
    name: "Sample Parent 2",
    role: "Guardian of Class 10",
    text: "This is a sample review to be replaced from the admin panel with a real guardian's feedback.",
    rating: 5,
    type: "guardian",
    order: 2,
  },
  {
    name: "Sample Parent 3",
    role: "Guardian of HSC",
    text: "This is a sample review to be replaced from the admin panel with a real guardian's feedback.",
    rating: 4,
    type: "guardian",
    order: 3,
  },
  {
    name: "Sample Student 1",
    role: "Class 9 student",
    text: "This is a sample student review to be replaced from the admin panel with real student feedback.",
    rating: 5,
    type: "student",
    order: 4,
  },
  {
    name: "Sample Student 2",
    role: "Class 10 student",
    text: "This is a sample student review to be replaced from the admin panel with real student feedback.",
    rating: 5,
    type: "student",
    order: 5,
  },
  {
    name: "Sample Student 3",
    role: "HSC student",
    text: "This is a sample student review to be replaced from the admin panel with real student feedback.",
    rating: 5,
    type: "student",
    order: 6,
  },
];

const SAMPLE_FAQS = [
  {
    question: "How do I join a course?",
    answer:
      "Create an account with your name, email and phone number, then open the Courses page and apply for the class you want. Mamun Sir will confirm your admission.",
    order: 1,
  },
  {
    question: "How do I pay the course fee?",
    answer:
      "Course fees are paid offline at the academy counter or by arrangement with Mamun Sir. Once payment is confirmed, your enrollment is marked as paid.",
    order: 2,
  },
  {
    question: "Can students watch the video lessons on a phone?",
    answer:
      "Yes. Every video lesson works on a phone, tablet or computer with an internet connection, so students can learn from home.",
    order: 3,
  },
  {
    question: "How do the online exams work?",
    answer:
      "When an exam is published, open the Exams page, answer the questions within the given time and submit before the deadline. Short answers are reviewed by Mamun Sir.",
    order: 4,
  },
  {
    question: "Can a student watch a lesson again for revision?",
    answer:
      "Yes. Recorded video lessons stay available on the course page so students can revisit any topic at their own pace before an exam.",
    order: 5,
  },
];

const SAMPLE_NOTICES = [
  {
    title: "New batch admission is open",
    body: "Admission is open for the new session. Contact the academy to enroll and confirm your class schedule.",
    isImportant: true,
  },
  {
    title: "Exam schedule update",
    body: "Check the Exams page for the latest test dates and instructions. Review the video lessons before each exam.",
    isImportant: false,
  },
];

async function seed() {
  const reviewKey = (item) => ({ isSample: true, text: item.text, name: item.name });
  for (const item of SAMPLE_REVIEWS) {
    if (await Review.findOne(reviewKey(item))) {
      console.log(`Review exists: ${item.name}`);
      continue;
    }
    await Review.create({ ...item, isVisible: true, isSample: true });
    console.log(`Review created: ${item.name}`);
  }

  for (const item of SAMPLE_FAQS) {
    if (await Faq.findOne({ isSample: true, question: item.question })) {
      console.log(`FAQ exists: ${item.question}`);
      continue;
    }
    await Faq.create({ ...item, isVisible: true, isSample: true });
    console.log(`FAQ created: ${item.question}`);
  }

  for (const item of SAMPLE_NOTICES) {
    if (await Notice.findOne({ isSample: true, title: item.title })) {
      console.log(`Notice exists: ${item.title}`);
      continue;
    }
    await Notice.create({ ...item, isVisible: true, isSample: true });
    console.log(`Notice created: ${item.title}`);
  }

  console.log("\nSample content ready.");
}

// Removes only the sample content created above; never touches SiteSettings
async function clearContent() {
  const [reviews, faqs, notices] = await Promise.all([
    Review.deleteMany({ isSample: true }),
    Faq.deleteMany({ isSample: true }),
    Notice.deleteMany({ isSample: true }),
  ]);

  console.log(
    `Removed ${reviews.deletedCount} review(s), ${faqs.deletedCount} FAQ(s), ${notices.deletedCount} notice(s).`
  );
}

const run = async () => {
  await mongoose.connect(process.env.MONGODB_URI);

  if (process.argv.includes("--clear")) {
    await clearContent();
  } else {
    await seed();
  }

  await mongoose.disconnect();
};

run().catch((error) => {
  console.error("Content seed failed:", error.message);
  process.exit(1);
});

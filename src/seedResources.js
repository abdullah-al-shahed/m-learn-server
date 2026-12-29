require("dotenv").config();
const mongoose = require("mongoose");

const Resource = require("./models/Resource");

const SAMPLE_RESOURCES = [
  {
    title: "Sample: Math formula sheet",
    description: "A sample math reference PDF. Replace this with a real class handout link.",
    category: "note",
    subject: "Math",
    url: "https://example.com/sample-math-formula-sheet.pdf",
  },
  {
    title: "Sample: English grammar workbook",
    description: "A sample English workbook link for practice and revision.",
    category: "book",
    subject: "English",
    url: "https://example.com/sample-english-grammar-book.pdf",
  },
  {
    title: "Sample: Science chapter notes",
    description: "A sample science note PDF shared as a Google Drive style link placeholder.",
    category: "note",
    subject: "Science",
    url: "https://example.com/sample-science-notes.pdf",
  },
  {
    title: "Sample: Math question paper",
    description: "A sample previous question paper for exam practice.",
    category: "question_paper",
    subject: "Math",
    url: "https://example.com/sample-math-question-paper.pdf",
  },
  {
    title: "Sample: English question paper",
    description: "A sample question paper to help students prepare for tests.",
    category: "question_paper",
    subject: "English",
    url: "https://example.com/sample-english-question-paper.pdf",
  },
];

async function seed() {
  for (const item of SAMPLE_RESOURCES) {
    const exists = await Resource.findOne({ isSample: true, title: item.title });
    if (exists) {
      console.log(`Resource exists: ${item.title}`);
      continue;
    }

    await Resource.create({ ...item, isPublished: true, isSample: true });
    console.log(`Resource created: ${item.title}`);
  }

  console.log("\nSample resources ready.");
}

async function clearResources() {
  const result = await Resource.deleteMany({ isSample: true });
  console.log(`Removed ${result.deletedCount} sample resource(s).`);
}

const run = async () => {
  await mongoose.connect(process.env.MONGODB_URI);

  if (process.argv.includes("--clear")) {
    await clearResources();
  } else {
    await seed();
  }

  await mongoose.disconnect();
};

run().catch((error) => {
  console.error("Resource seed failed:", error.message);
  process.exit(1);
});

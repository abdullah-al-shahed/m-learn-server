require("dotenv").config();
const fs = require("fs");
const path = require("path");
const mongoose = require("mongoose");
const connectDB = require("../src/config/db");

const shouldCreate = process.argv.includes("--create");

const loadModels = () => {
  const modelsDir = path.join(__dirname, "..", "src", "models");
  const files = fs
    .readdirSync(modelsDir)
    .filter((file) => file.endsWith(".js"))
    .sort();
  return files.map((file) => require(path.join(modelsDir, file)));
};

const isAttemptPartialUniqueIndex = (index) => {
  const key = index && index.key ? index.key : {};
  const pfe = index && index.partialFilterExpression ? index.partialFilterExpression : null;
  return (
    key.student === 1 &&
    key.exam === 1 &&
    Object.keys(key).length === 2 &&
    Boolean(index.unique) &&
    Boolean(pfe && pfe.status === "in_progress")
  );
};

const run = async () => {
  let exitCode = 0;
  try {
    await connectDB();
    const models = loadModels();

    if (shouldCreate) {
      console.log("Running createIndexes() for all models (never drops/syncs)...");
      for (const Model of models) {
        try {
          await Model.createIndexes();
          console.log(`  OK createIndexes: ${Model.modelName}`);
        } catch (error) {
          exitCode = 1;
          console.error(
            `  FAILED createIndexes: ${Model.modelName} -> ${error.message}`
          );
          if (Model.modelName === "Attempt") {
            const dupes = await Model.aggregate([
              { $match: { status: "in_progress" } },
              {
                $group: {
                  _id: { student: "$student", exam: "$exam" },
                  count: { $sum: 1 },
                  ids: { $push: "$_id" },
                },
              },
              { $match: { count: { $gt: 1 } } },
            ]);
            if (dupes.length > 0) {
              console.error("  Duplicate in_progress attempts found:");
              for (const d of dupes) {
                console.error(
                  `    student=${d._id.student} exam=${d._id.exam} count=${d.count} ids=${d.ids.join(",")}`
                );
              }
            }
          }
        }
      }
      console.log("");
    }

    let attemptPartialUniqueFound = false;

    for (const Model of models) {
      const collectionName = Model.collection.name;
      console.log(`Model ${Model.modelName} (collection: ${collectionName}):`);
      let indexes = [];
      try {
        indexes = await Model.collection.indexes();
      } catch (error) {
        console.log(`  (no collection or failed to read indexes: ${error.message})`);
        continue;
      }

      for (const idx of indexes) {
        const parts = [
          `name=${idx.name}`,
          `key=${JSON.stringify(idx.key)}`,
          `unique=${Boolean(idx.unique)}`,
        ];
        if (idx.partialFilterExpression) {
          parts.push(
            `partialFilterExpression=${JSON.stringify(idx.partialFilterExpression)}`
          );
        }
        console.log(`  - ${parts.join(" ")}`);

        if (Model.modelName === "Attempt" && isAttemptPartialUniqueIndex(idx)) {
          attemptPartialUniqueFound = true;
        }
      }
    }

    console.log("");
    if (!attemptPartialUniqueFound) {
      console.error(
        "ERROR: Missing partial unique index on attempts ({ student: 1, exam: 1 }, unique: true, partialFilterExpression: { status: \"in_progress\" })."
      );
      exitCode = 1;
    } else {
      console.log(
        "OK: Partial unique index on attempts (student+exam, status=\"in_progress\") is present."
      );
    }
  } catch (error) {
    console.error("checkIndexes error:", error.message);
    exitCode = 1;
  } finally {
    await mongoose.disconnect().catch(() => {});
    process.exit(exitCode);
  }
};

run();

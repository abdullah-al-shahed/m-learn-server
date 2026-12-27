# Mamun's Learning Academy: server

REST API for a coaching website: YouTube video lessons, online exams, admin panel.
Plain JavaScript (CommonJS, `require`). NO TypeScript. Express 5, Mongoose, MongoDB Atlas, JWT, bcryptjs.

## Commands
- `npm run dev` starts the server with nodemon (needs `.env`)
- `npm run seed` creates the admin user, `npm run seed:demo` and `npm run seed:demo:clear` add/remove demo data
- There is no test framework. After a change, make sure `node src/index.js` starts without errors.

## Layout
- `src/index.js` app setup; every router is mounted here with `app.use("/api/...", require(...))`
- `src/config/db.js`, `src/models/`, `src/controllers/`, `src/routes/`, `src/middleware/`, `src/utils/`
- Look at an existing pair first (for example `src/routes/statsRoutes.js` and `src/controllers/statsController.js`) and copy its style. Copy the `protect` / `authorize` import line from `src/routes/statsRoutes.js`; do not guess the middleware path.

## Auth
- JWT Bearer token. `protect` loads `req.user` from the database. `authorize("admin")` restricts a route to admins.
- Roles: `student`, `admin`. The role can never be set from a request body.
- `User.password` has `select: false`. Never return it.

## Conventions
- Controllers: `const name = async (req, res) => { try { ... } catch (error) { console.error("Name error:", error); res.status(500).json({ message: "Something went wrong" }); } };` then `module.exports = { name }`.
- Invalid ObjectId or missing document: 404 `{ message }`. Validation problem: 400 `{ message }`. Mongoose `ValidationError`: 400.
- Success responses put the data under a named key (`{ course }`, `{ courses }`); lists may include `count`.
- Updates use a whitelist of fields. Never spread `req.body` into a model.
- All messages and comments are in English. No Bengali text.
- "Today" and day boundaries use Bangladesh time: use `src/utils/dhakaDay.js`.
- Do not add npm packages without asking. New env variables must also go in `.env.example`.
- Keep changes small and focused. Do not edit unrelated files. Do not run `git commit`; the human commits.

## Data model (current)
- User: name, email, phone, guardianPhone, password, role, photo, studentId ("MLA-0001", students only)
- Course: title, subject, level, fee, description, image, status (active/closed), createdBy
- Lesson: course, title, youtubeId, order, pdfLink
- Enrollment: student, course, status, feeStatus
- Exam: title, course (optional), courseName, startAt, endAt, durationMin, totalMarks, passMarks, attemptLimit, isPublished
- Question: exam, text, type (mcq/truefalse/short), options, correctAnswer, marks
- Attempt: student, exam, questionOrder, answers (Map), status, startedAt, endsAt, submittedAt, score, autoScore, shortMarks (Map), totalMarks, needsReview
- Visit: visitorId, day, firstSeen, lastSeen
- Counter: _id, seq (used for student IDs)
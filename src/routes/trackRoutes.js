const express = require("express");
const { trackVisit } = require("../controllers/trackController");

const router = express.Router();

router.post("/", trackVisit);

module.exports = router;
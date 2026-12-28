const express = require("express");
const { getHome, getNotices } = require("../controllers/contentController");

const router = express.Router();

router.get("/home", getHome);
router.get("/notices", getNotices);

module.exports = router;

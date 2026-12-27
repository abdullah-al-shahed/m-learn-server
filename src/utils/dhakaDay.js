// Today's date in Bangladesh time, as "YYYY-MM-DD"
const dhakaDay = () =>
  new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Dhaka" });

module.exports = dhakaDay;
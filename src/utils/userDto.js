// Shared user shape returned by auth endpoints
const userDto = (user) => ({
  id: String(user._id),
  _id: user._id,
  name: user.name,
  email: user.email,
  phone: user.phone,
  guardianPhone: user.guardianPhone || "",
  role: user.role,
  studentId: user.studentId || null,
  avatar: user.avatar || "",
  photo: user.photo || "",
  mustChangePassword: Boolean(user.mustChangePassword),
});

module.exports = { userDto };

const mongoose = require('mongoose');

const attendanceSchema = new mongoose.Schema({
  student: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
  course: { type: mongoose.Schema.Types.ObjectId, ref: 'Course', required: true },
  date: { type: Date, required: true },
  checkInTime: { type: Date },
  status: { type: String, enum: ['present', 'late', 'absent'], default: 'present' },
  confidence: { type: Number },
  markedBy: { type: String, enum: ['face_recognition', 'manual'], default: 'face_recognition' }
}, { timestamps: true });

module.exports = mongoose.model('Attendance', attendanceSchema);
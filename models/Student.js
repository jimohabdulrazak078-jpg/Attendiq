const mongoose = require('mongoose');

const studentSchema = new mongoose.Schema({
  firstName: { type: String, required: true },
  lastName: { type: String, required: true },
  matricNumber: { type: String, required: true, unique: true },
  email: { type: String, required: true },
  department: { type: String, required: true },
  level: { type: String, default: '100' },
  faceDescriptor: { type: [Number], default: [] },
  isEnrolled: { type: Boolean, default: false }
}, { timestamps: true });

module.exports = mongoose.model('Student', studentSchema);
const mongoose = require('mongoose');

const courseSchema = new mongoose.Schema({
  code: { type: String, required: true, unique: true },
  title: { type: String, required: true },
  department: { type: String, required: true },
  level: { type: String, default: '100' }
}, { timestamps: true });

module.exports = mongoose.model('Course', courseSchema);
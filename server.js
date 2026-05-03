require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

// ========== CONNECT TO MONGODB ==========
mongoose.connect(process.env.MONGO_URI)
  .then(() => console.log('✅ MongoDB connected'))
  .catch(err => console.log('❌ MongoDB error:', err));

const app = express();

// ========== MIDDLEWARE ==========
app.use(cors());
app.use(express.json({ limit: '20mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

// ========== DATABASE MODELS ==========

// User Model
const UserSchema = new mongoose.Schema({
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true },
  password: { type: String, required: true },
  role: { type: String, enum: ['admin', 'lecturer'], default: 'lecturer' }
}, { timestamps: true });

const User = mongoose.model('User', UserSchema);

// Student Model (with face recognition fields)
const StudentSchema = new mongoose.Schema({
  firstName: { type: String, required: true },
  lastName: { type: String, required: true },
  matricNumber: { type: String, required: true, unique: true },
  email: { type: String, required: true },
  department: { type: String, required: true },
  level: { type: String, default: '100' },
  faceDescriptor: { type: [Number], default: [] },
  isEnrolled: { type: Boolean, default: false }
}, { timestamps: true });

const Student = mongoose.model('Student', StudentSchema);

// Course Model
const CourseSchema = new mongoose.Schema({
  code: { type: String, required: true, unique: true },
  title: { type: String, required: true },
  department: { type: String, required: true },
  level: { type: String, default: '100' }
}, { timestamps: true });

const Course = mongoose.model('Course', CourseSchema);

// Attendance Model
const AttendanceSchema = new mongoose.Schema({
  student: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
  course: { type: mongoose.Schema.Types.ObjectId, ref: 'Course', required: true },
  date: { type: Date, required: true },
  checkInTime: { type: Date },
  status: { type: String, enum: ['present', 'late', 'absent'], default: 'present' },
  confidence: { type: Number },
  markedBy: { type: String, enum: ['face_recognition', 'manual'], default: 'face_recognition' }
}, { timestamps: true });

const Attendance = mongoose.model('Attendance', AttendanceSchema);

// ========== AUTH MIDDLEWARE ==========
const authMiddleware = async (req, res, next) => {
  try {
    const token = req.headers.authorization?.split(' ')[1];
    if (!token) {
      return res.status(401).json({ success: false, message: 'No token provided' });
    }
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.id);
    if (!user) {
      return res.status(401).json({ success: false, message: 'User not found' });
    }
    req.user = user;
    next();
  } catch(err) {
    return res.status(401).json({ success: false, message: 'Invalid token' });
  }
};

// ========== AUTH ROUTES ==========

// Register
app.post('/api/auth/register', async (req, res) => {
  try {
    const { name, email, password, role } = req.body;
    
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(400).json({ success: false, message: 'Email already exists' });
    }
    
    const hashedPassword = await bcrypt.hash(password, 10);
    const user = await User.create({
      name,
      email,
      password: hashedPassword,
      role: role || 'lecturer'
    });
    
    const token = jwt.sign({ id: user._id }, process.env.JWT_SECRET, { expiresIn: '7d' });
    
    res.json({
      success: true,
      token,
      user: { id: user._id, name: user.name, email: user.email, role: user.role }
    });
  } catch(err) {
    res.status(400).json({ success: false, message: err.message });
  }
});

// Login
app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    
    const user = await User.findOne({ email });
    if (!user) {
      return res.status(401).json({ success: false, message: 'Invalid credentials' });
    }
    
    const valid = await bcrypt.compare(password, user.password);
    if (!valid) {
      return res.status(401).json({ success: false, message: 'Invalid credentials' });
    }
    
    const token = jwt.sign({ id: user._id }, process.env.JWT_SECRET, { expiresIn: '7d' });
    
    res.json({
      success: true,
      token,
      user: { id: user._id, name: user.name, email: user.email, role: user.role }
    });
  } catch(err) {
    res.status(400).json({ success: false, message: err.message });
  }
});

// Get current user
app.get('/api/auth/me', authMiddleware, async (req, res) => {
  res.json({ success: true, user: req.user });
});

// ========== STUDENT ROUTES ==========

// Get all students
app.get('/api/students', authMiddleware, async (req, res) => {
  try {
    const students = await Student.find().sort({ createdAt: -1 });
    res.json({ success: true, data: students });
  } catch(err) {
    res.status(400).json({ success: false, message: err.message });
  }
});

// Get single student
app.get('/api/students/:id', authMiddleware, async (req, res) => {
  try {
    const student = await Student.findById(req.params.id);
    if (!student) {
      return res.status(404).json({ success: false, message: 'Student not found' });
    }
    res.json({ success: true, data: student });
  } catch(err) {
    res.status(400).json({ success: false, message: err.message });
  }
});

// Create student
app.post('/api/students', authMiddleware, async (req, res) => {
  try {
    const student = await Student.create(req.body);
    res.json({ success: true, data: student });
  } catch(err) {
    res.status(400).json({ success: false, message: err.message });
  }
});

// Update student
app.put('/api/students/:id', authMiddleware, async (req, res) => {
  try {
    const student = await Student.findByIdAndUpdate(
      req.params.id,
      req.body,
      { new: true, runValidators: true }
    );
    if (!student) {
      return res.status(404).json({ success: false, message: 'Student not found' });
    }
    res.json({ success: true, data: student });
  } catch(err) {
    res.status(400).json({ success: false, message: err.message });
  }
});

// Delete student
app.delete('/api/students/:id', authMiddleware, async (req, res) => {
  try {
    const student = await Student.findByIdAndDelete(req.params.id);
    if (!student) {
      return res.status(404).json({ success: false, message: 'Student not found' });
    }
    // Delete all attendance records for this student
    await Attendance.deleteMany({ student: req.params.id });
    res.json({ success: true, message: 'Student deleted successfully' });
  } catch(err) {
    res.status(400).json({ success: false, message: err.message });
  }
});

// ========== FACE RECOGNITION ROUTES ==========

// Get all face descriptors for recognition
app.get('/api/students/face-descriptors', authMiddleware, async (req, res) => {
  try {
    const students = await Student.find({ isEnrolled: true })
      .select('firstName lastName matricNumber faceDescriptor');
    res.json({ success: true, data: students });
  } catch(err) {
    res.status(400).json({ success: false, message: err.message });
  }
});

// Save face descriptor for a student (face enrollment)
app.post('/api/students/:id/face', authMiddleware, async (req, res) => {
  try {
    const { descriptor } = req.body;
    
    let parsedDescriptor;
    if (typeof descriptor === 'string') {
      parsedDescriptor = JSON.parse(descriptor);
    } else {
      parsedDescriptor = descriptor;
    }
    
    if (!parsedDescriptor || !Array.isArray(parsedDescriptor) || parsedDescriptor.length !== 128) {
      return res.status(400).json({ success: false, message: 'Invalid face descriptor. Expected 128 numbers.' });
    }
    
    const student = await Student.findByIdAndUpdate(
      req.params.id,
      { 
        faceDescriptor: parsedDescriptor,
        isEnrolled: true
      },
      { new: true }
    );
    
    if (!student) {
      return res.status(404).json({ success: false, message: 'Student not found' });
    }
    
    res.json({ success: true, message: 'Face enrolled successfully', data: student });
  } catch(err) {
    res.status(400).json({ success: false, message: err.message });
  }
});

// ========== COURSE ROUTES ==========

// Get all courses
app.get('/api/courses', authMiddleware, async (req, res) => {
  try {
    const courses = await Course.find().sort({ createdAt: -1 });
    res.json({ success: true, data: courses });
  } catch(err) {
    res.status(400).json({ success: false, message: err.message });
  }
});

// Get single course
app.get('/api/courses/:id', authMiddleware, async (req, res) => {
  try {
    const course = await Course.findById(req.params.id);
    if (!course) {
      return res.status(404).json({ success: false, message: 'Course not found' });
    }
    res.json({ success: true, data: course });
  } catch(err) {
    res.status(400).json({ success: false, message: err.message });
  }
});

// Create course
app.post('/api/courses', authMiddleware, async (req, res) => {
  try {
    const course = await Course.create(req.body);
    res.json({ success: true, data: course });
  } catch(err) {
    res.status(400).json({ success: false, message: err.message });
  }
});

// Update course
app.put('/api/courses/:id', authMiddleware, async (req, res) => {
  try {
    const course = await Course.findByIdAndUpdate(
      req.params.id,
      req.body,
      { new: true, runValidators: true }
    );
    if (!course) {
      return res.status(404).json({ success: false, message: 'Course not found' });
    }
    res.json({ success: true, data: course });
  } catch(err) {
    res.status(400).json({ success: false, message: err.message });
  }
});

// Delete course
app.delete('/api/courses/:id', authMiddleware, async (req, res) => {
  try {
    const course = await Course.findByIdAndDelete(req.params.id);
    if (!course) {
      return res.status(404).json({ success: false, message: 'Course not found' });
    }
    // Delete all attendance records for this course
    await Attendance.deleteMany({ course: req.params.id });
    res.json({ success: true, message: 'Course deleted successfully' });
  } catch(err) {
    res.status(400).json({ success: false, message: err.message });
  }
});

// ========== ATTENDANCE ROUTES ==========

// Mark attendance via face recognition
app.post('/api/attendance/mark', authMiddleware, async (req, res) => {
  try {
    const { studentId, courseId, confidence } = req.body;
    
    if (!studentId || !courseId) {
      return res.status(400).json({ success: false, message: 'Student ID and Course ID required' });
    }
    
    // Check if student exists
    const student = await Student.findById(studentId);
    if (!student) {
      return res.status(404).json({ success: false, message: 'Student not found' });
    }
    
    // Check if course exists
    const course = await Course.findById(courseId);
    if (!course) {
      return res.status(404).json({ success: false, message: 'Course not found' });
    }
    
    // Get today's date (start of day)
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    
    // Check if already marked today
    const existing = await Attendance.findOne({
      student: studentId,
      course: courseId,
      date: today
    });
    
    if (existing) {
      return res.json({ 
        success: true, 
        message: 'Already marked today',
        data: existing,
        alreadyMarked: true
      });
    }
    
    // Determine if late (after 9 AM)
    const now = new Date();
    const hour = now.getHours();
    const isLate = hour >= 9;
    
    const attendance = await Attendance.create({
      student: studentId,
      course: courseId,
      date: today,
      checkInTime: now,
      status: isLate ? 'late' : 'present',
      confidence: confidence || 100,
      markedBy: 'face_recognition'
    });
    
    res.json({ 
      success: true, 
      message: `${student.firstName} ${student.lastName} marked as ${isLate ? 'late' : 'present'}`,
      data: attendance
    });
  } catch(err) {
    res.status(400).json({ success: false, message: err.message });
  }
});

// Manual attendance marking
app.post('/api/attendance/manual', authMiddleware, async (req, res) => {
  try {
    const { studentId, courseId, status, date } = req.body;
    
    if (!studentId || !courseId || !status) {
      return res.status(400).json({ success: false, message: 'Missing required fields' });
    }
    
    const attendanceDate = date ? new Date(date) : new Date();
    attendanceDate.setHours(0, 0, 0, 0);
    
    const attendance = await Attendance.findOneAndUpdate(
      { student: studentId, course: courseId, date: attendanceDate },
      { 
        status,
        markedBy: 'manual',
        checkInTime: status !== 'absent' ? new Date() : null
      },
      { upsert: true, new: true }
    );
    
    res.json({ success: true, data: attendance });
  } catch(err) {
    res.status(400).json({ success: false, message: err.message });
  }
});

// Get attendance records
app.get('/api/attendance', authMiddleware, async (req, res) => {
  try {
    const { courseId, studentId, date, status } = req.query;
    const filter = {};
    
    if (courseId) filter.course = courseId;
    if (studentId) filter.student = studentId;
    if (date) {
      const filterDate = new Date(date);
      filterDate.setHours(0, 0, 0, 0);
      filter.date = filterDate;
    }
    if (status) filter.status = status;
    
    const records = await Attendance.find(filter)
      .populate('student', 'firstName lastName matricNumber')
      .populate('course', 'code title')
      .sort({ date: -1, checkInTime: -1 });
    
    res.json({ success: true, data: records });
  } catch(err) {
    res.status(400).json({ success: false, message: err.message });
  }
});

// Get attendance statistics for a student
app.get('/api/attendance/stats/:studentId', authMiddleware, async (req, res) => {
  try {
    const records = await Attendance.find({ student: req.params.studentId });
    
    const total = records.length;
    const present = records.filter(r => r.status === 'present').length;
    const late = records.filter(r => r.status === 'late').length;
    const absent = records.filter(r => r.status === 'absent').length;
    const rate = total > 0 ? Math.round(((present + late) / total) * 100) : 0;
    
    res.json({
      success: true,
      data: { total, present, late, absent, rate }
    });
  } catch(err) {
    res.status(400).json({ success: false, message: err.message });
  }
});

// ========== HEALTH CHECK ==========
app.get('/api/health', (req, res) => {
  res.json({ success: true, message: 'AttendIQ running 🚀' });
});

// ========== FRONTEND ROUTES ==========
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'login.html'));
});

app.get('/dashboard', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'dashboard.html'));
});

app.get('/students', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'dashboard.html'));
});

app.get('/courses', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'dashboard.html'));
});

app.get('/attendance', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'dashboard.html'));
});

app.get('/live', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'dashboard.html'));
});

app.get('/reports', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'dashboard.html'));
});

app.get('/settings', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'dashboard.html'));
});

// ========== ERROR HANDLER ==========
app.use((err, req, res, next) => {
  console.error('Error:', err);
  
  // Handle duplicate key error
  if (err.code === 11000) {
    const field = Object.keys(err.keyPattern)[0];
    return res.status(400).json({ 
      success: false, 
      message: `${field} already exists. Please use a different value.` 
    });
  }
  
  // Handle validation errors
  if (err.name === 'ValidationError') {
    const messages = Object.values(err.errors).map(e => e.message);
    return res.status(400).json({ 
      success: false, 
      message: messages.join('. ') 
    });
  }
  
  // Handle cast errors (invalid ID)
  if (err.name === 'CastError') {
    return res.status(400).json({ 
      success: false, 
      message: 'Invalid ID format' 
    });
  }
  
  res.status(500).json({ 
    success: false, 
    message: err.message || 'Internal server error' 
  });
});

// ========== START SERVER ==========
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`\n🚀 AttendIQ running → http://localhost:${PORT}`);
  console.log(`📡 Environment: ${process.env.NODE_ENV || 'development'}`);
  console.log(`💾 Database: MongoDB ${process.env.MONGO_URI?.includes('localhost') ? 'Local' : 'Atlas'}`);
});
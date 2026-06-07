const express = require('express');
const session = require('express-session');
const path = require('path');
const db = require('./database');

const app = express();

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.use(express.static(path.join(__dirname, 'public')));
app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(session({
  secret: 'pariksha_secret_2024',
  resave: false,
  saveUninitialized: false
}));

const requireLogin = (req, res, next) => {
  if (!req.session.userId) return res.redirect('/login');
  next();
};

const requireAdmin = (req, res, next) => {
  if (!req.session.userId || req.session.role !== 'admin') return res.redirect('/login');
  next();
};

app.get('/', (req, res) => {
  const exams = db.prepare("SELECT * FROM exams").all();
  const users = db.prepare("SELECT COUNT(*) as count FROM users WHERE role = 'student'").get();
  const attempts = db.prepare("SELECT COUNT(*) as count FROM attempts").get();
  res.render('index', {
    user: req.session,
    exams,
    totalStudents: users.count,
    totalAttempts: attempts.count
  });
});

app.get('/login', (req, res) => {
  res.render('login', { error: null });
});

app.post('/login', (req, res) => {
  const { email, password } = req.body;
  const user = db.prepare("SELECT * FROM users WHERE email = ? AND password = ?").get(email, password);
  if (user) {
    req.session.userId = user.id;
    req.session.userName = user.name;
    req.session.role = user.role;
    if (user.role === 'admin') return res.redirect('/admin');
    return res.redirect('/dashboard');
  }
  res.render('login', { error: 'Invalid email or password' });
});

app.get('/register', (req, res) => {
  res.render('register', { error: null });
});

app.post('/register', (req, res) => {
  const { name, email, password } = req.body;
  try {
    db.prepare("INSERT INTO users (name, email, password, role) VALUES (?, ?, ?, 'student')").run(name, email, password);
    res.redirect('/login');
  } catch (e) {
    res.render('register', { error: 'Email already exists' });
  }
});

app.get('/logout', (req, res) => {
  req.session.destroy();
  res.redirect('/');
});

app.get('/dashboard', requireLogin, (req, res) => {
  const exams = db.prepare("SELECT * FROM exams").all();
  const attempts = db.prepare(`
    SELECT a.*, e.title as exam_title 
    FROM attempts a 
    JOIN exams e ON a.exam_id = e.id 
    WHERE a.user_id = ? 
    ORDER BY a.started_at DESC
  `).all(req.session.userId);
  const attemptedExamIds = attempts.map(a => a.exam_id);
  res.render('student-dashboard', {
    user: req.session,
    exams,
    attempts,
    attemptedExamIds
  });
});

app.get('/exam/:id', requireLogin, (req, res) => {
  const exam = db.prepare("SELECT * FROM exams WHERE id = ?").get(req.params.id);
  const questions = db.prepare("SELECT * FROM questions WHERE exam_id = ?").all(req.params.id);
  const alreadyAttempted = db.prepare("SELECT * FROM attempts WHERE user_id = ? AND exam_id = ?")
    .get(req.session.userId, req.params.id);
  if (alreadyAttempted) return res.redirect('/dashboard');
  res.render('exam', { exam, questions, user: req.session });
});

app.post('/exam/:id/submit', requireLogin, (req, res) => {
  const exam = db.prepare("SELECT * FROM exams WHERE id = ?").get(req.params.id);
  const questions = db.prepare("SELECT * FROM questions WHERE exam_id = ?").all(req.params.id);
  let score = 0;
  const userAnswers = req.body;
  questions.forEach(q => {
    if (userAnswers[`q_${q.id}`] === q.correct_answer) score += q.marks;
  });
  const percentage = (score / exam.total_marks) * 100;
  const attempt = db.prepare(`
    INSERT INTO attempts (user_id, exam_id, score, total_marks, percentage, completed_at)
    VALUES (?, ?, ?, ?, ?, datetime('now'))
  `).run(req.session.userId, exam.id, score, exam.total_marks, percentage);
  questions.forEach(q => {
    const selected = userAnswers[`q_${q.id}`] || null;
    const isCorrect = selected === q.correct_answer ? 1 : 0;
    db.prepare("INSERT INTO answers (attempt_id, question_id, selected_answer, is_correct) VALUES (?, ?, ?, ?)")
      .run(attempt.lastInsertRowid, q.id, selected, isCorrect);
  });
  res.redirect(`/results/${attempt.lastInsertRowid}`);
});

app.get('/results/:id', requireLogin, (req, res) => {
  const attempt = db.prepare(`
    SELECT a.*, e.title as exam_title, e.duration
    FROM attempts a JOIN exams e ON a.exam_id = e.id
    WHERE a.id = ?
  `).get(req.params.id);
  const answers = db.prepare(`
    SELECT ans.*, q.question, q.option_a, q.option_b, q.option_c, q.option_d, q.correct_answer
    FROM answers ans JOIN questions q ON ans.question_id = q.id
    WHERE ans.attempt_id = ?
  `).all(req.params.id);
  res.render('results', { attempt, answers, user: req.session });
});

app.get('/admin', requireAdmin, (req, res) => {
  const exams = db.prepare("SELECT * FROM exams").all();
  const students = db.prepare("SELECT * FROM users WHERE role = 'student'").all();
  const attempts = db.prepare(`
    SELECT a.*, u.name as student_name, e.title as exam_title
    FROM attempts a
    JOIN users u ON a.user_id = u.id
    JOIN exams e ON a.exam_id = e.id
    ORDER BY a.started_at DESC
  `).all();
  res.render('admin', { user: req.session, exams, students, attempts });
});

app.post('/admin/exam/add', requireAdmin, (req, res) => {
  const { title, description, duration, total_marks } = req.body;
  db.prepare("INSERT INTO exams (title, description, duration, total_marks) VALUES (?, ?, ?, ?)")
    .run(title, description, duration, total_marks);
  res.redirect('/admin');
});

app.post('/admin/question/add', requireAdmin, (req, res) => {
  const { exam_id, question, option_a, option_b, option_c, option_d, correct_answer, marks } = req.body;
  db.prepare("INSERT INTO questions (exam_id, question, option_a, option_b, option_c, option_d, correct_answer, marks) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
    .run(exam_id, question, option_a, option_b, option_c, option_d, correct_answer, marks);
  res.redirect('/admin');
});

app.listen(3000, () => {
  console.log('Pariksha running on http://localhost:3000');
});
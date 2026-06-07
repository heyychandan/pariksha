const Database = require('better-sqlite3');
const db = new Database('pariksha.db');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL,
    role TEXT DEFAULT 'student'
  );

  CREATE TABLE IF NOT EXISTS exams (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    description TEXT,
    duration INTEGER NOT NULL,
    total_marks INTEGER NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS questions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    exam_id INTEGER NOT NULL,
    question TEXT NOT NULL,
    option_a TEXT NOT NULL,
    option_b TEXT NOT NULL,
    option_c TEXT NOT NULL,
    option_d TEXT NOT NULL,
    correct_answer TEXT NOT NULL,
    marks INTEGER DEFAULT 1,
    FOREIGN KEY (exam_id) REFERENCES exams(id)
  );

  CREATE TABLE IF NOT EXISTS attempts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    exam_id INTEGER NOT NULL,
    score INTEGER NOT NULL,
    total_marks INTEGER NOT NULL,
    percentage REAL NOT NULL,
    started_at TEXT DEFAULT CURRENT_TIMESTAMP,
    completed_at TEXT,
    FOREIGN KEY (user_id) REFERENCES users(id),
    FOREIGN KEY (exam_id) REFERENCES exams(id)
  );

  CREATE TABLE IF NOT EXISTS answers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    attempt_id INTEGER NOT NULL,
    question_id INTEGER NOT NULL,
    selected_answer TEXT,
    is_correct INTEGER DEFAULT 0,
    FOREIGN KEY (attempt_id) REFERENCES attempts(id)
  );
`);

const adminExists = db.prepare("SELECT * FROM users WHERE email = 'admin@pariksha.com'").get();
if (!adminExists) {
  db.prepare("INSERT INTO users (name, email, password, role) VALUES (?, ?, ?, ?)")
    .run('Admin', 'admin@pariksha.com', 'admin123', 'admin');
}

const examExists = db.prepare("SELECT * FROM exams WHERE id = 1").get();
if (!examExists) {
  const exam = db.prepare("INSERT INTO exams (title, description, duration, total_marks) VALUES (?, ?, ?, ?)")
    .run('General Knowledge Test', 'Test your general knowledge with this comprehensive quiz', 10, 5);
  
  const questions = [
    ['What is the capital of India?', 'Mumbai', 'New Delhi', 'Kolkata', 'Chennai', 'B', 1],
    ['Who wrote the Indian National Anthem?', 'Mahatma Gandhi', 'Jawaharlal Nehru', 'Rabindranath Tagore', 'Subhas Chandra Bose', 'C', 1],
    ['What is the largest planet in our solar system?', 'Saturn', 'Jupiter', 'Neptune', 'Uranus', 'B', 1],
    ['In which year did India gain independence?', '1945', '1946', '1947', '1948', 'C', 1],
    ['What is the chemical symbol for Gold?', 'Go', 'Gd', 'Au', 'Ag', 'C', 1],
  ];

  const insertQ = db.prepare("INSERT INTO questions (exam_id, question, option_a, option_b, option_c, option_d, correct_answer, marks) VALUES (?, ?, ?, ?, ?, ?, ?, ?)");
  questions.forEach(q => insertQ.run(exam.lastInsertRowid, ...q));
}

module.exports = db;
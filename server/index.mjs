import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import cors from "cors";
import express from "express";
import { currentMonth, db } from "./db.mjs";
import { reseed } from "./seed.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const app = express();
const port = Number(process.env.PORT || 8788);
const prod = process.argv.includes("--prod");

app.use(cors());
app.use(express.json());

function studentRow(row) {
  return {
    ...row,
    subjects: row.subjects,
  };
}

function attendanceRate(studentId) {
  const row = db
    .prepare(
      `SELECT
         COUNT(*) AS total,
         SUM(CASE WHEN status IN ('present', 'late') THEN 1 ELSE 0 END) AS attended
       FROM attendance WHERE student_id = ?`,
    )
    .get(studentId);
  if (!row.total) return 0;
  return Math.round((row.attended / row.total) * 100);
}

function feeStatus(studentId, month = currentMonth()) {
  const payment = db
    .prepare("SELECT * FROM payments WHERE student_id = ? AND month = ?")
    .get(studentId, month);
  return payment || { month, status: "due", amount: 0, paid_on: null };
}

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, app: "TutorDesk" });
});

app.get("/api/dashboard", (_req, res) => {
  const students = db.prepare("SELECT * FROM students ORDER BY name").all();
  const fees = students.map((student) => ({
    student,
    payment: feeStatus(student.id),
    attendanceRate: attendanceRate(student.id),
  }));
  res.json({
    studentCount: students.length,
    classCount: db.prepare("SELECT COUNT(*) AS n FROM classes").get().n,
    dueCount: fees.filter((item) => item.payment.status === "due").length,
    overdueCount: fees.filter((item) => item.payment.status === "overdue").length,
    lowAttendance: fees
      .filter((item) => item.attendanceRate <= 75)
      .map((item) => ({ id: item.student.id, name: item.student.name, attendanceRate: item.attendanceRate })),
    month: currentMonth(),
  });
});

app.get("/api/students", (_req, res) => {
  const students = db.prepare("SELECT * FROM students ORDER BY name").all().map((student) => ({
    ...studentRow(student),
    attendanceRate: attendanceRate(student.id),
    fee: feeStatus(student.id),
    classes: db
      .prepare(
        `SELECT c.* FROM classes c
         JOIN enrollments e ON e.class_id = c.id
         WHERE e.student_id = ?`,
      )
      .all(student.id),
  }));
  res.json(students);
});

app.post("/api/students", (req, res) => {
  const { name, grade, subjects, parent_name, parent_phone, monthly_fee, class_ids } = req.body || {};
  if (!name || !grade || !subjects || !parent_name || !monthly_fee) {
    res.status(400).json({ error: "Name, grade, subjects, parent name, and monthly fee are required." });
    return;
  }
  const result = db
    .prepare(
      "INSERT INTO students (name, grade, subjects, parent_name, parent_phone, monthly_fee) VALUES (?, ?, ?, ?, ?, ?)",
    )
    .run(name, grade, subjects, parent_name, parent_phone || "", Number(monthly_fee));
  const id = Number(result.lastInsertRowid);
  const enroll = db.prepare("INSERT INTO enrollments (student_id, class_id) VALUES (?, ?)");
  for (const classId of class_ids || []) enroll.run(id, Number(classId));
  db.prepare(
    "INSERT INTO payments (student_id, month, amount, status, paid_on, note) VALUES (?, ?, ?, 'due', NULL, NULL)",
  ).run(id, currentMonth(), Number(monthly_fee));
  res.status(201).json({ id });
});

app.get("/api/classes", (_req, res) => {
  const classes = db.prepare("SELECT * FROM classes ORDER BY name").all().map((item) => ({
    ...item,
    students: db
      .prepare(
        `SELECT s.id, s.name FROM students s
         JOIN enrollments e ON e.student_id = s.id
         WHERE e.class_id = ? ORDER BY s.name`,
      )
      .all(item.id),
  }));
  res.json(classes);
});

app.post("/api/classes", (req, res) => {
  const { name, subject, schedule } = req.body || {};
  if (!name || !subject || !schedule) {
    res.status(400).json({ error: "Name, subject, and schedule are required." });
    return;
  }
  const result = db.prepare("INSERT INTO classes (name, subject, schedule) VALUES (?, ?, ?)").run(name, subject, schedule);
  res.status(201).json({ id: Number(result.lastInsertRowid) });
});

app.get("/api/sessions", (req, res) => {
  const classId = req.query.class_id ? Number(req.query.class_id) : null;
  const sessions = classId
    ? db.prepare("SELECT * FROM sessions WHERE class_id = ? ORDER BY date DESC").all(classId)
    : db.prepare("SELECT * FROM sessions ORDER BY date DESC").all();
  res.json(
    sessions.map((session) => ({
      ...session,
      className: db.prepare("SELECT name FROM classes WHERE id = ?").get(session.class_id)?.name,
      marks: db.prepare("SELECT student_id, status FROM attendance WHERE session_id = ?").all(session.id),
    })),
  );
});

app.post("/api/sessions", (req, res) => {
  const { class_id, date, topic } = req.body || {};
  if (!class_id || !date || !topic) {
    res.status(400).json({ error: "Class, date, and topic are required." });
    return;
  }
  const result = db.prepare("INSERT INTO sessions (class_id, date, topic) VALUES (?, ?, ?)").run(Number(class_id), date, topic);
  const sessionId = Number(result.lastInsertRowid);
  const students = db.prepare("SELECT student_id FROM enrollments WHERE class_id = ?").all(Number(class_id));
  const mark = db.prepare("INSERT INTO attendance (session_id, student_id, status) VALUES (?, ?, 'present')");
  for (const student of students) mark.run(sessionId, student.student_id);
  res.status(201).json({ id: sessionId });
});

app.put("/api/sessions/:id/attendance", (req, res) => {
  const sessionId = Number(req.params.id);
  const marks = req.body?.marks || [];
  const upsert = db.prepare(
    `INSERT INTO attendance (session_id, student_id, status) VALUES (?, ?, ?)
     ON CONFLICT(session_id, student_id) DO UPDATE SET status = excluded.status`,
  );
  for (const mark of marks) upsert.run(sessionId, Number(mark.student_id), mark.status);
  res.json({ ok: true });
});

app.get("/api/scores", (req, res) => {
  const studentId = req.query.student_id ? Number(req.query.student_id) : null;
  const rows = studentId
    ? db.prepare("SELECT * FROM scores WHERE student_id = ? ORDER BY date").all(studentId)
    : db.prepare("SELECT * FROM scores ORDER BY date DESC").all();
  res.json(rows);
});

app.post("/api/scores", (req, res) => {
  const { student_id, kind, title, score, max_score, date } = req.body || {};
  if (!student_id || !kind || !title || score == null || !max_score || !date) {
    res.status(400).json({ error: "Student, kind, title, score, max score, and date are required." });
    return;
  }
  const result = db
    .prepare("INSERT INTO scores (student_id, kind, title, score, max_score, date) VALUES (?, ?, ?, ?, ?, ?)")
    .run(Number(student_id), kind, title, Number(score), Number(max_score), date);
  res.status(201).json({ id: Number(result.lastInsertRowid) });
});

app.get("/api/fees", (_req, res) => {
  const students = db.prepare("SELECT * FROM students ORDER BY name").all();
  res.json(
    students.map((student) => ({
      student,
      current: feeStatus(student.id),
      history: db.prepare("SELECT * FROM payments WHERE student_id = ? ORDER BY month DESC").all(student.id),
    })),
  );
});

app.post("/api/fees/:studentId/pay", (req, res) => {
  const studentId = Number(req.params.studentId);
  const month = req.body?.month || currentMonth();
  const student = db.prepare("SELECT * FROM students WHERE id = ?").get(studentId);
  if (!student) {
    res.status(404).json({ error: "Student not found" });
    return;
  }
  const existing = db.prepare("SELECT * FROM payments WHERE student_id = ? AND month = ?").get(studentId, month);
  const paidOn = req.body?.paid_on || "2026-12-28";
  if (existing) {
    db.prepare("UPDATE payments SET status = 'paid', paid_on = ?, amount = ? WHERE id = ?").run(
      paidOn,
      student.monthly_fee,
      existing.id,
    );
  } else {
    db.prepare(
      "INSERT INTO payments (student_id, month, amount, status, paid_on, note) VALUES (?, ?, ?, 'paid', ?, NULL)",
    ).run(studentId, month, student.monthly_fee, paidOn);
  }
  res.json({ ok: true });
});

app.get("/api/students/:id/progress", (req, res) => {
  const student = db.prepare("SELECT * FROM students WHERE id = ?").get(Number(req.params.id));
  if (!student) {
    res.status(404).json({ error: "Student not found" });
    return;
  }
  const scores = db.prepare("SELECT * FROM scores WHERE student_id = ? ORDER BY date").all(student.id);
  const attendance = db
    .prepare(
      `SELECT sess.date, sess.topic, a.status, c.name AS class_name
       FROM attendance a
       JOIN sessions sess ON sess.id = a.session_id
       JOIN classes c ON c.id = sess.class_id
       WHERE a.student_id = ?
       ORDER BY sess.date`,
    )
    .all(student.id);
  const rate = attendanceRate(student.id);
  const fee = feeStatus(student.id);
  const latest = scores.at(-1);
  const first = scores[0];
  const trend =
    scores.length >= 2
      ? Math.round((latest.score / latest.max_score) * 100) - Math.round((first.score / first.max_score) * 100)
      : 0;
  const summary = [
    `Monthly update for ${student.name} (Grade ${student.grade})`,
    `Subjects: ${student.subjects}`,
    `Attendance this term: ${rate}%`,
    latest
      ? `Latest ${latest.kind}: ${latest.title} — ${latest.score}/${latest.max_score}`
      : "No scores recorded yet.",
    `Score trend: ${trend >= 0 ? "+" : ""}${trend} percentage points from the first recorded mark.`,
    `December fee: ${fee.status}${fee.paid_on ? ` on ${fee.paid_on}` : ""} (₹${student.monthly_fee}).`,
    `Please contact the tutor if you have questions.`,
  ].join("\n");
  res.json({ student, scores, attendance, attendanceRate: rate, fee, trend, summary });
});

app.post("/api/demo/reset", (_req, res) => {
  reseed(db);
  res.json({ ok: true });
});

if (prod) {
  const dist = join(root, "dist");
  if (!existsSync(dist)) {
    console.error("Build the frontend first with npm run build.");
    process.exit(1);
  }
  app.use(express.static(dist));
  app.get("*", (_req, res) => {
    res.sendFile(join(dist, "index.html"));
  });
}

app.listen(port, "127.0.0.1", () => {
  console.log(`TutorDesk API on http://127.0.0.1:${port}`);
});

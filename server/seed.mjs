import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const seedPath = join(dirname(fileURLToPath(import.meta.url)), "..", "data", "seed.json");

const SESSION_PLAN = [
  { classIndex: 0, date: "2026-12-01", topic: "Electrostatics recap" },
  { classIndex: 0, date: "2026-12-03", topic: "Current electricity" },
  { classIndex: 0, date: "2026-12-08", topic: "Magnetic effects" },
  { classIndex: 0, date: "2026-12-10", topic: "EMI numericals" },
  { classIndex: 0, date: "2026-12-15", topic: "Optics ray diagrams" },
  { classIndex: 0, date: "2026-12-17", topic: "Modern physics" },
  { classIndex: 0, date: "2026-12-22", topic: "Board paper practice" },
  { classIndex: 1, date: "2026-12-02", topic: "Relations and functions" },
  { classIndex: 1, date: "2026-12-04", topic: "Inverse trigonometry" },
  { classIndex: 1, date: "2026-12-09", topic: "Matrices" },
  { classIndex: 1, date: "2026-12-11", topic: "Determinants" },
  { classIndex: 1, date: "2026-12-16", topic: "Continuity" },
  { classIndex: 1, date: "2026-12-18", topic: "Differentiation" },
  { classIndex: 1, date: "2026-12-23", topic: "Integrals workshop" },
  { classIndex: 2, date: "2026-12-06", topic: "Solutions" },
  { classIndex: 2, date: "2026-12-13", topic: "Electrochemistry" },
  { classIndex: 2, date: "2026-12-20", topic: "Chemical kinetics" },
  { classIndex: 2, date: "2026-12-27", topic: "Organic named reactions" },
];

const ENROLL = {
  0: [0, 1],
  1: [2],
  2: [1],
  3: [0],
  4: [2],
  5: [1],
  6: [2],
  7: [0, 2],
};

function attendanceFor(studentIndex, sessionIndex) {
  const pattern = (studentIndex * 3 + sessionIndex) % 7;
  if (pattern === 0) return "absent";
  if (pattern === 1) return "late";
  return "present";
}

export function seedIfEmpty(db) {
  const count = db.prepare("SELECT COUNT(*) AS n FROM students").get().n;
  if (count > 0) return;

  const seed = JSON.parse(readFileSync(seedPath, "utf8"));
  const insertStudent = db.prepare(
    "INSERT INTO students (name, grade, subjects, parent_name, parent_phone, monthly_fee) VALUES (?, ?, ?, ?, ?, ?)",
  );
  const insertClass = db.prepare("INSERT INTO classes (name, subject, schedule) VALUES (?, ?, ?)");
  const insertEnroll = db.prepare("INSERT INTO enrollments (student_id, class_id) VALUES (?, ?)");
  const insertSession = db.prepare("INSERT INTO sessions (class_id, date, topic) VALUES (?, ?, ?)");
  const insertAttendance = db.prepare(
    "INSERT INTO attendance (session_id, student_id, status) VALUES (?, ?, ?)",
  );
  const insertScore = db.prepare(
    "INSERT INTO scores (student_id, kind, title, score, max_score, date) VALUES (?, ?, ?, ?, ?, ?)",
  );
  const insertPayment = db.prepare(
    "INSERT INTO payments (student_id, month, amount, status, paid_on, note) VALUES (?, ?, ?, ?, ?, ?)",
  );

  db.exec("BEGIN");
  try {
    const studentIds = seed.students.map((student) =>
      Number(insertStudent.run(
        student.name,
        student.grade,
        student.subjects,
        student.parent_name,
        student.parent_phone,
        student.monthly_fee,
      ).lastInsertRowid),
    );
    const classIds = seed.classes.map((item) =>
      Number(insertClass.run(item.name, item.subject, item.schedule).lastInsertRowid),
    );

    for (const [studentIndex, classIndexes] of Object.entries(ENROLL)) {
      for (const classIndex of classIndexes) {
        insertEnroll.run(studentIds[Number(studentIndex)], classIds[classIndex]);
      }
    }

    const sessionIds = SESSION_PLAN.map((session) =>
      Number(insertSession.run(classIds[session.classIndex], session.date, session.topic).lastInsertRowid),
    );

    SESSION_PLAN.forEach((session, sessionIndex) => {
      studentIds.forEach((studentId, studentIndex) => {
        if (!ENROLL[studentIndex].includes(session.classIndex)) return;
        insertAttendance.run(
          sessionIds[sessionIndex],
          studentId,
          attendanceFor(studentIndex, sessionIndex),
        );
      });
    });

    const scoreRows = [
      [0, "homework", "Electrostatics worksheet", 18, 20, "2026-12-02"],
      [0, "quiz", "Current electricity quiz", 14, 20, "2026-12-09"],
      [0, "quiz", "Optics quiz", 17, 20, "2026-12-18"],
      [1, "homework", "Solutions worksheet", 12, 20, "2026-12-07"],
      [1, "quiz", "Electrochemistry quiz", 11, 20, "2026-12-14"],
      [1, "quiz", "Kinetics quiz", 15, 20, "2026-12-21"],
      [2, "homework", "Functions worksheet", 16, 20, "2026-12-03"],
      [2, "quiz", "Matrices quiz", 13, 20, "2026-12-12"],
      [2, "quiz", "Differentiation quiz", 18, 20, "2026-12-19"],
      [3, "homework", "EMI worksheet", 10, 20, "2026-12-11"],
      [3, "quiz", "Magnetism quiz", 9, 20, "2026-12-16"],
      [3, "quiz", "Modern physics quiz", 12, 20, "2026-12-23"],
      [4, "homework", "Acids and bases", 17, 20, "2026-12-08"],
      [4, "quiz", "Science weekly quiz", 16, 20, "2026-12-20"],
      [5, "homework", "Determinants worksheet", 19, 20, "2026-12-12"],
      [5, "quiz", "Calculus quiz", 18, 20, "2026-12-19"],
      [6, "homework", "Kinetics worksheet", 14, 20, "2026-12-21"],
      [6, "quiz", "Organic quiz", 13, 20, "2026-12-27"],
      [7, "homework", "Physics numericals", 15, 20, "2026-12-10"],
      [7, "quiz", "Chemistry mixed quiz", 12, 20, "2026-12-20"],
      [7, "quiz", "Physics board quiz", 16, 20, "2026-12-23"],
    ];
    for (const row of scoreRows) {
      insertScore.run(studentIds[row[0]], row[1], row[2], row[3], row[4], row[5]);
    }

    const feePlan = [
      ["2026-11", "paid", "2026-11-04"],
      ["2026-12", "paid", "2026-12-03"],
      ["2026-11", "paid", "2026-11-06"],
      ["2026-12", "due", null],
      ["2026-11", "paid", "2026-11-05"],
      ["2026-12", "paid", "2026-12-02"],
      ["2026-11", "overdue", null],
      ["2026-12", "overdue", null],
      ["2026-11", "paid", "2026-11-08"],
      ["2026-12", "due", null],
      ["2026-11", "paid", "2026-11-03"],
      ["2026-12", "paid", "2026-12-05"],
      ["2026-11", "paid", "2026-11-07"],
      ["2026-12", "due", null],
      ["2026-11", "overdue", null],
      ["2026-12", "overdue", null],
    ];
    seed.students.forEach((student, index) => {
      const nov = feePlan[index * 2];
      const dec = feePlan[index * 2 + 1];
      insertPayment.run(studentIds[index], nov[0], student.monthly_fee, nov[1], nov[2], null);
      insertPayment.run(studentIds[index], dec[0], student.monthly_fee, dec[1], dec[2], null);
    });

    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

export function reseed(db) {
  db.exec(`
    DELETE FROM attendance;
    DELETE FROM scores;
    DELETE FROM payments;
    DELETE FROM sessions;
    DELETE FROM enrollments;
    DELETE FROM students;
    DELETE FROM classes;
  `);
  seedIfEmpty(db);
}

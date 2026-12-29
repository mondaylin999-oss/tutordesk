import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

type Tab = "dashboard" | "students" | "attendance" | "scores" | "fees" | "progress";

type Student = {
  id: number;
  name: string;
  grade: string;
  subjects: string;
  parent_name: string;
  parent_phone: string;
  monthly_fee: number;
  attendanceRate: number;
  fee: { status: string; month: string; paid_on: string | null };
  classes: { id: number; name: string }[];
};

type ClassItem = {
  id: number;
  name: string;
  subject: string;
  schedule: string;
  students: { id: number; name: string }[];
};

type Session = {
  id: number;
  class_id: number;
  date: string;
  topic: string;
  className: string;
  marks: { student_id: number; status: string }[];
};

type Score = {
  id: number;
  student_id: number;
  kind: string;
  title: string;
  score: number;
  max_score: number;
  date: string;
};

type FeeRow = {
  student: Student;
  current: { month: string; status: string; amount: number; paid_on: string | null };
  history: { id: number; month: string; amount: number; status: string; paid_on: string | null }[];
};

async function api<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Request failed");
  return data as T;
}

export default function App() {
  const [tab, setTab] = useState<Tab>("dashboard");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [dashboard, setDashboard] = useState<any>(null);
  const [students, setStudents] = useState<Student[]>([]);
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [scores, setScores] = useState<Score[]>([]);
  const [fees, setFees] = useState<FeeRow[]>([]);
  const [selectedStudent, setSelectedStudent] = useState<number | "">("");
  const [progress, setProgress] = useState<any>(null);
  const [selectedClass, setSelectedClass] = useState<number | "">("");
  const [selectedSession, setSelectedSession] = useState<number | "">("");
  const [marks, setMarks] = useState<Record<number, string>>({});

  async function refresh() {
    const [dash, studentRows, classRows, sessionRows, scoreRows, feeRows] = await Promise.all([
      api("/api/dashboard"),
      api<Student[]>("/api/students"),
      api<ClassItem[]>("/api/classes"),
      api<Session[]>("/api/sessions"),
      api<Score[]>("/api/scores"),
      api<FeeRow[]>("/api/fees"),
    ]);
    setDashboard(dash);
    setStudents(studentRows);
    setClasses(classRows);
    setSessions(sessionRows);
    setScores(scoreRows);
    setFees(feeRows);
    if (!selectedStudent && studentRows[0]) setSelectedStudent(studentRows[0].id);
    if (!selectedClass && classRows[0]) setSelectedClass(classRows[0].id);
  }

  useEffect(() => {
    refresh().catch((err) => setError(err.message));
  }, []);

  useEffect(() => {
    if (!selectedStudent) return;
    api(`/api/students/${selectedStudent}/progress`)
      .then(setProgress)
      .catch((err) => setError(err.message));
  }, [selectedStudent, scores, sessions, fees]);

  const classSessions = useMemo(
    () => sessions.filter((session) => (selectedClass ? session.class_id === selectedClass : true)),
    [sessions, selectedClass],
  );

  useEffect(() => {
    const session = sessions.find((item) => item.id === selectedSession);
    if (!session) return;
    const next: Record<number, string> = {};
    for (const mark of session.marks) next[mark.student_id] = mark.status;
    setMarks(next);
  }, [selectedSession, sessions]);

  async function addStudent(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formEl = event.currentTarget;
    const form = new FormData(formEl);
    try {
      await api("/api/students", {
        method: "POST",
        body: JSON.stringify({
          name: form.get("name"),
          grade: form.get("grade"),
          subjects: form.get("subjects"),
          parent_name: form.get("parent_name"),
          parent_phone: form.get("parent_phone"),
          monthly_fee: Number(form.get("monthly_fee")),
          class_ids: form.get("class_id") ? [Number(form.get("class_id"))] : [],
        }),
      });
      formEl.reset();
      setNotice("Student added.");
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add student");
    }
  }

  async function addSession(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formEl = event.currentTarget;
    const form = new FormData(formEl);
    try {
      const created = await api<{ id: number }>("/api/sessions", {
        method: "POST",
        body: JSON.stringify({
          class_id: Number(form.get("class_id")),
          date: form.get("date"),
          topic: form.get("topic"),
        }),
      });
      formEl.reset();
      setSelectedSession(created.id);
      setNotice("Session created. Mark attendance below.");
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add session");
    }
  }

  async function saveAttendance() {
    if (!selectedSession) return;
    try {
      await api(`/api/sessions/${selectedSession}/attendance`, {
        method: "PUT",
        body: JSON.stringify({
          marks: Object.entries(marks).map(([student_id, status]) => ({
            student_id: Number(student_id),
            status,
          })),
        }),
      });
      setNotice("Attendance saved.");
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save attendance");
    }
  }

  async function addScore(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formEl = event.currentTarget;
    const form = new FormData(formEl);
    try {
      await api("/api/scores", {
        method: "POST",
        body: JSON.stringify({
          student_id: Number(form.get("student_id")),
          kind: form.get("kind"),
          title: form.get("title"),
          score: Number(form.get("score")),
          max_score: Number(form.get("max_score")),
          date: form.get("date"),
        }),
      });
      formEl.reset();
      setNotice("Score recorded.");
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save score");
    }
  }

  async function markPaid(studentId: number, month: string) {
    try {
      await api(`/api/fees/${studentId}/pay`, {
        method: "POST",
        body: JSON.stringify({ month }),
      });
      setNotice("Fee marked paid.");
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update fee");
    }
  }

  async function copySummary() {
    if (!progress?.summary) return;
    await navigator.clipboard.writeText(progress.summary);
    setNotice("Parent summary copied.");
  }

  async function resetDemo() {
    await api("/api/demo/reset", { method: "POST" });
    setNotice("Demo data restored.");
    await refresh();
  }

  const chartData =
    progress?.scores?.map((score: Score) => ({
      date: score.date.slice(5),
      percent: Math.round((score.score / score.max_score) * 100),
      title: score.title,
    })) || [];

  const activeClass = classes.find((item) => item.id === selectedClass);

  return (
    <div className="shell">
      <aside>
        <p className="brand">TutorDesk</p>
        <p className="sub">Attendance, scores, and fees for a private tutor.</p>
        {(["dashboard", "students", "attendance", "scores", "fees", "progress"] as Tab[]).map((item) => (
          <button key={item} className={tab === item ? "nav on" : "nav"} onClick={() => setTab(item)}>
            {item}
          </button>
        ))}
        <button className="nav reset" onClick={resetDemo}>
          Restore demo data
        </button>
      </aside>
      <main>
        <header>
          <div>
            <h1>{tab}</h1>
            <p>December 2026 demo batch. No login is required.</p>
          </div>
        </header>
        {error ? <p className="error">{error}</p> : null}
        {notice ? <p className="notice">{notice}</p> : null}

        {tab === "dashboard" && dashboard ? (
          <section className="grid cards">
            <article>
              <span>Students</span>
              <strong>{dashboard.studentCount}</strong>
            </article>
            <article>
              <span>Classes</span>
              <strong>{dashboard.classCount}</strong>
            </article>
            <article>
              <span>Fees due</span>
              <strong>{dashboard.dueCount}</strong>
            </article>
            <article>
              <span>Fees overdue</span>
              <strong>{dashboard.overdueCount}</strong>
            </article>
            <article className="wide">
              <h2>Attendance at or below 75%</h2>
              {dashboard.lowAttendance.length === 0 ? <p>Every student is above 75%.</p> : null}
              <ul>
                {dashboard.lowAttendance.map((item: any) => (
                  <li key={item.id}>
                    {item.name}: {item.attendanceRate}%
                  </li>
                ))}
              </ul>
            </article>
          </section>
        ) : null}

        {tab === "students" ? (
          <section className="split">
            <div className="panel">
              <h2>Add student</h2>
              <form onSubmit={addStudent}>
                <input name="name" placeholder="Student name" required />
                <input name="grade" placeholder="Grade" required />
                <input name="subjects" placeholder="Subjects" required />
                <input name="parent_name" placeholder="Parent name" required />
                <input name="parent_phone" placeholder="Parent phone" />
                <input name="monthly_fee" type="number" placeholder="Monthly fee" required />
                <select name="class_id" defaultValue="">
                  <option value="">Assign a class</option>
                  {classes.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
                <button type="submit">Save student</button>
              </form>
            </div>
            <div className="panel">
              <h2>Student list</h2>
              <table>
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Subjects</th>
                    <th>Attendance</th>
                    <th>Fee</th>
                  </tr>
                </thead>
                <tbody>
                  {students.map((student) => (
                    <tr key={student.id}>
                      <td>
                        {student.name}
                        <small>Grade {student.grade}</small>
                      </td>
                      <td>{student.subjects}</td>
                      <td>{student.attendanceRate}%</td>
                      <td className={student.fee.status}>{student.fee.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ) : null}

        {tab === "attendance" ? (
          <section className="split">
            <div className="panel">
              <h2>New session</h2>
              <form onSubmit={addSession}>
                <select name="class_id" required defaultValue={selectedClass || ""}>
                  {classes.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
                <input name="date" type="date" defaultValue="2026-12-28" required />
                <input name="topic" placeholder="Topic" required />
                <button type="submit">Create session</button>
              </form>
              <label>
                Class
                <select
                  value={selectedClass}
                  onChange={(e) => setSelectedClass(Number(e.target.value))}
                >
                  {classes.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name} · {item.schedule}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Session
                <select
                  value={selectedSession}
                  onChange={(e) => setSelectedSession(Number(e.target.value))}
                >
                  <option value="">Choose a session</option>
                  {classSessions.map((session) => (
                    <option key={session.id} value={session.id}>
                      {session.date} · {session.topic}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="panel">
              <h2>Mark attendance</h2>
              {activeClass && selectedSession ? (
                <>
                  {activeClass.students.map((student) => (
                    <div className="mark-row" key={student.id}>
                      <span>{student.name}</span>
                      <select
                        value={marks[student.id] || "present"}
                        onChange={(e) => setMarks({ ...marks, [student.id]: e.target.value })}
                      >
                        <option value="present">Present</option>
                        <option value="late">Late</option>
                        <option value="absent">Absent</option>
                      </select>
                    </div>
                  ))}
                  <button onClick={saveAttendance}>Save attendance</button>
                </>
              ) : (
                <p>Choose a class session to mark attendance.</p>
              )}
            </div>
          </section>
        ) : null}

        {tab === "scores" ? (
          <section className="split">
            <div className="panel">
              <h2>Log homework or quiz</h2>
              <form onSubmit={addScore}>
                <select name="student_id" required defaultValue={selectedStudent || ""}>
                  {students.map((student) => (
                    <option key={student.id} value={student.id}>
                      {student.name}
                    </option>
                  ))}
                </select>
                <select name="kind" defaultValue="quiz">
                  <option value="homework">Homework</option>
                  <option value="quiz">Quiz</option>
                </select>
                <input name="title" placeholder="Title" required />
                <input name="score" type="number" placeholder="Score" required />
                <input name="max_score" type="number" placeholder="Max score" defaultValue={20} required />
                <input name="date" type="date" defaultValue="2026-12-28" required />
                <button type="submit">Save score</button>
              </form>
            </div>
            <div className="panel">
              <h2>Recent scores</h2>
              <table>
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Student</th>
                    <th>Work</th>
                    <th>Score</th>
                  </tr>
                </thead>
                <tbody>
                  {scores.map((score) => (
                    <tr key={score.id}>
                      <td>{score.date}</td>
                      <td>{students.find((student) => student.id === score.student_id)?.name}</td>
                      <td>
                        {score.title}
                        <small>{score.kind}</small>
                      </td>
                      <td>
                        {score.score}/{score.max_score}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ) : null}

        {tab === "fees" ? (
          <section className="panel">
            <h2>Fee tracker · {dashboard?.month}</h2>
            <table>
              <thead>
                <tr>
                  <th>Student</th>
                  <th>Monthly fee</th>
                  <th>Status</th>
                  <th>History</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {fees.map((row) => (
                  <tr key={row.student.id}>
                    <td>{row.student.name}</td>
                    <td>₹{row.student.monthly_fee}</td>
                    <td className={row.current.status}>{row.current.status}</td>
                    <td>
                      {row.history.map((item) => `${item.month}: ${item.status}`).join(" · ")}
                    </td>
                    <td>
                      {row.current.status !== "paid" ? (
                        <button onClick={() => markPaid(row.student.id, row.current.month)}>Mark paid</button>
                      ) : (
                        "Paid"
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        ) : null}

        {tab === "progress" ? (
          <section className="split">
            <div className="panel">
              <h2>Student progress</h2>
              <select
                value={selectedStudent}
                onChange={(e) => setSelectedStudent(Number(e.target.value))}
              >
                {students.map((student) => (
                  <option key={student.id} value={student.id}>
                    {student.name}
                  </option>
                ))}
              </select>
              {progress ? (
                <>
                  <p>
                    Attendance {progress.attendanceRate}% · trend {progress.trend >= 0 ? "+" : ""}
                    {progress.trend} pts · fee {progress.fee.status}
                  </p>
                  <div className="chart">
                    <ResponsiveContainer width="100%" height={240}>
                      <LineChart data={chartData}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey="date" />
                        <YAxis domain={[0, 100]} />
                        <Tooltip />
                        <Line type="monotone" dataKey="percent" stroke="#1f6b4a" strokeWidth={3} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </>
              ) : null}
            </div>
            <div className="panel">
              <h2>Parent summary</h2>
              <textarea readOnly rows={12} value={progress?.summary || ""} />
              <button onClick={copySummary}>Copy summary</button>
            </div>
          </section>
        ) : null}
      </main>
    </div>
  );
}

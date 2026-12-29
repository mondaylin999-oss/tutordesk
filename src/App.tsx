import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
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

const TABS: { id: Tab; label: string; icon: ReactNode }[] = [
  { id: "dashboard", label: "Dashboard", icon: <IconGrid /> },
  { id: "students", label: "Students", icon: <IconUsers /> },
  { id: "attendance", label: "Attendance", icon: <IconCheck /> },
  { id: "scores", label: "Scores", icon: <IconScore /> },
  { id: "fees", label: "Fees", icon: <IconFee /> },
  { id: "progress", label: "Progress", icon: <IconChart /> },
];

async function api<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Request failed");
  return data as T;
}

function StatusPill({ status }: { status: string }) {
  return <span className={`pill ${status}`}>{status}</span>;
}

export default function App() {
  const [tab, setTab] = useState<Tab>("dashboard");
  const [menuOpen, setMenuOpen] = useState(false);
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

  function openTab(next: Tab) {
    setTab(next);
    setMenuOpen(false);
    setError("");
  }

  const chartData =
    progress?.scores?.map((score: Score) => ({
      date: score.date.slice(5),
      percent: Math.round((score.score / score.max_score) * 100),
      title: score.title,
    })) || [];

  const activeClass = classes.find((item) => item.id === selectedClass);
  const activeTab = TABS.find((item) => item.id === tab);

  return (
    <div className="shell">
      <aside className={menuOpen ? "rail open" : "rail"}>
        <div className="brand-lockup">
          <div className="brand-mark" aria-hidden="true">
            <svg viewBox="0 0 32 32" fill="none">
              <rect x="6" y="4" width="20" height="24" rx="3" fill="#1c2430" />
              <path d="M10 11h12M10 16h12M10 21h8" stroke="#c4512c" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </div>
          <div>
            <p className="brand">TutorDesk</p>
            <p className="sub">Attendance, scores, and fees for a private tutor.</p>
          </div>
        </div>
        <nav className="nav-list" aria-label="TutorDesk sections">
          {TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={tab === item.id ? "nav on" : "nav"}
              onClick={() => openTab(item.id)}
            >
              <span className="nav-icon">{item.icon}</span>
              {item.label}
            </button>
          ))}
        </nav>
        <div className="rail-foot">
          <p className="demo-chip">December 2026 demo batch</p>
          <button type="button" className="reset" onClick={resetDemo}>
            Restore demo data
          </button>
        </div>
      </aside>
      <div className="workspace">
        <header className="topbar">
          <button
            type="button"
            className="menu-toggle"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((open) => !open)}
          >
            {menuOpen ? "Close menu" : "Menu"}
          </button>
          <div className="topbar-copy">
            <div>
              <p className="eyebrow">Tutor operations</p>
              <h1>{activeTab?.label}</h1>
            </div>
            <p className="topbar-note">December 2026 demo batch. No login is required.</p>
          </div>
        </header>
        <main>
          {error ? <p className="banner error">{error}</p> : null}
          {notice ? <p className="banner notice">{notice}</p> : null}

          {tab === "dashboard" && dashboard ? (
            <section className="cards">
              <article className="metric">
                <span>Students</span>
                <strong>{dashboard.studentCount}</strong>
              </article>
              <article className="metric">
                <span>Classes</span>
                <strong>{dashboard.classCount}</strong>
              </article>
              <article className="metric warn">
                <span>Fees due</span>
                <strong>{dashboard.dueCount}</strong>
              </article>
              <article className="metric alert">
                <span>Fees overdue</span>
                <strong>{dashboard.overdueCount}</strong>
              </article>
              <article className="wide">
                <h2>Attendance at or below 75%</h2>
                {dashboard.lowAttendance.length === 0 ? (
                  <p className="empty">Every student is above 75%.</p>
                ) : (
                  <ul className="watch-list">
                    {dashboard.lowAttendance.map((item: any) => (
                      <li key={item.id}>
                        <span>{item.name}</span>
                        <strong>{item.attendanceRate}%</strong>
                      </li>
                    ))}
                  </ul>
                )}
              </article>
            </section>
          ) : null}

          {tab === "students" ? (
            <section className="split">
              <div className="panel">
                <h2>Add student</h2>
                <form onSubmit={addStudent}>
                  <label>
                    Student name
                    <input name="name" placeholder="Student name" required />
                  </label>
                  <label>
                    Grade
                    <input name="grade" placeholder="Grade" required />
                  </label>
                  <label>
                    Subjects
                    <input name="subjects" placeholder="Subjects" required />
                  </label>
                  <label>
                    Parent name
                    <input name="parent_name" placeholder="Parent name" required />
                  </label>
                  <label>
                    Parent phone
                    <input name="parent_phone" placeholder="Parent phone" />
                  </label>
                  <label>
                    Monthly fee
                    <input name="monthly_fee" type="number" placeholder="Monthly fee" required />
                  </label>
                  <label>
                    Class
                    <select name="class_id" defaultValue="">
                      <option value="">Assign a class</option>
                      {classes.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button type="submit">Save student</button>
                </form>
              </div>
              <div className="panel">
                <h2>Student list</h2>
                <div className="table-wrap">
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
                          <td>
                            <StatusPill status={student.fee.status} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>
          ) : null}

          {tab === "attendance" ? (
            <section className="split">
              <div className="panel">
                <h2>New session</h2>
                <form onSubmit={addSession}>
                  <label>
                    Class
                    <select name="class_id" required defaultValue={selectedClass || ""}>
                      {classes.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Date
                    <input name="date" type="date" defaultValue="2026-12-28" required />
                  </label>
                  <label>
                    Topic
                    <input name="topic" placeholder="Topic" required />
                  </label>
                  <button type="submit">Create session</button>
                </form>
                <div className="stack" style={{ marginTop: 18 }}>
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
                    <div className="mark-actions">
                      <button type="button" onClick={saveAttendance}>
                        Save attendance
                      </button>
                    </div>
                  </>
                ) : (
                  <p className="empty">Choose a class session to mark attendance.</p>
                )}
              </div>
            </section>
          ) : null}

          {tab === "scores" ? (
            <section className="split">
              <div className="panel">
                <h2>Log homework or quiz</h2>
                <form onSubmit={addScore}>
                  <label>
                    Student
                    <select name="student_id" required defaultValue={selectedStudent || ""}>
                      {students.map((student) => (
                        <option key={student.id} value={student.id}>
                          {student.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Type
                    <select name="kind" defaultValue="quiz">
                      <option value="homework">Homework</option>
                      <option value="quiz">Quiz</option>
                    </select>
                  </label>
                  <label>
                    Title
                    <input name="title" placeholder="Title" required />
                  </label>
                  <label>
                    Score
                    <input name="score" type="number" placeholder="Score" required />
                  </label>
                  <label>
                    Max score
                    <input name="max_score" type="number" placeholder="Max score" defaultValue={20} required />
                  </label>
                  <label>
                    Date
                    <input name="date" type="date" defaultValue="2026-12-28" required />
                  </label>
                  <button type="submit">Save score</button>
                </form>
              </div>
              <div className="panel">
                <h2>Recent scores</h2>
                <div className="table-wrap">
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
              </div>
            </section>
          ) : null}

          {tab === "fees" ? (
            <section className="panel">
              <h2>Fee tracker · {dashboard?.month}</h2>
              <div className="table-wrap fees-table">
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
                        <td>
                          <StatusPill status={row.current.status} />
                        </td>
                        <td className="history">
                          {row.history.map((item) => `${item.month}: ${item.status}`).join(" · ")}
                        </td>
                        <td>
                          {row.current.status !== "paid" ? (
                            <button type="button" className="btn" onClick={() => markPaid(row.student.id, row.current.month)}>
                              Mark paid
                            </button>
                          ) : (
                            "Paid"
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="fee-list">
                {fees.map((row) => (
                  <article className="fee-card" key={row.student.id}>
                    <div className="fee-card-top">
                      <div>
                        <strong>{row.student.name}</strong>
                        <small>₹{row.student.monthly_fee} / month</small>
                      </div>
                      <StatusPill status={row.current.status} />
                    </div>
                    <p className="history">
                      {row.history.map((item) => `${item.month}: ${item.status}`).join(" · ")}
                    </p>
                    {row.current.status !== "paid" ? (
                      <button type="button" className="btn" onClick={() => markPaid(row.student.id, row.current.month)}>
                        Mark paid
                      </button>
                    ) : (
                      <p className="paid-note">Paid</p>
                    )}
                  </article>
                ))}
              </div>
            </section>
          ) : null}

          {tab === "progress" ? (
            <section className="split">
              <div className="panel">
                <h2>Student progress</h2>
                <label>
                  Student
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
                </label>
                {progress ? (
                  <>
                    <div className="progress-meta">
                      <span className="stat-chip">Attendance {progress.attendanceRate}%</span>
                      <span className="stat-chip">
                        Trend {progress.trend >= 0 ? "+" : ""}
                        {progress.trend} pts
                      </span>
                      <span className="stat-chip">
                        Fee <StatusPill status={progress.fee.status} />
                      </span>
                    </div>
                    <div className="chart">
                      <ResponsiveContainer width="100%" height={240}>
                        <LineChart data={chartData}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#e3d6c4" />
                          <XAxis dataKey="date" stroke="#66707c" />
                          <YAxis domain={[0, 100]} stroke="#66707c" />
                          <Tooltip />
                          <Line type="monotone" dataKey="percent" stroke="#c4512c" strokeWidth={3} dot={{ r: 4 }} />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  </>
                ) : null}
              </div>
              <div className="panel">
                <h2>Parent summary</h2>
                <textarea readOnly rows={12} value={progress?.summary || ""} />
                <button type="button" onClick={copySummary} style={{ marginTop: 12 }}>
                  Copy summary
                </button>
              </div>
            </section>
          ) : null}
        </main>
      </div>
    </div>
  );
}

function IconGrid() {
  return (
    <svg viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <rect x="1.5" y="1.5" width="5.5" height="5.5" rx="1.2" stroke="currentColor" strokeWidth="1.4" />
      <rect x="9" y="1.5" width="5.5" height="5.5" rx="1.2" stroke="currentColor" strokeWidth="1.4" />
      <rect x="1.5" y="9" width="5.5" height="5.5" rx="1.2" stroke="currentColor" strokeWidth="1.4" />
      <rect x="9" y="9" width="5.5" height="5.5" rx="1.2" stroke="currentColor" strokeWidth="1.4" />
    </svg>
  );
}

function IconUsers() {
  return (
    <svg viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <circle cx="6" cy="5.2" r="2.2" stroke="currentColor" strokeWidth="1.4" />
      <path d="M2.2 13c.4-2.3 2-3.5 3.8-3.5S9.4 10.7 9.8 13" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      <circle cx="11.2" cy="5.6" r="1.7" stroke="currentColor" strokeWidth="1.4" />
      <path d="M10.4 9.6c1.5.2 2.6 1.2 3 3.1" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

function IconCheck() {
  return (
    <svg viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <rect x="2" y="2" width="12" height="12" rx="2.4" stroke="currentColor" strokeWidth="1.4" />
      <path d="M4.8 8.1 7 10.2 11.3 5.8" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function IconScore() {
  return (
    <svg viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M3 12.5V8.2M8 12.5V3.5M13 12.5V6.4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

function IconFee() {
  return (
    <svg viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <rect x="1.8" y="3.4" width="12.4" height="9.2" rx="1.8" stroke="currentColor" strokeWidth="1.4" />
      <path d="M1.8 6.4h12.4" stroke="currentColor" strokeWidth="1.4" />
      <circle cx="11.2" cy="9.6" r="1" fill="currentColor" />
    </svg>
  );
}

function IconChart() {
  return (
    <svg viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M2.4 11.6 6 8.2l2.5 2.1 5.1-5.4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M2 13.2h12" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

# TutorDesk

Private-tutor student, attendance, score, and fee manager. Built for **JustCodeIt**.

A tutor adds students and classes, marks attendance, records homework and quiz scores, tracks monthly fees, and copies a parent summary. Demo data is seeded on first start, so a reviewer can try the workflow immediately. There is no login.

## Run locally

Requirements: Node.js 22 or newer. The API uses Node's built-in SQLite module.

```bash
cd tutordesk
npm install
npm run dev
```

Open [http://127.0.0.1:5174](http://127.0.0.1:5174).

The API listens on [http://127.0.0.1:8788](http://127.0.0.1:8788). Vite proxies `/api` to that server.

### Production-style local run

```bash
npm install
npm run build
npm start
```

Open [http://127.0.0.1:8788](http://127.0.0.1:8788).

## Seeded demo data

On first start the server creates `data/tutordesk.db` from `data/seed.json` plus generated sessions, attendance, scores, and November/December 2026 fees.

The demo batch has 8 students, 3 classes, attendance history, quiz trends, and a mix of paid, due, and overdue fees.

Use **Restore demo data** in the sidebar to reset the database.

## Main workflow

1. Open **Dashboard** and note due fees, overdue fees, and students below 75% attendance.
2. Open **Students** and add a student, or review the seeded list.
3. Open **Attendance**, choose a class and session, change a mark, and save.
4. Open **Scores** and log a quiz. Then open **Progress**, pick the student, and check the trend chart.
5. Open **Fees** and mark a due or overdue fee as paid.
6. On **Progress**, copy the monthly parent summary.

## Idea PDF

Round 1 asks for a short idea PDF. This zip includes:

- `TutorDesk-idea.pdf`
- `TutorDesk-idea.md` (source)

## Limitations

- Data stays in a local SQLite file. It is not a hosted multi-user service.
- Currency is shown in rupees for the demo batch.
- No parent login. The tutor copies the summary and sends it themselves.

## GitHub Pages demo

The docs/ folder is a static copy of this app for GitHub Pages. It runs entirely in the browser. There is no Node or Python server on Pages.

The original server behavior is included in docs/static-api.js, with the seeded demo data. Requests the app would send to /api are handled in the page. Changes that the original app saved on the server are stored in this browser's localStorage, so they stay after a reload on the same browser and are not shared with anyone else. Asset paths are relative, so the demo works from https://mondaylin999-oss.github.io/tutordesk/docs/.

To publish it, set GitHub Pages to deploy from the main branch and the /docs folder. To try it locally, serve this repository folder with any static file server and open /docs/. Opening docs/index.html directly from disk may not load the scripts.

The source app at the repository root is unchanged and still runs with its own local server, as described above.

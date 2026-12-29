# TutorDesk: private-tutor attendance and fee manager

**Hackathon:** JustCodeIt  
**Round:** Idea PDF  
**Prototype:** included in this zip

## The problem

Private tutors who teach several students across subjects often track attendance, homework, test marks, and monthly fees in notebooks or chat threads. Records drift. A missed class is hard to prove. A parent asks for a progress note and the tutor rebuilds it from memory. Fees that are due or overdue sit in a separate list, or nowhere.

## Who faces it

- Private and home tutors
- Small tuition classes
- Parents who want a short monthly update
- Students preparing for board exams, where attendance and practice scores both matter

## How the idea helps

TutorDesk puts the tutor's week on one dashboard. The tutor can see who is at or below 75% attendance, which fees are due or overdue, and how a student's quiz scores are moving. After a class, attendance takes one screen. At month end, a parent summary is ready to copy.

## What we plan to build

1. Student and class list with subjects
2. Attendance marking per session, with attendance rate
3. Homework and quiz score log, with a trend chart
4. Fee tracker: monthly amount, paid / due / overdue, payment history
5. Monthly parent summary as copyable text
6. Seeded demo data so reviewers can try the product immediately

## Prototype in this zip

The prototype is a local web app: React dashboard, Express API, and SQLite. It needs no paid service and no login. Run instructions are in `README.md`.

## Why this fits JustCodeIt

JustCodeIt asks for an open problem with a clear user and a working core workflow. TutorDesk is an operations tool for tutors. Reviewers can add a student, mark attendance, record a score, update a fee, and copy a parent note without creating an account.

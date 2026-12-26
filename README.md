# School ERP Secure

A standalone, lightweight School ERP + multilingual learning suite (**React + Vite** + **Node.js/Express** + **SQLite**), inspired by Frappe Education + `school-learning-v2`, built with strong role-based security out of the box.

## Security Features Included
- **Password Hashing:** `scrypt` with per-user random salt and `timingSafeEqual` verification (`node:crypto`).
- **Session Auth:** Signed JWT stored in **`HttpOnly` + `SameSite=Strict`** cookies (`Secure` when `NODE_ENV=production`).
- **Role-Based Access Control (RBAC):** `Admin`, `Teacher`, `Student`, and `Parent`:
  - Self-registration is strictly locked to the `Student` role.
  - Students can only view/pay their own records; Parents only view their linked child's records.
  - Only `Admin` / `Teacher` can mark attendance, record grades, review admissions, or manage learning items.
- **Anti-Cheat Answer Checking:** `GET /api/learning/items` never sends `correct_option` to students; answers are checked server-side via `POST /api/learning/check-answer`.
- **Web Hardening:** `helmet` (CSP & security headers), strict `cors`, rate limiting (`express-rate-limit`), parameterized SQL queries (`node:sqlite`), and generic error responses (no stack traces leaked).

## Run on Localhost
```powershell
cd "f:\KinetiQ_Studioss\School-ERP-Secure\backend"
npm install
npm start
```
Then open **`http://localhost:4000`** (serves both the built React frontend and API from a single port!).

*(For frontend hot-reload during development, also run `cd frontend && npm run dev` and open `http://localhost:5173`.)*

## Demo Logins (Localhost)
| Role | Email | Password |
|---|---|---|
| **Admin** | `admin@school.local` | `Admin@123` |
| **Teacher** | `teacher@school.local` | `Teacher@123` |
| **Student** | `student@school.local` | `Student@123` |
| **Parent** | `parent@school.local` | `Parent@123` |

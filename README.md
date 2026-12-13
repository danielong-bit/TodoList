# QuietDesk Todo

QuietDesk is a personal to-do workspace with a calendar, focus tools, evening review, finance tracking, and a desktop companion.

## Work locally

1. Install Node.js 22.12 or newer. On Windows, double-click `Open-QuietDesk.cmd`. Keep the console open while using QuietDesk.
2. For a development checkout, run `npm ci`, then `npm run dev`, and open `http://127.0.0.1:3000`.
3. Run `npm test`, `npm run lint`, and `npm run build` to verify changes.

The app starts with no preloaded tasks, balances, transactions, or weekly bills. Categories and reusable routine templates are included. This repo contains source only, not a running public service or exported user records.

## Everyday workflow

- **今日重点** shows overdue deadlines, tasks due today, today's plan and unfinished carryovers without listing the same task twice. Choose a task to jump to its original date and status.
- Quick capture understands examples such as `Call workshop tomorrow 3:30pm due:12/20 #car` and `明天交文件 下午3点半`. Planned dates and hard deadlines are separate.
- Local changes take precedence over a sync response that started before they were made. If the saved workspace can't be read, the app preserves its original bytes instead of replacing them with a blank workspace.

## Optional connections

- Gemini helpers use the server-only `GEMINI_API_KEY` (see `.env.example`).
- Browser Google Drive sync needs Firebase Auth with Google sign-in on your own project and the `VITE_FIREBASE_*` values. Electron and Android sign-in additionally need their own configured Google OAuth clients.
- Use `start-edge-app.bat` after starting the local server if you want a dedicated browser window. Desktop packaging notes are in [README-WINDOWS.md](README-WINDOWS.md).

The local server intentionally binds to loopback. Its workspace routes are designed for personal local use; don't publish that server to the Internet without adding proper authentication and data isolation.

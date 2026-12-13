# QuietDesk Todo

QuietDesk is a personal to-do workspace with a calendar, focus tools, evening review, finance tracking, and a desktop companion.

## Work locally

1. Install a Node.js version supported by Vite and run `npm install`.
2. Run `npm run dev` and open `http://127.0.0.1:3000`.
3. Use `npm run lint` for type checking and `npm run build` for a frontend build.

The app starts with no preloaded tasks, balances, transactions, or weekly bills. Categories and reusable routine templates are included. This repo contains source only, not a running public service or exported user records.

## Optional connections

- Gemini helpers use the server-only `GEMINI_API_KEY` (see `.env.example`).
- Browser Google Drive sync needs Firebase Auth with Google sign-in on your own project and the `VITE_FIREBASE_*` values. Electron and Android sign-in additionally need their own configured Google OAuth clients.
- Use `start-edge-app.bat` after starting the local server if you want a dedicated browser window. Desktop packaging notes are in [README-WINDOWS.md](README-WINDOWS.md).

The local server intentionally binds to loopback. Its workspace routes are designed for personal local use; don't publish that server to the Internet without adding proper authentication and data isolation.

# CausalStream Web

React + TypeScript frontend for CausalStream. This directory is an independent repository; it calls the Backend REST and WebSocket APIs, never the AI service directly.

Deployment on Vercel: [DEPLOY_VERCEL.md](DEPLOY_VERCEL.md).

## Run locally

Requirements: Node.js and npm. From this directory:

```bash
npm ci
cp .env.example .env.local
npm run dev
```

Set `VITE_API_BASE_URL` in `.env.local` to the Backend origin, for example `http://127.0.0.1:8000`. The WebSocket URL is derived from that origin. Open the URL printed by Vite (normally `http://127.0.0.1:5173`).

Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` from the same Supabase project as Backend to sign in. For isolated local development only, set `VITE_AUTH_MODE=disabled` and Backend `AUTH_MODE=disabled`. Never put a Supabase service role key in a `VITE_` variable.

For the Mac Backend migration, keep the frontend on `https://happybeans.cloud` and set `VITE_API_BASE_URL=https://api.happybeans.cloud`, `VITE_AUTH_MODE=local` on Vercel. Redeploy after changing these build-time variables. Local authentication uses a secure, HttpOnly Backend cookie; the browser sends it to the API over HTTPS/WSS. The Backend must allow the exact frontend origin with credentials. Self-registration and password reset appear only after SMTP is configured on the Backend.

## Verify

```bash
npm run build
npm test -- --run
```

The LIVE page supports camera, local video and YouTube tab capture. A YouTube iframe is only a player; to send frames to AI, open the video in a separate tab and select that tab in the browser's share dialog. The Backend and AI service must already be running for LIVE analysis.

LIVE and Video pages load the seven-model catalog from Backend and require a model choice before analysis. Models whose checkpoint files are absent are disabled. Capture cadence comes from the selected session's `frame_interval_ms`, and PBL6 chapter events appear in the timeline and session history. Demo remains available without model files. Only one distinct real model can have active sessions on the AI Service at a time.

Windows PowerShell setup from this frontend repository:

```powershell
npm ci
Copy-Item .env.example .env.local
npm run dev
```

`node_modules`, build output and local `.env` files are intentionally excluded from Git. Copy `.env.example` for each deployment environment.

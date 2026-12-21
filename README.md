# Krikbuzz Live — AI-Powered Real-Time Cricket Match Centre

Krikbuzz Live is a full-stack, real-time cricket match centre featuring an always-live T20 simulator, native WebSockets with race-condition-safe replay, over-by-over fan predictions with live leaderboards, AI-moderated fan chat, grounded AI match Q&A, and PWA support.

## Tech Stack
- **Frontend**: React 18, Vite, TypeScript, Tailwind CSS, React Router, TanStack Query, Recharts, Lucide Icons
- **Backend**: Node.js, Express, TypeScript, `ws` (native WebSockets), JWT, bcrypt, Zod
- **Database & Scaling**: MongoDB (Mongoose), Redis (Pub/Sub, leader lock, rate limiting)
- **AI**: Google Gemini / Groq with deterministic fallback

## Quick Start
1. Copy `.env.example` to `.env` and configure `MONGODB_URI`, `JWT_SECRET`, and optionally `REDIS_URL`, `GEMINI_API_KEY` / `GROQ_API_KEY`.
2. Install dependencies:
   ```bash
   npm install
   ```
3. Build shared types and start dev servers:
   ```bash
   npm run build --workspace=shared
   npm run dev
   ```
4. Create an admin user:
   ```bash
   npm run create-admin --workspace=server
   ```

## Testing
- Unit tests: `npm test`
- 50-client WebSocket load test: `npm run test:ws`

## Docker (2 Backend Instances + Mongo + Redis)
```bash
docker compose up --build
```

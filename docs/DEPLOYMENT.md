# Deployment Guide — Vercel (Frontend) & Render (Backend)

## 1. Backend on Render (Always-Running Web Service)
1. Go to [Render](https://render.com) -> **New +** -> **Web Service** (or **Blueprint** using `render.yaml`).
2. Connect your GitHub repo: `narasapuvishnu/Krikbuzz-Live`.
3. Configure:
   - **Build Command**: `npm install --include=dev && npm run build --workspace=shared && npm run build --workspace=server`
   - **Start Command**: `node server/dist/index.js`
   - **Health Check Path**: `/api/health`
4. Set Environment Variables:
   - `NODE_ENV=production`
   - `MONGODB_URI=<your-mongodb-atlas-uri>`
   - `REDIS_URL=<your-redis-url-or-leave-empty>`
   - `JWT_SECRET=<strong-random-secret>`
   - `CLIENT_URL=https://<your-vercel-domain>.vercel.app`
   - `AI_PROVIDER=gemini` (or `groq`)
   - `GEMINI_API_KEY=<your-key>`
   - `GROQ_API_KEY=<your-key>`
5. Deploy and note your Render URL (e.g. `https://krikbuzz-live-server.onrender.com`).

> **Note**: Use an always-on Render plan (e.g. Starter) so the live simulator and WebSocket hub do not sleep.

## 2. Frontend on Vercel
1. Go to [Vercel](https://vercel.com) -> **Add New Project** -> Import `narasapuvishnu/Krikbuzz-Live`.
2. Configure:
   - **Root Directory**: `client`
   - **Framework Preset**: `Vite`
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist`
3. Set Environment Variables:
   - `VITE_API_BASE_URL=https://krikbuzz-live-server.onrender.com`
   - `VITE_WS_URL=wss://krikbuzz-live-server.onrender.com/ws`
4. Deploy. Update `CLIENT_URL` on Render to your final Vercel URL if needed.

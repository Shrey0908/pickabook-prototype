# Pickabook Personalizer Prototype

## What it does
Upload a child's photo → backend personalizes the provided illustration template by inserting a stylized face into it. Preferred path is Replicate IP-Adapter face inpaint; OpenAI Images is kept only as a prompt-only fallback.

## Tech
- Frontend: React (Vite)
- Backend: Node.js (Express)
- AI: Replicate IP-Adapter face inpaint (pinned version), OpenAI Images fallback

## Architecture
```mermaid
flowchart LR
  U[User] --> UI[React UI]
  UI -->|POST /api/personalize (photo + prompt)| API[Node Backend]
  API -->|face insert| R[Replicate IP-Adapter]
  API -. fallback .-> O[OpenAI Images (prompt-only)]
  UI -->|GET /api/personalize/:id (poll)| API
  API --> UI
  UI --> OUT[Personalised Illustration]
```

## Environment
Create `server/.env`:
```
PORT=3001
TEMPLATE_PATH=../assets/illustration.png
REPLICATE_API_TOKEN=YOUR_REPLICATE_TOKEN           # must have credit
REPLICATE_MODEL_VERSION=b199f118e2133894551cc59ff0777276e275cf64e9e8e0369ca6c4c599097890
# Optional fallback
OPENAI_API_KEY=YOUR_OPENAI_KEY
OPENAI_IMAGE_MODEL=gpt-image-1
```

Create `client/.env`:
```
VITE_API_BASE=http://localhost:3001
```

## Run locally
```
cd server && npm install
cd ../client && npm install
# start backend
cd ../server && npm start
# start frontend
cd ../client && npm run dev
```

## API
- `POST /api/personalize` (multipart/form-data)
  - `photo` (file, required) — face image
  - `prompt` (string, optional)
  - `strength` (number, optional; used by Replicate)
  - Returns `{ predictionId, status }`
- `GET /api/personalize/:id`
  - Returns `{ id, status, outputUrl, error }`

## Notes for submission
- Model choice: Replicate IP-Adapter face inpaint (pinned version) for face insertion into the provided illustration. OpenAI Images kept as a prompt-only fallback.
- Limitations: Replicate requires credit; OpenAI fallback ignores the face. In-memory store for OpenAI results (no persistence). Minimal auth/rate limiting.
- v2 improvements: Add a secondary face-conditioned provider (or self-host InstantID/ControlNet) to remove the prompt-only fallback; persist predictions/outputs; add auth/rate limiting; style presets and mask controls; deploy backend (Vercel/AWS) and frontend (Vercel); add tests/CI.

## Deploy to GitHub
1) Ensure `.env` files are ignored (add to `.gitignore`).
2) `git add . && git commit -m "Add face personalization with Replicate"`
3) `git remote add origin <your-repo-url>` (if not set)
4) `git push origin main`

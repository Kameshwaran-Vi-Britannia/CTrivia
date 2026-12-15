# Trivia Arena

A responsive trivia game where players pick a topic, difficulty and number of questions, and an LLM generates fresh multiple-choice questions every time.

**Live demo: https://c-trivia-kappa.vercel.app**

Built as a club showcase project for AI API usage and cloud engineering.

## Features
- Email and Google sign-in with Firebase Authentication
- AI-generated questions on any topic, with a score screen at the end
- Each player's game history is saved in Firestore
- Loading, offline, timeout and error states are handled
- Responsive and keyboard-accessible

## Architecture
```
Browser (Vite, vanilla JS)
  |-- Firebase Auth: sign in, returns an ID token
  |-- Firestore: scores and history (owner-only rules)
  '-- POST /api/generate-questions (Vercel serverless function)
         |-- verifies the Firebase ID token
         |-- validates input and rate-limits per user
         '-- calls the LLM provider, then validates the JSON it returns
```

## Security design
- The LLM API key lives only in Vercel server-side environment variables. The browser never calls the LLM provider directly.
- Every question request needs a verified Firebase login.
- Inputs are validated and each user is rate-limited. The limit is in-memory, so it is best-effort on serverless hosting.
- Generated content is treated as untrusted. It is schema-checked and shown as plain text, never as HTML.
- Firestore rules let each user read and write only their own records.
- No service-account keys or other privileged secrets are in the repo.

### Public vs. secret settings
| Setting | Type |
|---|---|
| `VITE_FIREBASE_*` (API key, auth domain, project ID, app ID) | Public identifiers. They are visible in the browser by design, and the security rules protect the data. |
| `LLM_API_KEY` | **Secret.** Server-only, stored in the Vercel dashboard, never committed. |
| `LLM_BASE_URL`, `LLM_MODEL` | Server-side configuration |

## Tech stack
Vite, vanilla JavaScript, Firebase Authentication, Cloud Firestore, Vercel serverless functions, and any OpenAI-compatible LLM API (this deployment uses Groq).

## Run locally
1. `npm install`
2. Copy `.env.example` to `.env.local` and fill in the values. Never commit `.env.local`.
3. `npx vercel dev`

## Deploy
1. Create a Firebase project and a web app. Enable Email/Password and Google sign-in, and create Firestore in production mode.
2. Publish `firestore.rules` in the Firestore Rules tab.
3. Push the repo to GitHub and import it into Vercel.
4. In Vercel, add the environment variables from `.env.example`. Mark `LLM_API_KEY` as Sensitive.
5. Add your Vercel domain under Firebase Authentication > Settings > Authorized domains.

## Known limitations
- Scores are written from the browser, so this suits a club game, not a competitive public leaderboard.
- The rate limit is per serverless instance. Set a spend cap at your LLM provider for real cost protection.
- Not included: Content-Security-Policy, App Check, email verification.

## Author
Built by YOUR NAME for the YOUR CLUB NAME club.

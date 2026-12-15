# Trivia Arena

AI-generated multiple-choice trivia. Players sign in, pick a topic, difficulty and length, play, and see their score and history.
Built to show **AI API usage + cloud engineering**: Firebase Auth, Firestore with security rules, and a serverless function that keeps the LLM key off the browser.

## Architecture

```
Browser (Vite, vanilla JS)
  |-- Firebase Auth (sign-in)                  -> ID token
  |-- POST /api/generate-questions + Bearer token
  |       Vercel serverless function:
  |         1 verify Firebase ID token (Google public keys, no admin credentials)
  |         2 per-user rate limit
  |         3 validate topic / difficulty / count
  |         4 call LLM provider (key from server env, 25s timeout)
  |         5 validate output schema -> JSON
  '-- Firestore: users/{uid}/games/{id}        (rules: owner-only, validated fields)
```

The browser never contacts the LLM provider. Generated text is rendered with `textContent`, never HTML.

## Public config vs. secrets

| Value | Where | Secret? |
|---|---|---|
| `VITE_FIREBASE_*` (API key, auth domain, project ID, app ID) | Browser bundle | **No.** Public identifiers. Protected by Auth + Firestore rules. |
| `FIREBASE_PROJECT_ID` | Server env | No, but kept server-side for token verification |
| `ANTHROPIC_API_KEY` | Server env only | **Yes.** Never prefix with `VITE_`. |
| Service account / Admin SDK JSON | **Not used.** Do not add one. | Yes |

## Setup

1. **Firebase:** create a project at console.firebase.google.com, add a **Web app**, copy its config.
2. **Auth:** Build > Authentication > Sign-in method: enable **Email/Password** and **Google**. Under Settings > Authorized domains, add your Vercel domain after deploying.
3. **Firestore:** Build > Firestore Database > create in **production mode** (not test mode).
4. **Deploy rules:** `npm i -g firebase-tools && firebase login && firebase use <project-id> && firebase deploy --only firestore:rules`
5. **LLM key:** create an API key with your provider and set a monthly spend limit in its dashboard.

## Run locally

```bash
npm install
cp .env.example .env.local     # fill in real values; .env.local is git-ignored
npm i -g vercel
npm run dev                    # vercel dev: serves the UI and /api together
```
`npm run dev:ui` runs the UI only (no `/api`, so games cannot start).

## Deploy (GitHub + Vercel)

1. `git init && git add . && git commit -m "Trivia Arena"` then push to a new GitHub repo. Run `git status` first and confirm no `.env*` file besides `.env.example` is staged.
2. vercel.com > Add New Project > import the repo (Vite is auto-detected).
3. Project Settings > **Environment Variables**: add all variables from `.env.example` (Production and Preview). Mark `ANTHROPIC_API_KEY` as **Sensitive**.
4. Deploy, then add the Vercel domain to Firebase Authorized domains.

Netlify: the UI deploys as-is, but the function must be rewritten to Netlify's `netlify/functions` handler format (the logic in `api/_lib` is reusable). Not included here.

## Security notes and limits

- **Rate limiting is in-memory**: each serverless instance has separate memory and resets on cold start, so limits are approximate. The real cost cap is your provider's spend limit. For strict limits use Upstash Redis or Vercel KV.
- Token verification checks signature, issuer, audience and expiry, **not revocation**.
- Scores are written by the browser, so a determined player can submit a fake score to their *own* history (rules enforce shape and `score <= total`, not honesty). Fine for a club game; a leaderboard would need server-side scoring.
- Not included: Content-Security-Policy (needs tuning for Google sign-in), App Check, email verification. Good next steps.

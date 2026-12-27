# Sadhya — Production Security Closure Runbook

**Base commit:** `main` (`e96bd50fb1cee60a8b0cc2ef08da5b225fd6f187`, post PR #28)  
**Zero secret values belong in this file or in Git.** Execute every live step only during an approved maintenance window.

---

## 1. GitHub Private Repository Migration (Do NOT Break `sadhya-vm`!)

> **Critical order:** `sadhya-vm` currently pulls anonymously over HTTPS with **no** Git credentials or deploy key. Flipping the repository to `PRIVATE` **before** adding a deploy key breaks `redeploy.sh`.

1. On `sadhya-vm` (as `ubuntu`):
   ```bash
   ssh-keygen -t ed25519 -C "sadhya-vm-readonly-deploy" -f ~/.ssh/sadhya_deploy_ed25519 -N ""
   cat ~/.ssh/sadhya_deploy_ed25519.pub
   ```
2. Add the public key in GitHub: **Repo Settings → Deploy keys → Add deploy key** (leave **Allow write access** unchecked — read-only).
3. Configure SSH host alias in `/home/ubuntu/.ssh/config` (`chmod 600`):
   ```sshconfig
   Host github.com
     HostName github.com
     User git
     IdentityFile /home/ubuntu/.ssh/sadhya_deploy_ed25519
     IdentitiesOnly yes
   ```
4. Switch `/var/www/sadhya` remote and verify **before** changing visibility:
   ```bash
   cd /var/www/sadhya
   git remote set-url origin git@github.com:kaditya125/scholarly.git
   git ls-remote origin main
   ```
5. Switch GitHub repo visibility from **`PUBLIC` → `PRIVATE`** (Settings → General → Danger Zone).
6. Re-verify `git ls-remote origin main` succeeds on `sadhya-vm`.
7. Submit the GitHub Support history-purge ticket for cached pre-rewrite SHAs and enable **Push Protection**.

---

## 2. Configure the 3 Missing Webhook Secrets on `sadhya-vm` (Deploy Blocker!)

PR #28 fails closed (`503` / `401`) when these are unset in `/var/www/sadhya/backend-firestore/.env` (`chmod 600`):

| Env Var | Where to Obtain / Generate | Portal Match Required | Verification Command (Post-Deploy) |
| --- | --- | --- | --- |
| `WHATSAPP_WEBHOOK_VERIFY_TOKEN` | Generate: `openssl rand -hex 32` | Meta Developer Portal → WhatsApp → Configuration → Verify Token | `curl -si "https://sadhya.app/api/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=<TOKEN>&hub.challenge=ping123"` → `200 ping123`; wrong token → `403` |
| `APP_SECRET` | Copy Meta App Secret (App Settings → Basic) | Same Meta app issuing `X-Hub-Signature-256` | Unsigned `POST /api/webhooks/whatsapp` → `401` (not `503`!) |
| `HMS_WEBHOOK_SECRET` | Copy/set signing secret (100ms Dashboard → Developers → Webhooks) | Same secret in 100ms webhook header config (`x-100ms-signature` / `x-100ms-key`) | Unsigned `POST /api/webhooks/100ms` → `401` (not `503`!) |

*(Confirmed mount prefix: `/api/webhooks/whatsapp` and `/api/webhooks/100ms` via `backend-firestore/src/routes/index.ts:116` and rawBody check in `backend-firestore/src/server.ts:91`.)*

---

## 3. Credential Rotation Order & `runtime_secrets` Override Trap

Before rotating any key, inspect Firestore **`runtime_secrets`** (via Admin Settings UI — database ID **`default`**) to identify active overrides. `getSecret()` checks **`runtime_secrets` BEFORE `.env`** for these **11 keys**:

`GROQ_API_KEY`, `GEMINI_API_KEY`, `PINECONE_API_KEY`, `QDRANT_API_KEY`, `COHERE_API_KEY`, `TAVILY_API_KEY`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`.

Rotation sequence:
1. Back up `/var/www/sadhya/backend-firestore/.env` off-repo (`chmod 600`).
2. **Identity & Cloud:** Firebase Admin Service Account (`FIREBASE_PRIVATE_KEY` / `GOOGLE_APPLICATION_CREDENTIALS` / `vertex-sa.json`) → verify `/health/ready` (`firestore: true`) + Auth token verification → **disable & delete** old key.
3. **Google / AI keys:** `GEMINI_API_KEY` + GCP SA-bound key (Alerts #1, #7, #8), `YOUTUBE_API_KEY` (Alert #9 — now read from `env.YOUTUBE_API_KEY` by `youtube.service.ts`), `GROQ_API_KEY` (Alerts #4, #6), `COHERE_API_KEY` (Alert #5), `PINECONE_API_KEY`, `TAVILY_API_KEY`, `NVIDIA_API_KEY`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`. Update `.env` **and** clear/update any `runtime_secrets` override.
4. **Firebase Web API key (Alerts #2, #3):** Apply HTTP referrer restrictions (`https://sadhya.app/*`, `https://www.sadhya.app/*`) + API restrictions in GCP Console. Move hardcoded copies out of `admin-dashboard/src/lib/firebase.ts` and the 6 local diagnostic scripts.
5. **Qdrant & Redis:** Rotate `QDRANT_API_KEY` alongside Qdrant server config + `runtime_secrets`; rotate `REDIS_URL` / `REDIS_TOKEN` and confirm BullMQ/EventBus reconnect cleanly.
6. **Ops, Live Video, Payments, Email:** Rotate `CRON_SECRET` (update caller together), `HMS_ACCESS_KEY`/`HMS_SECRET`, `RAZORPAY_KEY_ID`/`RAZORPAY_KEY_SECRET`/`RAZORPAY_WEBHOOK_SECRET` (verify **test mode** only; update `runtime_secrets` too), and `ZEPTO_API_KEY`/`SMTP_PASS`.
7. **Close GitHub Alerts #1–#9** as `Revoked` **only after** provider-side revocation is confirmed.

---

## 4. `SECRETS_ENCRYPTION_KEY` Safe Re-Encryption Migration

> **NEVER overwrite `SECRETS_ENCRYPTION_KEY` directly in `.env`.** Doing so leaves every Firestore `runtime_secrets` doc undecryptable.

During a brief maintenance window (pause admin secret edits):
1. Generate a new 32-byte key (64 hex chars): `openssl rand -hex 32`
2. Run **dry-run** first (zero writes; keys passed via env vars only, never CLI flags):
   ```bash
   cd /var/www/sadhya/backend-firestore
   OLD_SECRETS_ENCRYPTION_KEY="<current-64-hex>" \
   NEW_SECRETS_ENCRYPTION_KEY="<new-64-hex>" \
     ./node_modules/.bin/tsx src/scripts/rotateSecretsEncryptionKey.ts
   ```
3. Confirm output reports expected `wouldRotate` count and zero errors, then commit atomically in one Firestore batch:
   ```bash
   OLD_SECRETS_ENCRYPTION_KEY="<current-64-hex>" \
   NEW_SECRETS_ENCRYPTION_KEY="<new-64-hex>" \
     ./node_modules/.bin/tsx src/scripts/rotateSecretsEncryptionKey.ts --apply
   ```
4. Only after exit code `0`, update `SECRETS_ENCRYPTION_KEY` in `.env` to the NEW key and restart `sadhya-api`.
5. Confirm boot logs show `runtimeSecrets: loaded N stored override(s)` with **zero** decrypt errors.
6. Keep the offline backup of the old key for 24–48h, then destroy securely.

---

## 5. Remaining Gates Before Deploying Merged `main`

1. Review & merge the security-closure PR (`youtube.service.ts`, `FeedbackModal.tsx`, `rotateSecretsEncryptionKey.ts`, Firestore Emulator suite, Nginx package, this runbook).
2. Confirm Firestore Emulator test suite result (`backend-firestore/tests/firestore/README.md`) and deploy `firestore.rules.proposed` → `backend-firestore/firestore.rules` to `schaolarly` (both `default` and `(default)` DBs).
3. Apply `backend-firestore/deploy/nginx/README.md` (backup → `sudo nginx -t` → `sudo systemctl reload nginx`).
4. Confirm all 3 missing webhook env vars are populated on `sadhya-vm` and rotated keys are in place.
5. Deploy manually via `bash /var/www/sadhya/backend-firestore/deploy/redeploy.sh` (verify `/health/ready`, `https://sadhya.app/`, webhook `401`/`200` checks, `PATCH` CORS preflight, and Razorpay test-mode checkout).
6. Confirm `sadhya-vm` local `backend-firestore/.env` (`chmod 600`) and `frontend/.env` (`VITE_*` only, no backend secrets).

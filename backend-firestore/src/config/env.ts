import { z } from 'zod';
import dotenv from 'dotenv';

// Load environment variables from .env file if present
dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.string().default('8080'),
  
  // Firebase Configuration
  FIREBASE_PROJECT_ID: z.string().optional(),
  FIREBASE_CLIENT_EMAIL: z.string().email().optional(),
  FIREBASE_PRIVATE_KEY: z.string().optional(),
  GOOGLE_APPLICATION_CREDENTIALS: z.string().optional(),
  FIREBASE_STORAGE_BUCKET: z.string().optional(),
  
  // AI Keys
  GEMINI_API_KEY: z.string().min(1, "GEMINI_API_KEY is required for the genai provider"),
  GROQ_API_KEY: z.string().optional(),
  NVIDIA_API_KEY: z.string().optional(),
  GROQ_MODEL: z.string().optional(),
  GEMINI_MODEL: z.string().optional(),
  // Global AI kill switch: set AI_DISABLED=true to make every AI/embedding call fail fast
  // (zero token spend) without removing API keys. Requires a restart to toggle.
  AI_DISABLED: z.string().optional(),
  // RAG & Tools
  // NOTE: API keys are intentionally NOT defaulted. They must be provided via the
  // environment (.env / secret manager). Previously-committed default keys were removed
  // and must be rotated. Services degrade gracefully when a key is absent.
  PINECONE_API_KEY: z.string().optional(),
  PINECONE_INDEX_NAME: z.string().default('edtech-ai-rag'),
  PINECONE_NAMESPACE: z.string().default('production'),

  // ── Vector store selection ──────────────────────────────────────────────────────────────
  // Defaults to qdrant for all ingestion, indexing, and retrieval. Both backends stay
  // installed and usable side by side; flipping this to 'pinecone' enables instant rollback.
  VECTOR_STORE: z.enum(['pinecone', 'qdrant']).default('qdrant'),
  // Loopback by default. Qdrant has no authentication until an API key is configured, so a
  // default of 0.0.0.0 would publish the entire corpus to anyone who found the port.
  QDRANT_URL: z.string().default('http://127.0.0.1:6333'),
  QDRANT_API_KEY: z.string().optional(),

  // ── Pinecone -> Qdrant migration ────────────────────────────────────────────────────────
  // The Starter plan caps monthly data egress, and exceeding it refuses reads account-wide —
  // user-facing retrieval included, not just batch jobs. The migration tracks what it has
  // pulled and stops cleanly at this ceiling rather than discovering the limit by hitting it.
  PINECONE_MIGRATION_MAX_BYTES: z.coerce.number().default(700 * 1024 * 1024),
  PINECONE_MIGRATION_BATCH_SIZE: z.coerce.number().default(100),
  PINECONE_MIGRATION_CHECKPOINT: z.string().default('./.migration/pinecone-to-qdrant.json'),
  TAVILY_API_KEY: z.string().optional(),
  COHERE_API_KEY: z.string().optional(),
  YOUTUBE_API_KEY: z.string().optional(),

  // Encrypts admin-rotated API-key overrides at rest in Firestore (runtime_secrets — see
  // services/runtimeSecrets.service.ts). 64 hex characters (32 bytes), generated
  // once per deployment and never itself manageable through that feature. Absent means the
  // feature degrades to read-only: existing keys keep working from .env exactly as before,
  // an admin just can't rotate one through the Settings page yet.
  SECRETS_ENCRYPTION_KEY: z.string().optional(),
  
  /*
   * Caching / queues.
   *
   * These are TWO DIFFERENT ADDRESSES for the same Upstash database, and they are not
   * interchangeable:
   *   REDIS_URL      rediss://…upstash.io:6379  — the RESP protocol endpoint. BullMQ and the
   *                                               EventBus speak this. Not fetchable over HTTP.
   *   REDIS_REST_URL https://…upstash.io        — the REST endpoint. The cache tier speaks this,
   *                                               with REDIS_TOKEN as a bearer token.
   * Both are shown on the same page of the Upstash console. Passing the first where the second
   * belongs produces a cache that fails every request silently — see cache.service.ts.
   */
  REDIS_URL: z.string().optional(),
  REDIS_REST_URL: z.string().optional(),
  REDIS_TOKEN: z.string().optional(),

  // Security / Ops
  CRON_SECRET: z.string().optional(),
  CORS_ORIGINS: z.string().optional(), // comma-separated allowlist of origins for production CORS

  // Teacher verification.
  //
  // When 'true', a newly created teacher profile is assigned 'approved' immediately instead of
  // 'pending', so a development environment is not blocked behind a review queue that has no
  // reviewer. It is opt-in by ABSENCE-IS-FALSE: unset, empty, or any value other than the exact
  // string 'true' leaves auto-approval OFF, which makes the production default safe by default
  // rather than by remembering to set it.
  //
  // An auto-approval still writes a verification audit event attributed to the system, so it is
  // always distinguishable from a genuine review. The UI must key "verified" off the status
  // itself (isVerifiedStatus), never off this flag.
  TEACHER_AUTO_APPROVE: z.string().optional(),
  
  // Payments
  RAZORPAY_KEY_ID: z.string().optional(),
  RAZORPAY_KEY_SECRET: z.string().optional(),
  RAZORPAY_WEBHOOK_SECRET: z.string().optional(),

  // RazorpayX / Route (Phase 3K — automated teacher payouts). A SEPARATE product from the
  // RAZORPAY_* keys above, with its own onboarding and a business-entity prerequisite. Reading
  // these unset is expected and correct right now — see services/payout/PayoutProvider.ts.
  RAZORPAYX_KEY_ID: z.string().optional(),
  RAZORPAYX_KEY_SECRET: z.string().optional(),
  RAZORPAYX_ACCOUNT_NUMBER: z.string().optional(),

  // 100ms (Phase 3M — live classes, TESTING vendor). App Access Key + App Secret from the
  // project's Developer dashboard; the server SDK mints its own management tokens from these,
  // never a manually-copied one. HMS_TEMPLATE_ID and the role names must match what's actually
  // configured in the 100ms dashboard's Templates section — see HundredMsProvider.ts.
  HMS_ACCESS_KEY: z.string().optional(),
  HMS_SECRET: z.string().optional(),
  HMS_TEMPLATE_ID: z.string().optional(),
  HMS_TEACHER_ROLE: z.string().default('teacher'),
  HMS_STUDENT_ROLE: z.string().default('student'),
  // The template's subdomain (100ms dashboard → Templates → Room Links) — join URLs are
  // https://<subdomain>.app.100ms.live/meeting/<room-code>. Required for a room-code join link
  // to resolve to anything; see HundredMsProvider.ts#buildJoinUrl.
  HMS_SUBDOMAIN: z.string().optional(),
  HMS_WEBHOOK_SECRET: z.string().optional(),
  
  // Video and Veo Models
  GROK_VERTEX_PROJECT: z.string().optional(),
  VEO_LOCATION: z.string().optional(),
  VEO_MODEL: z.string().optional(),
  VEO_OUTPUT_BUCKET: z.string().optional(),
  GROK_SA_KEY_FILE: z.string().optional(),
  GROK_MODEL: z.string().optional(),
  VIDEO_LESSON_SCENES: z.string().optional(),
  VIDEO_LESSON_DAILY_LIMIT: z.string().optional(),
  VEO_ENABLED: z.string().optional(),

  // Vertex AI routing — when true, Gemini/embedding calls go through Vertex.
  GOOGLE_GENAI_USE_VERTEXAI: z.string().optional(),
  GOOGLE_VERTEX_PROJECT: z.string().optional(),
  GOOGLE_VERTEX_LOCATION: z.string().optional(),

  // Twilio SMS — falls back to Mock provider when any of the three is empty.
  TWILIO_ACCOUNT_SID: z.string().optional(),
  TWILIO_AUTH_TOKEN: z.string().optional(),
  TWILIO_FROM_NUMBER: z.string().optional(),

  // Meta WhatsApp Cloud API — falls back to Mock provider when empty.
  WHATSAPP_ACCESS_TOKEN: z.string().optional(),
  WHATSAPP_PHONE_NUMBER_ID: z.string().optional(),
  // Webhook verification. Undeclared, zod stripped them: the controller always skipped the HMAC
  // check and fell back to a hard-coded verify token.
  APP_SECRET: z.string().optional(),
  WHATSAPP_WEBHOOK_VERIFY_TOKEN: z.string().optional(),

  // GCS bucket for the admin-triggered Firestore export (admin/backup.service).
  FIRESTORE_BACKUP_BUCKET: z.string().optional(),
  // Image model override for ImageGenerationService.
  IMAGE_MODEL: z.string().optional(),

  // Chat fast-path toggle read by GenerationOrchestrator; keep declared so it
  // can be set from .env without a schema failure.
  CHAT_FAST_ANSWER: z.string().optional(),

  // Reasoning model toggles
  CHAT_REASONING_ENABLED: z.string().optional(),
  CHAT_REASONING_MODEL: z.string().optional(),

  // ZeptoMail & Transactional Email Configuration
  ZEPTO_API_KEY: z.string().optional(),
  ZEPTO_FROM_EMAIL: z.string().default('noreply@sadhya.app'),
  ZEPTO_FROM_NAME: z.string().default('Sadhya'),
  ZEPTO_API_URL: z.string().default('https://api.zeptomail.in/v1.1/email'),
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.string().optional(),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  SMTP_FROM: z.string().optional(),
  SMTP_SECURE: z.string().optional(),
}).refine(
  (data) => {
    // Either GOOGLE_APPLICATION_CREDENTIALS must be provided, OR all three manual FIREBASE vars must be provided.
    // If none are provided, firebase-admin will attempt to use default credentials (e.g. on GCP/Firebase hosting).
    const hasManualCreds = data.FIREBASE_PROJECT_ID && data.FIREBASE_CLIENT_EMAIL && data.FIREBASE_PRIVATE_KEY;
    const hasFileCreds = !!data.GOOGLE_APPLICATION_CREDENTIALS;
    
    // We'll allow empty if NODE_ENV is development to gracefully fall back to default application credentials, 
    // but usually we want at least one form of auth setup.
    return true; // You can add stricter validation if you want to enforce specific cred setups locally
  },
  {
    message: "Must provide either GOOGLE_APPLICATION_CREDENTIALS or FIREBASE_PROJECT_ID/EMAIL/PRIVATE_KEY",
  }
);

const _env = envSchema.safeParse(process.env);

if (!_env.success) {
  console.error('❌ Invalid environment variables:', _env.error.format());
  process.exit(1);
}

export const env = _env.data;

// Non-fatal warnings for secrets that were previously hardcoded and are now required
// via the environment. The related feature is disabled / fails at call time when unset.
const _warnIfMissing = (key: string, value?: string) => {
  if (!value) {
    console.warn(`[env] ${key} is not set. The related feature will be disabled or will fail when invoked.`);
  }
};
_warnIfMissing('PINECONE_API_KEY', env.PINECONE_API_KEY);
_warnIfMissing('TAVILY_API_KEY', env.TAVILY_API_KEY);
_warnIfMissing('GROQ_API_KEY', env.GROQ_API_KEY);
_warnIfMissing('COHERE_API_KEY', env.COHERE_API_KEY);

// ─── Global AI kill switch ───────────────────────────────────────────
// When AI_DISABLED=true, every LLM/embedding call throws immediately (zero token spend)
// while the API keys stay in place. Toggle it in .env and restart to apply.
export const isAIDisabled = (): boolean => env.AI_DISABLED === 'true';

export function assertAIEnabled(operation = 'AI call'): void {
  if (isAIDisabled()) {
    throw new Error(`AI_DISABLED: ${operation} blocked by the AI kill switch. Set AI_DISABLED=false (or unset it) and restart to re-enable.`);
  }
}

if (isAIDisabled()) {
  console.warn('[env] ⚠️  AI_DISABLED=true — AI kill switch is ON. All LLM/embedding calls will fail fast (no tokens spent).');
}
if (env.NODE_ENV === 'production' && !env.CORS_ORIGINS) {
  console.warn('[env] CORS_ORIGINS is not set in production — cross-origin browser requests will be blocked. Provide a comma-separated allowlist.');
}

// ─── Vertex AI routing signal ────────────────────────────────────────
// The @google/genai SDK reads GOOGLE_GENAI_USE_VERTEXAI itself; this line is
// just to make the routing visible in the boot log. When "true", Gemini and
// embedding calls hit Vertex AI (Agent Platform / Express) using the service
// account credentials rather than a bare API key.
if (env.GOOGLE_GENAI_USE_VERTEXAI === 'true') {
  console.log('[env] ✅ Vertex AI mode enabled — Google AI calls route through Vertex AI (Service Account/Express).');
}

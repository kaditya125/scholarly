# Firestore Rules Emulator Verification

Runs against `firestore.rules.proposed` without modifying `backend-firestore/firestore.rules` or touching any live Firebase project.

## Run in an Isolated Temporary Directory (Zero Repo Lockfile Changes)
*(Note: `firebase-tools@16+` requires JDK 25+; on JDK 17–21 use `npx firebase-tools@14.12.0` as shown below.)*

```bash
mkdir -p /tmp/sadhya-rules-check && cd /tmp/sadhya-rules-check
npm init -y && npm install --no-save @firebase/rules-unit-testing firebase
cp /path/to/repo/backend-firestore/tests/firestore/firestore.rules.spec.mjs .
FIRESTORE_RULES_PATH=/path/to/repo/firestore.rules.proposed \
  npx --yes firebase-tools@14.12.0 emulators:exec --only firestore \
  --config /path/to/repo/backend-firestore/tests/firestore/firebase.emulator.json \
  --project sadhya-rules-test \
  "node --test firestore.rules.spec.mjs"
```

## Latest Local Verification (`27 Dec 2026`)
- **`12/12` tests (`3/3` suites) PASSED** against `firestore.rules.proposed` via `firebase-tools@14.12.0` + JDK 19 (zero live Firebase changes).

## Deploy Readiness (ONLY After Emulator Tests Pass & Owner Approves)
1. Confirm both Firestore databases (`default` Enterprise and `(default)` Standard) in project `schaolarly` should receive the updated rules (`backend-firestore/firebase.json` targets both).
2. Diff & replace `backend-firestore/firestore.rules` with `firestore.rules.proposed`.
3. Deploy rules only (do not touch indexes unnecessarily):
   ```bash
   firebase deploy --only firestore:rules --project schaolarly
   ```

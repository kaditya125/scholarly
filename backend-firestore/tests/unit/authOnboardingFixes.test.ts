/**
 * Regression suite for Auth & Onboarding backend fixes (main 7e6f9df2).
 * Run: npx jest tests/unit/authOnboardingFixes.test.ts
 */

const mockDocs: Record<string, Record<string, any>> = {};
const mockUsers: Record<string, any> = {};

const docRef = (key: string) => ({
  get: async () => ({
    exists: Boolean(mockDocs[key]),
    data: () => mockDocs[key],
  }),
  set: async (val: any, opts?: { merge?: boolean }) => {
    mockDocs[key] = opts?.merge ? { ...(mockDocs[key] || {}), ...val } : val;
  },
  delete: async () => {
    delete mockDocs[key];
  },
});

const mockAuth = {
  getUser: jest.fn(async (uid: string) => mockUsers[uid]),
  setCustomUserClaims: jest.fn(async (uid: string, claims: any) => {
    mockUsers[uid] = { ...(mockUsers[uid] || {}), customClaims: claims };
  }),
};

const mockSendWelcomeEmail = jest.fn(async () => true);

jest.mock('firebase-admin', () => ({
  firestore: { FieldValue: { serverTimestamp: () => '__ts__' } },
}));

jest.mock('../../src/config/firebase', () => ({
  auth: mockAuth,
  db: {
    collection: (c1: string) => ({
      doc: (d1: string) => ({
        ...docRef(`${c1}/${d1}`),
        collection: (c2: string) => ({
          doc: (d2: string) => docRef(`${c1}/${d1}/${c2}/${d2}`),
        }),
      }),
    }),
  },
}));

jest.mock('../../src/services/ai/gemini.provider', () => ({
  GeminiProvider: jest.fn().mockImplementation(() => ({
    generateResponse: jest.fn(),
  })),
}));

jest.mock('../../src/utils/logger', () => ({
  logger: {
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
    debug: jest.fn(),
  },
}));

jest.mock('../../src/services/email/zeptoMail.service', () => ({
  zeptoMailService: {
    sendWelcomeEmail: mockSendWelcomeEmail,
    sendVerificationEmail: jest.fn(async () => true),
    sendPasswordResetEmail: jest.fn(async () => true),
  },
}));

import { ProfileValidationError, userProfileService } from '../../src/services/userProfile.service';
import { AuthController, buildInAppActionLink } from '../../src/controllers/auth.controller';
import { RoleConflictError, userIdentityService } from '../../src/services/userIdentity.service';

describe('Auth & Onboarding backend fixes', () => {
  beforeEach(() => {
    for (const k of Object.keys(mockDocs)) delete mockDocs[k];
    for (const k of Object.keys(mockUsers)) delete mockUsers[k];
    jest.clearAllMocks();
  });

  test('updateProfile rejects markComplete=true when neither goal nor targetExam is set', async () => {
    await expect(userProfileService.updateProfile('u1', {}, true)).rejects.toBeInstanceOf(
      ProfileValidationError,
    );
    expect(mockDocs['users/u1/profile/onboarding']).toBeUndefined();
  });

  test('updateProfile allows partial autosave when markComplete=false', async () => {
    const saved = await userProfileService.updateProfile('u1', { board: 'CBSE' }, false);
    expect(saved?.board).toBe('CBSE');
    expect(saved?.isComplete).toBeUndefined();
  });

  test('updateProfile mirrors goal and targetExam and marks complete when goal is present', async () => {
    const saved = await userProfileService.updateProfile('u2', { goal: 'NEET' }, true);
    expect(saved?.isComplete).toBe(true);
    expect(saved?.goal).toBe('NEET');
    expect(saved?.targetExam).toBe('NEET');
    expect(typeof saved?.onboardedAt).toBe('string');
  });

  test('updateProfile preserves submitted baseline session when exam changes', async () => {
    mockDocs['users/u3/profile/onboarding'] = { goal: 'JEE Main', targetExam: 'JEE Main' };
    mockDocs['users/u3/assessments/baselineSession'] = { isSubmitted: true, submissionState: 'COMPLETED' };

    await userProfileService.updateProfile('u3', { goal: 'NEET', targetExam: 'NEET' }, false);
    expect(mockDocs['users/u3/assessments/baselineSession']).toBeDefined();
  });

  test('updateProfile invalidates only an unsubmitted baseline session when exam changes', async () => {
    mockDocs['users/u4/profile/onboarding'] = { goal: 'JEE Main', targetExam: 'JEE Main' };
    mockDocs['users/u4/assessments/baselineSession'] = { isSubmitted: false, submissionState: 'IN_PROGRESS' };

    await userProfileService.updateProfile('u4', { goal: 'NEET', targetExam: 'NEET' }, false);
    expect(mockDocs['users/u4/assessments/baselineSession']).toBeUndefined();
  });

  test('sendWelcomeEmail uses verified token productRole claim instead of req.body.role', async () => {
    mockUsers['u5'] = { uid: 'u5', email: 'student@example.com', displayName: 'Asha' };
    const ctrl = new AuthController();
    const req: any = {
      user: { uid: 'u5', email: 'student@example.com', productRole: 'student' },
      body: { role: 'teacher' },
    };
    const res: any = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn(),
    };

    await ctrl.sendWelcomeEmail(req, res);
    expect(mockSendWelcomeEmail).toHaveBeenCalledWith('student@example.com', 'Asha', 'student');
    expect(res.status).toHaveBeenCalledWith(200);
  });

  test('bootstrapProductRole is idempotent for same role and throws RoleConflictError on switch', async () => {
    mockUsers['t1'] = { uid: 't1', email: 'teacher@example.com', displayName: 'Ravi', customClaims: {} };

    const first = await userIdentityService.bootstrapProductRole('t1', 'teacher');
    expect(first.assigned).toBe(true);
    expect(first.role).toBe('teacher');
    expect(first.requiresTokenRefresh).toBe(true);

    const replay = await userIdentityService.bootstrapProductRole('t1', 'teacher');
    expect(replay.assigned).toBe(false);
    expect(replay.role).toBe('teacher');

    await expect(userIdentityService.bootstrapProductRole('t1', 'student')).rejects.toBeInstanceOf(
      RoleConflictError,
    );
  });

  test('buildInAppActionLink rewrites Firebase hosted verify/reset URLs to direct Sadhya routes', () => {
    const verify = buildInAppActionLink(
      'https://sadhya-prod.firebaseapp.com/__/auth/action?mode=verifyEmail&oobCode=abc%2B123&apiKey=secret&continueUrl=https%3A%2F%2Fsadhya.app%2Fverify-email',
      '/verify-email',
      'verifyEmail',
    );
    expect(verify).toBe('https://sadhya.app/verify-email?mode=verifyEmail&oobCode=abc%2B123');

    const reset = buildInAppActionLink(
      'https://sadhya-prod.firebaseapp.com/__/auth/action?mode=resetPassword&oobCode=xyz_789&apiKey=secret&continueUrl=https%3A%2F%2Fsadhya.app%2Fsignin',
      '/signin',
      'resetPassword',
    );
    expect(reset).toBe('https://sadhya.app/signin?mode=resetPassword&oobCode=xyz_789');

    // Mismatched mode or missing oobCode falls back safely.
    const wrongMode = 'https://sadhya-prod.firebaseapp.com/__/auth/action?mode=recoverEmail&oobCode=r1';
    expect(buildInAppActionLink(wrongMode, '/signin', 'resetPassword')).toBe(wrongMode);
    const noCode = 'https://sadhya-prod.firebaseapp.com/__/auth/action?mode=verifyEmail';
    expect(buildInAppActionLink(noCode, '/verify-email', 'verifyEmail')).toBe(noCode);
    expect(buildInAppActionLink('not-a-url', '/signin', 'resetPassword')).toBe('not-a-url');
  });
});

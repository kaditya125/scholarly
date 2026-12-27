import { Request, Response } from 'express';
import { auth } from '../config/firebase';
import { zeptoMailService } from '../services/email/zeptoMail.service';
import { logger } from '../utils/logger';

const DEFAULT_APP_URL = 'https://sadhya.app';

/**
 * Rewrites a Firebase-generated action link (which always points at Firebase's hosted
 * `/__/auth/action` handler unless Console Action URL is customised globally) into a
 * direct Sadhya in-app route carrying `mode` and `oobCode`.
 * Falls back to the raw Firebase link if parsing fails or `oobCode` is absent.
 */
export function buildInAppActionLink(
  firebaseLink: string,
  targetPath: '/verify-email' | '/signin',
  expectedMode: 'verifyEmail' | 'resetPassword',
  appBaseUrl = DEFAULT_APP_URL,
): string {
  try {
    const parsed = new URL(firebaseLink);
    const oobCode = parsed.searchParams.get('oobCode')?.trim();
    const mode = parsed.searchParams.get('mode')?.trim();
    if (!oobCode || (mode && mode !== expectedMode)) {
      return firebaseLink;
    }
    const base = appBaseUrl.replace(/\/+$/, '');
    const path = targetPath.startsWith('/') ? targetPath : `/${targetPath}`;
    return `${base}${path}?mode=${encodeURIComponent(expectedMode)}&oobCode=${encodeURIComponent(oobCode)}`;
  } catch {
    return firebaseLink;
  }
}

export class AuthController {
  /**
   * POST /api/auth/send-verification-email
   * Requires authenticated user token (requireAuth).
   * Generates a Firebase email verification link and sends it via ZeptoMail.
   */
  sendVerificationEmail = async (req: Request, res: Response) => {
    const uid = req.user?.uid;
    const email = req.user?.email;

    if (!uid || !email) {
      return res.status(401).json({ error: 'Unauthorized or missing email address.' });
    }

    try {
      // Check if user is already verified
      const userRecord = await auth.getUser(uid);
      if (userRecord.emailVerified) {
        return res.status(200).json({
          success: true,
          alreadyVerified: true,
          message: 'Email address is already verified.',
        });
      }

      // Generate secure Firebase email verification link and route directly to our in-app oobCode handler
      const actionCodeSettings = {
        url: `${DEFAULT_APP_URL}/verify-email`,
        handleCodeInApp: true,
      };

      const firebaseVerificationLink = await auth.generateEmailVerificationLink(email, actionCodeSettings);
      const verificationLink = buildInAppActionLink(
        firebaseVerificationLink,
        '/verify-email',
        'verifyEmail',
      );

      // Dispatch via ZeptoMail
      const displayName = userRecord.displayName || req.body?.name || 'Learner';
      const sent = await zeptoMailService.sendVerificationEmail(email, displayName, verificationLink);

      if (sent) {
        logger.info('[AuthController] Verification email dispatched via ZeptoMail', { uid, email });
        return res.status(200).json({
          success: true,
          message: `Verification email sent to ${email} via ZeptoMail.`,
        });
      } else {
        return res.status(500).json({
          error: 'Failed to send verification email. Please try again.',
        });
      }
    } catch (err: any) {
      logger.error('[AuthController] Error generating verification link', {
        uid,
        email,
        error: err?.message,
      });
      return res.status(500).json({
        error: 'Failed to process email verification request.',
      });
    }
  };

  /**
   * POST /api/auth/send-password-reset
   * Public endpoint to send branded password reset email via ZeptoMail.
   */
  sendPasswordReset = async (req: Request, res: Response) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : null;

    if (!email || !email.includes('@')) {
      return res.status(400).json({ error: 'Please provide a valid email address.' });
    }

    try {
      const userRecord = await auth.getUserByEmail(email).catch(() => null);

      // Always return success to prevent email enumeration, but only send if user exists
      if (userRecord) {
        const actionCodeSettings = {
          url: `${DEFAULT_APP_URL}/signin`,
          handleCodeInApp: true,
        };

        const firebaseResetLink = await auth.generatePasswordResetLink(email, actionCodeSettings);
        const resetLink = buildInAppActionLink(
          firebaseResetLink,
          '/signin',
          'resetPassword',
        );
        await zeptoMailService.sendPasswordResetEmail(
          email,
          userRecord.displayName || 'Learner',
          resetLink
        );

        logger.info('[AuthController] Password reset link dispatched via ZeptoMail', { email });
      }

      return res.status(200).json({
        success: true,
        message: `If an account exists with ${email}, a password reset link has been sent.`,
      });
    } catch (err: any) {
      logger.error('[AuthController] Error generating password reset link', {
        email,
        error: err?.message,
      });
      return res.status(200).json({
        success: true,
        message: `If an account exists with ${email}, a password reset link has been sent.`,
      });
    }
  };

  /**
   * POST /api/auth/send-welcome-email
   * Authenticated endpoint to trigger the rich welcome onboarding email.
   */
  sendWelcomeEmail = async (req: Request, res: Response) => {
    const uid = req.user?.uid;
    const email = req.user?.email;

    if (!uid || !email) {
      return res.status(401).json({ error: 'Unauthorized or missing email address.' });
    }

    try {
      const userRecord = await auth.getUser(uid);
      const displayName = userRecord.displayName || req.body?.name || 'Learner';
      // Derive role strictly from verified token custom claim, never from client body.
      const claimRole = (req.user as any)?.productRole;
      const role = claimRole === 'teacher' ? 'teacher' : 'student';

      const sent = await zeptoMailService.sendWelcomeEmail(email, displayName, role);
      return res.status(200).json({ success: sent });
    } catch (err: any) {
      logger.error('[AuthController] Error sending welcome email', { uid, error: err?.message });
      return res.status(500).json({ error: 'Failed to send welcome email.' });
    }
  };
}

export const authController = new AuthController();

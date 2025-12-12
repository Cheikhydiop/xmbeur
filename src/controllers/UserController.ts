// src/controllers/UserController.ts
import { Request, Response } from 'express';
import { UserService } from '../services/UserService';
import { UserRepository } from '../repositories/UserRepository';
import { WalletRepository } from '../repositories/WalletRepository';
import { RateLimitError } from '../errors/customErrors';
import { asyncHandler } from '../middlewares/asyncHandler';
import { PrismaClient } from '@prisma/client';
import { EmailVerificationService } from '../services/EmailVerificationService';
import { EmailService } from '../services/EmailService';
import { RateLimitService } from '../services/RateLimitService';
import { SessionRepository } from '../repositories/SessionRepository';
import { LoginAttemptManager } from '../utils/LoginAttemptManager';

// Initialiser Prisma et les services
const prisma = new PrismaClient();
const userRepository = new UserRepository(prisma);
const walletRepository = new WalletRepository(prisma);
const emailService = new EmailService();
const emailVerificationService = new EmailVerificationService(emailService, userRepository);
const sessionRepository = new SessionRepository(prisma);

// Créer l'instance du service avec injection de dépendances
const userService = new UserService(
  userRepository, 
  walletRepository, 
  emailVerificationService,
  sessionRepository 
);

class UserController {
  /**
   * Connexion d'un utilisateur avec rate limiting et gestion de sessions
   * POST /api/users/login
   */
  static login = asyncHandler(async (req: Request, res: Response) => {
    // Vérifier le rate limiting
    const rateLimitCheck = RateLimitService.checkRateLimit(req);
    
    if (rateLimitCheck.isBlocked && rateLimitCheck.rateLimitInfo) {
      throw new RateLimitError(
        'Too many login attempts',
        rateLimitCheck.rateLimitInfo
      );
    }
    
    const loginData = req.body;
    
    // CORRECTION ICI : Passer la requête (req) au service
    const result = await userService.login(loginData, req);
    
    // Ajouter les headers de rate limiting
    if (rateLimitCheck.rateLimitInfo) {
      // Utiliser les valeurs retournées par checkRateLimit
      res.setHeader('RateLimit-Remaining', rateLimitCheck.rateLimitInfo.remaining);
      res.setHeader('RateLimit-Limit', rateLimitCheck.rateLimitInfo.limit);
      res.setHeader('RateLimit-Reset', 
        Math.floor(rateLimitCheck.rateLimitInfo.resetTime.getTime() / 1000)
      );
    }

    res.status(200).json({
      success: true,
      message: result.message,
      data: {
        user: result.user,
        token: result.token,
        refreshToken: result.refreshToken,
        sessionId: result.sessionId,
        deviceInfo: result.deviceInfo
      },
      rateLimitInfo: rateLimitCheck.rateLimitInfo ? {
        remaining: rateLimitCheck.rateLimitInfo.remaining,
        limit: rateLimitCheck.rateLimitInfo.limit,
        resetTime: rateLimitCheck.rateLimitInfo.resetTime,
        warning: RateLimitService.isApproachingLimit(rateLimitCheck.rateLimitInfo) 
          ? 'Approaching rate limit' 
          : undefined
      } : undefined
    });
  });

  /**
   * Inscription d'un nouvel utilisateur
   * POST /api/users/register
   */
  static register = asyncHandler(async (req: Request, res: Response) => {
    // Vérifier le rate limiting
    const rateLimitCheck = RateLimitService.checkRateLimit(req);
    
    if (rateLimitCheck.isBlocked && rateLimitCheck.rateLimitInfo) {
      throw new RateLimitError(
        'Too many registration attempts',
        rateLimitCheck.rateLimitInfo
      );
    }
    
    const userData = req.body;
    
    const result = await userService.register(userData, req);
    
    // Ajouter les headers de rate limiting à la réponse
    if (rateLimitCheck.rateLimitInfo) {
      res.setHeader('RateLimit-Remaining', rateLimitCheck.rateLimitInfo.remaining);
      res.setHeader('RateLimit-Limit', rateLimitCheck.rateLimitInfo.limit);
      res.setHeader('RateLimit-Reset', 
        Math.floor(rateLimitCheck.rateLimitInfo.resetTime.getTime() / 1000)
      );
    }
  
    res.status(201).json({
      success: true,
      message: result.message,
      data: {
        user: result.user,
        wallet: result.wallet,
        token: result.token,
        deviceInfo: result.deviceInfo
      },
      rateLimitInfo: rateLimitCheck.rateLimitInfo ? {
        remaining: rateLimitCheck.rateLimitInfo.remaining,
        limit: rateLimitCheck.rateLimitInfo.limit,
        resetTime: rateLimitCheck.rateLimitInfo.resetTime
      } : undefined
    });
  });

  /**
   * Vérification d'email avec OTP
   * POST /api/users/verify-email
  //  */
  static verifyEmail = asyncHandler(async (req: Request, res: Response) => {
    // Vérifier le rate limiting
    const rateLimitCheck = RateLimitService.checkRateLimit(req);
    
    if (rateLimitCheck.isBlocked && rateLimitCheck.rateLimitInfo) {
      throw new RateLimitError(
        'Too many verification attempts',
        rateLimitCheck.rateLimitInfo
      );
    }
    
    const { userId, otpCode } = req.body;
    
    if (!userId) {
      return res.status(400).json({
        success: false,
        message: 'User ID is required'
      });
    }
    
    if (!otpCode) {
      return res.status(400).json({
        success: false,
        message: 'OTP code is required'
      });
    }
    
    // CORRECTION ICI : Passer la requête (req) au service
    const result = await userService.verifyEmail(userId, otpCode, req);
    
    // Ajouter les headers de rate limiting
    if (rateLimitCheck.rateLimitInfo) {
      res.setHeader('RateLimit-Remaining', rateLimitCheck.remainingAttempts - 1);
      res.setHeader('RateLimit-Limit', RateLimitService.MAX_ATTEMPTS);
    }
    
    res.status(200).json({
      success: true,
      message: result.message,
      data: {
        user: result.user
      },
      rateLimitInfo: rateLimitCheck.rateLimitInfo ? {
        remaining: rateLimitCheck.remainingAttempts - 1,
        limit: RateLimitService.MAX_ATTEMPTS
      } : undefined
    });
  });

  /**
   * Renvoyer le code de vérification
   * POST /api/users/resend-verification
   */
  // static resendVerification = asyncHandler(async (req: Request, res: Response) => {
  //   // Vérifier le rate limiting
  //   const rateLimitCheck = RateLimitService.checkRateLimit(req);
    
  //   if (rateLimitCheck.isBlocked && rateLimitCheck.rateLimitInfo) {
  //     throw new RateLimitError(
  //       'Too many resend attempts',
  //       rateLimitCheck.rateLimitInfo
  //     );
  //   }
    
  //   const userId = (req as any).user.userId;
    
  //   // CORRECTION ICI : Passer la requête (req) au service
  //   const result = await userService.resendVerificationCode(userId, req);
    
  //   // Ajouter les headers de rate limiting
  //   if (rateLimitCheck.rateLimitInfo) {
  //     res.setHeader('RateLimit-Remaining', rateLimitCheck.remainingAttempts - 1);
  //     res.setHeader('RateLimit-Limit', RateLimitService.MAX_ATTEMPTS);
  //   }
    
  //   res.status(200).json({
  //     success: true,
  //     message: result.message,
  //     rateLimitInfo: rateLimitCheck.rateLimitInfo ? {
  //       remaining: rateLimitCheck.remainingAttempts - 1,
  //       limit: RateLimitService.MAX_ATTEMPTS
  //     } : undefined
  //   });
  // });

  /**
   * Changer le mot de passe avec rate limiting
   * POST /api/users/change-password
   */
  // static changePassword = asyncHandler(async (req: Request, res: Response) => {
  //   // Vérifier le rate limiting
  //   const rateLimitCheck = RateLimitService.checkRateLimit(req);
    
  //   if (rateLimitCheck.isBlocked && rateLimitCheck.rateLimitInfo) {
  //     throw new RateLimitError(
  //       'Too many password change attempts',
  //       rateLimitCheck.rateLimitInfo
  //     );
  //   }
    
  //   const userId = (req as any).user.userId;
  //   const { currentPassword, newPassword } = req.body;
    
  //   if (!currentPassword || !newPassword) {
  //     return res.status(400).json({
  //       success: false,
  //       message: 'Current password and new password are required'
  //     });
  //   }
    
  //   // CORRECTION ICI : Passer la requête (req) au service
  //   await userService.changePassword(userId, currentPassword, newPassword, req);
    
  //   // Ajouter les headers de rate limiting
  //   if (rateLimitCheck.rateLimitInfo) {
  //     res.setHeader('RateLimit-Remaining', rateLimitCheck.remainingAttempts - 1);
  //     res.setHeader('RateLimit-Limit', RateLimitService.MAX_ATTEMPTS);
  //   }
    
  //   res.status(200).json({
  //     success: true,
  //     message: 'Password changed successfully',
  //     rateLimitInfo: rateLimitCheck.rateLimitInfo ? {
  //       remaining: rateLimitCheck.remainingAttempts - 1,
  //       limit: RateLimitService.MAX_ATTEMPTS
  //     } : undefined
  //   });
  // });

  /**
   * Réinitialiser le mot de passe (oublié)
   * POST /api/users/reset-password
   */
  // static resetPassword = asyncHandler(async (req: Request, res: Response) => {
  //   // Vérifier le rate limiting
  //   const rateLimitCheck = RateLimitService.checkRateLimit(req);
    
  //   if (rateLimitCheck.isBlocked && rateLimitCheck.rateLimitInfo) {
  //     throw new RateLimitError(
  //       'Too many password reset attempts',
  //       rateLimitCheck.rateLimitInfo
  //     );
  //   }
    
  //   const { email, otpCode, newPassword } = req.body;
    
  //   if (!email || !otpCode || !newPassword) {
  //     return res.status(400).json({
  //       success: false,
  //       message: 'Email, OTP code and new password are required'
  //     });
  //   }
    
  //   // CORRECTION ICI : Passer la requête (req) au service
  //   await userService.resetPassword(email, otpCode, newPassword, req);
    
  //   // Ajouter les headers de rate limiting
  //   if (rateLimitCheck.rateLimitInfo) {
  //     res.setHeader('RateLimit-Remaining', rateLimitCheck.remainingAttempts - 1);
  //     res.setHeader('RateLimit-Limit', RateLimitService.MAX_ATTEMPTS);
  //   }
    
  //   res.status(200).json({
  //     success: true,
  //     message: 'Password reset successfully',
  //     rateLimitInfo: rateLimitCheck.rateLimitInfo ? {
  //       remaining: rateLimitCheck.remainingAttempts - 1,
  //       limit: RateLimitService.MAX_ATTEMPTS
  //     } : undefined
  //   });
  // });

  /**
   * Demander la réinitialisation du mot de passe
   * POST /api/users/forgot-password
   */
  // static forgotPassword = asyncHandler(async (req: Request, res: Response) => {
  //   // Vérifier le rate limiting
  //   const rateLimitCheck = RateLimitService.checkRateLimit(req);
    
  //   if (rateLimitCheck.isBlocked && rateLimitCheck.rateLimitInfo) {
  //     throw new RateLimitError(
  //       'Too many forgot password attempts',
  //       rateLimitCheck.rateLimitInfo
  //     );
  //   }
    
  //   const { email } = req.body;
    
  //   if (!email) {
  //     return res.status(400).json({
  //       success: false,
  //       message: 'Email is required'
  //     });
  //   }
    
  //   // CORRECTION ICI : Passer la requête (req) au service
  //   await userService.sendPasswordResetEmail(email, req);
    
  //   // Ajouter les headers de rate limiting
  //   if (rateLimitCheck.rateLimitInfo) {
  //     res.setHeader('RateLimit-Remaining', rateLimitCheck.remainingAttempts - 1);
  //     res.setHeader('RateLimit-Limit', RateLimitService.MAX_ATTEMPTS);
  //   }
    
  //   res.status(200).json({
  //     success: true,
  //     message: 'Password reset instructions sent to your email',
  //     rateLimitInfo: rateLimitCheck.rateLimitInfo ? {
  //       remaining: rateLimitCheck.remainingAttempts - 1,
  //       limit: RateLimitService.MAX_ATTEMPTS
  //     } : undefined
  //   });
  // });

  // ... autres méthodes restent inchangées
}

export default UserController;
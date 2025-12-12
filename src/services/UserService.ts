// src/services/UserService.ts
import bcrypt from 'bcrypt';
import crypto from 'crypto';
import { generateToken } from '../utils/tokenUtils';
import { 
  ValidationError, 
  DatabaseError, 
  AuthenticationError,
  RateLimitError 
} from '../errors/customErrors';
import { Register, Login } from '../interfaces/UserInterface';
import UserValidator from '../utils/validators/userValidator';
import { UserRepository } from '../repositories/UserRepository';
import { WalletRepository } from '../repositories/WalletRepository';
import { EmailVerificationService } from './EmailVerificationService';
import { SessionRepository, DeviceType, SessionStatus } from '../repositories/SessionRepository';
import logger from '../utils/Logger';
import { Request } from 'express';
import { RateLimitUtils } from '../utils/RateLimitInfo';

interface LoginAttemptInfo {
  remaining: number;
  limit: number;
  resetTime?: Date;
  warning?: string;
  // Index signature pour compatibilité
  [key: string]: any;
}

export class UserService {
  private readonly MAX_LOGIN_ATTEMPTS = 5;
  private readonly LOGIN_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
  
  constructor(
    private userRepository: UserRepository,
    private walletRepository: WalletRepository,
    private emailVerificationService: EmailVerificationService,
    private sessionRepository: SessionRepository
  ) {}

  async login(loginData: Login, req?: Request): Promise<{
    user: any;
    token: string;
    refreshToken: string;
    sessionId: string;
    deviceInfo: any;
    message: string;
    attemptsInfo?: LoginAttemptInfo;
  }> {
    try {
      const validatedData = UserValidator.validateLogin(loginData);
      const user = await this.userRepository.findByEmailWithWallet(validatedData.email);
      
      // Vérifier d'abord si le compte est bloqué par rate limiting
      const rateLimitCheck = this.checkRateLimit(req, validatedData.email);
      
      if (rateLimitCheck.isBlocked) {
        throw new RateLimitError(
          'Too many failed attempts. Account temporarily locked.',
          rateLimitCheck.rateLimitInfo
        );
      }

      if (!user) {
        // User not found - log attempt
        await this.logFailedAttempt(validatedData.email, req, 'USER_NOT_FOUND');
        
        // Retourner info sur les tentatives restantes
        const attemptsInfo = this.getRemainingAttemptsInfo(validatedData.email, req);
        
        // Créer un objet compatible avec ValidationError
        const validationErrors: Record<string, string[]> = {
          attempts: [`Remaining attempts: ${attemptsInfo.remaining}/${attemptsInfo.limit}`]
        };
        
        throw new ValidationError(
          'Invalid email or password',
          validationErrors
        );
      }

      // 1. Vérifier si le compte est actif
      if (!user.isActive) {
        throw new ValidationError(
          'Account not activated. Please verify your email first.',
          { account: ['Account is inactive'] }
        );
      }

      // 2. Vérifier si l'email est vérifié
      if (!user.isEmailVerified) {
        throw new ValidationError(
          'Email verification required. Please verify your email first.',
          { email: ['Email not verified'] }
        );
      }

      // 3. Vérifier le mot de passe
      const isPasswordValid = await bcrypt.compare(validatedData.password, user.password);
      
      if (!isPasswordValid) {
        // Password invalid - log attempt
        await this.logFailedAttempt(user.email, req, 'WRONG_PASSWORD');
        
        // Retourner info sur les tentatives restantes
        const attemptsInfo = this.getRemainingAttemptsInfo(user.email, req);
        
        // Créer un objet compatible avec ValidationError
        const validationErrors: Record<string, string[]> = {
          attempts: [`Remaining attempts: ${attemptsInfo.remaining}/${attemptsInfo.limit}`],
          ...(attemptsInfo.warning && { warning: [attemptsInfo.warning] })
        };
        
        throw new ValidationError(
          'Invalid email or password',
          validationErrors
        );
      }

      // Login réussi - réinitialiser le compteur d'échecs
      await this.resetFailedAttempts(user.email, req);

      // 4. Mettre à jour la dernière connexion
      await this.userRepository.updateLastLogin(user.id, new Date());

      // 5. Extraire les infos de l'appareil
      let deviceInfo: {
        deviceType: DeviceType;
        ipAddress: string | undefined;
        userAgent: string | undefined;
      } = {
        deviceType: DeviceType.UNKNOWN,
        ipAddress: undefined,
        userAgent: undefined
      };

      if (req) {
        // Extraire avec gestion des valeurs optionnelles
        const extractedInfo = this.sessionRepository.extractDeviceInfoFromRequest(req);
        deviceInfo = {
          deviceType: extractedInfo.deviceType || DeviceType.UNKNOWN,
          ipAddress: extractedInfo.ipAddress,
          userAgent: extractedInfo.userAgent
        };
      }

      // 6. Générer les tokens
      const token = generateToken({ 
        userId: user.id, 
        role: user.role 
      });

      const refreshToken = crypto.randomBytes(40).toString('hex');
      const sessionExpiry = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 jours

      // 7. Créer la session
      const session = await this.sessionRepository.createSession({
        userId: user.id,
        refreshToken,
        deviceType: deviceInfo.deviceType,
        ipAddress: deviceInfo.ipAddress,
        userAgent: deviceInfo.userAgent,
        expiresAt: sessionExpiry
      });

      // 8. Appliquer les limites de sessions
      await this.sessionRepository.enforceSessionLimits(user.id);

      // 9. Retirer le mot de passe de la réponse
      const { password, ...userWithoutPassword } = user;

      // 10. Log de connexion réussie
      logger.info(`✅ User logged in: ${user.email} (${user.id})`);

      return { 
        user: userWithoutPassword, 
        token,
        refreshToken,
        sessionId: session.id,
        deviceInfo,
        message: 'Login successful'
      };

    } catch (error: any) {
      logger.error(`❌ Login failed for ${loginData.email}: ${error.message}`);
      
      if (error instanceof ValidationError || error instanceof RateLimitError) {
        throw error;
      }
      
      throw new DatabaseError(`Login failed: ${error.message}`);
    }
  }

  // Dans UserService.ts - méthode logFailedAttempt
  private async logFailedAttempt(email: string, req: Request | undefined, reason: string) {
    try {
      let ip = '127.0.0.1'; // Toujours localhost pour le développement
      let userAgent = 'unknown';
      
      if (req) {
        // Accepter les IP locales
        if (req.clientIp) {
          ip = req.clientIp;
        } else if (req.ip) {
          ip = req.ip === '::1' ? '127.0.0.1' : req.ip;
        } else if (req.socket?.remoteAddress) {
          ip = req.socket.remoteAddress === '::1' ? '127.0.0.1' : req.socket.remoteAddress;
        }
        
        userAgent = req.headers['user-agent'] || 'unknown';
        
        // Log simplifié
        logger.warn(`🚨 Échec connexion: ${email}, IP: ${ip}, Raison: ${reason}`);
      } else {
        logger.warn(`🚨 Échec connexion: ${email}, Raison: ${reason}`);
      }
      
    } catch (error) {
      logger.error(`Erreur logFailedAttempt: `);
    }
  }

  private async resetFailedAttempts(email: string, req: Request | undefined) {
    try {
      const ip = this.getClientIp(req);
      const key = `login_attempts:${email}:${ip}`;
      
      // En pratique avec Redis:
      // await redis.del(key);
      
    } catch (error) {
      logger.error(`Failed to reset failed attempts: `);
    }
  }

  private checkRateLimit(req: Request | undefined, email: string): {
    isBlocked: boolean;
    rateLimitInfo: any;
  } {
    if (!req) {
      return { isBlocked: false, rateLimitInfo: null };
    }
    
    const rateLimitInfo = RateLimitUtils.getRateLimitInfo(req);
    
    if (!rateLimitInfo) {
      return { isBlocked: false, rateLimitInfo: null };
    }
    
    return {
      isBlocked: rateLimitInfo.remaining <= 0,
      rateLimitInfo
    };
  }

  private getRemainingAttemptsInfo(email: string, req: Request | undefined): LoginAttemptInfo {
    if (!req) {
      return {
        remaining: this.MAX_LOGIN_ATTEMPTS,
        limit: this.MAX_LOGIN_ATTEMPTS,
        warning: undefined
      };
    }
    
    const rateLimitInfo = RateLimitUtils.getRateLimitInfo(req);
    
    if (!rateLimitInfo) {
      return {
        remaining: this.MAX_LOGIN_ATTEMPTS,
        limit: this.MAX_LOGIN_ATTEMPTS,
        warning: undefined
      };
    }
    
    const remaining = rateLimitInfo.remaining;
    let warning: string | undefined;
    
    if (remaining <= 1) {
      const resetInMinutes = Math.ceil(
        (rateLimitInfo.resetTime.getTime() - Date.now()) / (60 * 1000)
      );
      warning = `⚠️ Last attempt! After this, account will be locked for ${resetInMinutes} minutes.`;
    } else if (remaining <= 2) {
      warning = `⚠️ Only ${remaining} attempts remaining.`;
    }
    
    return {
      remaining,
      limit: rateLimitInfo.limit,
      resetTime: rateLimitInfo.resetTime,
      warning
    };
  }

  private getClientIp(req: Request | undefined): string {
    if (!req) return 'unknown';
    
    // Méthode d'extraction d'IP
    const xForwardedFor = req.headers['x-forwarded-for'];
    if (xForwardedFor) {
      const ips = Array.isArray(xForwardedFor) 
        ? xForwardedFor[0] 
        : xForwardedFor;
      return ips.split(',')[0].trim();
    }
    
    return req.ip || req.socket?.remoteAddress || 'unknown';
  }
  
  // Méthodes additionnelles pour compléter la classe
  async register(registerData: Register, req?: Request): Promise<any> {
    // Implémentation de register
    throw new Error('Method not implemented');
  }
  
  async verifyEmail(userId: string, otpCode: string, req?: Request): Promise<any> {
    // Implémentation de verifyEmail
    throw new Error('Method not implemented');
  }
  
  // ... autres méthodes
}
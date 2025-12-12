// src/services/EmailVerificationService.ts
import { Service } from 'typedi';
import { EmailService } from './EmailService';
import { AppLogger } from '../utils/Logger';
import { BadRequestError } from '../utils/response/errors/bad-request-error';
import { NotFoundError } from '../utils/response/errors/not-found-error';
import { UserRepository } from '../repositories/UserRepository';
import { VerificationStatusResponse } from '../dto/auth/verification-status.dto';
import prisma from '../config/prismaClient';
import { User } from '@prisma/client';

@Service()
export class EmailVerificationService {
  constructor(
    private emailService: EmailService, 
    private userRepository: UserRepository
  ) {}

  private generateCode(): string {
    // Génère un code numérique à 6 chiffres
    return Math.floor(100000 + Math.random() * 900000).toString();
  }

  async createVerification(user: User): Promise<void> {
    try {
      // Invalider les anciens codes
      await prisma.otpCode.updateMany({
        where: { 
          userId: user.id, 
          consumed: false 
        },
        data: { 
          consumed: true 
        }
      });

      // Créer une nouvelle vérification
      const code = this.generateCode();
      const expiresAt = new Date(Date.now() + 15 * 60 * 1000); // 15 minutes

      await prisma.otpCode.create({
        data: {
          code,
          purpose: 'EMAIL_VERIFICATION',
          expiresAt,
          consumed: false,
          userId: user.id,
        }
      });

      // Envoyer l'email avec le code
      await this.emailService.sendVerificationCode(user.email, code);

      AppLogger.info(`Verification code created for user ${user.id}`);
    } catch (error: any) {
      AppLogger.error(`Error creating verification code: ${error.message}`);
      throw error;
    }
  }

  async verifyCode(userId: string, code: string): Promise<void> {
    try {
      // Trouver le code OTP non consommé
      const otpCode = await prisma.otpCode.findFirst({
        where: {
          userId,
          code,
          purpose: 'EMAIL_VERIFICATION',
          consumed: false,
          expiresAt: {
            gt: new Date()
          }
        },
        include: {
          user: true
        }
      });

      if (!otpCode) {
        throw new BadRequestError('Code invalide ou expiré');
      }

      // Vérifier le nombre maximum de tentatives
      // Note: Votre modèle OTP n'a pas de champ "attempts", 
      // vous pouvez soit l'ajouter ou gérer autrement
      
      // Si le code est correct
      if (otpCode.code === code) {
        const user = await prisma.user.update({
          where: { id: userId },
          data: { 
            // Note: Votre schéma n'a pas de champ is_email_verified
            // Vous pouvez l'ajouter ou utiliser un autre champ
            // Pour l'instant, je vais utiliser une stratégie alternative
            // Vous pouvez stocker l'état de vérification dans les métadonnées
            // ou ajouter un champ dans le modèle User
          }
        });

        // Marquer le code OTP comme consommé
        await prisma.otpCode.update({
          where: { id: otpCode.id },
          data: { 
            consumed: true 
          }
        });

        AppLogger.info(`Email verified for user ${userId}`);
      } else {
        throw new BadRequestError('Code incorrect');
      }
    } catch (error: any) {
      AppLogger.error(`Error verifying code: ${error.message}`);
      throw error;
    }
  }

  async resendVerificationCode(userId: string): Promise<void> {
    const user = await prisma.user.findUnique({
      where: { id: userId }
    });
    
    if (!user) {
      throw new NotFoundError('Utilisateur non trouvé');
    }

    // Vérifier si l'email est déjà vérifié
    // Note: Ajoutez cette logique selon votre implémentation

    await this.createVerification(user);
  }

  async getVerificationStatus(userId: string): Promise<VerificationStatusResponse> {
    try {
      const user = await prisma.user.findUnique({
        where: { id: userId }
      });
      
      if (!user) {
        throw new NotFoundError('User not found');
      }

      // Vérifier si l'email est déjà vérifié
      // Note: Vous devez définir comment stocker cette information

      // Chercher le code OTP actif le plus récent
      const activeOtp = await prisma.otpCode.findFirst({
        where: {
          userId,
          purpose: 'EMAIL_VERIFICATION',
          consumed: false,
          expiresAt: {
            gt: new Date()
          }
        },
        orderBy: { 
          createdAt: 'desc' 
        }
      });

      // Chercher la dernière tentative
      const lastAttempt = await prisma.otpCode.findFirst({
        where: { 
          userId,
          purpose: 'EMAIL_VERIFICATION' 
        },
        orderBy: { 
          createdAt: 'desc' 
        }
      });

      const now = Date.now();
      const cooldownPeriod = 5 * 60 * 1000; // 5 minutes en millisecondes
      const lastRequest = lastAttempt?.createdAt;
      const canRequestNewCode = !lastRequest || now - lastRequest.getTime() > cooldownPeriod;

      // Calcul des délais en minutes
      let expiresInMinutes: number | undefined;
      if (activeOtp?.expiresAt) {
        const diff = activeOtp.expiresAt.getTime() - now;
        expiresInMinutes = Math.max(0, Math.ceil(diff / (60 * 1000)));
      }

      let nextCodeRequestInMinutes: number | undefined;
      if (!canRequestNewCode && lastRequest) {
        const diff = lastRequest.getTime() + cooldownPeriod - now;
        nextCodeRequestInMinutes = Math.max(0, Math.ceil(diff / (60 * 1000)));
      }

      let lastAttemptInMinutes: number | undefined;
      if (lastAttempt?.createdAt) {
        const diff = now - lastAttempt.createdAt.getTime();
        lastAttemptInMinutes = Math.ceil(diff / (60 * 1000));
      }

      return {
        hasActiveCode: !!activeOtp,
        expiresInMinutes,
        canRequestNewCode,
        nextCodeRequestInMinutes,
        // Note: Vous n'avez pas de champ "attempts" dans OtpCode
        // remainingAttempts: activeOtp ? 3 - (activeOtp.attempts || 0) : undefined,
        verificationStatus: {
          isVerified: false, // Modifier selon votre logique de vérification
          lastAttemptInMinutes,
        },
      };
    } catch (error: any) {
      AppLogger.error(`Error getting verification status: ${error.message}`);
      throw error;
    }
  }
}
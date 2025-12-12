import { Request, Response, NextFunction } from 'express';
import { Service } from 'typedi';
import { AuthService } from '../services/auth.service';
import logger from '../utils/logger';

@Service()
export class AuthController {
  constructor(private authService: AuthService) {}

  async register(req: Request, res: Response, next: NextFunction) {
    try {
      logger.info(`Registration attempt: ${req.body.email}`);
      const result = await this.authService.register(req.body);
      res.status(201).json({
        success: true,
        message: 'Registration successful. Please verify your OTP.',
        data: {
          user: {
            id: result.user.id,
            name: result.user.name,
            email: result.user.email,
            phone: result.user.phone,
          },
          tokens: result.tokens,
        },
      });
    } catch (error) {
      logger.error('Registration error', error);
      next(error);
    }
  }

  async login(req: Request, res: Response, next: NextFunction) {
    try {
      logger.info(`Login attempt: ${req.body.email}`);
      const ipAddress = req.ip || '';
      const userAgent = req.get('user-agent') || '';
      const result = await this.authService.login(req.body, ipAddress, userAgent);

      logger.info(`Successful login: ${req.body.email}`);
      res.json({
        success: true,
        message: 'Login successful',
        data: {
          user: {
            id: result.user.id,
            name: result.user.name,
            email: result.user.email,
            phone: result.user.phone,
            role: result.user.role,
          },
          tokens: result.tokens,
        },
      });
    } catch (error) {
      logger.error('Login error', error);
      next(error);
    }
  }

  async verifyOTP(req: Request, res: Response, next: NextFunction) {
    try {
      logger.info(`OTP verification attempt: ${req.body.phone}`);
      const user = await this.authService.verifyOTP(req.body);
      logger.info(`OTP verified: ${req.body.phone}`);
      res.json({
        success: true,
        message: 'OTP verified successfully',
        data: {
          user: {
            id: user.id,
            name: user.name,
            email: user.email,
            phone: user.phone,
            isActive: user.isActive,
          },
        },
      });
    } catch (error) {
      logger.error('OTP verification error', error);
      next(error);
    }
  }

  async refreshToken(req: Request, res: Response, next: NextFunction) {
    try {
      const tokens = await this.authService.refreshToken(req.body.refreshToken);
      res.json({
        success: true,
        message: 'Token refreshed',
        data: { tokens },
      });
    } catch (error) {
      logger.error('Token refresh error', error);
      next(error);
    }
  }

  async logout(req: Request, res: Response, next: NextFunction) {
    try {
      const refreshToken = req.body.refreshToken;
      if (refreshToken) {
        await this.authService.logout(refreshToken);
        logger.info('User logged out');
      }
      res.json({
        success: true,
        message: 'Logged out successfully',
      });
    } catch (error) {
      logger.error('Logout error', error);
      next(error);
    }
  }
}

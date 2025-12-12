import { Router } from 'express';
import { Container } from 'typedi';
import { AuthController } from '../controllers/auth.controller';
import { RegisterDTO, LoginDTO, VerifyOTPDTO, RefreshTokenDTO } from '../dto/auth.dto';
import { validateRequest } from '../middlewares/validation.middleware';
import { requireAuth } from '../middlewares/auth.middleware';

const router = Router();
const authController = Container.get(AuthController);

// Register
router.post('/register', validateRequest(RegisterDTO), (req, res, next) =>
  authController.register(req, res, next)
);

// Login
router.post('/login', validateRequest(LoginDTO), (req, res, next) =>
  authController.login(req, res, next)
);

// Verify OTP
router.post('/verify-otp', validateRequest(VerifyOTPDTO), (req, res, next) =>
  authController.verifyOTP(req, res, next)
);

// Refresh Token
router.post('/refresh', validateRequest(RefreshTokenDTO), (req, res, next) =>
  authController.refreshToken(req, res, next)
);

// Logout
router.post('/logout', requireAuth, (req, res, next) =>
  authController.logout(req, res, next)
);

export default router;

import express from 'express';
import UserController from '../controllers/UserController';



const router = express.Router();


router.post('/register', UserController.register);
router.post('/login', UserController.login);
router.post('/verify-email',  UserController.verifyEmail);

// Dans vos routes
router.get('/rate-limit-test', (req, res) => {
    const rateLimitInfo = (req as any).rateLimitInfo;
    
    res.json({
      success: true,
      message: 'Rate limit test',
      data: {
        clientIp: req.clientIp,
        rateLimitInfo: rateLimitInfo || 'No rate limit info',
        headers: {
          'x-forwarded-for': req.headers['x-forwarded-for'],
          'user-agent': req.headers['user-agent']
        }
      }
    });
  });
export default router;
import { Router } from 'express';
import { Container } from 'typedi';
import { BetController } from '../controllers/bet.controller';
import { CreateBetDTO, ListBetsDTO } from '../dto/bet.dto';
import { validateRequest } from '../middlewares/validation.middleware';
import { requireAuth } from '../middlewares/auth.middleware';

const router = Router();
const betController = Container.get(BetController);

// Create bet
router.post('/', requireAuth, validateRequest(CreateBetDTO), (req, res, next) =>
  betController.createBet(req, res, next)
);

// Accept bet
router.post('/:betId/accept', requireAuth, (req, res, next) =>
  betController.acceptBet(req, res, next)
);

// Cancel bet
router.post('/:betId/cancel', requireAuth, (req, res, next) =>
  betController.cancelBet(req, res, next)
);

// List bets
router.get('/', validateRequest(ListBetsDTO), (req, res, next) =>
  betController.listBets(req, res, next)
);

// Get bet by ID
router.get('/:betId', (req, res, next) =>
  betController.getBetById(req, res, next)
);

export default router;

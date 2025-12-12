import { Router } from 'express';
import { Container } from 'typedi';
import { FightController } from '../controllers/fight.controller';
import { CreateFightDTO, UpdateFightStatusDTO, ListFightsDTO } from '../dto/fight.dto';
import { validateRequest } from '../middlewares/validation.middleware';
import { requireAdmin } from '../middlewares/auth.middleware';

const router = Router();
const fightController = Container.get(FightController);

// Create fight (admin only)
router.post('/', requireAdmin, validateRequest(CreateFightDTO), (req, res, next) =>
  fightController.createFight(req, res, next)
);

// Update fight status (admin only)
router.patch('/:fightId/status', requireAdmin, validateRequest(UpdateFightStatusDTO), (req, res, next) =>
  fightController.updateFightStatus(req, res, next)
);

// Validate fight result (admin only)
router.post('/:fightId/validate-result', requireAdmin, (req, res, next) =>
  fightController.validateFightResult(req, res, next)
);

// List fights
router.get('/', validateRequest(ListFightsDTO), (req, res, next) =>
  fightController.listFights(req, res, next)
);

// Get fight by ID
router.get('/:fightId', (req, res, next) =>
  fightController.getFightById(req, res, next)
);

export default router;

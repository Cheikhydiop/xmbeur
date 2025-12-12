import { Router } from 'express';
import { Container } from 'typedi';
import { FighterController } from '../controllers/fighter.controller';
import { CreateFighterDTO, UpdateFighterDTO, ListFightersDTO } from '../dto/fighter.dto';
import { validateRequest } from '../middlewares/validation.middleware';
import { requireAdmin } from '../middlewares/auth.middleware';

const router = Router();
const fighterController = Container.get(FighterController);

// Create fighter (admin only)
router.post('/', requireAdmin, validateRequest(CreateFighterDTO), (req, res, next) =>
  fighterController.createFighter(req, res, next)
);

// Update fighter (admin only)
router.patch('/:fighterId', requireAdmin, validateRequest(UpdateFighterDTO), (req, res, next) =>
  fighterController.updateFighter(req, res, next)
);

// List fighters
router.get('/', validateRequest(ListFightersDTO), (req, res, next) =>
  fighterController.listFighters(req, res, next)
);

// Get fighter by ID
router.get('/:fighterId', (req, res, next) =>
  fighterController.getFighterById(req, res, next)
);

// Delete fighter (admin only)
router.delete('/:fighterId', requireAdmin, (req, res, next) =>
  fighterController.deleteFighter(req, res, next)
);

export default router;

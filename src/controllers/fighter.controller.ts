import { Request, Response, NextFunction } from 'express';
import { Service } from 'typedi';
import { FighterService } from '../services/fighter.service';
import logger from '../utils/logger';

@Service()
export class FighterController {
  constructor(private fighterService: FighterService) {}

  async createFighter(req: Request, res: Response, next: NextFunction) {
    try {
      logger.info('Admin creating new fighter');
      const fighter = await this.fighterService.createFighter(req.body);
      res.status(201).json({
        success: true,
        message: 'Fighter created successfully',
        data: fighter,
      });
    } catch (error) {
      logger.error('Create fighter error', error);
      next(error);
    }
  }

  async updateFighter(req: Request, res: Response, next: NextFunction) {
    try {
      const fighterId = req.params.fighterId;
      logger.info(`Admin updating fighter: ${fighterId}`);
      const fighter = await this.fighterService.updateFighter(fighterId, req.body);
      res.json({
        success: true,
        message: 'Fighter updated successfully',
        data: fighter,
      });
    } catch (error) {
      logger.error('Update fighter error', error);
      next(error);
    }
  }

  async listFighters(req: Request, res: Response, next: NextFunction) {
    try {
      const fighters = await this.fighterService.listFighters(req.query as any);
      res.json({
        success: true,
        message: 'Fighters retrieved successfully',
        data: fighters,
      });
    } catch (error) {
      logger.error('List fighters error', error);
      next(error);
    }
  }

  async getFighterById(req: Request, res: Response, next: NextFunction) {
    try {
      const fighterId = req.params.fighterId;
      logger.info(`Fetching fighter: ${fighterId}`);
      const fighter = await this.fighterService.getFighterById(fighterId);
      res.json({
        success: true,
        message: 'Fighter retrieved successfully',
        data: fighter,
      });
    } catch (error) {
      logger.error('Get fighter error', error);
      next(error);
    }
  }

  async deleteFighter(req: Request, res: Response, next: NextFunction) {
    try {
      const fighterId = req.params.fighterId;
      logger.info(`Admin deleting fighter: ${fighterId}`);
      await this.fighterService.deleteFighter(fighterId);
      res.json({
        success: true,
        message: 'Fighter deleted successfully',
      });
    } catch (error) {
      logger.error('Delete fighter error', error);
      next(error);
    }
  }
}

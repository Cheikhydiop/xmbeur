import { Request, Response, NextFunction } from 'express';
import { Service } from 'typedi';
import { FightService } from '../services/fight.service';
import logger from '../utils/logger';

@Service()
export class FightController {
  constructor(private fightService: FightService) {}

  async createFight(req: Request, res: Response, next: NextFunction) {
    try {
      logger.info('Admin creating new fight');
      const fight = await this.fightService.createFight(req.body);
      res.status(201).json({
        success: true,
        message: 'Fight created successfully',
        data: fight,
      });
    } catch (error) {
      logger.error('Create fight error', error);
      next(error);
    }
  }

  async updateFightStatus(req: Request, res: Response, next: NextFunction) {
    try {
      const fightId = req.params.fightId;
      logger.info(`Admin updating fight status: ${fightId}`);
      const fight = await this.fightService.updateFightStatus(fightId, req.body);
      res.json({
        success: true,
        message: 'Fight status updated',
        data: fight,
      });
    } catch (error) {
      logger.error('Update fight status error', error);
      next(error);
    }
  }

  async validateFightResult(req: Request, res: Response, next: NextFunction) {
    try {
      const adminId = (req as any).user.userId;
      const fightId = req.params.fightId;
      logger.info(`Admin ${adminId} validating result for fight ${fightId}`);
      const result = await this.fightService.validateFightResult(adminId, {
        ...req.body,
        fightId,
      });
      res.status(201).json({
        success: true,
        message: 'Fight result validated and winnings processed',
        data: result,
      });
    } catch (error) {
      logger.error('Validate fight result error', error);
      next(error);
    }
  }

  async listFights(req: Request, res: Response, next: NextFunction) {
    try {
      const fights = await this.fightService.listFights(req.query as any);
      res.json({
        success: true,
        message: 'Fights retrieved successfully',
        data: fights,
      });
    } catch (error) {
      logger.error('List fights error', error);
      next(error);
    }
  }

  async getFightById(req: Request, res: Response, next: NextFunction) {
    try {
      const fightId = req.params.fightId;
      logger.info(`Fetching fight: ${fightId}`);
      const fight = await this.fightService.getFightById(fightId);
      res.json({
        success: true,
        message: 'Fight retrieved successfully',
        data: fight,
      });
    } catch (error) {
      logger.error('Get fight error', error);
      next(error);
    }
  }
}

import { Request, Response, NextFunction } from 'express';
import { Service } from 'typedi';
import { BetService } from '../services/bet.service';
import logger from '../utils/logger';

@Service()
export class BetController {
  constructor(private betService: BetService) {}

  async createBet(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = (req as any).user.userId;
      logger.info(`Creating bet for user: ${userId}`);
      const bet = await this.betService.createBet(userId, req.body);
      res.status(201).json({
        success: true,
        message: 'Bet created successfully',
        data: bet,
      });
    } catch (error) {
      logger.error('Create bet error', error);
      next(error);
    }
  }

  async acceptBet(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = (req as any).user.userId;
      const betId = req.params.betId;
      logger.info(`User ${userId} accepting bet ${betId}`);
      const bet = await this.betService.acceptBet(userId, betId);
      res.json({
        success: true,
        message: 'Bet accepted successfully',
        data: bet,
      });
    } catch (error) {
      logger.error('Accept bet error', error);
      next(error);
    }
  }

  async cancelBet(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = (req as any).user.userId;
      const betId = req.params.betId;
      logger.info(`User ${userId} cancelling bet ${betId}`);
      const bet = await this.betService.cancelBet(userId, betId);
      res.json({
        success: true,
        message: 'Bet cancelled successfully',
        data: bet,
      });
    } catch (error) {
      logger.error('Cancel bet error', error);
      next(error);
    }
  }

  async listBets(req: Request, res: Response, next: NextFunction) {
    try {
      const bets = await this.betService.listBets(req.query as any);
      res.json({
        success: true,
        message: 'Bets retrieved successfully',
        data: bets,
      });
    } catch (error) {
      logger.error('List bets error', error);
      next(error);
    }
  }

  async getBetById(req: Request, res: Response, next: NextFunction) {
    try {
      const betId = req.params.betId;
      logger.info(`Fetching bet: ${betId}`);
      const bet = await this.betService.getBetById(betId);
      res.json({
        success: true,
        message: 'Bet retrieved successfully',
        data: bet,
      });
    } catch (error) {
      logger.error('Get bet error', error);
      next(error);
    }
  }
}

import { Service } from 'typedi';
import { PrismaClient } from '@prisma/client';
import { CreateFightDTOType, UpdateFightStatusDTOType, ValidateFightResultDTOType, ListFightsDTOType } from '../dto/fight.dto';

@Service()
export class FightService {
  constructor(private prisma: PrismaClient) {}

  async createFight(data: CreateFightDTOType) {
    // Verify fighters exist
    const [fighterA, fighterB] = await Promise.all([
      this.prisma.fighter.findUnique({ where: { id: data.fighterAId } }),
      this.prisma.fighter.findUnique({ where: { id: data.fighterBId } }),
    ]);

    if (!fighterA || !fighterB) {
      throw new Error('One or both fighters not found');
    }

    if (data.fighterAId === data.fighterBId) {
      throw new Error('Cannot have the same fighter twice');
    }

    const fight = await this.prisma.fight.create({
      data: {
        title: data.title,
        description: data.description,
        location: data.location,
        scheduledAt: data.scheduledAt,
        fighterAId: data.fighterAId,
        fighterBId: data.fighterBId,
      },
      include: {
        fighterA: true,
        fighterB: true,
      },
    });

    return fight;
  }

  async updateFightStatus(fightId: string, data: UpdateFightStatusDTOType) {
    const fight = await this.prisma.fight.findUnique({
      where: { id: fightId },
    });

    if (!fight) {
      throw new Error('Fight not found');
    }

    const updatedFight = await this.prisma.fight.update({
      where: { id: fightId },
      data: { status: data.status },
      include: {
        fighterA: true,
        fighterB: true,
        result: true,
      },
    });

    // Notify users about fight status change
    if (data.status === 'ONGOING') {
      await this.notifyUsersAboutFight(fightId, 'FIGHT_FINISHED', `${updatedFight.title} is now ongoing`);
    } else if (data.status === 'FINISHED') {
      await this.notifyUsersAboutFight(fightId, 'FIGHT_FINISHED', `${updatedFight.title} has finished`);
    }

    return updatedFight;
  }

  async validateFightResult(adminId: string, data: ValidateFightResultDTOType) {
    const fight = await this.prisma.fight.findUnique({
      where: { id: data.fightId },
      include: { bets: true, result: true },
    });

    if (!fight) {
      throw new Error('Fight not found');
    }

    if (fight.result) {
      throw new Error('Result already validated');
    }

    // Create fight result
    const result = await this.prisma.fightResult.create({
      data: {
        fightId: data.fightId,
        winner: data.winner,
        victoryMethod: data.victoryMethod,
        notes: data.notes,
        adminId,
      },
    });

    // Process winnings
    await this.processWinnings(data.fightId, data.winner);

    // Update fighter stats
    if (data.winner === 'A') {
      await this.prisma.fighter.update({
        where: { id: fight.fighterAId },
        data: { wins: { increment: 1 } },
      });
      await this.prisma.fighter.update({
        where: { id: fight.fighterBId },
        data: { losses: { increment: 1 } },
      });
    } else if (data.winner === 'B') {
      await this.prisma.fighter.update({
        where: { id: fight.fighterBId },
        data: { wins: { increment: 1 } },
      });
      await this.prisma.fighter.update({
        where: { id: fight.fighterAId },
        data: { losses: { increment: 1 } },
      });
    } else {
      await this.prisma.fighter.updateMany({
        where: { id: { in: [fight.fighterAId, fight.fighterBId] } },
        data: { draws: { increment: 1 } },
      });
    }

    return result;
  }

  async processWinnings(fightId: string, winner: 'A' | 'B' | 'DRAW' | null) {
    const bets = await this.prisma.bet.findMany({
      where: { fightId, status: 'ACCEPTED' },
      include: { creator: true, acceptor: true },
    });

    for (const bet of bets) {
      let creatorWins = false;
      let acceptorWins = false;

      if (winner === 'A' && bet.chosenFighter === 'A') {
        creatorWins = true;
      } else if (winner === 'B' && bet.chosenFighter === 'B') {
        acceptorWins = true;
      } else if (winner === 'DRAW') {
        // Return stake on draw
        await this.prisma.wallet.update({
          where: { userId: bet.creatorId },
          data: { lockedBalance: { decrement: bet.amount } },
        });
        if (bet.acceptorId) {
          await this.prisma.wallet.update({
            where: { userId: bet.acceptorId },
            data: { lockedBalance: { decrement: bet.amount } },
          });
        }
        continue;
      }

      // Calculate winnings (double bet amount minus commission)
      const winningAmount = bet.amount * BigInt(2);
      const commissionAmount = winningAmount / BigInt(10); // 10% commission
      const netWinnings = winningAmount - commissionAmount;

      if (creatorWins) {
        const transaction = await this.prisma.transaction.create({
          data: {
            type: 'BET_WIN',
            amount: netWinnings,
            userId: bet.creatorId,
            status: 'CONFIRMED',
          },
        });

        await this.prisma.winning.create({
          data: {
            userId: bet.creatorId,
            betId: bet.id,
            transactionId: transaction.id,
            amount: netWinnings,
          },
        });

        await this.prisma.wallet.update({
          where: { userId: bet.creatorId },
          data: {
            balance: { increment: netWinnings },
            lockedBalance: { decrement: bet.amount },
          },
        });

        await this.prisma.commission.create({
          data: {
            type: 'BET',
            amount: commissionAmount,
            betId: bet.id,
            transactionId: transaction.id,
          },
        });

        // Notify winner
        await this.prisma.notification.create({
          data: {
            userId: bet.creatorId,
            type: 'WIN_CREDITED',
            title: 'Bet won',
            message: `You won ${netWinnings} tokens`,
          },
        });
      }

      if (acceptorWins && bet.acceptorId) {
        const transaction = await this.prisma.transaction.create({
          data: {
            type: 'BET_WIN',
            amount: netWinnings,
            userId: bet.acceptorId,
            status: 'CONFIRMED',
          },
        });

        await this.prisma.winning.create({
          data: {
            userId: bet.acceptorId,
            betId: bet.id,
            transactionId: transaction.id,
            amount: netWinnings,
          },
        });

        await this.prisma.wallet.update({
          where: { userId: bet.acceptorId },
          data: {
            balance: { increment: netWinnings },
            lockedBalance: { decrement: bet.amount },
          },
        });

        await this.prisma.commission.create({
          data: {
            type: 'BET',
            amount: commissionAmount,
            betId: bet.id,
            transactionId: transaction.id,
          },
        });

        // Notify winner
        await this.prisma.notification.create({
          data: {
            userId: bet.acceptorId,
            type: 'WIN_CREDITED',
            title: 'Bet won',
            message: `You won ${netWinnings} tokens`,
          },
        });
      }

      if (!creatorWins && !acceptorWins) {
        // Loser's balance is returned via locked balance removal
        if (creatorWins === false) {
          await this.prisma.wallet.update({
            where: { userId: bet.creatorId },
            data: { lockedBalance: { decrement: bet.amount } },
          });
        }
        if (acceptorWins === false && bet.acceptorId) {
          await this.prisma.wallet.update({
            where: { userId: bet.acceptorId },
            data: { lockedBalance: { decrement: bet.amount } },
          });
        }
      }
    }
  }

  async listFights(data: ListFightsDTOType) {
    return await this.prisma.fight.findMany({
      where: { status: data.status },
      include: {
        fighterA: true,
        fighterB: true,
        result: true,
        bets: { where: { status: 'ACCEPTED' } },
      },
      take: data.limit,
      skip: data.offset,
      orderBy: { scheduledAt: 'asc' },
    });
  }

  async getFightById(fightId: string) {
    const fight = await this.prisma.fight.findUnique({
      where: { id: fightId },
      include: {
        fighterA: true,
        fighterB: true,
        result: true,
        bets: {
          include: {
            creator: { select: { id: true, name: true } },
            acceptor: { select: { id: true, name: true } },
          },
        },
      },
    });

    if (!fight) {
      throw new Error('Fight not found');
    }

    return fight;
  }

  private async notifyUsersAboutFight(fightId: string, type: string, message: string) {
    const bets = await this.prisma.bet.findMany({
      where: { fightId },
      select: { creatorId: true, acceptorId: true },
    });

    const userIds = new Set<string>();
    bets.forEach((bet) => {
      userIds.add(bet.creatorId);
      if (bet.acceptorId) userIds.add(bet.acceptorId);
    });

    for (const userId of userIds) {
      await this.prisma.notification.create({
        data: {
          userId,
          type: type as any,
          title: 'Fight update',
          message,
        },
      });
    }
  }
}

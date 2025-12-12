import { Service } from 'typedi';
import { PrismaClient } from '@prisma/client';
import { CreateBetDTOType, AcceptBetDTOType, ListBetsDTOType } from '../dto/bet.dto';

@Service()
export class BetService {
  constructor(private prisma: PrismaClient) {}

  async createBet(userId: string, data: CreateBetDTOType) {
    // Verify fight exists and is not finished
    const fight = await this.prisma.fight.findUnique({
      where: { id: data.fightId },
    });

    if (!fight) {
      throw new Error('Fight not found');
    }

    if (fight.status === 'FINISHED' || fight.status === 'CANCELLED') {
      throw new Error('Cannot bet on finished or cancelled fights');
    }

    // Verify user has enough balance
    const wallet = await this.prisma.wallet.findUnique({
      where: { userId },
    });

    if (!wallet || wallet.balance < data.amount) {
      throw new Error('Insufficient balance');
    }

    // Lock balance
    await this.prisma.wallet.update({
      where: { userId },
      data: {
        lockedBalance: { increment: data.amount },
      },
    });

    // Create bet
    const bet = await this.prisma.bet.create({
      data: {
        amount: data.amount,
        chosenFighter: data.chosenFighter,
        fightId: data.fightId,
        creatorId: userId,
        taggedUserId: data.taggedUserId,
      },
      include: {
        creator: { select: { id: true, name: true, email: true } },
        fight: { include: { fighterA: true, fighterB: true } },
      },
    });

    // Create notification
    if (data.taggedUserId) {
      await this.prisma.notification.create({
        data: {
          userId: data.taggedUserId,
          type: 'NEW_TAGGED_BET',
          title: 'New tagged bet',
          message: `${bet.creator.name} tagged you in a bet`,
        },
      });
    }

    return bet;
  }

  async acceptBet(userId: string, betId: string) {
    const bet = await this.prisma.bet.findUnique({
      where: { id: betId },
      include: { creator: true, fight: true },
    });

    if (!bet) {
      throw new Error('Bet not found');
    }

    if (bet.status !== 'PENDING') {
      throw new Error('Bet is not pending');
    }

    if (bet.creatorId === userId) {
      throw new Error('Cannot accept your own bet');
    }

    // Verify user has enough balance
    const wallet = await this.prisma.wallet.findUnique({
      where: { userId },
    });

    if (!wallet || wallet.balance < bet.amount) {
      throw new Error('Insufficient balance');
    }

    // Lock balance
    await this.prisma.wallet.update({
      where: { userId },
      data: {
        lockedBalance: { increment: bet.amount },
      },
    });

    // Update bet
    const updatedBet = await this.prisma.bet.update({
      where: { id: betId },
      data: {
        acceptorId: userId,
        status: 'ACCEPTED',
        acceptedAt: new Date(),
      },
      include: {
        creator: { select: { id: true, name: true } },
        acceptor: { select: { id: true, name: true } },
      },
    });

    // Notify creator
    await this.prisma.notification.create({
      data: {
        userId: bet.creatorId,
        type: 'BET_ACCEPTED',
        title: 'Bet accepted',
        message: `${updatedBet.acceptor?.name} accepted your bet`,
      },
    });

    return updatedBet;
  }

  async cancelBet(userId: string, betId: string) {
    const bet = await this.prisma.bet.findUnique({
      where: { id: betId },
    });

    if (!bet) {
      throw new Error('Bet not found');
    }

    if (bet.creatorId !== userId && bet.acceptorId !== userId) {
      throw new Error('Unauthorized');
    }

    if (bet.status !== 'PENDING' && bet.status !== 'ACCEPTED') {
      throw new Error('Cannot cancel this bet');
    }

    // Unlock balance
    await this.prisma.wallet.update({
      where: { userId: bet.creatorId },
      data: {
        lockedBalance: { decrement: bet.amount },
      },
    });

    if (bet.acceptorId) {
      await this.prisma.wallet.update({
        where: { userId: bet.acceptorId },
        data: {
          lockedBalance: { decrement: bet.amount },
        },
      });
    }

    // Update bet
    return await this.prisma.bet.update({
      where: { id: betId },
      data: {
        status: 'CANCELLED',
        cancelledAt: new Date(),
      },
    });
  }

  async listBets(data: ListBetsDTOType) {
    return await this.prisma.bet.findMany({
      where: {
        status: data.status,
        fightId: data.fightId,
        OR: data.userId
          ? [
              { creatorId: data.userId },
              { acceptorId: data.userId },
              { taggedUserId: data.userId },
            ]
          : undefined,
      },
      include: {
        creator: { select: { id: true, name: true } },
        acceptor: { select: { id: true, name: true } },
        fight: { select: { id: true, title: true } },
      },
      take: data.limit,
      skip: data.offset,
      orderBy: { createdAt: 'desc' },
    });
  }

  async getBetById(betId: string) {
    const bet = await this.prisma.bet.findUnique({
      where: { id: betId },
      include: {
        creator: true,
        acceptor: true,
        fight: { include: { fighterA: true, fighterB: true, result: true } },
        winnings: true,
        commissions: true,
      },
    });

    if (!bet) {
      throw new Error('Bet not found');
    }

    return bet;
  }
}

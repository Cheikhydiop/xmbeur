import { Service } from 'typedi';
import { PrismaClient } from '@prisma/client';
import { CreateFighterDTOType, UpdateFighterDTOType, ListFightersDTOType } from '../dto/fighter.dto';

@Service()
export class FighterService {
  constructor(private prisma: PrismaClient) {}

  async createFighter(data: CreateFighterDTOType) {
    return await this.prisma.fighter.create({
      data: {
        name: data.name,
        nickname: data.nickname,
        stable: data.stable,
        birthDate: data.birthDate,
        nationality: data.nationality,
        weight: data.weight,
        height: data.height,
      },
    });
  }

  async updateFighter(fighterId: string, data: UpdateFighterDTOType) {
    const fighter = await this.prisma.fighter.findUnique({
      where: { id: fighterId },
    });

    if (!fighter) {
      throw new Error('Fighter not found');
    }

    return await this.prisma.fighter.update({
      where: { id: fighterId },
      data: {
        ...data,
      },
    });
  }

  async listFighters(data: ListFightersDTOType) {
    return await this.prisma.fighter.findMany({
      where: {
        isActive: data.isActive,
        nationality: data.nationality,
      },
      take: data.limit,
      skip: data.offset,
      orderBy: { wins: 'desc' },
    });
  }

  async getFighterById(fighterId: string) {
    const fighter = await this.prisma.fighter.findUnique({
      where: { id: fighterId },
      include: {
        fightsAsA: true,
        fightsAsB: true,
      },
    });

    if (!fighter) {
      throw new Error('Fighter not found');
    }

    return fighter;
  }

  async deleteFighter(fighterId: string) {
    const fighter = await this.prisma.fighter.findUnique({
      where: { id: fighterId },
      include: {
        fightsAsA: true,
        fightsAsB: true,
      },
    });

    if (!fighter) {
      throw new Error('Fighter not found');
    }

    if (fighter.fightsAsA.length > 0 || fighter.fightsAsB.length > 0) {
      throw new Error('Cannot delete fighter with existing fights');
    }

    return await this.prisma.fighter.delete({
      where: { id: fighterId },
    });
  }
}

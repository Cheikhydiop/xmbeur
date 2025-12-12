import { z } from 'zod';

export const CreateFightDTO = z.object({
  title: z.string().min(3, 'Title must be at least 3 characters'),
  description: z.string().optional(),
  location: z.string().min(2, 'Location required'),
  scheduledAt: z.coerce.date().min(new Date(), 'Fight must be scheduled in the future'),
  fighterAId: z.string().cuid('Invalid fighter ID'),
  fighterBId: z.string().cuid('Invalid fighter ID'),
});

export const UpdateFightStatusDTO = z.object({
  status: z.enum(['SCHEDULED', 'ONGOING', 'FINISHED', 'CANCELLED']),
});

export const ValidateFightResultDTO = z.object({
  fightId: z.string().cuid(),
  winner: z.enum(['A', 'B', 'DRAW']),
  victoryMethod: z.string().optional(),
  notes: z.string().optional(),
});

export const ListFightsDTO = z.object({
  status: z.enum(['SCHEDULED', 'ONGOING', 'FINISHED', 'CANCELLED']).optional(),
  limit: z.number().int().min(1).max(100).default(20),
  offset: z.number().int().min(0).default(0),
});

export type CreateFightDTOType = z.infer<typeof CreateFightDTO>;
export type UpdateFightStatusDTOType = z.infer<typeof UpdateFightStatusDTO>;
export type ValidateFightResultDTOType = z.infer<typeof ValidateFightResultDTO>;
export type ListFightsDTOType = z.infer<typeof ListFightsDTO>;

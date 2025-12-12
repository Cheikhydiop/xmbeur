import { z } from 'zod';

export const CreateFighterDTO = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters'),
  nickname: z.string().optional(),
  stable: z.string().optional(),
  birthDate: z.coerce.date().optional(),
  nationality: z.string().default('Senegal'),
  weight: z.number().positive().optional(),
  height: z.number().positive().optional(),
});

export const UpdateFighterDTO = z.object({
  name: z.string().min(2).optional(),
  nickname: z.string().optional(),
  stable: z.string().optional(),
  birthDate: z.coerce.date().optional(),
  nationality: z.string().optional(),
  weight: z.number().positive().optional(),
  height: z.number().positive().optional(),
  isActive: z.boolean().optional(),
  wins: z.number().int().min(0).optional(),
  losses: z.number().int().min(0).optional(),
  draws: z.number().int().min(0).optional(),
});

export const ListFightersDTO = z.object({
  isActive: z.boolean().optional(),
  nationality: z.string().optional(),
  limit: z.number().int().min(1).max(100).default(20),
  offset: z.number().int().min(0).default(0),
});

export type CreateFighterDTOType = z.infer<typeof CreateFighterDTO>;
export type UpdateFighterDTOType = z.infer<typeof UpdateFighterDTO>;
export type ListFightersDTOType = z.infer<typeof ListFightersDTO>;

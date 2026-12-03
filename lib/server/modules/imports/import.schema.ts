import { z } from "zod";

export const importColumnMappingSchema = z.object({
  orderId: z.string().min(1),
  orderedAt: z.string().min(1),
  itemName: z.string().min(1),
  quantity: z.string().min(1),
  unitPrice: z.string().min(1),
  category: z.string().optional(),
});

export const importPreviewOptionsSchema = z.object({
  previewRows: z.coerce.number().int().min(1).max(20).default(8),
  maxFileBytes: z.coerce.number().int().positive().max(8 * 1024 * 1024).default(8 * 1024 * 1024),
});

export type ImportColumnMapping = z.infer<typeof importColumnMappingSchema>;

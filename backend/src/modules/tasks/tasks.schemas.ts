import { z } from "zod";

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const HHMM_RE = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;

export function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return -1;
  return h * 60 + m;
}

export function minutesToTime(totalMin: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(totalMin)));
  const h = String(Math.floor(clamped / 60)).padStart(2, "0");
  const m = String(clamped % 60).padStart(2, "0");
  return `${h}:${m}`;
}

export function computeEndTime(
  startTime: string,
  focusMinutes: number,
): string {
  const startMin = timeToMinutes(startTime);
  const safeStart = startMin >= 0 ? startMin : 9 * 60;
  const safeFocus = Math.max(1, Math.floor(Number(focusMinutes) || 1));
  return minutesToTime(safeStart + safeFocus);
}

const isoDateSchema = z
  .string()
  .regex(ISO_DATE_RE, "Date must be in YYYY-MM-DD format")
  .refine((val) => {
    const [y, m, d] = val.split("-").map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    return (
      dt.getUTCFullYear() === y &&
      dt.getUTCMonth() === m - 1 &&
      dt.getUTCDate() === d
    );
  }, "Invalid calendar date");

const hhmmSchema = z
  .string()
  .regex(HHMM_RE, "Time must be in 24-hour HH:mm format");

export const taskIdParamSchema = z.object({
  id: z.string().uuid("Task id must be a valid UUID"),
});

export const listTasksQuerySchema = z.object({
  filter: z.enum(["today", "upcoming", "overdue", "done"]).optional(),
  todayIso: isoDateSchema.optional(),
  date: isoDateSchema.optional(),
  done: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
  search: z.string().trim().max(120).optional(),
  sort: z.enum(["asc", "desc"]).default("asc"),
});

export const createTaskSchema = z
  .object({
    id: z.string().uuid().optional(),
    title: z.string().trim().min(1, "Task title is required").max(200),
    date: isoDateSchema,
    startTime: hhmmSchema,
    endTime: hhmmSchema.optional(),
    focusMinutes: z.coerce.number().int().min(1).max(1439),
    breakMinutes: z.coerce.number().int().min(1).max(120).default(5),
    notifyWhenDistracted: z.boolean().default(true),
    description: z.string().trim().max(500).optional(),
    done: z.boolean().default(false),
    coverImage: z.string().max(1_500_000).optional(),
  })
  .superRefine((data, ctx) => {
    const resolvedEnd =
      data.endTime ?? computeEndTime(data.startTime, data.focusMinutes);
    if (timeToMinutes(resolvedEnd) <= timeToMinutes(data.startTime)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["endTime"],
        message: "endTime must be later than startTime",
      });
    }
  });

export const putTaskSchema = z
  .object({
    title: z.string().trim().min(1, "Task title is required").max(200),
    date: isoDateSchema,
    startTime: hhmmSchema,
    endTime: hhmmSchema,
    focusMinutes: z.coerce.number().int().min(1).max(1439),
    breakMinutes: z.coerce.number().int().min(1).max(120),
    notifyWhenDistracted: z.boolean(),
    description: z.string().trim().max(500).nullable().optional(),
    done: z.boolean().default(false),
    coverImage: z.string().max(1_500_000).nullable().optional(),
  })
  .refine(
    (data) => timeToMinutes(data.endTime) > timeToMinutes(data.startTime),
    {
      path: ["endTime"],
      message: "endTime must be later than startTime",
    },
  );

export const patchTaskSchema = z
  .object({
    title: z.string().trim().min(1).max(200).optional(),
    date: isoDateSchema.optional(),
    startTime: hhmmSchema.optional(),
    endTime: hhmmSchema.optional(),
    focusMinutes: z.coerce.number().int().min(1).max(1439).optional(),
    breakMinutes: z.coerce.number().int().min(1).max(120).optional(),
    notifyWhenDistracted: z.boolean().optional(),
    description: z.string().trim().max(500).nullable().optional(),
    done: z.boolean().optional(),
    coverImage: z.string().max(1_500_000).nullable().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided for update",
  });

export type ListTasksQuery = z.infer<typeof listTasksQuerySchema>;
export type CreateTaskInput = z.infer<typeof createTaskSchema>;
export type PutTaskInput = z.infer<typeof putTaskSchema>;
export type PatchTaskInput = z.infer<typeof patchTaskSchema>;

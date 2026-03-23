import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { requireAuth, type AuthedRequest } from "../middleware/requireAuth.js";

export const tasksRouter = Router();

function etDateString(d = new Date()) {
  // en-CA gives YYYY-MM-DD
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Expected YYYY-MM-DD");

const upsertSchema = z.object({
  logDate: isoDate.optional(),
  workTimeHours: z.coerce.number().finite().min(0).max(24),
  techCallCount: z.coerce.number().int().min(0).max(99),
  hrCallCount: z.coerce.number().int().min(0).max(99),
  bidCount: z.coerce.number().int().min(0).max(999),
  englishStudy: z.string().max(4000).optional().default(""),
  techStudy: z.string().max(4000).optional().default(""),
  other: z.string().max(4000).optional().default(""),
});

tasksRouter.get("/", requireAuth, async (req: AuthedRequest, res) => {
  const query = z
    .object({
      from: isoDate.optional(),
      to: isoDate.optional(),
    })
    .safeParse(req.query);
  if (!query.success) return res.status(400).json({ error: query.error.flatten() });

  const today = etDateString();
  const from = query.data.from ?? etDateString(new Date(Date.now() - 30 * 24 * 60 * 60 * 1000));
  const to = query.data.to ?? today;

  const logs = await prisma.taskLog.findMany({
    where: { userId: req.user!.id, logDate: { gte: from, lte: to } },
    orderBy: [{ logDate: "desc" }, { createdAt: "desc" }],
  });

  res.json({ from, to, today, logs });
});

tasksRouter.get("/today", requireAuth, async (req: AuthedRequest, res) => {
  const today = etDateString();
  const log = await prisma.taskLog.findUnique({
    where: { userId_logDate: { userId: req.user!.id, logDate: today } },
  });
  res.json({ today, log });
});

tasksRouter.get("/by-date", requireAuth, async (req: AuthedRequest, res) => {
  const query = z
    .object({
      date: isoDate.optional(),
    })
    .safeParse(req.query);
  if (!query.success) return res.status(400).json({ error: query.error.flatten() });

  const today = etDateString();
  const date = query.data.date ?? today;

  const log = await prisma.taskLog.findUnique({
    where: { userId_logDate: { userId: req.user!.id, logDate: date } },
  });

  res.json({ today, date, log });
});

tasksRouter.get("/stats", requireAuth, async (req: AuthedRequest, res) => {
  const today = etDateString();
  const days = 7;
  const dateKeys = Array.from({ length: days }, (_, i) => etDateString(new Date(Date.now() - i * 24 * 60 * 60 * 1000)));
  const oldest = dateKeys[dateKeys.length - 1] ?? today;

  const logs = await prisma.taskLog.findMany({
    where: { userId: req.user!.id, logDate: { gte: oldest, lte: today } },
    select: { logDate: true, workTimeHours: true },
  });

  const byDate = new Map(logs.map((l) => [l.logDate, l.workTimeHours] as const));
  const last7DaysHours = dateKeys.reduce((acc, d) => acc + (byDate.get(d) ?? 0), 0);
  const todayHours = byDate.get(today) ?? 0;

  res.json({
    today,
    todayHours,
    last7DaysHours,
  });
});

tasksRouter.post("/", requireAuth, async (req: AuthedRequest, res) => {
  const parsed = upsertSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });

  const logDate = parsed.data.logDate ?? etDateString();

  const log = await prisma.taskLog.upsert({
    where: { userId_logDate: { userId: req.user!.id, logDate } },
    update: {
      workTimeHours: parsed.data.workTimeHours,
      techCallCount: parsed.data.techCallCount,
      hrCallCount: parsed.data.hrCallCount,
      bidCount: parsed.data.bidCount,
      englishStudy: parsed.data.englishStudy,
      techStudy: parsed.data.techStudy,
      other: parsed.data.other,
    },
    create: {
      userId: req.user!.id,
      logDate,
      workTimeHours: parsed.data.workTimeHours,
      techCallCount: parsed.data.techCallCount,
      hrCallCount: parsed.data.hrCallCount,
      bidCount: parsed.data.bidCount,
      englishStudy: parsed.data.englishStudy,
      techStudy: parsed.data.techStudy,
      other: parsed.data.other,
    },
  });

  res.json(log);
});

tasksRouter.delete("/:id", requireAuth, async (req: AuthedRequest, res) => {
  const del = await prisma.taskLog.deleteMany({
    where: { id: req.params.id, userId: req.user!.id },
  });
  if (del.count === 0) return res.status(404).json({ error: "Not found" });
  res.json({ ok: true });
});


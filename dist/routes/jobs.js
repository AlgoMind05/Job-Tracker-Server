import { Router } from "express";
import { z } from "zod";
import multer from "multer";
import path from "node:path";
import fs from "node:fs";
import { prisma } from "../lib/prisma.js";
import { requireAuth } from "../middleware/requireAuth.js";
export const jobsRouter = Router();
const uploadsDir = path.join(process.cwd(), "uploads");
fs.mkdirSync(uploadsDir, { recursive: true });
const upload = multer({
    storage: multer.diskStorage({
        destination: (_req, _file, cb) => cb(null, uploadsDir),
        filename: (_req, file, cb) => {
            const safe = file.originalname.replace(/[^a-zA-Z0-9._-]/g, "_");
            cb(null, `${Date.now()}_${safe}`);
        },
    }),
    limits: { fileSize: 10 * 1024 * 1024 },
});
const emptyToNull = (v) => (typeof v === "string" && v.trim() === "" ? null : v);
const jobInputSchema = z.object({
    profileId: z.preprocess(emptyToNull, z.string().nullable().optional()),
    jobTitle: z.string().min(1).max(120),
    // Company name is optional; allow empty string.
    companyName: z.string().max(120).optional().default(""),
    jobUrl: z.string().url(),
    coverLetter: z.preprocess(emptyToNull, z.string().max(20000).nullable().optional()),
    status: z.enum(["SAVED", "APPLIED", "INTERVIEW", "OFFER", "REJECTED"]).optional(),
    appliedAt: z.preprocess(emptyToNull, z.string().nullable().optional()), // ISO date
});
jobsRouter.get("/", requireAuth, async (req, res) => {
    const from = req.query.from ? new Date(String(req.query.from)) : undefined;
    const to = req.query.to ? new Date(String(req.query.to)) : undefined;
    const jobs = await prisma.job.findMany({
        where: {
            userId: req.user.id,
            ...(from || to
                ? {
                    createdAt: {
                        ...(from ? { gte: from } : {}),
                        ...(to ? { lte: to } : {}),
                    },
                }
                : {}),
        },
        orderBy: { createdAt: "desc" },
        include: { profile: true },
    });
    res.json(jobs);
});
jobsRouter.post("/", requireAuth, upload.single("resume"), async (req, res) => {
    const parsed = jobInputSchema.safeParse(req.body);
    if (!parsed.success)
        return res.status(400).json({ error: parsed.error.flatten() });
    const data = parsed.data;
    const appliedAt = data.appliedAt ? new Date(data.appliedAt) : null;
    const resumePath = req.file ? `uploads/${req.file.filename}` : null;
    const job = await prisma.job.create({
        data: {
            userId: req.user.id,
            profileId: data.profileId ?? null,
            jobTitle: data.jobTitle,
            companyName: data.companyName ?? "",
            jobUrl: data.jobUrl,
            coverLetter: data.coverLetter ?? null,
            resumePath,
            status: data.status ?? "APPLIED",
            appliedAt,
        },
        include: { profile: true },
    });
    res.json(job);
});
jobsRouter.put("/:id", requireAuth, upload.single("resume"), async (req, res) => {
    const parsed = jobInputSchema.safeParse(req.body);
    if (!parsed.success)
        return res.status(400).json({ error: parsed.error.flatten() });
    const data = parsed.data;
    const appliedAt = data.appliedAt ? new Date(data.appliedAt) : null;
    const resumePath = req.file ? `uploads/${req.file.filename}` : undefined;
    const updated = await prisma.job.updateMany({
        where: { id: req.params.id, userId: req.user.id },
        data: {
            profileId: data.profileId ?? null,
            jobTitle: data.jobTitle,
            companyName: data.companyName ?? "",
            jobUrl: data.jobUrl,
            coverLetter: data.coverLetter ?? null,
            ...(resumePath ? { resumePath } : {}),
            status: data.status ?? "APPLIED",
            appliedAt,
        },
    });
    if (updated.count === 0)
        return res.status(404).json({ error: "Not found" });
    const job = await prisma.job.findUnique({
        where: { id: req.params.id },
        include: { profile: true },
    });
    res.json(job);
});
jobsRouter.delete("/:id", requireAuth, async (req, res) => {
    const deleted = await prisma.job.deleteMany({ where: { id: req.params.id, userId: req.user.id } });
    if (deleted.count === 0)
        return res.status(404).json({ error: "Not found" });
    res.json({ ok: true });
});

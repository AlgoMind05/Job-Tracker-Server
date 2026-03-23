import { Router } from "express";
import { z } from "zod";
import multer from "multer";
import path from "node:path";
import fs from "node:fs";
import { prisma } from "../lib/prisma.js";
import { requireAuth } from "../middleware/requireAuth.js";
export const recordingsRouter = Router();
const recordingsDir = path.join(process.cwd(), "uploads", "recordings");
fs.mkdirSync(recordingsDir, { recursive: true });
const upload = multer({
    storage: multer.diskStorage({
        destination: (_req, _file, cb) => cb(null, recordingsDir),
        filename: (_req, file, cb) => {
            const safe = file.originalname.replace(/[^a-zA-Z0-9._-]/g, "_");
            cb(null, `${Date.now()}_${safe}`);
        },
    }),
    fileFilter: (_req, file, cb) => {
        if (file.fieldname === "file") {
            if (file.mimetype && file.mimetype.startsWith("video/"))
                return cb(null, true);
            return cb(new Error("Only video files are allowed"));
        }
        if (file.fieldname === "captions") {
            const isVtt = file.mimetype === "text/vtt" ||
                file.mimetype === "text/plain" ||
                file.originalname.toLowerCase().endsWith(".vtt");
            if (isVtt)
                return cb(null, true);
            return cb(new Error("Captions must be a .vtt file"));
        }
        return cb(new Error("Unexpected file field"));
    },
    limits: { fileSize: 1024 * 1024 * 1024 }, // 1GB
});
const createSchema = z.object({
    title: z.string().min(1).max(140),
    description: z.string().min(1).max(4000),
    type: z.enum([
        "HR_SCREENING_CALL",
        "TECHNICAL_DISCUSSION",
        "LIVE_CODING_TEST",
        "FINAL_INTERVIEW",
        "UPWORK_CALL",
        "DISCORD_CALL",
        "OTHER",
    ]),
});
recordingsRouter.get("/", requireAuth, async (req, res) => {
    const status = req.query.status ? String(req.query.status) : undefined;
    const type = req.query.type ? String(req.query.type) : undefined;
    const mineRaw = req.query.mine ? String(req.query.mine) : undefined;
    const favoritesOnly = req.query.favorites === "1" || req.query.favorites === "true" || req.query.favorites === "yes";
    let mine = undefined;
    if (mineRaw !== undefined) {
        const s = mineRaw.toLowerCase().trim();
        if (s === "1" || s === "true" || s === "yes")
            mine = true;
        else if (s === "0" || s === "false" || s === "no")
            mine = false;
        else
            return res.status(400).json({ error: "Invalid mine filter" });
    }
    const allowedTypes = new Set([
        "HR_SCREENING_CALL",
        "TECHNICAL_DISCUSSION",
        "LIVE_CODING_TEST",
        "FINAL_INTERVIEW",
        "UPWORK_CALL",
        "DISCORD_CALL",
        "OTHER",
    ]);
    if (type && !allowedTypes.has(type))
        return res.status(400).json({ error: "Invalid type filter" });
    const recordings = await prisma.recording.findMany({
        where: {
            userId: req.user.id,
            ...(status ? { status: status } : {}),
            ...(type ? { type: type } : {}),
            ...(mine !== undefined ? { isMine: mine } : {}),
            ...(favoritesOnly ? { isFavorite: true } : {}),
        },
        orderBy: { createdAt: "desc" },
    });
    res.json(recordings);
});
recordingsRouter.patch("/:id/favorite", requireAuth, async (req, res) => {
    const body = z.object({ isFavorite: z.boolean() }).safeParse(req.body);
    if (!body.success)
        return res.status(400).json({ error: body.error.flatten() });
    const updated = await prisma.recording.updateMany({
        where: { id: req.params.id, userId: req.user.id },
        data: { isFavorite: body.data.isFavorite },
    });
    if (updated.count === 0)
        return res.status(404).json({ error: "Not found" });
    const r = await prisma.recording.findUnique({ where: { id: req.params.id } });
    res.json(r);
});
recordingsRouter.patch("/:id/mine", requireAuth, async (req, res) => {
    const body = z.object({ isMine: z.boolean() }).safeParse(req.body);
    if (!body.success)
        return res.status(400).json({ error: body.error.flatten() });
    const updated = await prisma.recording.updateMany({
        where: { id: req.params.id, userId: req.user.id },
        data: { isMine: body.data.isMine },
    });
    if (updated.count === 0)
        return res.status(404).json({ error: "Not found" });
    const r = await prisma.recording.findUnique({ where: { id: req.params.id } });
    res.json(r);
});
recordingsRouter.get("/:id/download", requireAuth, async (req, res) => {
    const r = await prisma.recording.findFirst({
        where: { id: req.params.id, userId: req.user.id },
    });
    if (!r)
        return res.status(404).json({ error: "Not found" });
    const abs = path.join(process.cwd(), r.filePath);
    if (!abs.startsWith(path.join(process.cwd(), "uploads")))
        return res.status(400).json({ error: "Invalid file path" });
    res.download(abs, path.basename(abs));
});
recordingsRouter.get("/:id", requireAuth, async (req, res) => {
    const r = await prisma.recording.findFirst({
        where: { id: req.params.id, userId: req.user.id },
    });
    if (!r)
        return res.status(404).json({ error: "Not found" });
    res.json(r);
});
recordingsRouter.post("/", requireAuth, upload.fields([
    { name: "file", maxCount: 1 },
    { name: "captions", maxCount: 1 },
]), async (req, res) => {
    const parsed = createSchema.safeParse(req.body);
    if (!parsed.success)
        return res.status(400).json({ error: parsed.error.flatten() });
    const mineBody = req.body?.isMine;
    let isMine = true;
    if (mineBody !== undefined && mineBody !== null && String(mineBody).trim() !== "") {
        const s = String(mineBody).toLowerCase().trim();
        if (s === "1" || s === "true" || s === "yes")
            isMine = true;
        else if (s === "0" || s === "false" || s === "no")
            isMine = false;
        else
            return res.status(400).json({ error: "Invalid isMine value" });
    }
    const files = req.files;
    const video = files.file?.[0];
    const captions = files.captions?.[0];
    if (!video)
        return res.status(400).json({ error: "File is required" });
    const filePath = `uploads/recordings/${video.filename}`;
    const captionsPath = captions ? `uploads/recordings/${captions.filename}` : null;
    const r = await prisma.recording.create({
        data: {
            userId: req.user.id,
            title: parsed.data.title,
            description: parsed.data.description,
            type: parsed.data.type,
            isMine,
            status: "COMPLETED",
            filePath,
            captionsPath,
            mimeType: video.mimetype,
            sizeBytes: video.size,
        },
    });
    res.json(r);
});
recordingsRouter.delete("/:id", requireAuth, async (req, res) => {
    const r = await prisma.recording.findFirst({
        where: { id: req.params.id, userId: req.user.id },
    });
    if (!r)
        return res.status(404).json({ error: "Not found" });
    const toDelete = [r.filePath, r.captionsPath].filter(Boolean);
    try {
        for (const p of toDelete) {
            const abs = path.join(process.cwd(), p);
            if (abs.startsWith(path.join(process.cwd(), "uploads")))
                fs.unlinkSync(abs);
        }
    }
    catch {
        // ignore missing file
    }
    await prisma.recording.delete({ where: { id: r.id } });
    res.json({ ok: true });
});

import { Router } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { signToken } from "../lib/auth.js";
import { requireAuth } from "../middleware/requireAuth.js";
export const authRouter = Router();
authRouter.post("/register", async (req, res) => {
    const body = z
        .object({
        email: z.string().email(),
        password: z.string().min(8),
        displayName: z.string().min(1).max(64),
    })
        .safeParse(req.body);
    if (!body.success)
        return res.status(400).json({ error: body.error.flatten() });
    const { email, password, displayName } = body.data;
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing)
        return res.status(409).json({ error: "Email already exists" });
    const passwordHash = await bcrypt.hash(password, 10);
    const user = await prisma.user.create({ data: { email, passwordHash, displayName } });
    const token = signToken({ sub: user.id, email: user.email, displayName: user.displayName });
    return res.json({
        token,
        user: { id: user.id, email: user.email, displayName: user.displayName, createdAt: user.createdAt },
    });
});
authRouter.post("/login", async (req, res) => {
    const body = z
        .object({ email: z.string().email(), password: z.string().min(1) })
        .safeParse(req.body);
    if (!body.success)
        return res.status(400).json({ error: body.error.flatten() });
    const { email, password } = body.data;
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user)
        return res.status(401).json({ error: "Invalid credentials" });
    const ok = await bcrypt.compare(password, user.passwordHash);
    if (!ok)
        return res.status(401).json({ error: "Invalid credentials" });
    const token = signToken({ sub: user.id, email: user.email, displayName: user.displayName });
    return res.json({
        token,
        user: { id: user.id, email: user.email, displayName: user.displayName, createdAt: user.createdAt },
    });
});
authRouter.get("/me", requireAuth, async (req, res) => {
    const userId = req.user.id;
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user)
        return res.status(401).json({ error: "Invalid user" });
    return res.json({ id: user.id, email: user.email, displayName: user.displayName, createdAt: user.createdAt });
});

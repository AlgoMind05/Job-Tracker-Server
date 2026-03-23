import { verifyToken } from "../lib/auth.js";
export function requireAuth(req, res, next) {
    const auth = req.header("authorization") || "";
    const token = auth.startsWith("Bearer ") ? auth.slice("Bearer ".length) : null;
    if (!token)
        return res.status(401).json({ error: "Missing auth token" });
    try {
        const payload = verifyToken(token);
        req.user = { id: payload.sub, email: payload.email, displayName: payload.displayName };
        next();
    }
    catch {
        return res.status(401).json({ error: "Invalid auth token" });
    }
}

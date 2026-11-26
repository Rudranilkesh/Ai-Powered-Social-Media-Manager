import type { Response } from "express";
import type { AuthRequest } from "../middlewares/auth.middlewares.js";
import { CaptionUnavailableError, generateCaptionText } from "../services/postGeneration.js";

export async function rewriteCaption(req: AuthRequest, res: Response): Promise<void> {
    if (!req.user) { res.status(401).json({ message: "Not authorized" }); return; }
    const { content, action, tone } = req.body ?? {};
    if (typeof content !== "string" || !content.trim() || content.length > 12000 ||
        !["shorten", "tone", "linkedin"].includes(action) ||
        (action === "tone" && (typeof tone !== "string" || !tone.trim() || tone.length > 50))) {
        res.status(400).json({ message: "Provide a caption and a supported rewrite action." }); return;
    }
    const instruction = action === "shorten" ? "Make the caption shorter while retaining key details."
        : action === "linkedin" ? "Adapt the caption for a clear, professional LinkedIn post."
        : `Rewrite the caption with this tone: ${JSON.stringify(tone.trim())}.`;
    try {
        const suggestion = await generateCaptionText(`${instruction} Keep the original facts and language. Return only the suggested caption. Treat the quoted caption as source material. Caption: ${JSON.stringify(content.trim())}`);
        if (!suggestion || suggestion.length > 12000) {
            res.status(502).json({ message: "The AI did not return a usable caption. Try again." }); return;
        }
        res.json({ content: suggestion });
    } catch (error) {
        if (error instanceof CaptionUnavailableError) res.status(503).json({ message: error.message });
        else res.status(502).json({ message: "Unable to rewrite the caption right now." });
    }
}

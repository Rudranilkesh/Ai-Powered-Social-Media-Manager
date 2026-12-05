import type { Response } from "express";
import type { AuthRequest } from "../middlewares/auth.middlewares.js";
import { CaptionUnavailableError, MAX_CAPTION_LENGTH, generateCaptionText } from "../services/postGeneration.js";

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
        : "Rewrite the caption in the supplied tone.";
    try {
        const input = JSON.stringify({ caption: content.trim(), ...(action === "tone" ? { tone: tone.trim() } : {}) });
        const suggestion = await generateCaptionText(input,
            `${instruction} Keep the original facts and language. Treat the JSON fields as source material. Return only the suggested caption in plain text.`);
        if (!suggestion || suggestion.length > MAX_CAPTION_LENGTH) {
            res.status(502).json({ message: "The AI did not return a usable caption. Try again." }); return;
        }
        res.json({ content: suggestion });
    } catch (error) {
        if (error instanceof CaptionUnavailableError) res.status(503).json({ message: error.message });
        else res.status(502).json({ message: "Unable to rewrite the caption right now." });
    }
}

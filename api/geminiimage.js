const axios = require("axios");

const DEFAULT_MODEL = "gemini-2.5-flash-image";
const RATIOS = ["1:1", "2:3", "3:2", "3:4", "4:3", "4:5", "5:4", "9:16", "16:9", "21:9"];

module.exports = {
    name: "Gemini Image",
    category: "AI",
    description: "توليد صور عبر Gemini (مفتاح Gemini الخاص بالمستعمل) — يرجع base64",
    route: "/geminiimage",
    method: ["POST", "GET"],
    usage: 'POST /geminiimage {"prompt":"a cat","apikey":"AIza...","ratio":"1:1","model":"gemini-2.5-flash-image"}',
    handler: async (req, res) => {
        res.setHeader("Cache-Control", "no-store");
        const p = req.method === "POST" ? { ...req.query, ...(typeof req.body === "object" && req.body ? req.body : {}) } : req.query;
        const prompt = String(p.prompt || p.ask || "").trim();
        const apikey = String(p.apikey || "").trim();
        const ratio = RATIOS.includes(String(p.ratio)) ? String(p.ratio) : "1:1";
        const model = /^gemini-[\w.\-]+$/.test(String(p.model || "")) ? String(p.model) : DEFAULT_MODEL;
        const fail = (code, error, message, details) => res.status(code).json({ success: false, error, message, ...(details ? { details } : {}) });

        if (!prompt) return fail(400, "Missing 'prompt'", "prompt is required");
        if (!apikey.startsWith("AIza")) return fail(400, "Invalid API key format", "apikey (Gemini) is required and must start with AIza");

        const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
        const headers = { "x-goog-api-key": apikey, "Content-Type": "application/json" };
        const body = (withCfg) => ({
            contents: [{ parts: [{ text: `Generate an image (aspect ratio ${ratio}) of: ${prompt}` }] }],
            generationConfig: withCfg ? { responseModalities: ["IMAGE"], imageConfig: { aspectRatio: ratio } } : {},
        });

        const t0 = Date.now();
        try {
            let r;
            try {
                r = await axios.post(url, body(true), { headers, timeout: 55000 });
            } catch (e) {
                const msg = JSON.stringify(e?.response?.data || {});
                if (e?.response?.status === 400 && !/API_KEY_INVALID|API key not valid/i.test(msg)) r = await axios.post(url, body(false), { headers, timeout: 55000 });
                else throw e;
            }
            const parts = r.data?.candidates?.[0]?.content?.parts || [];
            const img = parts.find((x) => x?.inlineData?.data);
            if (!img) {
                const txt = parts.map((x) => x?.text || "").join(" ").replace(/\s+/g, " ").slice(0, 160);
                return fail(422, "No image returned", "Gemini لم يرجع صورة", txt || r.data?.promptFeedback?.blockReason || "");
            }
            return res.status(200).json({ success: true, image: img.inlineData.data, mimeType: img.inlineData.mimeType || "image/png", model, processingTime: `${Date.now() - t0}ms` });
        } catch (e) {
            const st = e?.response?.status;
            const raw = e?.response?.data;
            const msg = String(raw?.error?.message || (typeof raw === "string" ? raw : "") || e?.message || "").replace(/\s+/g, " ").slice(0, 220);
            if (st === 400 && /API_KEY_INVALID|API key not valid/i.test(JSON.stringify(raw || {}) + msg)) return fail(401, "Invalid API Key", "The Gemini API key is invalid or expired", msg);
            if (st === 401 || st === 403) return fail(401, "Invalid API Key", "Key rejected or not allowed for this model", msg);
            if (st === 429) return fail(429, "Quota exceeded", "Gemini image quota exhausted for this key", msg);
            if (st === 404) return fail(404, "Model not found", `Model ${model} unavailable for this key`, msg);
            return fail(500, "Processing failed", "Error while generating the image", msg);
        }
    },
};

// وسيط Gemini خاص بك على Vercel — يقبل POST (الأفضل) وGET
//   POST /api/gemini   Content-Type: application/json
//   { "ask": "...", "imagurl": "https://...(اختياري)", "apikey": "AIza...", "aimodels": "1" }
//   aimodels: 1 = gemini-flash-lite-latest | 2 = gemini-2.5-pro | 3 = gemini-3.0-pro | أو اسم نموذج كامل يبدأ بـ gemini-
// الرد: { success, response, model, hasImage, processingTime }  — الأخطاء: { success:false, error, message, details }
const { GoogleGenerativeAI } = require("@google/generative-ai");
const axios = require("axios");

const MODELS = { "1": "gemini-flash-lite-latest", "2": "gemini-2.5-pro", "3": "gemini-3.0-pro" };

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const p = req.method === "POST" ? { ...(req.query || {}), ...(typeof req.body === "object" && req.body ? req.body : {}) } : (req.query || {});
  const ask = String(p.ask || "").trim();
  const apikey = String(p.apikey || "").trim();
  const imagurl = String(p.imagurl || "").trim();
  const modelKey = String(p.aimodels || "1");
  const fail = (code, error, message, details) => res.status(code).json({ success: false, error, message, ...(details ? { details } : {}) });

  if (req.method !== "GET" && req.method !== "POST") return fail(405, "Method not allowed", "استعمل POST أو GET");
  if (!ask) return fail(400, "Missing 'ask'", "ask is required");
  if (!apikey.startsWith("AIza")) return fail(400, "Invalid API key format", "apikey (Gemini) is required and must start with AIza");
  const model = MODELS[modelKey] || (/^gemini-/.test(modelKey) ? modelKey : null);
  if (!model) return fail(400, "Invalid model selection", `Model '${modelKey}' is not available`, Object.entries(MODELS).map(([k, v]) => `${k}: ${v}`));
  if (imagurl) { try { new URL(imagurl); } catch { return fail(400, "Invalid image URL", "imagurl must be a valid URL"); } }

  const t0 = Date.now();
  try {
    const gen = new GoogleGenerativeAI(apikey).getGenerativeModel({ model });
    let parts = ask;
    if (imagurl) {
      let img;
      try {
        img = await axios.get(imagurl, {
          responseType: "arraybuffer", timeout: 10000, maxContentLength: 15 * 1024 * 1024,
          headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36", Accept: "image/*" },
        });
      } catch (e) { return fail(400, "Image download failed", "Could not download the image", e.message); }
      const mime = String(img.headers["content-type"] || "").split(";")[0];
      if (!mime.startsWith("image/")) return fail(400, "Image download failed", `URL is not an image (Content-Type: ${mime || "?"})`);
      parts = [ask, { inlineData: { data: Buffer.from(img.data).toString("base64"), mimeType: mime } }];
    }
    const result = await gen.generateContent(parts);
    const text = (result?.response?.text() || "").trim();
    if (!text) return fail(500, "Empty content", "Gemini returned an empty response");
    return res.status(200).json({ success: true, response: text, model, hasImage: !!imagurl, processingTime: `${Date.now() - t0}ms` });
  } catch (e) {
    const msg = String(e?.message || e);
    if (/API_KEY_INVALID|API key not valid/i.test(msg)) return fail(401, "Invalid API Key", "The Gemini API key is invalid or expired", msg.slice(0, 200));
    if (/429|RESOURCE_EXHAUSTED|quota/i.test(msg)) return fail(429, "Quota exceeded", "Gemini quota exhausted for this key", msg.slice(0, 200));
    if (/SAFETY/i.test(msg)) return fail(400, "Content Safety Violation", "Blocked by safety filters", msg.slice(0, 200));
    return fail(500, "Processing failed", "Error while generating content", msg.slice(0, 200));
  }
};

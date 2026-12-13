# Gemini proxy (Vercel)

1. ارفع هاد المجلد لـ GitHub (أو استعمل `npx vercel` من داخلو).
2. فـ Vercel: New Project → اختار المستودع → Deploy (ما تحتاج حتى متغير بيئة؛ المفتاح كيجي من البوت).
3. رابطك غادي يكون: https://<مشروعك>.vercel.app/api/gemini
4. فالبوت حط متغير البيئة: ROMS_URL=https://<مشروعك>.vercel.app/api/gemini  (كيفعّل POST تلقائياً)

اختبار:
curl -X POST https://<مشروعك>.vercel.app/api/gemini -H "Content-Type: application/json" \
  -d '{"ask":"hi","apikey":"AIza...","aimodels":"1"}'

## توليد الصور (api/image)
POST https://<مشروعك>.vercel.app/api/image
{"prompt":"a cat","apikey":"AIza...","ratio":"1:1"}  →  { success, image(base64), mimeType, model }
فالبوت: كيتفعّل تلقائياً إلا حطيتي ROMS_URL (كيشتق رابط /api/image منو)، أو حدّد ROMS_IMAGE_URL.

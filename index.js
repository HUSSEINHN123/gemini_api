const express = require('express');
const fs = require('fs');
const path = require('path');
const cors = require('cors');

const app = express();
app.use(express.json({ limit: '4mb' }));   // برومبتات طويلة (POST)
app.use(cors());
app.use(express.static(path.join(__dirname, 'public')));

const commandsPath = path.join(__dirname, 'api');
const commands = [];

// تحميل كل ملفات api/ تلقائياً (method ممكن تكون نص أو مصفوفة: ["GET","POST"])
let files = [];
try { files = fs.readdirSync(commandsPath).filter(f => f.endsWith('.js')); }
catch (e) { console.error(`❌ تعذّر قراءة مجلد api: ${e.message}`); }

for (const file of files) {
    try {
        const command = require(path.join(commandsPath, file));
        if (!command.name || !command.handler) throw new Error(`Missing required properties in ${file}`);

        const route = command.route || `/${command.name.toLowerCase().replace(/\s+/g, '-')}`;
        const methods = [].concat(command.method || 'get').map(m => String(m).toLowerCase());
        for (const m of methods) app[m](route, command.handler);

        commands.push({
            id: command.name.toLowerCase().replace(/\s+/g, '-'),
            name: command.name,
            category: command.category || 'uncategorized',
            route,
            method: methods.map(m => m.toUpperCase()).join('/'),
            usage: command.usage || 'No usage information provided.',
            description: command.description || 'No description available.'
        });
        console.log(`✅ Loaded command: ${command.name} (Route: ${route}, Method: ${methods.join('/').toUpperCase()})`);
    } catch (error) {
        console.error(`❌ Error loading ${file}: ${error.message}`);
    }
}

// فحص سريع: /health
app.get('/health', (req, res) => res.json({ ok: true, endpoints: commands.length, time: new Date().toISOString() }));

// قائمة الـAPIs
app.get('/api/list', (req, res) => res.json(commands));

// الصفحة الرئيسية (مع بديل JSON إذا لم يوجد ملف الواجهة)
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'), (err) => {
        if (err) res.json({ ok: true, message: 'API running', endpoints: commands.map(c => `${c.method} ${c.route}`) });
    });
});

// أي مسار غير موجود → JSON واضح بدل صفحة فارغة
app.use((req, res) => res.status(404).json({ success: false, error: 'Not found', path: req.path, available: commands.map(c => `${c.method} ${c.route}`) }));

// يشتغل محلياً فقط؛ على Vercel كيتصدّر app مباشرة
if (!process.env.VERCEL) {
    const PORT = process.env.PORT || 3000;
    app.listen(PORT, () => {
        console.log(`🚀 Server running on http://localhost:${PORT}`);
        console.log(`📊 Loaded ${commands.length} API endpoints`);
    });
}

module.exports = app;

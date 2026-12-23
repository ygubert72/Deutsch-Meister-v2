// import-data.js — импорт JSON-файлов уроков в Firestore
// Запуск: node import-data.js
// Требует: переменная окружения GOOGLE_APPLICATION_CREDENTIALS (путь к JSON сервисного аккаунта)

const admin = require('firebase-admin');
const fs = require('fs');
const path = require('path');

// ===== ИНИЦИАЛИЗАЦИЯ =====
const serviceAccountPath = process.env.GOOGLE_APPLICATION_CREDENTIALS;
if (!serviceAccountPath) {
    console.error('❌ Не задана переменная GOOGLE_APPLICATION_CREDENTIALS');
    process.exit(1);
}

const serviceAccount = require(path.resolve(serviceAccountPath));
admin.initializeApp({
    credential: admin.credential.cert(serviceAccount)
});

const db = admin.firestore();

// ===== ПУТИ =====
const DOCS_DIR = path.join(__dirname, 'docs');

// ===== УТИЛИТЫ =====
function readJson(filePath) {
    try {
        const raw = fs.readFileSync(filePath, 'utf8');
        return JSON.parse(raw);
    } catch (e) {
        console.error(`❌ Ошибка чтения JSON: ${filePath} — ${e.message}`);
        return null;
    }
}

function getLessonNumber(fileName) {
    const match = fileName.match(/(\d+)/);
    return match ? match[1] : null;
}

// ===== ЗАПИСЬ В FIRESTORE =====
async function writeDoc(collection, docId, data) {
    try {
        await db.collection(collection).doc(docId).set(data, { merge: true });
        console.log(`✅ ${collection}/${docId}`);
    } catch (e) {
        console.error(`❌ Ошибка записи ${collection}/${docId}: ${e.message}`);
    }
}

// ===== ОБРАБОТКА УРОВНЯ =====
async function processLevel(levelDir, levelName) {
    console.log(`\n📚 Уровень ${levelName}`);

    // index.json → levels/{уровень}
    const indexPath = path.join(levelDir, 'index.json');
    if (fs.existsSync(indexPath)) {
        const data = readJson(indexPath);
        if (data) await writeDoc('levels', levelName, data);
    } else {
        console.warn(`⚠️ Нет index.json в ${levelDir}`);
    }

    // all_phrases.json → phrases/{уровень}
    const phrasesPath = path.join(levelDir, 'all_phrases.json');
    if (fs.existsSync(phrasesPath)) {
        const data = readJson(phrasesPath);
        if (data) await writeDoc('phrases', levelName, data);
    } else {
        console.warn(`⚠️ Нет all_phrases.json в ${levelDir}`);
    }

    // grammar/NN_grammar.json → grammar/{уровень}_NN
    const grammarDir = path.join(levelDir, 'grammar');
    if (fs.existsSync(grammarDir)) {
        const files = fs.readdirSync(grammarDir).filter(f => f.endsWith('.json'));
        for (const file of files) {
            const num = getLessonNumber(file);
            if (!num) { console.warn(`⚠️ Не найден номер в ${file}`); continue; }
            const data = readJson(path.join(grammarDir, file));
            if (data) await writeDoc('grammar', `${levelName}_${num}`, data);
        }
    }

    // hoeren/NN_hoeren.json → hoeren/{уровень}_NN
    const hoerenDir = path.join(levelDir, 'hoeren');
    if (fs.existsSync(hoerenDir)) {
        const files = fs.readdirSync(hoerenDir).filter(f => f.endsWith('.json'));
        for (const file of files) {
            const num = getLessonNumber(file);
            if (!num) { console.warn(`⚠️ Не найден номер в ${file}`); continue; }
            const data = readJson(path.join(hoerenDir, file));
            if (data) await writeDoc('hoeren', `${levelName}_${num}`, data);
        }
    }

    // lessons/lesson_NN.json → lessons/{уровень}_NN
    const lessonsDir = path.join(levelDir, 'lessons');
    if (fs.existsSync(lessonsDir)) {
        const files = fs.readdirSync(lessonsDir).filter(f => f.endsWith('.json'));
        for (const file of files) {
            const num = getLessonNumber(file);
            if (!num) { console.warn(`⚠️ Не найден номер в ${file}`); continue; }
            const data = readJson(path.join(lessonsDir, file));
            if (data) await writeDoc('lessons', `${levelName}_${num}`, data);
        }
    }
}

// ===== ОСНОВНАЯ ФУНКЦИЯ =====
async function main() {
    console.log('🚀 Импорт данных в Firestore...');
    console.log(`📂 Папка: ${DOCS_DIR}`);

    if (!fs.existsSync(DOCS_DIR)) {
        console.error('❌ Папка docs не найдена');
        process.exit(1);
    }

    const entries = fs.readdirSync(DOCS_DIR, { withFileTypes: true });

    for (const entry of entries) {
        if (entry.isDirectory()) {
            // Папка уровня (A1, A2, ...)
            const levelName = entry.name;
            if (/^[A-Z]\d+$/.test(levelName)) {
                await processLevel(path.join(DOCS_DIR, levelName), levelName);
            }
        } else if (entry.isFile() && entry.name.endsWith('.json')) {
            // Файл словаря уровня (A1.json, A2.json, ...)
            const levelName = entry.name.replace('.json', '');
            if (/^[A-Z]\d+$/.test(levelName)) {
                const data = readJson(path.join(DOCS_DIR, entry.name));
                if (data) await writeDoc('vocabulary', levelName, data);
            }
        }
    }

    console.log('\n🎉 Импорт завершён');
}

main().catch(e => {
    console.error('❌ Критическая ошибка:', e);
    process.exit(1);
});

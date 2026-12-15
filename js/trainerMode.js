// ====================================================================
// trainerMode.js — Тест (сборка фраз из слов) — ФИНАЛЬНАЯ ЛОГИКА
// ====================================================================

(function() {

let trainerSentences = [];
let trainerIndex = 0;
let trainerCurrentSentence = null;
let trainerSelectedWords = [];
let trainerAvailableWords = [];
let trainerDirection = 'ru_to_de';
let allVocabWords = [];
let trainerStudiedSentences = {};
let trainerCurrentLessonId = null;
let trainerCurrentLessonData = null;
let allTrainerTemplates = [];
let globalVocabularyCache = {};

let trainerCorrectCount = 0;
let trainerCorrectKeys = new Set();
let trainerTestCompleted = false;
let trainerCompletionMessageShown = false;

// ===== ФЛАГ АДМИНА (устанавливается после авторизации) =====
let isAdmin = false;

let _trainerWordQueue = [];
let _trainerWordIdCounter = 0;

// ========== КЛЮЧ ПРОХОЖДЕНИЯ ТЕСТА (localStorage, кэш) ==========
function getCompletedKey() {
    return 'dm_trainer_completed_' + trainerCurrentLessonId;
}

// ========== ПРОВЕРКА АДМИНА (email из auth или localStorage) ==========
function isAdminUser() {
    try {
        if (window.auth && window.auth.currentUser && window.auth.currentUser.email) {
            return window.auth.currentUser.email === 'ygubert72@gmail.com';
        }
        const savedEmail = localStorage.getItem('dm_user_email');
        return savedEmail === 'ygubert72@gmail.com';
    } catch(e) {
        return false;
    }
}

// ========== СОХРАНЕНИЕ В FIREBASE НАПРЯМУЮ ==========
async function saveTrainerCompletedToFirebase() {
    try {
        if (!window.auth || !window.auth.currentUser || !window.db) return;
        const userId = window.auth.currentUser.uid;
        
        if (!window.trainerCompleted) {
            window.trainerCompleted = {};
        }
        const lessonKey = window.currentLevel + '_' + trainerCurrentLessonId;
        window.trainerCompleted[lessonKey] = true;
        
        await window.db.collection('users').doc(userId)
            .collection('progress').doc('trainer_completed')
            .set({
                completed: window.trainerCompleted,
                lastUpdated: new Date().toISOString()
            }, { merge: true });
        
        console.log('✅ trainer_completed сохранён в Firebase:', window.trainerCompleted);
    } catch(e) {
        console.error('❌ Ошибка сохранения trainer_completed:', e);
    }
}

// ========== ЗАГРУЗКА ИЗ FIREBASE НАПРЯМУЮ ==========
async function loadTrainerCompletedFromFirebase() {
    try {
        if (!window.auth || !window.auth.currentUser || !window.db) return false;
        const userId = window.auth.currentUser.uid;
        
        const doc = await window.db.collection('users').doc(userId)
            .collection('progress').doc('trainer_completed').get();
        
        if (doc.exists) {
            const data = doc.data();
            if (data && data.completed) {
                window.trainerCompleted = data.completed;
                return true;
            }
        }
        return false;
    } catch(e) {
        console.error('❌ Ошибка загрузки trainer_completed:', e);
        return false;
    }
}

// ========== СБРОС ПРОХОЖДЕНИЯ (ТОЛЬКО АДМИН) ==========
async function resetTrainerCompleted() {
    try {
        localStorage.removeItem(getCompletedKey());
        
        if (window.trainerCompleted) {
            const lessonKey = window.currentLevel + '_' + trainerCurrentLessonId;
            delete window.trainerCompleted[lessonKey];
        }
        
        if (window.auth && window.auth.currentUser && window.db) {
            const userId = window.auth.currentUser.uid;
            
            if (window.trainerCompleted && Object.keys(window.trainerCompleted).length > 0) {
                await window.db.collection('users').doc(userId)
                    .collection('progress').doc('trainer_completed')
                    .set({
                        completed: window.trainerCompleted,
                        lastUpdated: new Date().toISOString()
                    }, { merge: true });
            } else {
                await window.db.collection('users').doc(userId)
                    .collection('progress').doc('trainer_completed')
                    .delete();
            }
        }
        
        trainerTestCompleted = false;
        trainerCompletionMessageShown = false;
        trainerCorrectCount = 0;
        trainerCorrectKeys = new Set();
        trainerIndex = 0;
        _trainerWordIdCounter = 0;
        _trainerWordQueue = [];
        
        console.log('✅ Тест сброшен (админ)');
        
        const container = document.getElementById('modeContent');
        if (container) {
            showTrainerSentence(container);
        }
    } catch(e) {
        console.error('❌ Ошибка сброса теста:', e);
    }
}

// ========== ОТМЕТИТЬ ТЕСТ ПРОЙДЕННЫМ (ТОЛЬКО АДМИН) ==========
async function markTrainerCompleted() {
    try {
        localStorage.setItem(getCompletedKey(), 'true');
        
        if (!window.trainerCompleted) {
            window.trainerCompleted = {};
        }
        const lessonKey = window.currentLevel + '_' + trainerCurrentLessonId;
        window.trainerCompleted[lessonKey] = true;
        
        await saveTrainerCompletedToFirebase();
        
        trainerTestCompleted = true;
        trainerCompletionMessageShown = true;
        
        const container = document.getElementById('modeContent');
        if (container) {
            showTrainerSentence(container);
        }
        
        const msg = document.getElementById('trainerTestCompleteMsg');
        if (msg) {
            msg.style.display = 'block';
            setTimeout(() => { msg.style.display = 'none'; }, 3000);
        }
        
        console.log('✅ Тест отмечен как пройденный (админ)');
    } catch(e) {
        console.error('❌ Ошибка отметки теста:', e);
    }
}

function isTestCompletedInStorage() {
    try {
        if (window.trainerCompleted) {
            const lessonKey = window.currentLevel + '_' + trainerCurrentLessonId;
            if (window.trainerCompleted[lessonKey]) {
                return true;
            }
        }
        return localStorage.getItem(getCompletedKey()) === 'true';
    } catch(e) {
        return false;
    }
}

function saveTestCompletedToStorage() {
    try {
        localStorage.setItem(getCompletedKey(), 'true');
        
        if (!window.trainerCompleted) {
            window.trainerCompleted = {};
        }
        const lessonKey = window.currentLevel + '_' + trainerCurrentLessonId;
        window.trainerCompleted[lessonKey] = true;
        
        saveTrainerCompletedToFirebase();
        
        if (typeof window.saveUserProgressToFirebase === 'function') {
            window.saveUserProgressToFirebase();
        }
    } catch(e) {}
}

// ========== ЗАГРУЗКА ВСЕХ СЛОВ УРОВНЯ ==========
async function loadAllVocabularyForLevel(level) {
    if (globalVocabularyCache[level]) {
        return globalVocabularyCache[level];
    }

    try {
        const indexDoc = await firebase.firestore().collection('levels').doc(level).get();
        if (!indexDoc.exists) throw new Error('Не удалось загрузить индекс уровня');
        const indexData = indexDoc.data();

        let allWords = [];

        for (const lesson of indexData.lessons) {
            const lessonId = lesson.id;
            const grammarId = `${level}_${String(lessonId).padStart(2, '0')}`;
            try {
                const doc = await firebase.firestore().collection('grammar').doc(grammarId).get();
                if (doc.exists) {
                    const data = doc.data();
                    if (data.vocabulary && Array.isArray(data.vocabulary)) {
                        allWords = allWords.concat(data.vocabulary);
                    }
                }
            } catch(e) {}
        }

        for (const lesson of indexData.lessons) {
            const lessonId = lesson.id;
            const lessonDocId = `${level}_${String(lessonId).padStart(2, '0')}`;
            try {
                const doc = await firebase.firestore().collection('lessons').doc(lessonDocId).get();
                if (doc.exists) {
                    const data = doc.data();
                    if (data.quiz && Array.isArray(data.quiz)) {
                        allWords = allWords.concat(data.quiz);
                    }
                }
            } catch(e) {}
        }
        
        const uniqueWords = [];
        const seen = new Set();
        for (const word of allWords) {
            if (word.de && !seen.has(word.de)) {
                seen.add(word.de);
                uniqueWords.push(word);
            }
        }
        
        globalVocabularyCache[level] = uniqueWords;
        console.log(`📚 Загружено ${uniqueWords.length} уникальных слов для уровня ${level}`);
        return uniqueWords;
        
    } catch(e) {
        console.error('Ошибка загрузки словаря уровня:', e);
        return [];
    }
}

function renderTrainer(container, lesson) {
    trainerCurrentLessonData = lesson;
    const lessonId = lesson.id || 1;
    trainerCurrentLessonId = lessonId;
    const level = lesson.level || 'A1';
    
    loadTrainerState(lessonId);
    
    let templates = lesson.trainer || [];
    
    if (!templates || templates.length === 0) {
        container.innerHTML = `
            <div style="text-align: center; padding: 40px; color: #999;">
                <div style="font-size: 48px; margin-bottom: 15px;">📝</div>
                <div>Для этого урока нет шаблонов для тренажёра.</div>
            </div>
        `;
        return;
    }

    allTrainerTemplates = [...templates];
    
    if (lesson.vocabulary && lesson.vocabulary.length >= 10) {
        allVocabWords = [...lesson.vocabulary];
        proceedWithRender(container);
    } else {
        loadAllVocabularyForLevel(level).then(words => {
            if (words && words.length > 0) {
                allVocabWords = words;
            } else {
                allVocabWords = lesson.vocabulary || [];
            }
            proceedWithRender(container);
        });
    }
}

function proceedWithRender(container) {
    if (allVocabWords.length < 5) {
        container.innerHTML = `
            <div style="text-align: center; padding: 40px; color: #999;">
                <div style="font-size: 48px; margin-bottom: 15px;">📝</div>
                <div>Недостаточно слов для тренажёра.</div>
                <div style="font-size: 14px; margin-top: 10px;">Нужно минимум 10 слов в словаре уровня.</div>
            </div>
        `;
        return;
    }
    
    const shuffled = [...allTrainerTemplates];
    for (let i = shuffled.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    
    trainerSentences = shuffled;
    trainerIndex = 0;
    trainerDirection = 'ru_to_de';
    _trainerWordIdCounter = 0;
    _trainerWordQueue = [];
    
    trainerCorrectCount = 0;
    trainerCorrectKeys = new Set();
    
    // ===== УСТАНАВЛИВАЕМ ФЛАГ АДМИНА ПОСЛЕ АВТОРИЗАЦИИ =====
    isAdmin = isAdminUser();
    
    loadTrainerCompletedFromFirebase().then(() => {
        trainerTestCompleted = isTestCompletedInStorage();
        trainerCompletionMessageShown = trainerTestCompleted;
        showTrainerSentence(container);
    });
}

function getStudiedSentencesList() {
    if (!allTrainerTemplates) return [];
    return allTrainerTemplates.filter(sentence => {
        const key = sentence.de + '|' + sentence.ru;
        return trainerStudiedSentences[key] === true;
    });
}

function saveTrainerState() {
    try {
        localStorage.setItem('dm_trainer_studied_' + trainerCurrentLessonId, JSON.stringify(trainerStudiedSentences));
    } catch(e) {}
}

function loadTrainerState(lessonId) {
    try {
        const saved = localStorage.getItem('dm_trainer_studied_' + lessonId);
        if (saved) {
            trainerStudiedSentences = JSON.parse(saved);
        } else {
            trainerStudiedSentences = {};
        }
    } catch(e) {
        trainerStudiedSentences = {};
    }
}

function insertWordAtRandomPosition(words, word) {
    const pos = Math.floor(Math.random() * (words.length + 1));
    words.splice(pos, 0, word);
    return pos;
}

function ensureSixButtonsWithCorrectWords() {
    let correctCount = trainerAvailableWords.filter(w => w.isCorrect).length;
    const maxCorrect = 4;
    
    while (correctCount > maxCorrect) {
        const extraCorrectIndex = trainerAvailableWords.findIndex(w => w.isCorrect);
        if (extraCorrectIndex !== -1) {
            const removed = trainerAvailableWords.splice(extraCorrectIndex, 1)[0];
            _trainerWordQueue.push({
                id: ++_trainerWordIdCounter,
                display: removed.display,
                de: removed.de,
                ru: removed.ru,
                isCorrect: true,
                originalIndex: -1
            });
            correctCount--;
        }
    }
    
    const maxButtons = 6;
    
    while (trainerAvailableWords.length < maxButtons) {
        const usedDisplaySet = new Set(trainerAvailableWords.map(w => w.display));
        const availableDistractors = allVocabWords
            .filter(w => {
                const display = trainerDirection === 'ru_to_de' ? w.de : (w.ru || w.de);
                return !usedDisplaySet.has(display) && display.length > 0;
            })
            .map(w => ({
                id: ++_trainerWordIdCounter,
                display: trainerDirection === 'ru_to_de' ? w.de : (w.ru || w.de),
                de: w.de,
                ru: w.ru || w.de,
                isCorrect: false,
                originalIndex: -1
            }));
        
        if (availableDistractors.length === 0) break;
        
        const randomDistractor = availableDistractors[Math.floor(Math.random() * availableDistractors.length)];
        trainerAvailableWords.push(randomDistractor);
    }
    
    while (trainerAvailableWords.length > maxButtons) {
        const distractorIdx = trainerAvailableWords.findIndex(w => !w.isCorrect);
        if (distractorIdx !== -1) {
            trainerAvailableWords.splice(distractorIdx, 1);
        } else {
            trainerAvailableWords.pop();
        }
    }
}

function createInitialButtons() {
    const isRuToDe = trainerDirection === 'ru_to_de';
    const deWords = trainerCurrentSentence.de.replace(/[.,!?;:]/g, '').split(/\s+/);
    const ruWords = trainerCurrentSentence.ru.replace(/[.,!?;:]/g, '').split(/\s+/);
    
    let correctWords = [];
    
    if (isRuToDe) {
        correctWords = deWords.map((w, i) => ({
            id: ++_trainerWordIdCounter,
            display: w,
            de: w,
            ru: ruWords[i] || w,
            isCorrect: true,
            originalIndex: i
        }));
    } else {
        correctWords = ruWords.map((w, i) => ({
            id: ++_trainerWordIdCounter,
            display: w,
            de: deWords[i] || w,
            ru: w,
            isCorrect: true,
            originalIndex: i
        }));
    }
    
    trainerSelectedWords = [];

    let allDistractorWords = [];
    
    if (isRuToDe) {
        allDistractorWords = allVocabWords.map(w => ({
            id: ++_trainerWordIdCounter,
            display: w.de,
            de: w.de,
            ru: w.ru || w.de,
            isCorrect: false
        }));
    } else {
        allDistractorWords = allVocabWords.map(w => ({
            id: ++_trainerWordIdCounter,
            display: w.ru || w.de,
            de: w.de,
            ru: w.ru || w.de,
            isCorrect: false
        }));
    }
    
    const shuffledDistractors = [...allDistractorWords];
    for (let i = shuffledDistractors.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [shuffledDistractors[i], shuffledDistractors[j]] = [shuffledDistractors[j], shuffledDistractors[i]];
    }
    
    const correctSet = new Set(
        correctWords.map(w => w.display.toLowerCase().replace(/[.,!?;:]/g, ''))
    );
    
    const filteredDistractors = shuffledDistractors
        .filter(w => {
            const key = w.display.toLowerCase().replace(/[.,!?;:]/g, '');
            return !correctSet.has(key) && key.length > 0;
        });

    const maxCorrectOnButtons = 4;
    let visibleCorrectWords = correctWords.slice(0, maxCorrectOnButtons);
    let remainingCorrectWords = correctWords.slice(maxCorrectOnButtons);

    _trainerWordQueue = remainingCorrectWords.map(w => ({
        ...w,
        id: ++_trainerWordIdCounter
    }));

    trainerAvailableWords = [...visibleCorrectWords];
    
    let distractorIndex = 0;
    while (trainerAvailableWords.length < 6 && distractorIndex < filteredDistractors.length) {
        const d = filteredDistractors[distractorIndex];
        const exists = trainerAvailableWords.some(w => w.display === d.display);
        if (!exists) {
            trainerAvailableWords.push({
                id: ++_trainerWordIdCounter,
                display: d.display,
                de: d.de,
                ru: d.ru,
                isCorrect: false,
                originalIndex: -1
            });
        }
        distractorIndex++;
    }
    
    let fallbackIndex = 0;
    while (trainerAvailableWords.length < 6 && fallbackIndex < allDistractorWords.length) {
        const d = allDistractorWords[fallbackIndex];
        const exists = trainerAvailableWords.some(w => w.display === d.display);
        if (!exists) {
            trainerAvailableWords.push({
                id: ++_trainerWordIdCounter,
                display: d.display,
                de: d.de,
                ru: d.ru,
                isCorrect: false,
                originalIndex: -1
            });
        }
        fallbackIndex++;
    }
    
    for (let i = trainerAvailableWords.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [trainerAvailableWords[i], trainerAvailableWords[j]] = [trainerAvailableWords[j], trainerAvailableWords[i]];
    }

    ensureSixButtonsWithCorrectWords();
}

function returnAllWordsToButtons() {
    while (trainerSelectedWords.length > 0) {
        const word = trainerSelectedWords.pop();
        const wordWithNewId = {
            ...word,
            id: ++_trainerWordIdCounter
        };
        insertWordAtRandomPosition(trainerAvailableWords, wordWithNewId);
    }
    
    const isRuToDe = trainerDirection === 'ru_to_de';
    const deWords = trainerCurrentSentence.de.replace(/[.,!?;:]/g, '').split(/\s+/);
    const ruWords = trainerCurrentSentence.ru.replace(/[.,!?;:]/g, '').split(/\s+/);
    
    let firstCorrect = [];
    let remainingCorrect = [];
    
    if (isRuToDe) {
        const allCorrect = deWords.map((w, i) => ({
            id: ++_trainerWordIdCounter,
            display: w,
            de: w,
            ru: ruWords[i] || w,
            isCorrect: true,
            originalIndex: i
        }));
        firstCorrect = allCorrect.slice(0, 4);
        remainingCorrect = allCorrect.slice(4);
    } else {
        const allCorrect = ruWords.map((w, i) => ({
            id: ++_trainerWordIdCounter,
            display: w,
            de: deWords[i] || w,
            ru: w,
            isCorrect: true,
            originalIndex: i
        }));
        firstCorrect = allCorrect.slice(0, 4);
        remainingCorrect = allCorrect.slice(4);
    }
    
    const onlyDistractors = trainerAvailableWords.filter(w => !w.isCorrect);
    
    trainerAvailableWords = [...firstCorrect];
    
    let distractorIndex = 0;
    while (trainerAvailableWords.length < 6 && distractorIndex < onlyDistractors.length) {
        const d = onlyDistractors[distractorIndex];
        const exists = trainerAvailableWords.some(w => w.display === d.display);
        if (!exists) {
            trainerAvailableWords.push({
                ...d,
                id: ++_trainerWordIdCounter
            });
        }
        distractorIndex++;
    }
    
    while (trainerAvailableWords.length < 6) {
        const usedDisplaySet = new Set(trainerAvailableWords.map(w => w.display));
        const availableDistractors = allVocabWords
            .filter(w => {
                const display = trainerDirection === 'ru_to_de' ? w.de : (w.ru || w.de);
                return !usedDisplaySet.has(display) && display.length > 0;
            })
            .map(w => ({
                id: ++_trainerWordIdCounter,
                display: trainerDirection === 'ru_to_de' ? w.de : (w.ru || w.de),
                de: w.de,
                ru: w.ru || w.de,
                isCorrect: false,
                originalIndex: -1
            }));
        
        if (availableDistractors.length === 0) break;
        
        const randomDistractor = availableDistractors[Math.floor(Math.random() * availableDistractors.length)];
        trainerAvailableWords.push(randomDistractor);
    }
    
    _trainerWordQueue = remainingCorrect;
    
    for (let i = trainerAvailableWords.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [trainerAvailableWords[i], trainerAvailableWords[j]] = [trainerAvailableWords[j], trainerAvailableWords[i]];
    }
    
    updateTrainerResultDisplay();
    renderTrainerWords();
}

function updateDebugTrainer() {
    window._debugTrainer = {
        trainerSentences: trainerSentences,
        trainerIndex: trainerIndex,
        trainerCurrentSentence: trainerCurrentSentence,
        trainerSelectedWords: trainerSelectedWords,
        trainerAvailableWords: trainerAvailableWords,
        trainerDirection: trainerDirection,
        _trainerWordQueue: _trainerWordQueue,
        _trainerWordIdCounter: _trainerWordIdCounter,
        allVocabWords: allVocabWords,
        trainerStudiedSentences: trainerStudiedSentences,
        trainerCorrectCount: trainerCorrectCount,
        trainerTestCompleted: trainerTestCompleted
    };
}

// ========== ОСНОВНАЯ ЛОГИКА ==========
function showTrainerSentence(container) {
    if (!trainerSentences || trainerSentences.length === 0) {
        container.innerHTML = '<div style="text-align:center;padding:40px;color:#999;">Нет предложений для тренажёра</div>';
        return;
    }
    
    if (trainerIndex >= trainerSentences.length) {
        trainerIndex = 0;
    }

    trainerCurrentSentence = trainerSentences[trainerIndex];
    createInitialButtons();

    const questionText = trainerCurrentSentence.ru;

    const counterHtml = !trainerTestCompleted 
        ? `<div style="font-size: 14px; color: #888; display: flex; align-items: center; margin-left: 10px;" id="trainerCounter">${trainerIndex + 1} / ${trainerSentences.length}</div>`
        : '';

    // ===== АДМИНСКИЕ КНОПКИ (используем флаг isAdmin) =====
    let adminButtonsHtml = '';
    if (isAdmin) {
        if (trainerTestCompleted) {
            adminButtonsHtml = `<button class="ctrl-btn" id="trainerAdminResetBtn" style="padding: 6px 14px; background: #F44336; color: white; border: none; border-radius: 8px; cursor: pointer; font-weight: bold; font-size: 12px;">🗑️ СБРОСИТЬ ТЕСТ</button>`;
        } else {
            adminButtonsHtml = `<button class="ctrl-btn" id="trainerAdminMarkBtn" style="padding: 6px 14px; background: #4CAF50; color: white; border: none; border-radius: 8px; cursor: pointer; font-weight: bold; font-size: 12px;">✅ ТЕСТ ПРОЙДЕН</button>`;
        }
    }

    let html = `
        <div style="text-align: center;">
            <div style="background: #E8F0FE; border-radius: 20px; padding: 20px; margin-bottom: 15px;">
                <div style="font-size: 14px; color: #666; margin-bottom: 5px;">Составьте предложение на немецком:</div>
                <div style="font-size: 20px; font-weight: bold;">${questionText}</div>
            </div>
            <div style="background: #FFFFFF; border: 2px solid #E0E0E0; border-radius: 16px; padding: 15px; margin: 10px 0; text-align: center; font-size: 20px; min-height: 60px; color: #CCCCCC; font-weight: normal;" id="trainerResult">
                Нажмите на слова, чтобы собрать предложение
            </div>
            
            <div class="words-container" id="trainerWordsContainer">
                ${trainerAvailableWords.map(word => `
                    <button class="word-btn" data-word-id="${word.id}">
                        ${word.display}
                    </button>
                `).join('')}
            </div>
            
            <div style="display: flex; gap: 10px; flex-wrap: wrap; justify-content: center; margin: 15px 0 5px 0;">
                <button class="ctrl-btn" id="trainerUndoBtn">↩️ ВЕРНУТЬ СЛОВО</button>
                <button class="ctrl-btn" id="trainerCheckBtn" style="background: #3B6FE0 !important; color: white !important; border-color: #2B5BC7 !important;">✅ ПРОВЕРИТЬ</button>
            </div>
            
            <div style="display: flex; gap: 10px; flex-wrap: wrap; justify-content: center; margin: 5px 0 10px 0;">
                <button class="ctrl-btn" id="trainerPrevBtn" style="padding: 6px 14px; background: #E8F0FE; border: 2px solid #D0D0D0; border-radius: 8px; cursor: pointer; font-weight: bold; font-size: 12px;">◀ НАЗАД</button>
                <button class="ctrl-btn" id="trainerNextBtn" style="padding: 6px 14px; background: #E8F0FE; border: 2px solid #D0D0D0; border-radius: 8px; cursor: pointer; font-weight: bold; font-size: 12px;">ВПЕРЕД ▶</button>
                <button class="ctrl-btn" id="trainerResetStartBtn" style="padding: 6px 14px; background: #E8F0FE; border: 2px solid #D0D0D0; border-radius: 8px; cursor: pointer; font-weight: bold; font-size: 12px;">⏮ В НАЧАЛО</button>
                ${counterHtml}
            </div>
            
            ${adminButtonsHtml ? `<div style="margin-top: 10px;">${adminButtonsHtml}</div>` : ''}
            
            <div id="trainerTestCompleteMsg" style="display: none; font-size: 20px; font-weight: bold; color: #4CAF50; margin-top: 10px; animation: blink 1s infinite;">🎉 Тест пройден!</div>
        </div>
        
        <style>
            @keyframes blink {
                0%, 100% { opacity: 1; }
                50% { opacity: 0.3; }
            }
        </style>
    `;

    container.innerHTML = html;
    attachTrainerEvents(container);
    
    // ===== ОБРАБОТЧИКИ АДМИНСКИХ КНОПОК =====
    const adminResetBtn = document.getElementById('trainerAdminResetBtn');
    if (adminResetBtn) {
        adminResetBtn.addEventListener('click', function() {
            if (confirm('Сбросить пройденный тест? Тест снова станет непройденным.')) {
                resetTrainerCompleted();
            }
        });
    }
    
    const adminMarkBtn = document.getElementById('trainerAdminMarkBtn');
    if (adminMarkBtn) {
        adminMarkBtn.addEventListener('click', function() {
            if (confirm('Отметить тест как пройденный?')) {
                markTrainerCompleted();
            }
        });
    }
    
    updateNavigationButtons();
    
    updateDebugTrainer();
}

function updateNavigationButtons() {
    const prevBtn = document.getElementById('trainerPrevBtn');
    const nextBtn = document.getElementById('trainerNextBtn');
    const resetStartBtn = document.getElementById('trainerResetStartBtn');
    
    if (!prevBtn || !nextBtn || !resetStartBtn) return;
    
    const currentKey = trainerCurrentSentence ? (trainerCurrentSentence.de + '|' + trainerCurrentSentence.ru) : null;
    const isCurrentCorrect = currentKey && trainerCorrectKeys.has(currentKey);
    const isFirst = trainerIndex === 0;
    const isLast = trainerIndex === trainerSentences.length - 1;
    
    if (trainerTestCompleted) {
        prevBtn.disabled = isFirst;
        prevBtn.style.opacity = isFirst ? '0.5' : '1';
        prevBtn.style.cursor = isFirst ? 'not-allowed' : 'pointer';
        
        resetStartBtn.disabled = isFirst;
        resetStartBtn.style.opacity = isFirst ? '0.5' : '1';
        resetStartBtn.style.cursor = isFirst ? 'not-allowed' : 'pointer';
        
        nextBtn.disabled = isLast;
        nextBtn.style.opacity = isLast ? '0.5' : '1';
        nextBtn.style.cursor = isLast ? 'not-allowed' : 'pointer';
    } else {
        const nextEnabled = isCurrentCorrect && !isLast;
        nextBtn.disabled = !nextEnabled;
        nextBtn.style.opacity = nextEnabled ? '1' : '0.5';
        nextBtn.style.cursor = nextEnabled ? 'pointer' : 'not-allowed';
        
        prevBtn.disabled = true;
        prevBtn.style.opacity = '0.5';
        prevBtn.style.cursor = 'not-allowed';
        resetStartBtn.disabled = true;
        resetStartBtn.style.opacity = '0.5';
        resetStartBtn.style.cursor = 'not-allowed';
    }
}

function attachTrainerEvents(container) {
    const wordsContainer = document.getElementById('trainerWordsContainer');
    if (wordsContainer) {
        wordsContainer.addEventListener('click', function(e) {
            const btn = e.target.closest('.word-btn');
            if (!btn) return;
            
            const currentKey = trainerCurrentSentence ? (trainerCurrentSentence.de + '|' + trainerCurrentSentence.ru) : null;
            if (currentKey && trainerCorrectKeys.has(currentKey) && !trainerTestCompleted) {
                return;
            }
            
            const wordId = parseInt(btn.dataset.wordId);
            if (isNaN(wordId)) return;
            
            const wordIndex = trainerAvailableWords.findIndex(w => w.id === wordId);
            if (wordIndex === -1) return;
            
            const selectedWord = trainerAvailableWords[wordIndex];
            
            trainerAvailableWords.splice(wordIndex, 1);
            trainerSelectedWords.push(selectedWord);
            updateTrainerResultDisplay();
            
            const correctOnButtons = trainerAvailableWords.filter(w => w.isCorrect).length;
            
            if (correctOnButtons < 4 && _trainerWordQueue.length > 0) {
                const queued = _trainerWordQueue.shift();
                const newWord = {
                    id: ++_trainerWordIdCounter,
                    display: queued.display,
                    de: queued.de,
                    ru: queued.ru,
                    isCorrect: true,
                    originalIndex: -1
                };
                
                const distractorIndex = trainerAvailableWords.findIndex(w => !w.isCorrect);
                if (distractorIndex !== -1) {
                    trainerAvailableWords.splice(distractorIndex, 1);
                    insertWordAtRandomPosition(trainerAvailableWords, newWord);
                } else {
                    trainerAvailableWords.push(newWord);
                }
            }
            
            while (trainerAvailableWords.length < 6) {
                const usedDisplaySet = new Set(trainerAvailableWords.map(w => w.display));
                const availableDistractors = allVocabWords
                    .filter(w => {
                        const display = trainerDirection === 'ru_to_de' ? w.de : (w.ru || w.de);
                        return !usedDisplaySet.has(display) && display.length > 0;
                    })
                    .map(w => ({
                        id: ++_trainerWordIdCounter,
                        display: trainerDirection === 'ru_to_de' ? w.de : (w.ru || w.de),
                        de: w.de,
                        ru: w.ru || w.de,
                        isCorrect: false,
                        originalIndex: -1
                    }));
                
                if (availableDistractors.length === 0) break;
                
                const randomDistractor = availableDistractors[Math.floor(Math.random() * availableDistractors.length)];
                trainerAvailableWords.push(randomDistractor);
            }
            
            while (trainerAvailableWords.length > 6) {
                const distractorIdx = trainerAvailableWords.findIndex(w => !w.isCorrect);
                if (distractorIdx !== -1) {
                    trainerAvailableWords.splice(distractorIdx, 1);
                } else {
                    trainerAvailableWords.pop();
                }
            }
            
            renderTrainerWords();
            updateDebugTrainer();
        });
    }

    const undoBtn = document.getElementById('trainerUndoBtn');
    if (undoBtn) {
        undoBtn.addEventListener('click', function() {
            const currentKey = trainerCurrentSentence ? (trainerCurrentSentence.de + '|' + trainerCurrentSentence.ru) : null;
            if (currentKey && trainerCorrectKeys.has(currentKey) && !trainerTestCompleted) {
                return;
            }
            
            if (trainerSelectedWords.length > 0) {
                const lastWord = trainerSelectedWords.pop();
                const wordWithNewId = {
                    ...lastWord,
                    id: ++_trainerWordIdCounter
                };
                insertWordAtRandomPosition(trainerAvailableWords, wordWithNewId);
                
                while (trainerAvailableWords.length > 6) {
                    const distractorIdx = trainerAvailableWords.findIndex(w => !w.isCorrect);
                    if (distractorIdx !== -1) {
                        trainerAvailableWords.splice(distractorIdx, 1);
                    } else {
                        trainerAvailableWords.pop();
                    }
                }
                
                renderTrainerWords();
                updateTrainerResultDisplay();
                updateDebugTrainer();
            }
        });
    }

    const checkBtn = document.getElementById('trainerCheckBtn');
    if (checkBtn) {
        checkBtn.addEventListener('click', function() {
            const currentKey = trainerCurrentSentence ? (trainerCurrentSentence.de + '|' + trainerCurrentSentence.ru) : null;
            if (currentKey && trainerCorrectKeys.has(currentKey) && !trainerTestCompleted) {
                return;
            }
            
            if (trainerSelectedWords.length === 0) {
                const result = document.getElementById('trainerResult');
                result.style.backgroundColor = '#FFCDD2';
                setTimeout(() => result.style.backgroundColor = '#FFFFFF', 500);
                return;
            }

            const userAnswer = trainerSelectedWords.map(w => w.display).join(' ');
            const result = document.getElementById('trainerResult');
            
            const correctAnswerForCheck = trainerCurrentSentence.de;

            const normalizedUser = userAnswer.replace(/[.,!?;:]/g, '').trim().toLowerCase();
            const normalizedCorrect = correctAnswerForCheck.replace(/[.,!?;:]/g, '').trim().toLowerCase();

            if (normalizedUser === normalizedCorrect) {
                result.style.backgroundColor = '#C8E6C9';
                result.style.borderColor = '#4CAF50';
                result.style.color = '#1A1A1A';
                result.style.fontWeight = 'bold';
                
                if (typeof window.speak === 'function') {
                    window.speak(trainerCurrentSentence.de);
                }
                
                const key = trainerCurrentSentence.de + '|' + trainerCurrentSentence.ru;
                trainerCorrectKeys.add(key);
                trainerCorrectCount++;
                
                if (trainerCorrectCount >= trainerSentences.length) {
                    trainerTestCompleted = true;
                    saveTestCompletedToStorage();
                    
                    if (!trainerCompletionMessageShown) {
                        trainerCompletionMessageShown = true;
                        const msg = document.getElementById('trainerTestCompleteMsg');
                        if (msg) {
                            msg.style.display = 'block';
                            setTimeout(() => { msg.style.display = 'none'; }, 3000);
                        }
                    }
                }
                
                if (!trainerTestCompleted) {
                    checkBtn.disabled = true;
                    checkBtn.style.opacity = '0.5';
                    checkBtn.style.cursor = 'not-allowed';
                }
                
                updateNavigationButtons();
                
                updateDebugTrainer();
            } else {
                result.style.backgroundColor = '#FFCDD2';
                result.style.borderColor = '#F44336';
                
                setTimeout(() => {
                    result.style.backgroundColor = '#FFFFFF';
                    result.style.borderColor = '#E0E0E0';
                    returnAllWordsToButtons();
                }, 800);
            }
        });
    }

    const prevBtn = document.getElementById('trainerPrevBtn');
    if (prevBtn) {
        prevBtn.addEventListener('click', function() {
            if (!trainerTestCompleted) return;
            if (trainerIndex > 0) {
                trainerIndex--;
                _trainerWordIdCounter = 0;
                _trainerWordQueue = [];
                showTrainerSentence(container);
            }
        });
    }

    const nextBtn = document.getElementById('trainerNextBtn');
    if (nextBtn) {
        nextBtn.addEventListener('click', function() {
            const currentKey = trainerCurrentSentence ? (trainerCurrentSentence.de + '|' + trainerCurrentSentence.ru) : null;
            const isCurrentCorrect = currentKey && trainerCorrectKeys.has(currentKey);
            
            if (!trainerTestCompleted && !isCurrentCorrect) return;
            
            if (trainerIndex + 1 < trainerSentences.length) {
                trainerIndex++;
                _trainerWordIdCounter = 0;
                _trainerWordQueue = [];
                showTrainerSentence(container);
            }
        });
    }

    const resetStartBtn = document.getElementById('trainerResetStartBtn');
    if (resetStartBtn) {
        resetStartBtn.addEventListener('click', function() {
            if (!trainerTestCompleted) return;
            if (trainerSentences.length > 0 && trainerIndex > 0) {
                trainerIndex = 0;
                _trainerWordIdCounter = 0;
                _trainerWordQueue = [];
                showTrainerSentence(container);
            }
        });
    }
    
    updateDebugTrainer();
}

function updateTrainerResultDisplay() {
    const result = document.getElementById('trainerResult');
    if (result) {
        const hasWords = trainerSelectedWords.length > 0;
        const displayText = trainerSelectedWords.map(w => w.display).join(' ') || 'Нажмите на слова, чтобы собрать предложение';
        result.textContent = displayText;
        result.style.color = hasWords ? '#1A1A1A' : '#CCCCCC';
        result.style.fontWeight = hasWords ? 'bold' : 'normal';
        result.style.backgroundColor = '#FFFFFF';
        result.style.borderColor = '#E0E0E0';
    }
}

function renderTrainerWords() {
    const wordsContainer = document.getElementById('trainerWordsContainer');
    if (!wordsContainer) return;
    
    wordsContainer.innerHTML = '';
    trainerAvailableWords.forEach(word => {
        const btn = document.createElement('button');
        btn.className = 'word-btn';
        btn.textContent = word.display;
        btn.dataset.wordId = word.id;
        wordsContainer.appendChild(btn);
    });
}

// ===== ЭКСПОРТ =====
window.renderTrainer = renderTrainer;

console.log('🧩 trainerMode.js загружен (финальная логика)');

})();

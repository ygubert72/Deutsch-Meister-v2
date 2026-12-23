// ====================================================================
// speak.js — Озвучка текста на немецком языке (с выбором голоса)
// ====================================================================

let cachedGermanVoice = null;
let cachedGermanVoices = [];
let voicesLoaded = false;

// ========== ПОЛУЧЕНИЕ СПИСКА НЕМЕЦКИХ ГОЛОСОВ ==========
function getGermanVoices() {
    if (cachedGermanVoices.length > 0) return cachedGermanVoices;

    const voices = window.speechSynthesis.getVoices();
    cachedGermanVoices = voices.filter(v => v.lang === 'de-DE' || v.lang === 'de');

    if (cachedGermanVoices.length === 0) {
        console.log('🔊 Немецкие голоса не найдены');
    } else {
        console.log('🎤 Доступные немецкие голоса:', cachedGermanVoices.map(v => v.name).join(', '));
    }
    return cachedGermanVoices;
}

// ========== ПОЛУЧЕНИЕ ЛУЧШЕГО НЕМЕЦКОГО ГОЛОСА (по индексу) ==========
function getGermanVoice(index = 0) {
    const voices = getGermanVoices();
    if (voices.length === 0) return null;

    // Приоритет для первого голоса (если index 0) — Google/Microsoft
    if (index === 0 && !cachedGermanVoice) {
        const priorityOrder = ['Google', 'Microsoft', 'Samantha', 'Anna', 'Yannick'];
        for (const name of priorityOrder) {
            const found = voices.find(v => v.name.includes(name));
            if (found) {
                cachedGermanVoice = found;
                return found;
            }
        }
        cachedGermanVoice = voices[0];
        return cachedGermanVoice;
    }

    // Выбор по индексу (циклически)
    const safeIndex = ((index % voices.length) + voices.length) % voices.length;
    return voices[safeIndex];
}

// ========== ПРЕДЗАГРУЗКА ГОЛОСОВ ==========
function preloadVoices() {
    if (voicesLoaded || !window.speechSynthesis) return;

    const voices = window.speechSynthesis.getVoices();
    if (voices.length > 0) {
        voicesLoaded = true;
        getGermanVoices();
        console.log('🎤 Голоса загружены, доступно:', voices.length);
    } else {
        window.speechSynthesis.onvoiceschanged = function() {
            voicesLoaded = true;
            getGermanVoices();
            console.log('🎤 Голоса загружены (onvoiceschanged), доступно:', window.speechSynthesis.getVoices().length);
        };
    }
}

// ========== ОСНОВНАЯ ОЗВУЧКА ==========
function speak(text, voiceIndex = 0) {
    if (!text || !window.speechSynthesis) {
        console.warn('🔇 Нет текста или speechSynthesis не поддерживается');
        return;
    }

    const clean = text.replace(/[^\w\s\-äöüßÄÖÜ,?!.]/g, '');
    if (!clean.trim()) {
        console.warn('🔇 Текст пуст после очистки');
        return;
    }

    try {
        window.speechSynthesis.cancel();

        const utterance = new SpeechSynthesisUtterance(clean);
        utterance.lang = 'de-DE';
        utterance.rate = 0.85;
        utterance.pitch = 1.0;
        utterance.volume = 1.0;

        const voice = getGermanVoice(voiceIndex);
        if (voice) {
            utterance.voice = voice;
        }

        utterance.onstart = function() {
            console.log('🔊 Озвучка:', clean.substring(0, 40) + (clean.length > 40 ? '...' : ''));
        };

        utterance.onerror = function(e) {
            console.warn('🔊 Ошибка озвучки:', e);
        };

        window.speechSynthesis.speak(utterance);

    } catch(e) {
        console.error('🔊 Критическая ошибка озвучки:', e);
    }
}

// ========== ОЗВУЧКА С ЗАДАННОЙ СКОРОСТЬЮ И CALLBACK ==========
function speakWithSpeed(text, speed = 0.85, onEnd = null, voiceIndex = 0) {
    if (!text || !window.speechSynthesis) {
        console.warn('🔇 Нет текста или speechSynthesis не поддерживается');
        return null;
    }

    const clean = text.replace(/[^\w\s\-äöüßÄÖÜ,?!.]/g, '');
    if (!clean.trim()) {
        console.warn('🔇 Текст пуст после очистки');
        return null;
    }

    try {
        window.speechSynthesis.cancel();

        const utterance = new SpeechSynthesisUtterance(clean);
        utterance.lang = 'de-DE';
        utterance.rate = speed;
        utterance.pitch = 1.0;
        utterance.volume = 1.0;

        const voice = getGermanVoice(voiceIndex);
        if (voice) {
            utterance.voice = voice;
        }

        utterance.onstart = function() {
            console.log(`🔊 Озвучка (${speed}×):`, clean.substring(0, 40) + (clean.length > 40 ? '...' : ''));
        };

        utterance.onerror = function(e) {
            console.warn('🔊 Ошибка озвучки:', e);
        };

        if (onEnd) {
            utterance.onend = function() {
                console.log('✅ Озвучка завершена');
                onEnd();
            };
        }

        window.speechSynthesis.speak(utterance);
        return utterance;

    } catch(e) {
        console.error('🔊 Критическая ошибка озвучки:', e);
        return null;
    }
}

// ========== ПРОВЕРКА ГОЛОСОВ ==========
function checkVoices() {
    if (!window.speechSynthesis) {
        console.log('❌ speechSynthesis не поддерживается');
        return;
    }
    const voices = window.speechSynthesis.getVoices();
    console.log('🎤 Доступно голосов:', voices.length);
    voices.forEach(v => {
        if (v.lang.startsWith('de')) {
            console.log('  🟢', v.name, v.lang);
        }
    });
}

// ========== ИНИЦИАЛИЗАЦИЯ ==========
if (typeof window !== 'undefined') {
    setTimeout(preloadVoices, 100);
    setTimeout(preloadVoices, 1000);
    setTimeout(preloadVoices, 3000);
}

// ========== ЭКСПОРТ ==========
window.speak = speak;
window.speakWithSpeed = speakWithSpeed;
window.checkVoices = checkVoices;
window.getGermanVoices = getGermanVoices;

console.log('🔊 speak.js загружен (с выбором голоса)');

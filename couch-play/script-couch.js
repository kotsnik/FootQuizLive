let players = { p1: { name: "", score: 0, color: '#3b82f6', x2Used: false }, p2: { name: "", score: 0, color: '#ef4444', x2Used: false } }; 
let currentTurn = 'p1', clickedButton = null, quizData = null, currentQuestion = null, selectedQuizFile = ""; 
let totalQuestions = 0, answeredQuestions = 0, isPenaltyMode = false, penaltyIndex = 0, penaltyP1Correct = null, penaltyP2Correct = null;
let top5Found = [false, false, false, false, false], top5Mistakes = 0, top5CorrectCount = 0;
let isX2Active = false;
let tpFoundCount = 0;
let tpFoundList = [];

// 🔍 Ο τύπος λεξικού που περιμένει η τρέχουσα ερώτηση (player/team/stadium/location).
// Αν είναι null -> το autocomplete ψάχνει σε ΟΛΕΣ τις κατηγορίες (όπως πριν).
let currentAnswerType = null;

// 🔥 ΝΕΑ ΜΕΤΑΒΛΗΤΗ ΓΙΑ ΤΟ ANTI-REPEAT ΣΤΑ ΠΕΝΑΛΤΙ (Κρατάει τα IDs που έχουν παιχτεί στο session)
let playedPenaltyIds = [];
// 🔥 ΝΕΕΣ ΜΕΤΑΒΛΗΤΕΣ ΓΙΑ ΤΟ ΚΑΤΗΓΟΡΙΟΠΟΙΗΜΕΝΟ ΜΕΝΟΥ
window.allQuizzes = [];
let selectedMenuCategory = 'classic'; // classic, thematic, mini, logo

const sfxClick = new Audio('/couch-play/sounds/click.mp3');
const sfxCorrect = new Audio('/couch-play/sounds/correct.MP3');
const sfxWrong = new Audio('/couch-play/sounds/wrong.mp3');
const sfxX2 = new Audio('/couch-play/sounds/x2.wav');
const sfxWin = new Audio('/couch-play/sounds/win.mp3');

sfxCorrect.volume = 0.4;
sfxWrong.volume = 0.4;
sfxClick.volume = 0.4;



// ─── ΑΡΧΙΚΟΠΟΙΗΣΗ ─────────────────────────────────────────────────────────
let menuReady = false;
let donationTimer;

const quizPath = slug => '/quiz/' + encodeURIComponent(slug) + '/';
function currentSlug() {
    const match = location.pathname.match(/^\/quiz\/([^/]+)\/?$/);
    return match ? decodeURIComponent(match[1]) : new URLSearchParams(location.search).get('quiz');
}
function previewHeaders() {
    const token = couch.read('adminToken');
    return token && allQuizzes.some(q => q.slug === selectedQuizFile && !q.isPublished)
        ? {Authorization:'Bearer ' + token} : {};
}
function restoreMenu() {
    if (!menuReady) return;
    const slug = currentSlug();
    if (slug && allQuizzes.some(q => q.slug === slug)) {
        if (allQuizzes.some(q=>q.slug===slug && q.isPublished) && location.pathname !== quizPath(slug))
            history.replaceState({quiz:slug}, '', quizPath(slug));
        selectedQuizFile = slug;
        populateSEOLobby(slug);
        goToPage('page-names');
    } else {
        goToPage('page-select');
    }
}

window.addEventListener('popstate', restoreMenu);

async function fetchMenu() {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 6500);
    try {
        const token = couch.read('adminToken');
        const options = {cache:'no-store', signal:controller.signal};
        const url = '/api/admin/quizzes';
        let response = token
            ? await fetch(url + '?admin=true', {...options, headers:{Authorization:'Bearer ' + token}})
            : await fetch(url, options);
        if (token && response.status === 401) response = await fetch(url, options);
        if (!response.ok) throw Error('HTTP ' + response.status);
        const data = await response.json();
        if (!Array.isArray(data)) throw Error('Invalid quiz list');
        return data;
    } finally {
        clearTimeout(timeout);
    }
}

async function loadQuizMenu() {
    clearTimeout(window.quizWatch);
    const box = document.getElementById('quiz-loading');
    const label = box.querySelector('span');
    const retry = box.querySelector('button');
    retry.hidden = true;
    for (let attempt = 0; attempt < 3; attempt++) {
        label.textContent = attempt ? 'Νέα προσπάθεια…' : 'Φόρτωση quiz…';
        try {
            window.allQuizzes = await fetchMenu();
            menuReady = true;
            break;
        } catch (error) {
            if (attempt === 2) {
                label.textContent = 'Δεν φορτώθηκαν τα quiz.';
                retry.onclick = loadQuizMenu;
                retry.hidden = false;
                return;
            }
            await new Promise(resolve => setTimeout(resolve, 600 * (attempt + 1)));
        }
    }
    renderMenuUI();
    updateCategoryBadges();
    box.hidden = true;
    document.querySelectorAll('#choices button').forEach(button => button.disabled = false);
    if (currentSlug()) restoreMenu();
}

// 🔥 "NEW" BADGE
function updateCategoryBadges() {
    const cats = ['classic', 'thematic', 'mini', 'logo'];

    const newBadge = `<span class="absolute -top-2 -right-2 bg-rose-500 text-white text-[9px] font-black px-2 py-0.5 rounded-full shadow-lg uppercase tracking-wider animate-pulse">NEW</span>`;

    cats.forEach(cat => {
        const el = document.getElementById('new-badge-' + cat);
        if (el) el.innerHTML = couch.hasNew(cat) ? newBadge : '';
    });
}

function renderMenuUI() {
    const container = document.getElementById('menu-container');
    if (!container) return;

    const inactiveBase = "glass-panel text-gray-400";
    const baseClass = "p-4 rounded-xl text-center flex flex-col items-center justify-center gap-2 transition-all duration-300 relative";

    const newBadge = `<span class="absolute -top-2 -right-2 bg-rose-500 text-white text-[9px] font-black px-1.5 py-0.5 rounded-full shadow-lg uppercase tracking-wider animate-pulse">NEW</span>`;
    const badgeFor = (cat) => (couch.hasNew(cat) ? newBadge : '');

    container.innerHTML = `
        <div class="grid grid-cols-2 gap-3 mb-8 max-w-xl mx-auto">
            <button onclick="selectMenuCategory('classic')" class="${baseClass} ${
                selectedMenuCategory === 'classic' 
                ? 'bg-emerald-500/20 !border-emerald-400 text-white font-bold !shadow-[0_0_20px_rgba(16,185,129,0.4)] scale-[1.02]' 
                : `${inactiveBase} hover:!border-emerald-500 hover:text-white hover:!shadow-[0_0_25px_rgba(16,185,129,0.5)] hover:scale-[1.02]`
            }">
                ${badgeFor('classic')}
                <span class="text-2xl">🏆</span>
                <span class="text-xs font-black tracking-wider uppercase">CLASSIC QUIZ</span>
            </button>

            <button onclick="selectMenuCategory('thematic')" class="${baseClass} ${
                selectedMenuCategory === 'thematic' 
                ? 'bg-blue-500/20 !border-blue-400 text-white font-bold !shadow-[0_0_20px_rgba(59,130,246,0.4)] scale-[1.02]' 
                : `${inactiveBase} hover:!border-blue-500 hover:text-white hover:!shadow-[0_0_25px_rgba(59,130,246,0.5)] hover:scale-[1.02]`
            }">
                ${badgeFor('thematic')}
                <span class="text-2xl">🎨</span>
                <span class="text-xs font-black tracking-wider uppercase">ΘΕΜΑΤΙΚΑ QUIZ</span>
            </button>

            <button onclick="selectMenuCategory('mini')" class="${baseClass} ${
                selectedMenuCategory === 'mini' 
                ? 'bg-purple-500/20 !border-purple-400 text-white font-bold !shadow-[0_0_20px_rgba(168,85,247,0.4)] scale-[1.02]' 
                : `${inactiveBase} hover:!border-purple-500 hover:text-white hover:!shadow-[0_0_25px_rgba(168,85,247,0.5)] hover:scale-[1.02]`
            }">
                ${badgeFor('mini')}
                <span class="text-2xl">⚡</span>
                <span class="text-xs font-black tracking-wider uppercase">MINI QUIZ</span>
            </button>

            <button onclick="selectMenuCategory('logo')" class="${baseClass} ${
                selectedMenuCategory === 'logo' 
                ? 'bg-amber-500/20 !border-amber-400 text-white font-bold !shadow-[0_0_20px_rgba(245,158,11,0.4)] scale-[1.02]' 
                : `${inactiveBase} hover:!border-amber-500 hover:text-white hover:!shadow-[0_0_25px_rgba(245,158,11,0.5)] hover:scale-[1.02]`
            }">
                ${badgeFor('logo')}
                <span class="text-2xl">🖼️</span>
                <span class="text-xs font-black tracking-wider uppercase">LOGO QUIZ</span>
            </button>
        </div>
        
        <div id="filtered-quizzes-list" class="space-y-4 max-w-xl mx-auto"></div>
    `;

    renderFilteredQuizzes();
}



function renderFilteredQuizzes() {
    const listContainer = document.getElementById('filtered-quizzes-list');
    if (!listContainer) return;

    const filtered = allQuizzes.filter(q => {
        const qCat = (q.category || q.boardCategory || 'classic').toString().toLowerCase().trim();
        const sCat = selectedMenuCategory.toString().toLowerCase().trim();
        return qCat === sCat;
    });

    couch.showProgress(filtered.filter(q=>q.isPublished));
    if (filtered.length === 0) {
        listContainer.innerHTML = `<p class='text-gray-500 text-xs text-center py-8 italic uppercase tracking-wider'>Δεν υπάρχουν επεισόδια (Category: ${selectedMenuCategory})</p>`;
        return;
    }

   const colorThemes = {
        emerald: { border: "!border-emerald-500/40 hover:!border-emerald-400", text: "text-emerald-400", glow: "!shadow-[0_0_10px_rgba(16,185,129,0.1)] hover:!shadow-[0_0_25px_rgba(16,185,129,0.6)]", bgIcon: "bg-emerald-500/10 border-emerald-500/20" },
        blue:    { border: "!border-blue-500/40 hover:!border-blue-400",   text: "text-blue-400",  glow: "!shadow-[0_0_10px_rgba(59,130,246,0.1)] hover:!shadow-[0_0_25px_rgba(59,130,246,0.6)]",  bgIcon: "bg-blue-500/10 border-blue-500/20" },
        cyan:    { border: "!border-cyan-500/40 hover:!border-cyan-400",   text: "text-cyan-400",  glow: "!shadow-[0_0_10px_rgba(6,182,212,0.1)] hover:!shadow-[0_0_25px_rgba(6,182,212,0.6)]",  bgIcon: "bg-cyan-500/10 border-cyan-500/20" },
        purple:  { border: "!border-purple-500/40 hover:!border-purple-400", text: "text-purple-400", glow: "!shadow-[0_0_10px_rgba(168,85,247,0.1)] hover:!shadow-[0_0_25px_rgba(168,85,247,0.6)]", bgIcon: "bg-purple-500/10 border-purple-500/20" },
        indigo:  { border: "!border-indigo-500/40 hover:!border-indigo-400", text: "text-indigo-400", glow: "!shadow-[0_0_10px_rgba(99,102,241,0.1)] hover:!shadow-[0_0_25px_rgba(99,102,241,0.6)]", bgIcon: "bg-indigo-500/10 border-indigo-500/20" },
        amber:   { border: "!border-amber-500/40 hover:!border-amber-400",  text: "text-amber-400",  glow: "!shadow-[0_0_10px_rgba(245,158,11,0.1)] hover:!shadow-[0_0_25px_rgba(245,158,11,0.6)]",  bgIcon: "bg-amber-500/10 border-amber-500/20" },
        orange:  { border: "!border-orange-500/40 hover:!border-orange-400", text: "text-orange-400", glow: "!shadow-[0_0_10px_rgba(249,115,22,0.1)] hover:!shadow-[0_0_25px_rgba(249,115,22,0.6)]", bgIcon: "bg-orange-500/10 border-orange-500/20" },
        red:     { border: "!border-red-500/40 hover:!border-red-400",      text: "text-red-400",    glow: "!shadow-[0_0_10px_rgba(239,68,68,0.1)] hover:!shadow-[0_0_25px_rgba(239,68,68,0.6)]",   bgIcon: "bg-red-500/10 border-red-500/20" },
        rose:    { border: "!border-rose-500/40 hover:!border-rose-400",    text: "text-rose-400",   glow: "!shadow-[0_0_10px_rgba(244,63,94,0.1)] hover:!shadow-[0_0_25px_rgba(244,63,94,0.6)]",   bgIcon: "bg-rose-500/10 border-rose-500/20" },
        slate:   { border: "!border-slate-500/40 hover:!border-slate-400",  text: "text-slate-400",  glow: "!shadow-[0_0_10px_rgba(148,163,184,0.1)] hover:!shadow-[0_0_25px_rgba(148,163,184,0.6)]", bgIcon: "bg-slate-500/10 border-slate-500/20" },
        white:   { border: "!border-white/20 hover:!border-white/60",       text: "text-white",      glow: "!shadow-[0_0_10px_rgba(255,255,255,0.05)] hover:!shadow-[0_0_25px_rgba(255,255,255,0.3)]", bgIcon: "bg-white/5 border-white/10" }
    };

    let html = "";
    filtered.forEach(quiz => {
        const displayTitle = quiz.title || quiz.slug.replace(/-/g, ' ').toUpperCase();
        const draftBadge = (quiz.isPublished === false)
            ? ` <span class="inline-block ml-1 align-middle text-[10px] font-black uppercase tracking-widest text-gray-400 bg-gray-500/15 border border-gray-500/40 px-1.5 py-0.5 rounded">DRAFT</span>`
            : '';
        const newQuizBadge = couch.completed.has(quiz.slug)
            ? ' <span class="complete-mark">Ολοκληρώθηκε</span>'
            : couch.fresh(quiz) ? ' <span class="fresh-mark">NEW</span>' : '';
        const theme = colorThemes[quiz.color] || colorThemes.emerald;
        
        let iconHtml = `<span class="text-2xl drop-shadow-md">🏆</span>`;
        if (quiz.icon) {
            if (quiz.icon.startsWith('http')) iconHtml = `<img src="${quiz.icon}" class="w-8 h-8 object-contain rounded-lg" alt="logo">`;
            else iconHtml = `<span class="text-2xl drop-shadow-md">${quiz.icon}</span>`;
        }

        html += `
            <div class="episode"><a href="${quiz.isPublished ? quizPath(quiz.slug) : '/couch-play/?quiz='+encodeURIComponent(quiz.slug)}" class="flex justify-between items-center glass-panel ${theme.border} ${theme.glow} transition-all duration-300 p-4 w-full transform hover:scale-[1.02]">
                <div class="flex items-center text-left flex-1 pr-4">
                    <div class="w-12 h-12 rounded-xl ${theme.bgIcon} flex items-center justify-center mr-4 shrink-0 shadow-inner">
                        ${iconHtml}
                    </div>
                    <div class="flex flex-col">
                        <span class="text-xl font-bold text-white leading-tight">${displayTitle}${draftBadge}${newQuizBadge}</span>
                        <span class="text-[11px] text-gray-400 mt-1 font-bold uppercase tracking-widest">${quiz.releaseDate ? quiz.releaseDate+' • ' : ''}${quiz.totalQuestions} ερωτήσεις</span>
                    </div>
                </div>
                <span class="${theme.text} font-black shrink-0 text-sm tracking-wider transition-transform duration-300 group-hover:translate-x-1">PLAY →</span>
            </a>
            <button type="button" class="mark-quiz" aria-pressed="${couch.completed.has(quiz.slug)}"><span aria-hidden="true">✓</span></button>
            </div>
        `;
    });
    listContainer.innerHTML = html;
    listContainer.querySelectorAll('.episode > a').forEach((a,i)=>{
        a.onclick = event => {
            if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            selectQuiz(filtered[i].slug);
        };
    });
    couch.attachMarks(listContainer, filtered);
}

function goToPage(pageId) {
    if (pageId !== 'page-winner') {
        clearTimeout(donationTimer);
        sfxWin.pause();
        sfxWin.currentTime = 0;
    }
    if (pageId !== 'page-names') history.replaceState(history.state, '', '#' + pageId);
    if (pageId === 'page-names') couch.resetFlip();
    if (pageId === 'page-quiz-list') {
        history.replaceState(null, '', '/couch-play/');
        renderFilteredQuizzes();
    }
    if (pageId === 'page-select' || pageId === 'page-quiz-list') {
        document.title = 'FootQuiz - Couch Play';
        if (pageId === 'page-select') history.replaceState(null, '', '/couch-play/');
    }
    const canonical = document.querySelector('link[rel="canonical"]');
    if (canonical) canonical.href = 'https://footquiz.gr' + location.pathname;
    window.scrollTo(0,0);

    document.querySelectorAll('.page-section').forEach(s => s.classList.remove('active'));
    
    const targetPage = document.getElementById(pageId);
    if (targetPage) {
        targetPage.classList.add('active');
    }
}

// ─── SEO LOBBY ─────────────────────────────────────────────────────────────
// Copy only the approved destinations. Keep the original modals and handlers intact.
function addPartnerLinks(slug, panel) {
    const barber = slug === 'guess-the-haircut';
    if (!panel || (!barber && slug !== 'couch-footy-quiz')) return;
    const modal = document.getElementById(barber ? 'barberModal' : 'appModal');
    if (!modal) return;
    const targets = barber ? [['fadedbarber.gr','Κλείσε ραντεβού']] :
        [['play.google.com','Google Play'], ['apps.apple.com','App Store']];
    const buttons = document.createElement('div');
    for (const [host,label] of targets) {
        const original = Array.from(modal.querySelectorAll('a[href]')).find(a =>
            a.protocol === 'https:' && a.hostname === host);
        if (!original) continue;
        const link = document.createElement('a');
        link.href = original.href;
        link.target = '_blank';
        link.rel = 'sponsored noopener noreferrer';
        link.textContent = label + ' ↗';
        buttons.append(link);
    }
    if (!buttons.childElementCount) return;
    const image = modal.querySelector('img');
    if (image) {
        const logo = new Image(62,62);
        logo.alt = barber ? 'FADED' : 'Couch Footy';
        logo.src = image.src;
        logo.onerror = () => logo.remove();
        panel.append(logo);
    }
    const text = document.createElement('div');
    const heading = document.createElement('strong');
    heading.textContent = barber ? 'Θέλεις κι εσύ το κούρεμα του αγαπημένου σου ποδοσφαιριστή;' :
        'Θέλεις περισσότερα ποδοσφαιρικά παιχνίδια για την παρέα σου;';
    const message = document.createElement('p');
    message.textContent = barber ? 'Κλείσε το ραντεβού σου στο FADED και άφησε τα υπόλοιπα στους ειδικούς.' :
        'Κατέβασε το Couch Footy στο κινητό σου!';
    text.append(heading,message,buttons);
    panel.append(text);
}

function populateSEOLobby(slug) {
    const quiz = (window.allQuizzes || []).find(q => q.slug === slug);
    const title = quiz?.title || slug.replace(/-/g, ' ').toUpperCase();
    const category = quiz?.category || 'classic';
    const colors = {classic:'#10b981', thematic:'#3b82f6', mini:'#a855f7', logo:'#f59e0b'};
    const categoryLabels = {
        classic:  'Classic Football Quiz',
        thematic: 'Θεματικό Football Quiz',
        mini:     'Mini Football Quiz',
        logo:     'Logo Football Quiz'
    };
    prepareCategory(category, category === 'thematic' ? 'ΘΕΜΑΤΙΚΑ QUIZ' : category.toUpperCase() + ' QUIZ', colors[category]);
    const label = categoryLabels[category] || 'Football Quiz';
    document.getElementById('lobby-meta').textContent = quiz ? label + ' · ' + quiz.totalQuestions + ' ερωτήσεις' : label;
    // Some special quizzes use releaseDate for a partner credit.
    const reference = document.getElementById('quiz-date-reference');
    if (reference) {
        const date = String(quiz?.releaseDate || '').trim();
        const match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(date);
        let valid = false;
        if (match) {
            const [, day, month, year] = match.map(Number);
            const parsed = new Date(Date.UTC(year, month - 1, day));
            valid = parsed.getUTCFullYear() === year && parsed.getUTCMonth() === month - 1 && parsed.getUTCDate() === day;
        }
        reference.textContent = valid ? 'στις ' + date : 'όταν κυκλοφόρησε το quiz';
        reference.classList.toggle('has-date', valid);
    }
    const titleEl = document.getElementById('lobby-quiz-title');
    if (titleEl) titleEl.innerText = title;
    const brief = document.getElementById('quiz-brief');
    if (brief && window.renderQuizBrief) {
        brief.innerHTML = quiz ? window.renderQuizBrief(quiz, window.allQuizzes) : '';
        if (quiz) addPartnerLinks(slug, brief.querySelector('.qb-promo'));
    }
    document.title = `${title} | FootQuiz Couch Play`;
}

// ─── ΕΠΙΛΟΓΗ ΚΟΥΙΖ ─────────────────────────────────────────────────────────
function selectQuiz(slug) {
    selectedQuizFile = slug;
    const published = allQuizzes.some(q=>q.slug===slug && q.isPublished);
    history.pushState({quiz:slug}, '', published ? quizPath(slug) : '/couch-play/?quiz='+encodeURIComponent(slug));
    populateSEOLobby(slug);
    
    // 1. ΕΛΕΓΧΟΣ ΓΙΑ ΤΟ APP PROMO
    if (slug === 'couch-footy-quiz') { 
        const modal = document.getElementById('appModal');
        const content = document.getElementById('appModal-content');
        modal.classList.replace('hidden', 'flex');
        setTimeout(() => {
            modal.classList.add('opacity-100');
            content.classList.add('scale-100');
        }, 50);
    } 
    // 2. ΕΛΕΓΧΟΣ ΓΙΑ ΤΟ FADED BARBER
    else if (slug === 'guess-the-haircut') { // <-- ΒΑΛΕ ΕΔΩ ΤΟ ΑΚΡΙΒΕΣ SLUG ΤΟΥ BARBER QUIZ
        const modal = document.getElementById('barberModal');
        const content = document.getElementById('barberModal-content');
        modal.classList.replace('hidden', 'flex');
        setTimeout(() => {
            modal.classList.add('opacity-100');
            content.classList.add('scale-100');
        }, 50);
    } 
    // 3. ΟΛΑ ΤΑ ΥΠΟΛΟΙΠΑ ΚΟΥΙΖ
    else {
        goToPage('page-names');
    }
}

// Καλείται από το κουμπί "START MATCH" στο page-names (χωρίς arguments)
async function initGame() {
    if (!selectedQuizFile) {
        alert("Παρακαλώ επίλεξε πρώτα ένα κουίζ!");
        goToPage('page-quiz-list');
        return;
    }

    history.pushState({}, '', window.location.pathname);
    window.addEventListener('beforeunload', handleBeforeUnload);

    players.p1.name = document.getElementById('p1-input').value.trim() || "P1";
    players.p2.name = document.getElementById('p2-input').value.trim() || "P2";
    document.getElementById('board-p1-name').innerText = players.p1.name;
    document.getElementById('board-p2-name').innerText = players.p2.name;
    players.p1.score = 0; players.p2.score = 0;
    document.getElementById('score-1').innerText = "0";
    document.getElementById('score-2').innerText = "0";

    currentTurn = couch.firstTurn(); answeredQuestions = 0; isPenaltyMode = false; penaltyIndex = 0;
    players.p1.x2Used = false;
    players.p2.x2Used = false;
    isX2Active = false;
    playedPenaltyIds = [];

    document.getElementById('regular-board').classList.remove('hidden');
    document.getElementById('penalty-board').classList.remove('flex');
    document.getElementById('penalty-board').classList.add('hidden');

    try {
        const response = await fetch(`/api/quiz/${encodeURIComponent(selectedQuizFile)}`, {headers:previewHeaders()});
        if (!response.ok) throw new Error(`Server returned ${response.status}`);
        quizData = await response.json();
        document.getElementById('quiz-main-title').innerText = quizData.quizTitle;
        goToPage('page-game');
        buildTable();
        updateTurnUI();
    } catch (error) {
        console.error("Σφάλμα φόρτωσης κουίζ:", error);
        alert("Σφάλμα φόρτωσης επεισοδίου από τον server!");
        goToPage('page-quiz-list');
    }
}

function buildTable() {
    const tbody = document.getElementById('quiz-table-body');
    tbody.innerHTML = "";
    totalQuestions = 0;

    let allRowsHtml = "";

    quizData.categories.forEach(cat => {
        totalQuestions += cat.questions.length; 
        
        // Σορτάρισμα ερωτήσεων ανά πόντους
        cat.questions.sort((a, b) => a.level - b.level); 

        const chars = Array.from(cat.name.trim());
        let categoryIcon = '⚽';
        let displayName = cat.name.trim();

        if (chars.length > 0 && !/^[A-Za-zΑ-Ωα-ω0-9]/.test(chars[0])) {
            categoryIcon = chars[0]; 
            displayName = chars.slice(1).join('').trim(); 
        }

       let buttonsHtml = cat.questions.map((q, index) => `
            <button class="btn-points shrink-0" onclick="openQ(this, '${cat.name.replace(/'/g, "\\'")}', ${index})">
                ${q.points}
            </button>
        `).join('');

        let buttonsContainerClass = "";
        const qCount = cat.questions.length;

        if (qCount === 2) {
            buttonsContainerClass = "flex flex-wrap items-center justify-around w-full sm:w-[90%]";
        } else if (qCount === 3) {
            buttonsContainerClass = "flex flex-wrap items-center justify-start gap-3.5 sm:gap-16 lg:gap-24";
        } else {
            buttonsContainerClass = "flex flex-wrap items-center justify-start gap-2.5 sm:gap-10 lg:gap-16";
        }

      let row = `
        <tr class="border-b border-emerald-500/20 hover:bg-white/5 transition-colors duration-200">
            <td class="py-3 sm:py-5 pr-2 sm:pr-4 w-[45%] sm:w-[40%] align-middle pl-2 sm:pl-4">
                <div class="flex items-center gap-2 sm:gap-4 md:gap-5">
                    <div class="w-10 h-10 sm:w-12 sm:h-12 md:w-14 md:h-14 bg-emerald-500/10 rounded-xl flex items-center justify-center border border-emerald-500/20 shrink-0 shadow-sm">
                        <span class="text-xl sm:text-2xl md:text-3xl drop-shadow-md">${categoryIcon}</span>
                    </div>
                    <span class="font-black text-white text-xs sm:text-base md:text-lg lg:text-xl uppercase tracking-wider leading-tight drop-shadow-sm">${displayName}</span>
                </div>
            </td>
            <td class="py-3 sm:py-5 pl-2 sm:pl-10 w-[55%] sm:w-[60%] align-middle">
                <div class="${buttonsContainerClass}">
                    ${buttonsHtml}
                </div>
            </td>
        </tr>`;
        
        allRowsHtml += row;
    });

    tbody.innerHTML = allRowsHtml;
}

// 🔥 ΝΕΑ ΕΚΔΟΣΗ: ΕΜΦΑΝΙΣΗ ΑΚΑΡΙΑΙΑ ΧΩΡΙΣ ΝΑ ΠΕΡΙΜΕΝΕΙ ΤΟ FETCH
async function openQ(btn, catName, index) {
    clickedButton = btn; 
    currentQuestion = quizData.categories.find(c => c.name === catName).questions[index];

    // 🔍 Κρατάμε τον τύπο απάντησης για το φιλτράρισμα του autocomplete
    currentAnswerType = currentQuestion.answerType || null;
    
    ['answer-input', 'answer-input-2', 'top5-input', 'whoami-input', 'tp-input'].forEach(id => {
        let el = document.getElementById(id);
        if(el) {
            el.value = "";
            el.dataset.locked = "false";
        }
    });

    // 1. ΣΤΗΣΙΜΟ ΤΟΥ UI ΚΑΙ ΕΜΦΑΝΙΣΗ ΑΚΑΡΙΑΙΑ
    document.getElementById('modal-category').innerText = `${catName} - ${currentQuestion.points} ΠΟΝΤΟΙ`;
    document.getElementById('modal-question-text').innerHTML = currentQuestion.questionText;
    document.getElementById('modal-cancel-btn').classList.remove('hidden'); 
    
    ['type-standard', 'judge-section', 'type-higher-lower', 'auto-result-section', 'type-top-5', 'type-multiple-choice', 'type-who-am-i', 'type-50-50', 'type-three-peat', 'type-guess-score'].forEach(id => {
        document.getElementById(id).classList.add('hidden'); 
        document.getElementById(id).classList.remove('flex', 'sm:flex-row', 'grid');
    });

    if (currentQuestion.image) { 
        document.getElementById('modal-image').src = currentQuestion.image; 
        document.getElementById('modal-image-container').classList.replace('hidden', 'flex'); 
    } else { 
        document.getElementById('modal-image-container').classList.replace('flex', 'hidden'); 
    }

    if (currentQuestion.type === 'higher_lower') { 
        document.getElementById('type-higher-lower').classList.replace('hidden', 'flex'); 
        document.getElementById('type-higher-lower').classList.add('sm:flex-row'); 
    } 
    else if (currentQuestion.type === 'top5') { 
        resetTop5(); 
        document.getElementById('type-top-5').classList.replace('hidden', 'flex'); 
    }
    else if (currentQuestion.type === 'multiple_choice') { 
        for(let i=0; i<4; i++) {
            document.getElementById(`mc-btn-${i}`).classList.add('hidden'); 
        }
        for(let i=0; i<currentQuestion.options.length; i++) {
            let btn = document.getElementById(`mc-btn-${i}`);
            btn.innerText = currentQuestion.options[i];
            btn.classList.remove('hidden');
        }
        document.getElementById('type-multiple-choice').classList.replace('hidden', 'grid'); 
    }
    else if (currentQuestion.type === 'who_am_i') { 
        document.getElementById('who-am-i-clues').innerHTML = currentQuestion.clues.map(c => `<li>${c}</li>`).join(""); 
        document.getElementById('correct-answer-text').innerText = currentQuestion.correctAnswer; 
        document.getElementById('type-who-am-i').classList.replace('hidden', 'flex'); 
    } 
    else if (currentQuestion.type === 'club_combo') {
        document.getElementById('correct-answer-text').innerText = currentQuestion.correctAnswer; 
        document.getElementById('type-standard').classList.replace('hidden', 'flex');
        document.getElementById('clubcombo-warning-modal').classList.replace('hidden', 'flex');            
    }
    else if (currentQuestion.type === 'judge') {
        // 🧑‍⚖️ JUDGE: ο παίκτης ΓΡΑΦΕΙ πρώτα την απάντησή του (όπως standard).
        // Μετά την υποβολή αποκαλύπτεται η σωστή και ο παίκτης κρίνει ΜΟΝΟΣ αν ήταν σωστός (fair play).
        const input2judge = document.getElementById('answer-input-2');
        if (input2judge) input2judge.classList.add('hidden');
        document.getElementById('type-standard').classList.replace('hidden', 'flex');
    }
    else if (currentQuestion.type === 'three_peat') { 
        resetThreePeat(); 
        document.getElementById('type-three-peat').classList.replace('hidden', 'flex'); 
    }
    else if (currentQuestion.type === 'guess_the_score' || currentQuestion.format === 'guess_the_score') {
        document.getElementById('gts-team1-label').innerText = currentQuestion.options?.[0] || 'ΟΜΑΔΑ 1';
        document.getElementById('gts-team2-label').innerText = currentQuestion.options?.[1] || 'ΟΜΑΔΑ 2';
        document.getElementById('gts-input-1').value = '0';
        document.getElementById('gts-input-2').value = '0';
        document.getElementById('type-guess-score').classList.replace('hidden', 'flex');
    }
    else if (currentQuestion.type === '50_50' || currentQuestion.format === '50_50') {
        // 🤹 50/50 ως ΚΑΝΟΝΙΚΗ ερώτηση ταμπλό (όχι πέναλτι): 2 κουμπιά επιλογής
        document.getElementById('pen-btn-0').innerText = currentQuestion.options?.[0] || '—';
        document.getElementById('pen-btn-1').innerText = currentQuestion.options?.[1] || '—';
        document.getElementById('type-50-50').classList.replace('hidden', 'flex');
        document.getElementById('type-50-50').classList.add('sm:flex-row');
    }
    else { 
        document.getElementById('correct-answer-text').innerText = currentQuestion.correctAnswer || "";
        const input2 = document.getElementById('answer-input-2');
        if (input2) {
            if (currentQuestion.requiredCount > 1) {
                input2.classList.remove('hidden'); input2.value = ''; input2.dataset.locked = 'false';
            } else {
                input2.classList.add('hidden'); input2.value = ''; input2.dataset.locked = 'false';
            }
        }
        document.getElementById('type-standard').classList.replace('hidden', 'flex'); 
    }
    
    // 🔥 ΕΜΦΑΝΙΣΗ ΑΚΑΡΙΑΙΑ: Πλέον το modal ανοίγει τη στιγμή που πατάς το κλικ 🔥
    document.getElementById('question-modal').classList.replace('hidden', 'flex');

    // 2. ΦΟΡΤΩΣΗ ΑΠΟ ΤΟΝ SERVER ΣΤΟ BACKGROUND (Anti-Cheat)
    try {
        const response = await fetch('/api/quiz/validate', {
            method: 'POST',
            headers: { ...previewHeaders(), 'Content-Type': 'application/json' },
            body: JSON.stringify({ questionId: currentQuestion.id, playerAnswer: "INIT" })
        });
        const data = await response.json();
        
        if (data.correctAnswers && data.correctAnswers.length > 0) {
            currentQuestion.correctAnswers = data.correctAnswers;
            currentQuestion.correctAnswer = data.correctAnswers[0];
        } else if (!currentQuestion.correctAnswer && currentQuestion.correctAnswers && currentQuestion.correctAnswers.length > 0) {
            currentQuestion.correctAnswer = currentQuestion.correctAnswers[0];
        } else if (!currentQuestion.correctAnswer && currentQuestion.answer) {
            currentQuestion.correctAnswer = currentQuestion.answer;
        }

        currentQuestion.requiredCount = data.requiredCount || 1;
        currentQuestion.requiresLock = data.requiresLock !== false;
        currentQuestion.answerExtras = data.answerExtras || [];
        currentQuestion.extraText = data.extraText || "";

        // 🔧 FIX: το requiredCount έρχεται ΜΕΤΑ που το UI έχει ήδη στηθεί (ΑΚΑΡΙΑΙΑ εμφάνιση).
        // Αν μόλις μάθαμε ότι η ερώτηση θέλει 2 απαντήσεις, δείξε το 2ο πεδίο ΤΩΡΑ
        // αντί να χρειάζεται ο παίκτης να κλείσει/ξανανοίξει την ερώτηση για να το δει.
        if (currentQuestion.type === 'standard' && currentQuestion.requiredCount > 1) {
            const input2Fix = document.getElementById('answer-input-2');
            if (input2Fix && input2Fix.classList.contains('hidden')) {
                input2Fix.classList.remove('hidden');
                input2Fix.value = '';
                input2Fix.dataset.locked = 'false';
            }
        }

        if (data.answerImage) {
            currentQuestion.answerImage = data.answerImage;
        }
        
        if (currentQuestion.type === 'multiple_choice' && currentQuestion.options) {
            currentQuestion.correctIndex = currentQuestion.options.findIndex(opt => opt === currentQuestion.correctAnswer);
        }
    } catch (e) {
        console.error("Σφάλμα Anti-Cheat:", e);
    }
}

function cancelQuestion() { 
    document.getElementById('question-modal').classList.replace('flex', 'hidden'); 
    clickedButton = null; 
}

// ΝΕΑ ΑΣΤΡΑΠΙΑΙΑ ΕΚΔΟΣΗ ΧΩΡΙΣ FETCH
function checkStandardAnswer() { 
    const input1 = document.getElementById('answer-input');
    const input2 = document.getElementById('answer-input-2');
    const isDoubleAnswer = currentQuestion.requiredCount > 1;
    const needsLock = currentQuestion.requiresLock !== false;

    if (needsLock && input1.dataset.locked !== "true") {
        input1.classList.add('border-rose-500', 'bg-rose-900/30'); 
        setTimeout(() => input1.classList.remove('border-rose-500', 'bg-rose-900/30'), 500);
        return; 
    }
    if (isDoubleAnswer && input2 && needsLock && input2.dataset.locked !== "true") {
        input2.classList.add('border-rose-500', 'bg-rose-900/30'); 
        setTimeout(() => input2.classList.remove('border-rose-500', 'bg-rose-900/30'), 500);
        return; 
    }

    const ans1 = input1.value.trim().toLowerCase();
    if (!ans1) return;
    document.getElementById('type-standard').classList.replace('flex', 'hidden'); 

    // 🧑‍⚖️ JUDGE: ΔΕΝ κάνουμε αυτόματο έλεγχο — αποκαλύπτουμε τη σωστή απάντηση
    // και ο ΠΑΙΚΤΗΣ κρίνει μόνος του (ΝΑΙ/ΟΧΙ) αν αυτό που έγραψε ήταν σωστό.
    // Ισχύει για το format 'judge', ΚΑΙ για 'club_combo' όταν έχει ενεργοποιηθεί το Judge Mode.
    if (currentQuestion.type === 'judge' || (currentQuestion.type === 'club_combo' && currentQuestion.judgeMode)) {
        const revealText = (currentQuestion.correctAnswers && currentQuestion.correctAnswers.length > 0)
            ? currentQuestion.correctAnswers.join(' / ')
            : (currentQuestion.correctAnswer || '—');
        document.getElementById('correct-answer-text').innerText = revealText;
        document.getElementById('judge-section').classList.replace('hidden', 'flex');
        return;
    }

    // ΤΟΠΙΚΟΣ ΕΛΕΓΧΟΣ (Ακαριαίος - Δεν περιμένει καθόλου τον Server)
    if (isDoubleAnswer && input2) {
        const ans2 = input2.value.trim().toLowerCase();
        
        // Ελέγχουμε αν ΚΑΙ ΟΙ ΔΥΟ απαντήσεις υπάρχουν μέσα στο Array των σωστών απαντήσεων 
        const isAns1Correct = currentQuestion.correctAnswers.some(ans => String(ans).toLowerCase() === ans1);
        const isAns2Correct = currentQuestion.correctAnswers.some(ans => String(ans).toLowerCase() === ans2);
        const sameAnswer = ans1 === ans2;
        
        const bothCorrect = isAns1Correct && isAns2Correct && !sameAnswer;
        
        const revealText = (currentQuestion.correctAnswers?.length > 0)
            ? currentQuestion.correctAnswers.join(' + ')
            : '—';
            
        showAutoResult(bothCorrect, revealText, currentQuestion.extraText);
    } else {
        // Μονή απάντηση
        const isCorrect = currentQuestion.correctAnswers.some(ans => String(ans).toLowerCase() === ans1);
        
        const correctTextToDisplay = 
            (currentQuestion.correctAnswers?.length > 0) ? currentQuestion.correctAnswers.join(' / ') :
            currentQuestion.correctAnswer || '—';
            
        showAutoResult(isCorrect, correctTextToDisplay, currentQuestion.extraText);
        
        if (currentQuestion.answerImage) {
            document.getElementById('modal-image').src = currentQuestion.answerImage;
            document.getElementById('modal-image-container').classList.replace('hidden', 'flex');
        }
    }
}

async function checkWhoAmIAnswer() { 
    const inputObj = document.getElementById('whoami-input');

    if (inputObj.dataset.locked !== "true") {
        inputObj.classList.add('border-rose-500', 'bg-rose-900/30'); 
        setTimeout(() => inputObj.classList.remove('border-rose-500', 'bg-rose-900/30'), 500);
        return; 
    }

    let playerAns = inputObj.value.trim();
    if (playerAns === "") return;

    document.getElementById('type-who-am-i').classList.replace('flex', 'hidden'); 

    try {
        const response = await fetch('/api/quiz/validate', {
            method: 'POST',
            headers: { ...previewHeaders(), 'Content-Type': 'application/json' },
            body: JSON.stringify({ questionId: currentQuestion.id, playerAnswer: playerAns })
        });
        const data = await response.json();

        showAutoResult(data.isCorrect, data.correctAnswer || currentQuestion.correctAnswer || currentQuestion.answer || "ΣΦΑΛΜΑ: ΔΕΝ ΒΡΕΘΗΚΕ Η ΛΕΞΗ", data.extraText); }
         catch (e) { console.error(e); }
}

function answerQuestion(isCorrect) { 
    if (isCorrect) { 
        sfxCorrect.currentTime = 0;
        if (couch.read("footQuiz_muted") !== "true") sfxCorrect.play().catch(e => console.log(e));
        updateScore(currentQuestion.points); 
    } else {
        sfxWrong.currentTime = 0;
        if (couch.read("footQuiz_muted") !== "true") sfxWrong.play().catch(e => console.log(e));
    }
    endTurn(); 
}        

function guessHigherLower(guess) {
    document.getElementById('type-higher-lower').classList.replace('flex', 'hidden');
    let isCorrect = currentQuestion.correctAnswer.toUpperCase().includes(guess.toUpperCase());
    showAutoResult(isCorrect, currentQuestion.correctAnswer);
}

function guessMultipleChoice(idx) { 
    document.getElementById('type-multiple-choice').classList.replace('grid', 'hidden'); 
    showAutoResult(idx === currentQuestion.correctIndex, currentQuestion.options[currentQuestion.correctIndex]); 
}

function extraSpanHTML(extra) {
    if (!extra || !String(extra).trim()) return "";
    return ` <span class="text-gray-400 text-[0.7em] font-normal opacity-80">(${String(extra).trim()})</span>`;
}
function getAnswerExtra(answerName) {
    if (!currentQuestion || !currentQuestion.answerExtras || !currentQuestion.correctAnswers) return "";
    const idx = currentQuestion.correctAnswers.findIndex(a => String(a).trim().toLowerCase() === String(answerName).trim().toLowerCase());
    return (idx !== -1) ? (currentQuestion.answerExtras[idx] || "") : "";
}

function showAutoResult(isCorrect, correctAnswerText, extraText) {
    document.getElementById('modal-cancel-btn').classList.add('hidden');
    document.getElementById('auto-result-section').classList.replace('hidden', 'flex');
    const extra = (extraText !== undefined && extraText !== null) ? extraText : getAnswerExtra(correctAnswerText);
    document.getElementById('auto-correct-answer').innerHTML = (correctAnswerText || "") + extraSpanHTML(extra);
    
    if (isCorrect) {
        if (couch.read("footQuiz_muted") !== "true") sfxCorrect.play();
        document.getElementById('auto-result-message').innerText = "ΣΩΣΤΟ! ✅"; 
        document.getElementById('auto-result-message').className = "text-4xl font-black mb-4 text-emerald-400";
        if(!isPenaltyMode) updateScore(currentQuestion.points); 
        else { if(currentTurn === 'p1') penaltyP1Correct = true; else penaltyP2Correct = true; }
    } else {
        if (couch.read("footQuiz_muted") !== "true") sfxWrong.play();
        document.getElementById('auto-result-message').innerText = "ΛΑΘΟΣ! ❌"; 
        document.getElementById('auto-result-message').className = "text-4xl font-black mb-4 text-rose-500";
        if(isPenaltyMode) { if(currentTurn === 'p1') penaltyP1Correct = false; else penaltyP2Correct = false; }
    }
}

function resetTop5() {
    top5Found = [false, false, false, false, false]; 
    top5Mistakes = 0; 
    top5CorrectCount = 0;
    document.getElementById('top5-found-text').innerText = `Βρέθηκαν: 0/5`; 
    document.getElementById('top5-lives-text').innerText = `Λάθη: 0/1`;
    document.getElementById('top5-input-area').classList.remove('hidden'); 
    document.getElementById('top5-continue-btn').classList.add('hidden'); 
    
    let inputObj = document.getElementById('top5-input');
    if(inputObj) {
        inputObj.value = "";
        inputObj.dataset.locked = "false";
    }
    
    for(let i=0; i<5; i++) { 
        let slotText = document.getElementById(`slot-text-${i}`); 
        slotText.classList.add('hidden'); 
        slotText.classList.remove('block', 'text-rose-400', 'text-emerald-400', 'text-white'); 
        slotText.innerText = "";
    }
    const slotWrong = document.getElementById('slot-wrong');
    const slotTextWrong = document.getElementById('slot-text-wrong');
    if (slotWrong) slotWrong.classList.add('hidden');
    if (slotTextWrong) slotTextWrong.innerText = "";
    document.getElementById('top5-warning-modal').classList.remove('hidden');
}

function guessTop5() {
    const inputObj = document.getElementById('top5-input');
    const needsLock = currentQuestion.requiresLock !== false;
    
    if (needsLock && inputObj.dataset.locked !== "true") {
        inputObj.classList.add('border-rose-500', 'bg-rose-900/30'); 
        setTimeout(() => inputObj.classList.remove('border-rose-500', 'bg-rose-900/30'), 500);
        return; 
    }

    let guess = inputObj.value.trim();
    const guessDisplay = guess;
    const guessLower = guess.toLowerCase();
    inputObj.value = ""; 
    inputObj.dataset.locked = "false"; 

    if(guess === "") return;
    
    let foundSlotIndex = -1;
    
    for(let i=0; i<currentQuestion.correctAnswers.length; i++) { 
        let ansStr = String(currentQuestion.correctAnswers[i]).toLowerCase();
        
        let slotIndex = i < 4 ? i : 4; 
        
        if(!top5Found[slotIndex] && ansStr === guessLower) { 
            foundSlotIndex = slotIndex; 
            break; 
        } 
    }
    
    if(foundSlotIndex !== -1) {
        top5Found[foundSlotIndex] = true; 
        top5CorrectCount++;
        document.getElementById('top5-found-text').innerText = `Βρέθηκαν: ${top5CorrectCount}/5`;
        
        let slotText = document.getElementById(`slot-text-${foundSlotIndex}`); 
        
        if (foundSlotIndex === 4) {
            slotText.innerHTML = currentQuestion.correctAnswers.slice(4).map((n, k) => n + extraSpanHTML(currentQuestion.answerExtras?.[4 + k] || "")).join(" / ");
        } else {
            slotText.innerHTML = currentQuestion.correctAnswers[foundSlotIndex] + extraSpanHTML(currentQuestion.answerExtras?.[foundSlotIndex] || "");
        }
        
        slotText.classList.remove('hidden'); 
        slotText.classList.add('block', 'text-emerald-400'); 
        
        sfxCorrect.currentTime = 0;
        if (couch.read("footQuiz_muted") !== "true") sfxCorrect.play().catch(e => console.log(e));
        
        if(top5CorrectCount === 5) endGameTop5();
    } else {
        top5Mistakes++; 
        document.getElementById('top5-lives-text').innerText = `Λάθη: ${top5Mistakes}/1`;
        
        const slotWrong = document.getElementById('slot-wrong');
        const slotTextWrong = document.getElementById('slot-text-wrong');
        if (slotWrong && slotTextWrong) {
            slotTextWrong.innerText = guessDisplay;
            slotWrong.classList.remove('hidden');
        }

        sfxWrong.currentTime = 0;
        if (couch.read("footQuiz_muted") !== "true") sfxWrong.play().catch(e => console.log(e));
        
        if(top5Mistakes > 1) endGameTop5();
    }
}

function endGameTop5() {
    document.getElementById('modal-cancel-btn').classList.add('hidden');
    document.getElementById('top5-input-area').classList.add('hidden'); 
    document.getElementById('top5-continue-btn').classList.remove('hidden');
    
    let pts = 0; 
    if(top5CorrectCount === 5) pts = currentQuestion.points; 
    else if(top5CorrectCount === 4) pts = 1; 
    
    if(pts > 0) updateScore(pts);
    
    for(let i=0; i<5; i++) { 
        if(!top5Found[i]) { 
            let slotText = document.getElementById(`slot-text-${i}`); 
            
            if (i === 4 && currentQuestion.correctAnswers.length >= 5) {
                slotText.innerHTML = currentQuestion.correctAnswers.slice(4).map((n, k) => n + extraSpanHTML(currentQuestion.answerExtras?.[4 + k] || "")).join(" / ");
            } else if (currentQuestion.correctAnswers[i]) {
                slotText.innerHTML = currentQuestion.correctAnswers[i] + extraSpanHTML(currentQuestion.answerExtras?.[i] || "");
            }
            
            slotText.classList.remove('hidden'); 
            slotText.classList.add('block', 'text-rose-400'); 
        } 
    }
}

async function takePenalty() {
    document.getElementById('modal-image-container').classList.replace('flex', 'hidden');
    document.getElementById('modal-image-container').classList.add('hidden'); 
    document.getElementById('modal-image').src = '';

    try {
        const response = await fetch('/api/penalties/random', {
            method: 'POST', 
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ playedIds: playedPenaltyIds }) 
        });
        const penalties = await response.json();

        if (!penalties || penalties.length === 0) {
            alert("Δεν υπάρχουν πέναλτι στη βάση! Πρόσθεσε μερικά από το Admin Panel.");
            return;
        }

        currentQuestion = penalties[0];
        playedPenaltyIds.push(currentQuestion.id);

        currentQuestion.options = [currentQuestion.optionA, currentQuestion.optionB];
        currentQuestion.correctIndex = currentQuestion.correctIndex;
        currentQuestion.points = 1; 

        document.getElementById('modal-cancel-btn').classList.add('hidden'); 
        document.getElementById('modal-category').innerText = `ΠΕΝΑΛΤΙ - ΣΕΙΡΑ ΤΟΥ ${players[currentTurn].name}`;
        document.getElementById('modal-question-text').innerText = currentQuestion.questionText;
        
        ['type-standard', 'judge-section', 'type-higher-lower', 'auto-result-section', 'type-top-5', 'type-multiple-choice', 'type-who-am-i', 'type-50-50'].forEach(id => { 
            document.getElementById(id).classList.add('hidden'); 
            document.getElementById(id).classList.remove('flex', 'sm:flex-row', 'grid'); 
        });
        
        document.getElementById('pen-btn-0').innerText = currentQuestion.options[0]; 
        document.getElementById('pen-btn-1').innerText = currentQuestion.options[1];
        document.getElementById('type-50-50').classList.replace('hidden', 'flex'); 
        document.getElementById('type-50-50').classList.add('sm:flex-row');
        document.getElementById('question-modal').classList.replace('hidden', 'flex');

    } catch (error) {
        console.error("Σφάλμα κατά τη φόρτωση πέναλτι:", error);
        alert("Σφάλμα σύνδεσης με τον server για τα πέναλτι.");
    }
}

function gtsChange(inputNum, delta) {
    const el = document.getElementById(`gts-input-${inputNum}`);
    const current = parseInt(el.value) || 0;
    const newVal = Math.max(0, Math.min(99, current + delta));
    el.value = newVal;
}

async function checkGuessScore() {
    const s1 = document.getElementById('gts-input-1').value.trim();
    const s2 = document.getElementById('gts-input-2').value.trim();

    if (s1 === '' || s2 === '') {
        const emptyInput = s1 === ''
            ? document.getElementById('gts-input-1')
            : document.getElementById('gts-input-2');
        emptyInput.classList.add('border-rose-500', 'bg-rose-900/30');
        setTimeout(() => emptyInput.classList.remove('border-rose-500', 'bg-rose-900/30'), 500);
        return;
    }

    const playerAnswer = `${s1}-${s2}`;
    document.getElementById('type-guess-score').classList.replace('flex', 'hidden');

    try {
        const response = await fetch('/api/quiz/validate', {
            method: 'POST',
            headers: { ...previewHeaders(), 'Content-Type': 'application/json' },
            body: JSON.stringify({ questionId: currentQuestion.id, playerAnswer })
        });
        const data = await response.json();
        const revealText = data.correctAnswers?.join(' / ') || data.correctAnswer || playerAnswer;
        showAutoResult(data.isCorrect, revealText, data.extraText);
    } catch(e) { console.error(e); }
}

document.getElementById('gts-input-2').addEventListener('keypress', function(e) {
    if (e.key === 'Enter' && !document.getElementById('type-guess-score').classList.contains('hidden')) checkGuessScore();
});

async function guess5050(idx) { 
    document.getElementById('type-50-50').classList.replace('flex', 'hidden'); 

    // ⚽ ΠΕΝΑΛΤΙ: το correctIndex έρχεται έτοιμο από τη βάση (takePenalty)
    if (isPenaltyMode) {
        showAutoResult(idx === currentQuestion.correctIndex, currentQuestion.options[currentQuestion.correctIndex]); 
        penaltyIndex++; 
        return;
    }

    // 🤹 ΕΡΩΤΗΣΗ ΤΑΜΠΛΟ: η σωστή απάντηση ΔΕΝ στέλνεται στο frontend (anti-cheat),
    // οπότε επικυρώνουμε στον server όπως κάνουμε και στο guess_the_score.
    const chosen = currentQuestion.options?.[idx] || '';
    try {
        const response = await fetch('/api/quiz/validate', {
            method: 'POST',
            headers: { ...previewHeaders(), 'Content-Type': 'application/json' },
            body: JSON.stringify({ questionId: currentQuestion.id, playerAnswer: chosen })
        });
        const data = await response.json();
        const revealText = (data.correctAnswers?.length > 0) ? data.correctAnswers[0] : (data.correctAnswer || chosen);
        showAutoResult(data.isCorrect, revealText, data.extraText);
    } catch (e) {
        console.error("Σφάλμα validate 50/50:", e);
        showAutoResult(false, currentQuestion.correctAnswer || '—');
    }
}

function updateScore(pts) { 
    let finalPoints = isX2Active ? pts * 2 : pts; 
    players[currentTurn].score += finalPoints; 
    document.getElementById('score-1').innerText = players.p1.score;
    document.getElementById('score-2').innerText = players.p2.score;
}

function endTurn() {
    if (isX2Active) {
        players[currentTurn].x2Used = true;
        isX2Active = false;
    }
    document.getElementById('btn-x2').classList.remove('btn-x2-active');

    // ⚡ ΑΜΕΣΟ ΚΛΕΙΣΙΜΟ (αφαιρέθηκε το παλιό setTimeout 150ms που προκαλούσε lag στο Safari)
    document.getElementById('question-modal').classList.replace('flex', 'hidden');

    if (!isPenaltyMode) {
        if (clickedButton) { clickedButton.classList.add('btn-disabled'); clickedButton = null; answeredQuestions++; }
        if (answeredQuestions >= totalQuestions) {
            if (players.p1.score > players.p2.score) showWinner(players.p1.name, `${players.p1.score} - ${players.p2.score}`);
            else if (players.p2.score > players.p1.score) showWinner(players.p2.name, `${players.p2.score} - ${players.p1.score}`);
            else { 
                isPenaltyMode = true; currentTurn = 'p1'; 
                document.getElementById('regular-board').classList.add('hidden'); 
                document.getElementById('penalty-board').classList.replace('hidden', 'flex'); 
                updateTurnUI(); 
            }
            return;
        }
        currentTurn = (currentTurn === 'p1') ? 'p2' : 'p1'; 
        updateTurnUI();
    } else {
        if (currentTurn === 'p1') { currentTurn = 'p2'; updateTurnUI(); } 
        else {
            if (penaltyP1Correct === true && penaltyP2Correct === false) showWinner(players.p1.name, "ΣΤΑ ΠΕΝΑΛΤΙ");
            else if (penaltyP2Correct === true && penaltyP1Correct === false) showWinner(players.p2.name, "ΣΤΑ ΠΕΝΑΛΤΙ");
            else { currentTurn = 'p1'; updateTurnUI(); }
        }
    }
}

function showWinner(name, finalScoreText) {
    removeBeforeUnload();
    sfxWin.currentTime = 0;
    if (couch.read("footQuiz_muted") !== "true") sfxWin.play().catch(e => console.log(e));

    document.getElementById('winner-name-display').innerText = name;
    document.getElementById('winner-score-display').textContent = players.p1.score + ' – ' + players.p2.score;
    document.getElementById('penalty-result').hidden = !isPenaltyMode;
    document.getElementById('final-p1').textContent = players.p1.name;
    document.getElementById('final-p2').textContent = players.p2.name;
    
    goToPage('page-winner');
    couch.finish(selectedQuizFile);
    suggestQuizzes();

    donationTimer = setTimeout(() => {
        const modal = document.getElementById('donate-modal');
        const modalContent = document.getElementById('donate-modal-content');
        
        if (modal && modalContent) {
            modal.classList.replace('hidden', 'flex');
            setTimeout(() => {
                modal.classList.add('opacity-100');
                modalContent.classList.add('scale-100');
            }, 50);
        }
    }, 2500); 
}

function updateTurnUI() { 
    document.getElementById('turn-indicator').innerText = players[currentTurn].name; 
    document.getElementById('turn-indicator').style.color = players[currentTurn].color; 
    document.getElementById('score-box-p1').style.borderColor = (currentTurn === 'p1') ? players.p1.color : 'transparent'; 
    document.getElementById('score-box-p2').style.borderColor = (currentTurn === 'p2') ? players.p2.color : 'transparent'; 
    
    const btnX2 = document.getElementById('btn-x2');
    btnX2.classList.remove('bg-yellow-500', 'border-yellow-700', 'opacity-50', 'cursor-not-allowed');
    btnX2.classList.add('bg-purple-600', 'border-purple-800');

    if (players[currentTurn].x2Used) {
        btnX2.innerText = "x2";
        btnX2.classList.add('opacity-50', 'cursor-not-allowed');
        btnX2.disabled = true;
    } else {
        btnX2.innerText = "x2";
        btnX2.disabled = false;
    }
}

document.getElementById('answer-input').addEventListener('keypress', function (e) { if (e.key === 'Enter' && !document.getElementById('type-standard').classList.contains('hidden')) checkStandardAnswer(); });
document.getElementById('answer-input-2').addEventListener('keypress', function (e) { if (e.key === 'Enter' && !document.getElementById('type-standard').classList.contains('hidden')) checkStandardAnswer(); });
document.getElementById('top5-input').addEventListener('keypress', function (e) { if (e.key === 'Enter' && !document.getElementById('top5-input-area').classList.contains('hidden')) guessTop5(); });
document.getElementById('whoami-input').addEventListener('keypress', function (e) { if (e.key === 'Enter' && !document.getElementById('type-who-am-i').classList.contains('hidden')) checkWhoAmIAnswer(); });
document.getElementById('tp-input').addEventListener('keypress', function (e) { 
    if (e.key === 'Enter' && !document.getElementById('type-three-peat').classList.contains('hidden')) guessThreePeat(); 
});
    // ⚡ ΗΧΟΣ ΚΛΙΚ: επαναχρησιμοποιούμε ΕΝΑ audio αντί να φτιάχνουμε νέο (cloneNode) σε κάθε πάτημα.
    // Το cloneNode δημιουργούσε δεκάδες audio elements στη μνήμη -> βάρος στο κινητό.
    document.addEventListener('click', function(event) {
    if (event.target.closest('button') || event.target.closest('a')) {
        if (couch.read("footQuiz_muted") !== "true") {
            sfxClick.currentTime = 0;
            sfxClick.play().catch(e => console.log("Αναμονή για ήχο..."));
        }
    }
});

function activateX2() {
    if (players[currentTurn].x2Used && !isX2Active) return; 

    const btnX2 = document.getElementById('btn-x2');

    if (!isX2Active) {
        isX2Active = true;
        if (couch.read("footQuiz_muted") !== "true") sfxX2.play();
        btnX2.classList.replace('bg-purple-600', 'bg-yellow-500');
        btnX2.classList.replace('border-purple-800', 'border-yellow-700');
    } else {
        isX2Active = false;
        if (couch.read("footQuiz_muted") !== "true") sfxClick.play();
        btnX2.classList.replace('bg-yellow-500', 'bg-purple-600');
        btnX2.classList.replace('border-yellow-700', 'border-purple-800');
    }
}

function toggleRules() {
    const rulesBox = document.getElementById('rules-text-box');
    if (rulesBox) {
        rulesBox.classList.toggle('hidden');
    }
}

function closeDiscordModal() {
    document.getElementById('discord-modal').classList.replace('flex', 'hidden');
}

window.closeTop5Warning = function() {
    document.getElementById('top5-warning-modal').classList.add('hidden');
    document.getElementById('top5-input').focus();
};

window.closeClubComboWarning = function() {
    document.getElementById('clubcombo-warning-modal').classList.add('hidden');
    document.getElementById('answer-input').focus();
};

function closeDonateModal() {
    const modal = document.getElementById('donate-modal');
    const modalContent = document.getElementById('donate-modal-content');
    
    if (modal && modalContent) {
        modal.classList.remove('opacity-100');
        modalContent.classList.remove('scale-100');
        setTimeout(() => {
            modal.classList.replace('flex', 'hidden');
        }, 300);
    }
}

function resetThreePeat() {
    tpFoundCount = 0;
    tpFoundList = [];
    
    let inputObj = document.getElementById('tp-input');
    if(inputObj) {
        inputObj.value = "";
        inputObj.dataset.locked = "false";
    }
    
    document.getElementById('tp-input-area').classList.remove('hidden');
    document.getElementById('tp-continue-btn').classList.add('hidden');
    document.getElementById('tp-game-over').classList.replace('flex', 'hidden'); 

    document.getElementById('threepeat-warning-modal').classList.remove('hidden');
    document.getElementById('modal-question-text').innerHTML = currentQuestion.questionText; 

    for(let i=0; i<3; i++) {
        let slot = document.getElementById(`tp-slot-${i}`);
        slot.innerText = "?";
        slot.classList.replace('bg-emerald-900/60', 'bg-black/40');
        slot.classList.replace('border-yellow-400', 'border-emerald-500');
    }
}

function guessThreePeat() {
    const inputObj = document.getElementById('tp-input');
    const needsLock = currentQuestion.requiresLock !== false;
    
    if (needsLock && inputObj.dataset.locked !== "true") {
        inputObj.classList.add('border-rose-500', 'bg-rose-900/30'); 
        setTimeout(() => inputObj.classList.remove('border-rose-500', 'bg-rose-900/30'), 500);
        return; 
    }

    let guess = inputObj.value.trim().toLowerCase();
    inputObj.value = "";
    inputObj.dataset.locked = "false"; 

    if (guess === "") return;

    let matchedIndex = currentQuestion.correctAnswers.findIndex(ans => ans.toLowerCase() === guess);

    if (matchedIndex !== -1) {
        let matchedName = currentQuestion.correctAnswers[matchedIndex];
        
        if (!tpFoundList.includes(matchedName)) {
            tpFoundList.push(matchedName);
            
            let slot = document.getElementById(`tp-slot-${tpFoundCount}`);
            slot.innerHTML = matchedName.toUpperCase() + extraSpanHTML(currentQuestion.answerExtras?.[matchedIndex] || "");
            slot.classList.replace('bg-black/40', 'bg-emerald-900/60');
            slot.classList.replace('border-emerald-500', 'border-yellow-400');
            
            tpFoundCount++;
            sfxCorrect.currentTime = 0;
            if (couch.read("footQuiz_muted") !== "true") sfxCorrect.play().catch(e=>console.log(e));

            if (tpFoundCount === 3) {
                document.getElementById('modal-cancel-btn').classList.add('hidden');
                updateScore(currentQuestion.points);
                document.getElementById('tp-input-area').classList.add('hidden');
                document.getElementById('tp-continue-btn').classList.remove('hidden');
                document.getElementById('tp-continue-btn').innerText = "3-PEAT! + " + (isX2Active ? currentQuestion.points * 2 : currentQuestion.points);
            }
        } else {
            triggerThreePeatError(); 
        }
    } else {
        triggerThreePeatError(); 
    }
}

function triggerThreePeatError() {
    sfxWrong.currentTime = 0;
    if (couch.read("footQuiz_muted") !== "true") sfxWrong.play().catch(e=>console.log(e));
    
    document.getElementById('modal-cancel-btn').classList.add('hidden');
    document.getElementById('tp-input-area').classList.add('hidden');
    
    let missedAnswers = currentQuestion.correctAnswers.filter(ans => !tpFoundList.includes(ans));
    
    let missedHtml = missedAnswers.map(ans => {
        const gi = currentQuestion.correctAnswers.indexOf(ans);
        const ex = (gi !== -1) ? (currentQuestion.answerExtras?.[gi] || "") : "";
        return `<span class="bg-slate-800 text-rose-400 px-3 py-1.5 rounded-lg border border-rose-500/30 font-bold">${ans}${extraSpanHTML(ex)}</span>`;
    }).join('');
    document.getElementById('tp-missed-list').innerHTML = missedHtml;
    
    document.getElementById('tp-game-over').classList.replace('hidden', 'flex');
}

window.closeThreePeatWarning = function() {
    document.getElementById('threepeat-warning-modal').classList.add('hidden');
    document.getElementById('tp-input').focus(); 
};  

let autocompleteTimeout = null;

// 🔥 ΕΔΩ ΕΙΝΑΙ ΤΟ ΝΕΟ ΣΥΣΤΗΜΑ ΓΙΑ ΤΑ EMOJIS ΣΤΟ ΑΥΤΟΜΑΤΟ ΨΑΞΙΜΟ
function setupAutocomplete(inputId) {
    const inputElement = document.getElementById(inputId);
    if (!inputElement) return;
    
    let currentFocus = -1; 

    inputElement.dataset.locked = "false";

    document.addEventListener('click', function (e) {
        if (e.target !== inputElement) closeAllLists();
    });

    inputElement.addEventListener('input', function() {
        let val = this.value;
        this.dataset.locked = "false"; 
        closeAllLists();
        
        if (!val || val.length < 2) return; 

        currentFocus = -1; 

        clearTimeout(autocompleteTimeout);
        autocompleteTimeout = setTimeout(async () => {
            try {
                // 🔍 Αν η ερώτηση περιμένει συγκεκριμένο τύπο (π.χ. location),
                // φιλτράρουμε ώστε να ΜΗΝ εμφανίζονται άσχετες κατηγορίες (π.χ. παίκτες).
                const typeParam = (currentAnswerType && currentAnswerType !== 'custom')
                    ? `&type=${encodeURIComponent(currentAnswerType)}`
                    : '';
                const response = await fetch(`/api/dictionary/search?q=${val}${typeParam}`);
                const suggestions = await response.json();
                
                if (suggestions.length === 0) return;

                let listNode = document.createElement("DIV");
                listNode.setAttribute("id", this.id + "autocomplete-list");
                listNode.setAttribute("class", "autocomplete-items");
                
                this.parentNode.style.position = "relative";
                this.parentNode.appendChild(listNode);

                suggestions.forEach(item => {
                    let itemNode = document.createElement("DIV");
                    itemNode.classList.add("autocomplete-item");
                    
                    // 🌍 ΥΠΟΛΟΓΙΣΜΟΣ EMOJI ΑΝΑΛΟΓΑ ΜΕ ΤΗΝ ΚΑΤΗΓΟΡΙΑ
                    let emoji = '👤';
                    if (item.type === 'team') emoji = '🛡️';
                    else if (item.type === 'manager') emoji = '👔';
                    else if (item.type === 'stadium') emoji = '🏟️';
                    else if (item.type === 'location') emoji = '🌍';
                    else if (item.type === 'custom') emoji = '✍️';
                    
                    itemNode.style.display = "flex";
                    itemNode.style.justifyContent = "space-between";
                    itemNode.style.alignItems = "center";
                    
                    let nameHtml = "";
                    let matchIndex = item.name.toLowerCase().indexOf(val.toLowerCase());
                    if(matchIndex !== -1) {
                        let before = item.name.substring(0, matchIndex);
                        let match = item.name.substring(matchIndex, matchIndex + val.length);
                        let after = item.name.substring(matchIndex + val.length);
                        nameHtml = `${emoji} ${before}<strong class="text-emerald-400">${match}</strong>${after}`;
                    } else {
                        nameHtml = `${emoji} ${item.name}`;
                    }

                    let pillsHTML = '';
                    
                    if (item.position) {
                        pillsHTML += `<span class="text-[10px] font-black bg-blue-500/10 border border-blue-500/30 text-blue-400 px-1.5 py-0.5 rounded uppercase tracking-wider">${item.position}</span>`;
                    }
                    
                    if (item.birthDate && item.type === 'player') {
                        const birthYear = new Date(item.birthDate).getFullYear();
                        const currentYear = new Date().getFullYear();
                        const age = currentYear - birthYear;
                        pillsHTML += `<span class="text-[10px] font-black bg-white/5 border border-white/10 text-gray-400 px-1.5 py-0.5 rounded tracking-wider">${age} yrs</span>`;
                    }

                    itemNode.innerHTML = `
                        <span>${nameHtml}</span>
                        <div style="display: flex; gap: 6px; align-items: center;">${pillsHTML}</div>
                        <input type='hidden' value='${item.name.replace(/'/g, "&#39;")}'>
                    `;
                    
                    itemNode.addEventListener("click", function(e) {
                        inputElement.value = this.getElementsByTagName("input")[0].value;
                        inputElement.dataset.locked = "true"; 
                        closeAllLists();
                        inputElement.focus(); 
                    });
                    
                    listNode.appendChild(itemNode);
                });
            } catch(e) { console.error("Autocomplete error:", e); }
        }, 300); 
    });

    inputElement.addEventListener('keydown', function(e) {
        let list = document.getElementById(this.id + "autocomplete-list");
        let x = list ? list.getElementsByClassName("autocomplete-item") : null;
        
        if (e.key === "ArrowDown") {
            currentFocus++;
            addActive(x);
        } else if (e.key === "ArrowUp") {
            currentFocus--;
            addActive(x);
        } else if (e.key === "Enter") {
            if (x && x.length > 0) {
                e.preventDefault(); 
                if (currentFocus > -1) {
                    x[currentFocus].click(); 
                } else {
                    x[0].click(); 
                }
            }
        }
    });

    function addActive(x) {
        if (!x) return false;
        removeActive(x);
        if (currentFocus >= x.length) currentFocus = 0;
        if (currentFocus < 0) currentFocus = (x.length - 1);
        x[currentFocus].classList.add("autocomplete-active");
        x[currentFocus].scrollIntoView({ block: "nearest" }); 
    }

    function removeActive(x) {
        for (let i = 0; i < x.length; i++) {
            x[i].classList.remove("autocomplete-active");
        }
    }
}

function closeAllLists(elmnt) {
    var x = document.getElementsByClassName("autocomplete-items");
    for (var i = 0; i < x.length; i++) {
        if (elmnt != x[i]) {
            x[i].parentNode.removeChild(x[i]);
        }
    }
}

setupAutocomplete('answer-input');
setupAutocomplete('answer-input-2');
setupAutocomplete('top5-input');
setupAutocomplete('whoami-input');
setupAutocomplete('tp-input');

// 🔥 ΒΑΛΕ ΑΥΤΟ ΣΤΟ ΤΕΛΟΣ ΤΟΥ ΑΡΧΕΙΟΥ, ΕΞΩ ΑΠΟ ΟΛΕΣ ΤΙΣ ΑΛΛΕΣ ΣΥΝΑΡΤΗΣΕΙΣ
function openCategory(categorySlug, titleText, colorHex) {
    if (!menuReady) return;
    prepareCategory(categorySlug, titleText, colorHex);
    goToPage('page-quiz-list');
}

function prepareCategory(categorySlug, titleText, colorHex) {
    console.log("Testing button: openCategory clicked for " + categorySlug); 
    
    selectedMenuCategory = categorySlug;
    document.getElementById('category-copy').textContent = {
        classic:'Η κλασική μονομαχία του FootQuiz. Δοκίμασε τις γνώσεις σου σε παίκτες, μεταγραφές, στατιστικά και ιστορικές στιγμές του ελληνικού και παγκόσμιου ποδοσφαίρου.',
        thematic:'Κάθε κουίζ και μια διαφορετική πρόκληση! Διάλεξε ομάδα, διοργάνωση ή μία από τις special editions που φτιάξαμε μαζί με εφαρμογές, καταστήματα και δημιουργούς.',
        mini:'Λιγότερες ερωτήσεις, ίδιος ανταγωνισμός! Παίξτε μια γρήγορη ποδοσφαιρική μονομαχία όσο περιμένετε να αρχίσει το δεύτερο ημίχρονο.',
        logo:'Πόσα εμβλήματα αναγνωρίζεις; Από διάσημους συλλόγους μέχρι ομάδες που θυμούνται μόνο οι μυημένοι, κάθε λεπτομέρεια στο σήμα μετράει.'
    }[categorySlug];
    
    const titleEl = document.getElementById('category-title-ui');
    if (titleEl) {
        titleEl.innerText = titleText;
        titleEl.style.color = colorHex;
    }


}

// beforeunload handler — ενεργό μόνο κατά τη διάρκεια παιχνιδιού
function handleBeforeUnload(e) {
    e.preventDefault();
    e.returnValue = '';
}
function removeBeforeUnload() {
    window.removeEventListener('beforeunload', handleBeforeUnload);
}

// Καλείται από το executeExit (ορίζεται στο index.html)
window.resetGameState = function() {
    quizData = null;
    selectedQuizFile = "";
    removeBeforeUnload();
    history.pushState({}, '', window.location.pathname);
    goToPage('page-quiz-list');
};

function closeAppModal(continueToGame) {
    const modal = document.getElementById('appModal');
    const modalContent = document.getElementById('appModal-content');
    
    if (modal && modalContent) {
        modal.classList.remove('opacity-100');
        modalContent.classList.remove('scale-100');
        
        setTimeout(() => {
            modal.classList.replace('flex', 'hidden');
            // Αν πάτησε "Συνέχεια στο κουίζ", τον πάμε στη σελίδα των ονομάτων
            if (continueToGame) {
                goToPage('page-names');
            }
        }, 300);
    }
}

function closeBarberModal(continueToGame) {
    const modal = document.getElementById('barberModal');
    const modalContent = document.getElementById('barberModal-content');
    
    if (modal && modalContent) {
        modal.classList.remove('opacity-100');
        modalContent.classList.remove('scale-100');
        
        setTimeout(() => {
            modal.classList.replace('flex', 'hidden');
            if (continueToGame) {
                goToPage('page-names');
            }
        }, 300);
    }
}

// Couch Play — η πρόοδος αφορά τον συγκεκριμένο browser και μοιράζεται από τους δύο παίκτες.
const couch = (() => {
const key='footquiz.couch.completed.v1';
function read(k){
 try { return localStorage.getItem(k); } catch { return null; }
}
let records=[];
try { records=JSON.parse(read(key)); } catch {}
const completed=new Set(Array.isArray(records)?records.filter(x=>typeof x==='string'):[]);
function saveProgress(){
 try {localStorage.setItem(key,JSON.stringify([...completed]));} catch {}
}
function finish(slug){
 if(!window.allQuizzes?.some(q=>q.slug===slug && q.isPublished))return;
 completed.add(slug);
 saveProgress();
 updateCategoryBadges();
 renderFilteredQuizzes();
}
function hasNew(cat){
 return (window.allQuizzes||[]).some(q=>(q.category||'classic').trim().toLowerCase()===cat && fresh(q));
}
const el=id=>document.getElementById(id);
const coin=el('coin'), flip=el('flip'), start=el('start'), result=el('winner'), label=el('flip-label');
let draw=null, busy=false, spin, audioCtx;
const inputs=[el('p1-input'),el('p2-input')], hues=['#65afff','#ff7186'];
const player=i=>inputs[i].value.trim()||'Player '+(i+1);
for(let z=-1;z<=1;z++){
 const layer=document.createElement('span'); layer.className='edge';layer.style.transform='translateZ('+z+'px)';coin.prepend(layer);
}
function ping(freq){
 if(read('footQuiz_muted')==='true'||!window.AudioContext)return;
 try{
 audioCtx??=new AudioContext();audioCtx.resume();
 for(const multiple of [1,1.52,2.38]){
 const o=audioCtx.createOscillator(),g=audioCtx.createGain();
 o.frequency.value=freq*multiple;
 g.gain.setValueAtTime(.043/multiple,audioCtx.currentTime);
 g.gain.exponentialRampToValueAtTime(.0001,audioCtx.currentTime+.36);
 o.connect(g).connect(audioCtx.destination);o.start();o.stop(audioCtx.currentTime+.4);
 }
 }catch{}
}
function resetFlip(){
 spin?.cancel();draw=null;busy=false;
 flip.disabled=start.disabled=false;label.textContent='COIN FLIP';
 result.style.color='';result.textContent='Χωρίς κλήρωση ξεκινά ο Player 1.';
 inputs.forEach(n=>{n.readOnly=false;n.closest('.glass-panel').classList.remove('winner-box')});
}
flip.onclick=async()=>{
 if(busy||draw!==null)return;
 for(const i of inputs)if(!i.value.trim()){result.textContent='Συμπληρώστε και τα δύο ονόματα για την κλήρωση.';i.focus();return}
 busy=flip.disabled=start.disabled=true;inputs.forEach(n=>n.readOnly=true);
 draw=crypto.getRandomValues(new Uint8Array(1))[0]%2;
 ping(1510);label.textContent='ΚΛΗΡΩΣΗ…';result.textContent='Μπλε για Player 1 · Κόκκινο για Player 2';
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 const frames=Array.from({length:101},(_,i)=>{
 const t=i/100,turn=1-(1-t)**1.35;
 return {transform:'translateY('+(-4*t*(1-t)*(reduced?0:47))+'px) scale('+(reduced?1:1+0.78*Math.sin(Math.PI*t))+') rotateX('+(-12+12*t+Math.sin(2*Math.PI*t)*17)+'deg) rotateY('+turn*((reduced?0:1800)+180*draw)+'deg)'};
 });
 spin=coin.animate(frames,{duration:reduced?200:1950,fill:'forwards'});
 try{await spin.finished}catch{return}
 ping(1020);busy=start.disabled=false;label.textContent='P'+(draw+1)+' ✓';
 result.textContent=player(draw)+' · Παίζει πρώτος!';result.style.color=hues[draw];

 const box=inputs[draw].closest('.glass-panel');box.style.setProperty('--p',hues[draw]);box.classList.add('winner-box');
};

start.onclick=()=>{if(!busy)initGame()};
function fresh(q){
 const age=Date.now()-Date.parse(q.publishedAt||q.createdAt);
 return q.isPublished && !completed.has(q.slug) && age>=0 && age<7*86400000;
}
function showProgress(list){
 const count=list.filter(q=>completed.has(q.slug)).length;
 const total=list.length;
 el('completion').innerHTML=total?`<div><span>Πρόοδος κατηγορίας</span><strong>${count}/${total} <span>ολοκληρωμένα</span></strong></div>
 <div role="progressbar" aria-label="Ολοκληρωμένα quiz" aria-valuenow="${count}" aria-valuemin="0" aria-valuemax="${total}">${list.map((_,i)=>i<count?'<i class="filled"></i>':'<i></i>').join('')}</div>`:'';
}

const tip=el('mark-tip');
const tipKey=key+'.tip';
let seenTip=false;
try {seenTip=localStorage.getItem(tipKey)==='1'} catch {}
tip.querySelector('button').onclick=()=>{tip.hidden=true};
function attachMarks(list,quizzes){
 if(!seenTip && el('category-copy').textContent.trim()){
   tip.hidden=false;
   seenTip=true;
   try {localStorage.setItem(tipKey,'1')}catch{}
 }
 list.querySelectorAll('.mark-quiz').forEach((button,index)=>{
   const q=quizzes[index];
   if(!q.isPublished){button.hidden=true;button.style.display="none";return}
   button.setAttribute('aria-label',(q.title||q.slug)+' · Ολοκληρωμένο');
   button.title=completed.has(q.slug)?'Αναίρεση ολοκλήρωσης':'Σημείωση ως ολοκληρωμένο';
   button.onclick=()=>{
     if(!completed.delete(q.slug))completed.add(q.slug);
     saveProgress();
     renderFilteredQuizzes();
     updateCategoryBadges();
     list.querySelectorAll('.mark-quiz')[index].focus({preventScroll:true});
   };
 });
}

return {read, completed, finish, fresh, hasNew, showProgress, attachMarks, resetFlip, firstTurn:()=>draw===1?'p2':'p1'};
})();


function suggestQuizzes() {
    const current = allQuizzes.find(q => q.slug === selectedQuizFile);
    document.getElementById('finished-title').textContent = current?.title || quizData.quizTitle;
    const list = document.getElementById('next');
    list.replaceChildren();
    const rank = q => 2 * Number(!couch.completed.has(q.slug)) + Number(q.category === current?.category);
    const date = q => Date.parse(q.publishedAt || q.createdAt) || 0;
    const picks = allQuizzes.filter(q => q.isPublished && q.slug !== selectedQuizFile)
        .sort((a,b) => rank(b) - rank(a) || date(b) - date(a)).slice(0,3);
    document.getElementById('next-heading').hidden = !picks.length;
    for (const q of picks) {
        const card = document.createElement('button');
        card.innerHTML = '<i>🏆</i><div><b></b><small></small></div><span>PLAY →</span>';
        card.querySelector('b').textContent = q.title || q.slug;
        card.querySelector('small').textContent = q.totalQuestions + ' ερωτήσεις';
        card.onclick = () => {
            clearTimeout(donationTimer);
            for (const id of ['p1','p2']) document.getElementById(id+'-input').value = players[id].name;
            selectQuiz(q.slug);
        };
        list.append(card);
    }
}

loadQuizMenu();

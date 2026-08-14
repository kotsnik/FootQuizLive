// ==========================================
// 🔐 AUTH HELPERS
// ==========================================
const API = '';
const getToken  = () => localStorage.getItem('adminToken');
const getRole   = () => localStorage.getItem('adminRole');
const getAdminUsername = () => localStorage.getItem('adminUsername');

function authHeaders(extra = {}) {
    return { 'Content-Type': 'application/json', 'Authorization': `Bearer ${getToken()}`, ...extra };
}

// Wrapper για fetch — αν επιστρέψει 401, κάνει auto-logout
async function authFetch(url, options = {}) {
    const res = await fetch(url, {
        ...options,
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${getToken()}`, ...(options.headers || {}) }
    });
    if (res.status === 401) { logoutAdmin(); throw new Error('Unauthorized'); }
    return res;
}

async function loginAdmin() {
    const username = document.getElementById('login-username').value.trim();
    const password = document.getElementById('login-password').value;
    const errEl = document.getElementById('login-error');
    const btn = document.getElementById('login-btn');
    
    errEl.classList.add('hidden');
    btn.textContent = 'Σύνδεση...';
    btn.disabled = true;

    try {
        const res = await fetch(`${API}/api/admin/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, password })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Λάθος στοιχεία');

        localStorage.setItem('adminToken', data.token);
        localStorage.setItem('adminRole', data.role);
        localStorage.setItem('adminUsername', data.username);
        document.getElementById('login-overlay').style.display = 'none';
        await initAdminApp();
    } catch (e) {
        errEl.textContent = e.message;
        errEl.classList.remove('hidden');
    } finally {
        btn.textContent = 'ΕΙΣΟΔΟΣ →';
        btn.disabled = false;
    }
}

function logoutAdmin() {
    localStorage.removeItem('adminToken');
    localStorage.removeItem('adminRole');
    localStorage.removeItem('adminUsername');
    document.getElementById('login-overlay').style.display = 'flex';
    document.getElementById('login-username').value = '';
    document.getElementById('login-password').value = '';
}

function applyRoleRestrictions() {
    const role = getRole();
    const username = getAdminUsername();

    // Εμφάνιση user info στο nav
    const navInfo = document.getElementById('nav-user-info');
    if (navInfo) {
        navInfo.textContent = `👤 ${username} (${role})`;
        navInfo.classList.remove('hidden');
    }

    // Staff Management: ορατό ΜΟΝΟ σε SUPERADMIN
    const staffBtn = document.getElementById('btn-tab-staff');
    if (staffBtn) staffBtn.classList.toggle('hidden', role !== 'SUPERADMIN');

    // Announcements: ορατό ΜΟΝΟ σε SUPERADMIN
    const annBtn = document.getElementById('btn-tab-announcements');
    if (annBtn) annBtn.classList.toggle('hidden', role !== 'SUPERADMIN');

    // Publish/Delete: επιτρέπονται σε SUPERADMIN & ADMIN — κρύβονται ΜΟΝΟ στον EDITOR
    if (role !== 'SUPERADMIN' && role !== 'ADMIN') {
        // Κρύψε publish toggle
        const publishBtn = document.getElementById('btn-publish-toggle');
        if (publishBtn) publishBtn.style.display = 'none';

        // Κρύψε delete buttons (θα εφαρμοστεί και στα dynamic elements μέσω CSS)
        const style = document.createElement('style');
        style.id = 'editor-restrictions';
        style.textContent = `
            button[onclick*="deleteQuizFromServer"],
            button[onclick*="deletePenaltyFromServer"],
            button[onclick*="deleteDictionaryEntity"],
            #cms-btn-delete,
            button[onclick*="deleteCategory"] { display: none !important; }
        `;
        document.head.appendChild(style);
    }
}

// ==========================================
// 🔥 ΟΙ 17 ΕΠΙΣΗΜΕΣ ΚΑΤΗΓΟΡΙΕΣ (Πλέον είναι let για να μπορούμε να προσθέτουμε live)
// ==========================================
let COUCH_CATEGORIES = [
    "📖ΙΣΤΟΡΙΑ",
    "🌍ΓΕΩΓΡΑΦΙΑ",
    "🔝ΤΟΠ 5",
    "🏆3-PEAT",
    "👤WHO AM I?",
    "🔢MULTIPLE CHOICE",
    "👥TEAMATES WEB",
    "📊HIGHER/LOWER",
    "📅GUESS THE YEAR",
    "🧩MISSING XI",
    "🛫CAREER PATH",
    "🗣️GOSSIP",
    "🧑🏻‍💼MANAGER ID",
    "📷PHOTO QUIZ",
    "🤹🏻50/50",
    "🛑GUESS THE LOGO",
    "📟GUESS THE SCORE"
];

let temporaryQuestions = []; 
let activeCategory = ""; 
let isEditMode = false;
let currentAnswerFieldsCount = 0; 

// 🔥 GLOBAL ΑΡΧΙΚΟΠΟΙΗΣΕΙΣ ΓΙΑ ΤΟ AUTOCOMPLETE
let adminAutocompleteTimeout = null;
let adminCurrentFocus = -1;

document.addEventListener("DOMContentLoaded", async () => {
    // Αν δεν υπάρχει token, δείξε login overlay
    if (!getToken()) {
        document.getElementById('login-overlay').style.display = 'flex';
        return;
    }
    await initAdminApp();
});

async function initAdminApp() {
    document.getElementById('login-overlay').style.display = 'none';
    await loadCategoriesFromServer();
    loadQuizzesList();
    applyRoleRestrictions();
}

async function loadCategoriesFromServer() {
    try {
        const res = await authFetch(`${API}/api/admin/categories`);
        if (res.ok) {
            const data = await res.json();
            if (data && data.length > 0) COUCH_CATEGORIES = data;
        }
    } catch (e) {
        console.log("Χρησιμοποιούμε τις default κατηγορίες (server fetch error).");
    }
}

// 1. TABS NAVIGATION
function switchTab(tabId) {
    document.querySelectorAll('.admin-tab-content, section').forEach(el => {
        if(el.id.startsWith('tab-')) el.classList.add('hidden');
    });
    document.getElementById(tabId).classList.remove('hidden');
    
    if (tabId === 'tab-db') {
        loadPenaltiesList();
    }
    if (tabId === 'tab-staff') {
        loadStaffList();
    }
    if (tabId === 'tab-announcements') {
        loadAnnouncementsList();
    }
}

// 2. ΦΟΡΤΩΣΗ ΛΙΣΤΑΣ ΚΟΥΙΖ
async function loadQuizzesList() {
    const container = document.getElementById('admin-quiz-list');
    if (!container) return;
    container.innerHTML = "<p class='text-gray-500 text-sm animate-pulse'>Φόρτωση κουίζ...</p>";
    
    try {
        const res = await authFetch(`${API}/api/admin/quizzes?admin=true`);
        const list = await res.json();
        container.innerHTML = "";
        
        if(list.length === 0) {
            container.innerHTML = "<p class='text-gray-500 text-sm'>Δεν βρέθηκαν κουίζ στη βάση.</p>";
        }

        list.forEach(q => {
            const isPublished = q.isPublished;
            const badge = isPublished
                ? `<span class="text-[10px] font-black uppercase tracking-widest px-2 py-0.5 rounded-full" style="background:rgba(16,185,129,.15);color:#10b981;border:1px solid rgba(16,185,129,.3);">✅ PUBLISHED</span>`
                : `<span class="text-[10px] font-black uppercase tracking-widest px-2 py-0.5 rounded-full" style="background:rgba(100,116,139,.15);color:#94a3b8;border:1px solid rgba(100,116,139,.3);">⚫ DRAFT</span>`;

            container.innerHTML += `
                <div class="glass-panel border border-white/5 p-4 flex justify-between items-center hover:border-emerald-500/30 transition">
                    <div>
                        <div class="flex items-center gap-2 mb-1">
                            <h3 class="font-bold text-base text-white uppercase">${q.slug.replace(/-/g, ' ')}</h3>
                            ${badge}
                        </div>
                        <p class="text-xs text-gray-400">Ερωτήσεις: ${q.totalQuestions}</p>
                    </div>
                    <div class="flex gap-2">
                        <button onclick="editExistingQuiz('${q.slug}')" class="bg-slate-800 hover:bg-emerald-600 hover:text-white text-emerald-400 font-bold px-3 py-1.5 rounded-lg text-xs transition">
                            ✏️ EDIT
                        </button>
                        <button onclick="deleteQuizFromServer('${q.slug}')" class="bg-slate-800 hover:bg-rose-600 hover:text-white text-rose-400 font-bold px-3 py-1.5 rounded-lg text-xs transition border border-rose-500/20">
                            🗑️ DELETE
                        </button>
                    </div>
                </div>
            `;
        });
    } catch (e) {
        container.innerHTML = "<p class='text-rose-400 text-sm'>Σφάλμα σύνδεσης με τον server.</p>";
    }
}

// 2Β. ΟΡΙΣΤΙΚΗ ΔΙΑΓΡΑΦΗ ΚΟΥΙΖ ΑΠΟ ΤΟΝ SERVER
async function deleteQuizFromServer(slug) {
    const msg = `⚠️ ΠΡΟΣΟΧΗ!\n\nΕίσαι ΑΠΟΛΥΤΑ σίγουρος ότι θέλεις να διαγράψεις οριστικά το κουίζ "${slug.toUpperCase()}";\n\nΑυτή η ενέργεια θα σβήσει ΟΛΕΣ τις ερωτήσεις του από την PostgreSQL και δεν αναιρείται!`;
    if (!confirm(msg)) return;

    try {
        const res = await authFetch(`${API}/api/admin/quiz/delete/${slug}`, { method: 'DELETE' });
        const data = await res.json();
        alert(data.message || "Το κουίζ διαγράφηκε με επιτυχία!");
        loadQuizzesList(); 
    } catch (e) {
        console.error(e);
        alert("Σφάλμα κατά τη διαγραφή.");
    }
}

// 3. SHOW / HIDE BUILDER
function showQuizBuilder() {
    isEditMode = false;
    document.getElementById('builder-main-title').innerText = "ΔΗΜΙΟΥΡΓΙΑ ΝΕΟΥ ΚΟΥΙΖ";
    document.getElementById('new-quiz-title').value = "";
    document.getElementById('new-quiz-slug').value = "";
    document.getElementById('new-quiz-slug').disabled = false;
    temporaryQuestions = [];
    setPublishToggle(false);
    document.getElementById('quiz-list-view').classList.add('hidden');
    document.getElementById('quiz-builder-view').classList.remove('hidden');
    renderHorizontalBoard();
}

function hideQuizBuilder() {
    document.getElementById('quiz-builder-view').classList.add('hidden');
    document.getElementById('quiz-list-view').classList.remove('hidden');
    document.getElementById('new-quiz-slug').disabled = false;
    temporaryQuestions = [];
    document.getElementById('new-quiz-title').value = '';
    document.getElementById('new-quiz-slug').value = '';
}

// 4. ΕΠΕΞΕΡΓΑΣΙΑ (EDIT) ΥΠΑΡΧΟΝΤΟΣ ΚΟΥΙΖ
async function editExistingQuiz(slug) {
    isEditMode = true;
    document.getElementById('builder-main-title').innerText = `ΕΠΕΞΕΡΓΑΣΙΑ: ${slug.toUpperCase()}`;
    document.getElementById('new-quiz-slug').value = slug;
    document.getElementById('new-quiz-slug').disabled = true;

    try {
        const res = await authFetch(`${API}/api/admin/quiz/${slug}`);
        const data = await res.json();
        
        temporaryQuestions = data.questions || [];
        const details = data.details || {};

        document.getElementById('new-quiz-title').value = details.title || slug;
        document.getElementById('new-quiz-category').value = details.category || 'classic';
        document.getElementById('new-quiz-color').value = details.color || 'emerald';
        document.getElementById('new-quiz-icon').value = details.icon || '';
        document.getElementById('new-quiz-date').value = details.releaseDate || '';
        setPublishToggle(details.isPublished || false);

        document.getElementById('quiz-list-view').classList.add('hidden');
        document.getElementById('quiz-builder-view').classList.remove('hidden');
        renderHorizontalBoard();
    } catch(e) { alert("Σφάλμα φόρτωσης!"); }
}

// 5. ΣΧΕΔΙΑΣΜΟΣ ΟΡΙΖΟΝΤΙΟΥ ΤΑΜΠΛΟΥ
function renderHorizontalBoard() {
    const tbody = document.getElementById('admin-table-body');
    if (!tbody) return;
    tbody.innerHTML = "";

    COUCH_CATEGORIES.forEach(cat => {
        const rowQuestions = temporaryQuestions.map((q, index) => ({...q, globalIndex: index})).filter(q => q.boardCategory === cat);
        
        let questionsBlocksHtml = "";
        rowQuestions.forEach(q => {
            questionsBlocksHtml += `
                <button onclick="openQModal('${q.boardCategory}', ${q.globalIndex})" class="btn-points-admin group relative hover:scale-105">
                    <div>${q.points} PTS</div>
                    <div class="text-[9px] text-gray-300 uppercase font-normal">${q.format.replace('_', ' ')}</div>
                </button>
            `;
        });

        tbody.innerHTML += `
            <tr class="border-b border-white/5">
                <td class="p-3 text-left w-1/4">
                    <div class="flex items-center justify-between gap-2 pr-2">
                        <span class="text-white font-black tracking-wider text-xs uppercase">${cat}</span>
                        <button onclick="deleteCategory('${cat}')" class="text-gray-500 hover:text-rose-500 transition" title="Διαγραφή Κατηγορίας">
                            🗑️
                        </button>
                    </div>
                </td>
                <td class="p-3 flex items-center gap-2 flex-wrap">
                    ${questionsBlocksHtml}
                    <button onclick="openQModal('${cat}')" class="btn-add-block" title="Νέα Ερώτηση">+</button>
                </td>
            </tr>
        `;
    });
}

// 6. MODAL MANAGEMENT
function openQModal(cat, editIndex = -1) {
    activeCategory = cat;
    document.getElementById('modal-edit-index').value = editIndex;
    
    const titleEl = document.getElementById('modal-q-title');
    const deleteBtn = document.getElementById('modal-btn-delete');

    if (editIndex === -1) {
        titleEl.innerText = `${cat} -> ΝΕΑ ΕΡΩΤΗΣΗ`;
        titleEl.className = "font-display text-xl text-emerald-400 tracking-wider";
        deleteBtn.classList.add('hidden');
        
        document.getElementById('modal-points').value = "1";
        document.getElementById('modal-format').value = "standard";
        document.getElementById('modal-text').value = "";
        document.getElementById('modal-image-url').value = "";
        document.getElementById('modal-ans-image-url').value = "";
        const cluesElNew = document.getElementById('modal-clues');
        if (cluesElNew) cluesElNew.value = "";
        const judgeElNew = document.getElementById('modal-judgemode');
        if (judgeElNew) judgeElNew.checked = false;
        
        renderModalAnswerFields(); 
    } else {
        const q = temporaryQuestions[editIndex];
        titleEl.innerText = `✏️ ΕΠΕΞΕΡΓΑΣΙΑ ΕΡΩΤΗΣΗΣ`;
        titleEl.className = "font-display text-xl text-amber-400 tracking-wider";
        deleteBtn.classList.remove('hidden');

        document.getElementById('modal-points').value = q.points;
        document.getElementById('modal-format').value = q.format;
        document.getElementById('modal-text').value = q.questionText;
        document.getElementById('modal-image-url').value = q.imageUrl || "";
        document.getElementById('modal-ans-image-url').value = q.revealedImageUrl || "";
        
        renderModalAnswerFields(q);
    }

    document.getElementById('q-modal').classList.replace('hidden', 'flex');
}

function closeQModal() {
    document.getElementById('q-modal').classList.replace('flex', 'hidden');
    closeAdminAllLists();
}

function triggerFormatChange() {
    renderModalAnswerFields();
}

function renderModalAnswerFields(existingData = null) {
    const format = document.getElementById('modal-format').value;
    const container = document.getElementById('modal-dynamic-answers-container');
    const extraBtn = document.getElementById('add-extra-answer-btn');
    if (!container) return;
    container.innerHTML = "";
    if (extraBtn) extraBtn.classList.add('hidden');

    // 🔎 CLUES (μόνο για Who Am I) — εμφάνιση/απόκρυψη + γέμισμα από τα αποθηκευμένα hints
    const cluesWrapper = document.getElementById('modal-clues-wrapper');
    const cluesInput = document.getElementById('modal-clues');
    if (cluesWrapper && cluesInput) {
        if (format === 'who_am_i') {
            cluesWrapper.classList.remove('hidden');
            if (existingData && Array.isArray(existingData.hints)) {
                cluesInput.value = existingData.hints.join('\n');
            }
        } else {
            cluesWrapper.classList.add('hidden');
        }
    }

    // 🧑‍⚖️ JUDGE MODE (μόνο για Club Combo) — εμφάνιση/απόκρυψη + γέμισμα από την αποθηκευμένη τιμή
    const judgeWrapper = document.getElementById('modal-judgemode-wrapper');
    const judgeCheckbox = document.getElementById('modal-judgemode');
    if (judgeWrapper && judgeCheckbox) {
        if (format === 'club_combo') {
            judgeWrapper.classList.remove('hidden');
            judgeCheckbox.checked = existingData ? !!existingData.judgeMode : false;
        } else {
            judgeWrapper.classList.add('hidden');
        }
    }

    const needsDictionary = ['standard', 'club_combo', 'judge', 'who_am_i', 'top5', 'three_peat'].includes(format);
    const needsMultipleChoice = ['multiple_choice', '50_50'].includes(format);

    if (needsDictionary) {
        const supportsAlternatives = ['standard', 'club_combo', 'judge', 'who_am_i'].includes(format);
        const supportsSecondRequired = format === 'standard';

        const existingRequired = (existingData?.uiAnswers || []).filter(a => a.role !== 'alternative');
        const existingAlternatives = (existingData?.uiAnswers || []).filter(a => a.role === 'alternative');

        let baseRows = format === 'top5' ? 5 : format === 'three_peat' ? 3 : 1;
        let requiredRows = Math.max(baseRows, existingRequired.length);

        currentAnswerFieldsCount = 0;
        let html = '';

        // === SECTION: ΣΩΣΤΕΣ ΑΠΑΝΤΗΣΕΙΣ ===
        if (supportsAlternatives) {
            html += `<p class="text-[10px] text-amber-400 font-black uppercase tracking-wider mb-2">
                ΣΩΣΤΕΣ ΑΠΑΝΤΗΣΕΙΣ
                <span class="text-gray-500 normal-case font-normal ml-1">(εμφανίζονται στον παίκτη όταν κάνει λάθος)</span>
            </p>`;
        }

        for (let i = 0; i < requiredRows; i++) {
            const ans = existingRequired[i];
            const displayNum = (format === 'top5' && i >= 4) ? 5 : (format === 'three_peat' && i >= 2) ? 3 : i + 1;
            html += createSingleAnswerFieldHTML(currentAnswerFieldsCount, ans?.type || 'player', ans?.text || '', ans?.id || '', format, 'required', displayNum, ans?.extra || '');
            currentAnswerFieldsCount++;
        }

        // Κουμπί "+ 2η ΑΠΟΔΕΚΤΗ ΑΠΑΝΤΗΣΗ" (μόνο για standard, μόνο αν έχει 1 required)
        if (supportsSecondRequired && requiredRows < 2) {
            html += `<button id="add-second-required-btn" onclick="addRequiredAnswerField()"
                class="mt-1 w-full bg-slate-900/50 hover:bg-blue-900/40 text-blue-400 border border-blue-500/30 px-3 py-2 rounded-lg font-bold text-[10px] transition uppercase tracking-wider text-left">
                + 2η ΑΠΟΔΕΚΤΗ ΑΠΑΝΤΗΣΗ
                <span class="normal-case text-gray-500 font-normal ml-1">(επίσης εμφανίζεται στην αποκάλυψη)</span>
            </button>`;
        }

        // Κουμπί "+ ΕΞΤΡΑ" για top5 / three_peat
        if (format === 'top5' || format === 'three_peat') {
            html += `<button onclick="addRequiredAnswerField()"
                class="mt-2 w-full bg-slate-900/50 hover:bg-amber-900/40 text-amber-400 border border-amber-500/30 px-3 py-2 rounded-lg font-bold text-xs transition uppercase tracking-wider">
                + ΠΡΟΣΘΗΚΗ ΕΞΤΡΑ ΑΠΑΝΤΗΣΗΣ
            </button>`;
        }

        // === SECTION: ΕΝΑΛΛΑΚΤΙΚΕΣ ΑΠΑΝΤΗΣΕΙΣ ===
        if (supportsAlternatives) {
            html += `<div class="mt-4 pt-3 border-t border-white/5">
                <p class="text-[10px] text-emerald-400/50 font-black uppercase tracking-wider mb-2">
                    ΕΝΑΛΛΑΚΤΙΚΕΣ ΑΠΑΝΤΗΣΕΙΣ
                    <span class="normal-case text-gray-600 font-normal ml-1">(αποδεκτές, αλλά δεν εμφανίζονται στην αποκάλυψη — προαιρετικές)</span>
                </p>`;

            for (let i = 0; i < existingAlternatives.length; i++) {
                const ans = existingAlternatives[i];
                html += createSingleAnswerFieldHTML(currentAnswerFieldsCount, ans?.type || 'custom', ans?.text || '', ans?.id || '', format, 'alternative', null, ans?.extra || '');
                currentAnswerFieldsCount++;
            }

            html += `<button onclick="addAlternativeAnswerField()"
                class="mt-1 w-full bg-slate-900/30 hover:bg-emerald-900/20 text-emerald-500/60 hover:text-emerald-400 border border-emerald-500/15 hover:border-emerald-500/30 px-3 py-1.5 rounded-lg font-bold text-[10px] transition uppercase tracking-wider">
                + ΕΝΑΛΛΑΚΤΙΚΗ ΑΠΑΝΤΗΣΗ
            </button>
            </div>`;
        }

        container.innerHTML = html;
        for (let i = 0; i < currentAnswerFieldsCount; i++) setupSingleAdminAutocomplete(i);
    }
    else if (needsMultipleChoice) {
        const optionsCount = (format === '50_50') ? 2 : 4;
        let html = `<div class="space-y-2 bg-slate-900/50 p-3 rounded-xl border border-white/5">`;
        const labels = ['Α', 'Β', 'Γ', 'Δ'];
        let correctIdx = (existingData && existingData.correctIndex !== undefined) ? existingData.correctIndex : 0;
        for (let i = 0; i < optionsCount; i++) {
            let savedOpt = (existingData && existingData.options && existingData.options[i]) ? existingData.options[i] : "";
            let savedExtra = (existingData && existingData.optionExtras && existingData.optionExtras[i]) ? String(existingData.optionExtras[i]).replace(/"/g, '&quot;') : "";
            let isChecked = (i === correctIdx) ? "checked" : "";
            html += `
                <div class="flex items-center gap-3">
                    <input type="radio" name="mc-correct" value="${i}" ${isChecked} class="w-4 h-4 accent-emerald-500 cursor-pointer" title="Επίλεξε αν αυτή είναι η σωστή">
                    <div class="flex-1">
                        <label class="block text-[9px] text-gray-500 mb-0.5 uppercase">Επιλογή ${labels[i]} ${isChecked ? '(ΣΩΣΤΗ)' : ''}</label>
                        <input type="text" id="mc-opt-${i}" value="${savedOpt}" class="w-full input-field-admin text-xs">
                    </div>
                    <input type="text" id="mc-extra-${i}" value="${savedExtra}" placeholder="Extra info" class="input-field-admin text-[11px] w-28 shrink-0 opacity-90" title="Προαιρετικό — εμφανίζεται στην αποκάλυψη της σωστής">
                </div>
            `;
        }
        html += `</div>`;
        container.innerHTML = html;
    }
    else if (format === 'guess_the_score') {
        if (extraBtn) extraBtn.classList.add('hidden');
        const team1 = existingData?.options?.[0] || '';
        const team2 = existingData?.options?.[1] || '';
        const score = existingData?.customAnswers?.[0] || '';
        const [s1, s2] = score ? score.split('-') : ['', ''];
        const gtsExtra = (existingData?.answerExtras?.[0] || '').replace(/"/g, '&quot;');
        container.innerHTML = `
            <p class="text-[10px] text-amber-400 font-black uppercase tracking-wider mb-2">⚽ ΣΚΟΡ ΑΓΩΝΑ</p>
            <div class="flex items-center gap-2 flex-wrap bg-slate-900/50 p-3 rounded-xl border border-white/5">
                <div class="flex-1 min-w-[90px]">
                    <label class="block text-[9px] text-gray-500 mb-1 uppercase">Ομάδα 1</label>
                    <input type="text" id="gts-team1" value="${team1}" placeholder="π.χ. Liverpool" class="w-full input-field-admin text-xs">
                </div>
                <div class="flex flex-col items-center shrink-0">
                    <label class="block text-[9px] text-gray-500 mb-1 uppercase">Σκορ</label>
                    <div class="flex items-center gap-1">
                        <input type="number" id="gts-score1" value="${s1}" min="0" max="99" placeholder="0" class="w-14 input-field-admin text-center text-base font-black">
                        <span class="text-white font-black text-xl px-1">-</span>
                        <input type="number" id="gts-score2" value="${s2}" min="0" max="99" placeholder="0" class="w-14 input-field-admin text-center text-base font-black">
                    </div>
                </div>
                <div class="flex-1 min-w-[90px]">
                    <label class="block text-[9px] text-gray-500 mb-1 uppercase">Ομάδα 2</label>
                    <input type="text" id="gts-team2" value="${team2}" placeholder="π.χ. AC Milan" class="w-full input-field-admin text-xs">
                </div>
            </div>
            <div class="mt-2">
                <label class="block text-[9px] text-gray-500 mb-1 uppercase">Extra info (προαιρετικό — εμφανίζεται στην αποκάλυψη)</label>
                <input type="text" id="gts-extra" value="${gtsExtra}" placeholder="π.χ. Τελικός 2005" class="w-full input-field-admin text-xs">
            </div>
        `;
    }
}

function createSingleAnswerFieldHTML(i, savedType, savedText, savedId, format, role = 'required', displayNum = null, savedExtra = '') {
    const isAlternative = role === 'alternative';
    const isEmeraldStyle = savedId && savedType !== 'custom';
    const isMultipleAnswers = format === 'top5' || format === 'three_peat';
    const showNum = isMultipleAnswers && !isAlternative && displayNum !== null;

    const badgeClass = isEmeraldStyle
        ? "text-[10px] font-mono font-bold bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 px-2 py-1.5 rounded-lg min-w-[3.5rem] text-center shrink-0 transition-colors duration-200"
        : "text-[10px] font-mono font-bold bg-slate-900 border border-white/10 text-gray-400 px-2 py-1.5 rounded-lg min-w-[3.5rem] text-center shrink-0 transition-colors duration-200";

    const wrapperClass = isAlternative ? 'opacity-75' : '';
    const inputClass = isAlternative ? 'opacity-80' : '';
    const placeholder = isAlternative ? 'Εναλλακτική απάντηση...' : 'Απάντηση...';
    const safeExtra = String(savedExtra || '').replace(/"/g, '&quot;');

    return `
        <div class="flex gap-2 items-center w-full relative ${wrapperClass}" id="answer-row-${i}">
            ${showNum ? `<span class="text-xs text-gray-500 font-bold w-4 shrink-0 text-right">${displayNum}.</span>` : ''}
            <input type="hidden" id="ans-role-${i}" value="${role}">
            <select id="expect-${i}" onchange="resetRowId(${i})" class="bg-slate-900 border border-white/10 rounded px-1.5 py-1 text-[11px] text-gray-400 shrink-0">
                <option value="player" ${savedType === 'player' ? 'selected' : ''}>👤 Παίκτης</option>
                <option value="team" ${savedType === 'team' ? 'selected' : ''}>🛡️ Ομάδα</option>
                <option value="stadium" ${savedType === 'stadium' ? 'selected' : ''}>🏟️ Γήπεδο</option>
                <option value="location" ${savedType === 'location' ? 'selected' : ''}>🌍 Τοποθεσία</option>
                <option value="custom" ${savedType === 'custom' ? 'selected' : ''}>✍️ Custom</option>
            </select>
            <div class="relative flex-1 w-full">
                <input type="text" id="ans-search-${i}" value="${savedText}" placeholder="${placeholder}"
                    class="w-full input-field-admin text-xs ${inputClass}" autocomplete="off">
                <input type="hidden" id="ans-id-${i}" value="${savedId}">
            </div>
            <input type="text" id="ans-extra-${i}" value="${safeExtra}" placeholder="Extra info (π.χ. 31 γκολ)"
                class="input-field-admin text-[11px] w-32 shrink-0 opacity-90" autocomplete="off" title="Προαιρετικό — εμφανίζεται μόνο στην αποκάλυψη">
            <div id="ans-id-display-${i}" class="${badgeClass}">
                ${savedId ? `ID: ${savedId}` : '-'}
            </div>
        </div>
    `;
}

// Προσθήκη required answer (2η για standard, ή extra για top5/three_peat)
function addRequiredAnswerField() {
    const container = document.getElementById('modal-dynamic-answers-container');
    const format = document.getElementById('modal-format').value;
    const newIndex = currentAnswerFieldsCount;
    const newHtml = createSingleAnswerFieldHTML(newIndex, 'player', '', '', format, 'required');

    const altSection = container.querySelector('.mt-4.pt-3.border-t');
    const secondBtn = container.querySelector('#add-second-required-btn');

    if (altSection) {
        altSection.insertAdjacentHTML('beforebegin', newHtml);
    } else {
        const addBtn = container.querySelector('button[onclick="addRequiredAnswerField()"]');
        if (addBtn) addBtn.insertAdjacentHTML('beforebegin', newHtml);
        else container.insertAdjacentHTML('beforeend', newHtml);
    }

    setupSingleAdminAutocomplete(newIndex);
    currentAnswerFieldsCount++;

    if (format === 'standard' && secondBtn) secondBtn.remove();
}

// Προσθήκη alternative answer
function addAlternativeAnswerField() {
    const container = document.getElementById('modal-dynamic-answers-container');
    const format = document.getElementById('modal-format').value;
    const newIndex = currentAnswerFieldsCount;
    const newHtml = createSingleAnswerFieldHTML(newIndex, 'custom', '', '', format, 'alternative');

    const addBtn = container.querySelector('button[onclick="addAlternativeAnswerField()"]');
    if (addBtn) addBtn.insertAdjacentHTML('beforebegin', newHtml);
    else container.insertAdjacentHTML('beforeend', newHtml);

    setupSingleAdminAutocomplete(newIndex);
    currentAnswerFieldsCount++;
}

function resetRowId(index) {
    document.getElementById(`ans-id-${index}`).value = "";
    const displayBox = document.getElementById(`ans-id-display-${index}`);
    if (displayBox) {
        displayBox.innerText = "-";
        displayBox.className = "text-[10px] font-mono font-bold bg-slate-900 border border-white/10 text-gray-400 px-2 py-1.5 rounded-lg min-w-[3.5rem] text-center shrink-0 transition-colors duration-200";
    }
}

// 7. ΑΠΟΘΗΚΕΥΣΗ/ΕΝΗΜΕΡΩΣΗ ΣΤΟ ΤΑΜΠΛΟ
function saveQuestionToBoard() {
    const editIndex = parseInt(document.getElementById('modal-edit-index').value);
    const points = parseInt(document.getElementById('modal-points').value);
    const format = document.getElementById('modal-format').value;
    const text = document.getElementById('modal-text').value.trim();
    const imageUrl = document.getElementById('modal-image-url').value.trim();
    const revImageUrl = document.getElementById('modal-ans-image-url').value.trim();

    if(!text) return alert("Γράψε το κείμενο της ερώτησης!");

    let uiAnswers = []; 
    let options = [];
    let optionExtras = [];
    let correctIndex = 0;

    // 🔎 CLUES (μόνο για Who Am I): ένα ανά γραμμή -> array
    let hints = [];
    if (format === 'who_am_i') {
        const cluesRaw = document.getElementById('modal-clues')?.value || '';
        hints = cluesRaw.split('\n').map(s => s.trim()).filter(s => s.length > 0);
    }

    // 🧑‍⚖️ JUDGE MODE (μόνο για Club Combo)
    const judgeMode = (format === 'club_combo') ? !!document.getElementById('modal-judgemode')?.checked : false;

    const needsDictionary = ['standard', 'club_combo', 'judge', 'who_am_i', 'top5', 'three_peat'].includes(format);
    const needsMultipleChoice = ['multiple_choice', '50_50'].includes(format);

    if (needsDictionary) {
        for (let i = 0; i < currentAnswerFieldsCount; i++) {
            if (!document.getElementById(`expect-${i}`)) continue; 

            const type = document.getElementById(`expect-${i}`).value;
            const textVal = document.getElementById(`ans-search-${i}`).value.trim();
            const idVal = document.getElementById(`ans-id-${i}`).value;
            const role = document.getElementById(`ans-role-${i}`)?.value || 'required';
            const extraVal = document.getElementById(`ans-extra-${i}`)?.value.trim() || '';

            if (!textVal) {
                if (role === 'alternative') continue;
                return alert(`Συμπλήρωσε το πεδίο απάντησης #${i+1} ή διέγραψέ το!`);
            }
            uiAnswers.push({ type, text: textVal, id: idVal, role, extra: extraVal });
        }
    }
    else if (needsMultipleChoice) {
        const loops = (format === '50_50') ? 2 : 4;
        const radios = document.getElementsByName('mc-correct');
        for (let i = 0; i < radios.length; i++) {
            if(radios[i].checked) correctIndex = parseInt(radios[i].value);
        }
        for (let i = 0; i < loops; i++) {
            let optVal = document.getElementById(`mc-opt-${i}`).value.trim();
            if (!optVal) return alert(`Συμπλήρωσε όλες τις επιλογές!`);
            options.push(optVal);
            optionExtras.push(document.getElementById(`mc-extra-${i}`)?.value.trim() || '');
        }
    }
    else if (format === 'guess_the_score') {
        const team1 = document.getElementById('gts-team1')?.value.trim();
        const team2 = document.getElementById('gts-team2')?.value.trim();
        const s1    = document.getElementById('gts-score1')?.value.trim();
        const s2    = document.getElementById('gts-score2')?.value.trim();
        const gtsExtra = document.getElementById('gts-extra')?.value.trim() || '';

        if (!team1 || !team2) return alert('Βάλε και τα 2 ονόματα ομάδων!');
        if (s1 === '' || s2 === '') return alert('Βάλε το σωστό σκορ!');

        options  = [team1, team2];
        uiAnswers = [{ type: 'custom', text: `${s1}-${s2}`, id: '', role: 'required', extra: gtsExtra }];
    }

    const newQ = {
        boardCategory: activeCategory,
        points: points,
        format: format,
        questionText: text,
        imageUrl: imageUrl || null,
        revealedImageUrl: revImageUrl || null,
        uiAnswers: uiAnswers,
        options: options,
        optionExtras: optionExtras,
        correctIndex: correctIndex,
        hints: hints,
        judgeMode: judgeMode
    };

    if (editIndex === -1) {
        temporaryQuestions.push(newQ);
    } else {
        temporaryQuestions[editIndex] = newQ; 
    }

    closeQModal();
    renderHorizontalBoard();
}

// 7Β. ΔΙΑΓΡΑΦΗ ΜΕΣΑ ΑΠΟ ΤΟ MODAL
function deleteQuestion() {
    const editIndex = parseInt(document.getElementById('modal-edit-index').value);
    if(editIndex > -1 && confirm("Σίγουρα θέλεις να διαγράψεις αυτή την ερώτηση;")) {
        temporaryQuestions.splice(editIndex, 1);
        closeQModal();
        renderHorizontalBoard();
    }
}

// 8. ΤΕΛΙΚΟ ΜΑΖΙΚΟ SAVE ΣΤΟΝ SERVER
// 🔥 ΑΠΟΘΗΚΕΥΣΗ ΟΛΟΚΛΗΡΟΥ ΤΟΥ ΚΟΥΙΖ ΜΑΖΙ ΜΕ ΤΑ ΝΕΑ ΠΕΔΙΑ THEME
// PUBLISH TOGGLE HELPERS
function setPublishToggle(published) {
    const btn = document.getElementById('btn-publish-toggle');
    if (!btn) return;
    btn.dataset.published = published ? 'true' : 'false';
    if (published) {
        btn.textContent = '✅ PUBLISHED';
        btn.style.borderColor = '#10b981';
        btn.style.background = 'rgba(16,185,129,.15)';
        btn.style.color = '#10b981';
    } else {
        btn.textContent = '⚫ DRAFT';
        btn.style.borderColor = '#475569';
        btn.style.background = 'rgba(30,41,59,.8)';
        btn.style.color = '#94a3b8';
    }
}

function togglePublishState() {
    const btn = document.getElementById('btn-publish-toggle');
    if (!btn) return;
    setPublishToggle(btn.dataset.published !== 'true');
}

async function saveWholeQuizToServer() {
    const title = document.getElementById('new-quiz-title').value.trim();
    const slug = document.getElementById('new-quiz-slug').value.trim();
    const category = document.getElementById('new-quiz-category').value;
    const color = document.getElementById('new-quiz-color').value;
    const icon = document.getElementById('new-quiz-icon').value.trim();
    const date = document.getElementById('new-quiz-date').value.trim();
    const isPublished = document.getElementById('btn-publish-toggle')?.dataset.published === 'true';

    if (!title || !slug) return alert("Βάλε Τίτλο και Slug!");
    if (temporaryQuestions.length === 0) return alert("Δεν μπορείς να αποθηκεύσεις άδειο κουίζ!");

    try {
        const response = await authFetch(`${API}/api/admin/quiz/save`, {
            method: 'POST',
            headers: {},
            body: JSON.stringify({
                quizTitle: title,
                quizSlug: slug,
                category: category,
                releaseDate: date,
                color: color,
                icon: icon,
                isPublished: isPublished,
                questions: temporaryQuestions
            })
        });

        if (response.ok) {
            alert("✅ Το Κουίζ αποθηκεύτηκε!");
            hideQuizBuilder();
            loadQuizzesList();
        } else {
            const err = await response.json();
            alert("❌ Σφάλμα: " + err.error);
        }
    } catch (e) {
        console.error(e);
        alert("❌ Σφάλμα σύνδεσης με τον server.");
    }
}
// 9. AUTOCOMPLETE (ΜΕ ΒΕΛΑΚΙΑ, ENTER ΚΑΙ TAILWIND)
function setupSingleAdminAutocomplete(index) {
    const input = document.getElementById(`ans-search-${index}`);
    if (!input) return;

    // 🔥 ΑΚΟΥΜΕ ΤΑ ΒΕΛΑΚΙΑ ΚΑΙ ΤΟ ENTER
    input.addEventListener("keydown", function(e) {
        let x = document.getElementById("modal-admin-list");
        if (x) x = x.getElementsByTagName("div");
        
        if (e.keyCode == 40) { // Βέλος Κάτω
            adminCurrentFocus++;
            addAdminActive(x);
        } else if (e.keyCode == 38) { // Βέλος Πάνω
            adminCurrentFocus--;
            addAdminActive(x);
        } else if (e.keyCode == 13) { // Enter
            e.preventDefault();
            if (adminCurrentFocus > -1) {
                if (x) x[adminCurrentFocus].click();
            }
        }
    });

    input.addEventListener('input', function() {
        let val = this.value;
        document.getElementById(`ans-id-${index}`).value = ""; 
        
        const displayBox = document.getElementById(`ans-id-display-${index}`);
        if(displayBox) {
            displayBox.innerText = "-";
            displayBox.className = "text-[10px] font-mono font-bold bg-slate-900 border border-white/10 text-gray-400 px-2 py-1.5 rounded-lg min-w-[3.5rem] text-center shrink-0";
        }

        closeAdminAllLists();
        
        const typeSelect = document.getElementById(`expect-${index}`).value;
        if (typeSelect === 'custom') return; 
        if (!val || val.length < 2) return;
        adminCurrentFocus = -1;

        clearTimeout(adminAutocompleteTimeout);
        adminAutocompleteTimeout = setTimeout(async () => {
            try {
                const response = await fetch(`${API}/api/dictionary/search?q=${val}&type=${typeSelect}`);
                const suggestions = await response.json();
                
                closeAdminAllLists();
                if (!suggestions || suggestions.length === 0) return;

                if (input.parentNode) {
                    input.parentNode.classList.add('relative');
                }

                let listNode = document.createElement("DIV");
                listNode.setAttribute("id", "modal-admin-list");
                listNode.className = "absolute left-0 right-0 z-[9999] mt-1 max-h-60 overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-xl";
                
                input.parentNode.appendChild(listNode);

                suggestions.forEach(item => {
                    let itemNode = document.createElement("DIV");
                    itemNode.className = "flex items-center justify-between p-2.5 cursor-pointer hover:bg-slate-100 border-b border-slate-100 transition-colors duration-150";
                    
                    let nameToShow = item.name;
                    let pillsHTML = '';
                    
                    // Εύρεση σωστού Emoji ανάλογα με τον τύπο
                    let emoji = '👤'; 
                    if (item.type === 'team') emoji = '🛡️';
                    else if (item.type === 'stadium') emoji = '🏟️';
                    else if (item.type === 'location') emoji = '🌍';
                    
                    if (item.position) {
                        pillsHTML += `<span class="text-[10px] font-extrabold bg-blue-100 text-blue-700 px-1.5 py-0.5 rounded uppercase tracking-wider">${item.position}</span>`;
                    }
                    
                    if (item.birthDate && item.type === 'player') {
                        const birthYear = new Date(item.birthDate).getFullYear();
                        const currentYear = new Date().getFullYear();
                        const age = currentYear - birthYear;
                        pillsHTML += `<span class="text-[10px] font-extrabold bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded tracking-wider">${age} yrs</span>`;
                    }

                    itemNode.innerHTML = `
                        <div class="flex items-center gap-1.5">
                            <span class="text-sm">${emoji}</span>
                            <span class="font-semibold text-slate-800 text-sm">${nameToShow}</span>
                        </div>
                        <div class="flex items-center gap-1.5">${pillsHTML}</div>
                    `;
                    
                    itemNode.addEventListener("click", () => {
                        input.value = nameToShow; 
                        document.getElementById(`ans-id-${index}`).value = item.id || "";
                        
                        if(displayBox && item.id) {
                            displayBox.innerText = `ID: ${item.id}`;
                            displayBox.className = "text-[10px] font-mono font-bold bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 px-2 py-1.5 rounded-lg min-w-[3.5rem] text-center shrink-0";
                        }

                        closeAdminAllLists();
                        input.focus();
                    });
                    listNode.appendChild(itemNode);
                });
            } catch (e) { console.error(e); }
        }, 250);
    });
}

// 🔥 HELPERS ΓΙΑ HIGHLIGHT ΜΕ ΤΑ ΒΕΛΑΚΙΑ ΣΤΟ ΑDMIN
function addAdminActive(x) {
    if (!x) return false;
    removeAdminActive(x);
    if (adminCurrentFocus >= x.length) adminCurrentFocus = 0;
    if (adminCurrentFocus < 0) adminCurrentFocus = (x.length - 1);
    x[adminCurrentFocus].classList.add("bg-slate-100", "text-emerald-600");
}

function removeAdminActive(x) {
    for (let i = 0; i < x.length; i++) {
        x[i].classList.remove("bg-slate-100", "text-emerald-600");
    }
}
// 10. CUSTOM MODAL ΓΙΑ ΠΡΟΣΘΗΚΗ ΚΑΤΗΓΟΡΙΑΣ
function createNewCategoryPrompt() {
    document.getElementById('new-category-name').value = "";
    document.getElementById('category-modal').classList.replace('hidden', 'flex');
    document.getElementById('new-category-name').focus();
}

function closeCategoryModal() {
    document.getElementById('category-modal').classList.replace('flex', 'hidden');
}

async function submitNewCategory() {
    const input = document.getElementById('new-category-name').value;
    if (!input || input.trim() === "") {
        return alert("Γράψε ένα όνομα κατηγορίας!");
    }

    const cleanName = input.trim().toUpperCase();

    if (COUCH_CATEGORIES.includes(cleanName)) {
        return alert("Αυτή η κατηγορία υπάρχει ήδη στο ταμπλό!");
    }

    try {
        await authFetch(`${API}/api/admin/categories/add`, {
            method: 'POST',
            headers: {},
            body: JSON.stringify({ name: cleanName })
        });
        COUCH_CATEGORIES.push(cleanName);
        renderHorizontalBoard(); 
        closeCategoryModal();
    } catch (e) {
        COUCH_CATEGORIES.push(cleanName);
        renderHorizontalBoard();
        closeCategoryModal();
    }
}

// 11. ΔΙΑΓΡΑΦΗ ΚΑΤΗΓΟΡΙΑΣ ΑΠΟ ΤΟ ΤΑΜΠΛΟ
async function deleteCategory(catName) {
    if (!confirm(`⚠️ Είσαι σίγουρος ότι θέλεις να διαγράψεις την κατηγορία "${catName}";\n\nΌσες ερωτήσεις έχεις βάλει σε αυτή τη γραμμή (στο τρέχον προσχέδιο) θα διαγραφούν!`)) return;

    COUCH_CATEGORIES = COUCH_CATEGORIES.filter(c => c !== catName);
    temporaryQuestions = temporaryQuestions.filter(q => q.boardCategory !== catName);

    try {
        await authFetch(`${API}/api/admin/categories/delete`, {
            method: 'DELETE',
            headers: {},
            body: JSON.stringify({ name: catName })
        });
    } catch (e) {
        console.warn("Διαγράφηκε μόνο από το UI.");
    }
    renderHorizontalBoard();
}

// ==========================================
// ⚽ ΠΕΝΑΛΤΙ (ΞΑΦΝΙΚΟΣ ΘΑΝΑΤΟΣ) MANAGER
// ==========================================
async function loadPenaltiesList() {
    const container = document.getElementById('admin-penalties-list');
    if (!container) return;
    container.innerHTML = "<p class='text-gray-500 text-sm animate-pulse col-span-full'>Φόρτωση πέναλτι...</p>";
    
    try {
        const res = await authFetch(`${API}/api/admin/penalties`);
        const list = await res.json();
        container.innerHTML = "";
        
        if(list.length === 0) {
            container.innerHTML = "<p class='text-gray-500 text-sm col-span-full'>Δεν βρέθηκαν πέναλτι. Πρόσθεσε το πρώτο σου!</p>";
        }

        list.forEach(p => {
            const styleA = p.correctIndex === 0 ? "border border-emerald-500 bg-emerald-500/10 text-emerald-400" : "border border-white/5 bg-slate-900 text-gray-500";
            const styleB = p.correctIndex === 1 ? "border border-emerald-500 bg-emerald-500/10 text-emerald-400" : "border border-white/5 bg-slate-900 text-gray-500";
            
            // Μετατρέπουμε το αντικείμενο σε string για να περάσει στη συνάρτηση Edit
            const safeObj = JSON.stringify(p).replace(/'/g, "&apos;").replace(/"/g, "&quot;");

            container.innerHTML += `
                <div class="glass-panel border border-rose-500/20 p-4 flex flex-col justify-between hover:border-rose-500/50 transition relative">
                    <div class="absolute top-3 right-3 flex gap-2">
                        <button onclick='openPenaltyModal(${safeObj})' class="text-gray-400 hover:text-amber-400 transition text-sm bg-slate-900 rounded-md p-1.5 border border-white/5" title="Επεξεργασία">✏️</button>
                        <button onclick="deletePenaltyFromServer(${p.id})" class="text-gray-400 hover:text-rose-500 transition text-sm bg-slate-900 rounded-md p-1.5 border border-white/5" title="Διαγραφή">🗑️</button>
                    </div>
                    <div class="pr-16">
                        <h3 class="font-bold text-sm text-white mb-3 leading-snug">${p.questionText}</h3>
                        <div class="flex flex-col gap-2 text-xs font-bold uppercase tracking-wider">
                            <span class="px-2 py-1.5 rounded-lg ${styleA}">Α: ${p.optionA}</span>
                            <span class="px-2 py-1.5 rounded-lg ${styleB}">Β: ${p.optionB}</span>
                        </div>
                    </div>
                </div>
            `;
        });
    } catch (e) {
        container.innerHTML = "<p class='text-rose-400 text-sm col-span-full'>Σφάλμα σύνδεσης με τον server.</p>";
    }
}

// Ανοίγει το modal είτε για ADD είτε για EDIT
function openPenaltyModal(penalty = null) {
    if (penalty) {
        document.getElementById('pen-id').value = penalty.id;
        document.getElementById('pen-q-text').value = penalty.questionText;
        document.getElementById('pen-opt-a').value = penalty.optionA;
        document.getElementById('pen-opt-b').value = penalty.optionB;
        document.getElementById('pen-correct-idx').value = penalty.correctIndex;
        document.getElementById('pen-modal-title').innerText = "✏️ ΕΠΕΞΕΡΓΑΣΙΑ ΠΕΝΑΛΤΙ";
    } else {
        document.getElementById('pen-id').value = "";
        document.getElementById('pen-q-text').value = "";
        document.getElementById('pen-opt-a').value = "";
        document.getElementById('pen-opt-b').value = "";
        document.getElementById('pen-correct-idx').value = "0";
        document.getElementById('pen-modal-title').innerText = "ΠΡΟΣΘΗΚΗ ΠΕΝΑΛΤΙ";
    }
    document.getElementById('penalty-modal').classList.replace('hidden', 'flex');
}

function closePenaltyModal() {
    document.getElementById('penalty-modal').classList.replace('flex', 'hidden');
}

async function savePenaltyToServer() {
    const id = document.getElementById('pen-id').value;
    const qText = document.getElementById('pen-q-text').value.trim();
    const optA = document.getElementById('pen-opt-a').value.trim();
    const optB = document.getElementById('pen-opt-b').value.trim();
    const correctIdx = document.getElementById('pen-correct-idx').value;

    if(!qText || !optA || !optB) return alert("Συμπλήρωσε όλα τα πεδία της ερώτησης!");

    try {
        const res = await authFetch(`${API}/api/admin/penalties/save`, {
            method: 'POST',
            headers: {},
            body: JSON.stringify({ id: id || null, questionText: qText, optionA: optA, optionB: optB, correctIndex: correctIdx })
        });
        
        if(res.ok) {
            closePenaltyModal();
            loadPenaltiesList(); 
        } else {
            alert("Αποτυχία αποθήκευσης.");
        }
    } catch(e) {
        console.error(e);
        alert("Σφάλμα δικτύου κατά την αποθήκευση.");
    }
}

async function deletePenaltyFromServer(id) {
    if(!confirm("⚠️ Σίγουρα θέλεις να σβήσεις αυτό το πέναλτι οριστικά;")) return;
    try {
        await authFetch(`${API}/api/admin/penalties/delete/${id}`, { method: 'DELETE' });
        loadPenaltiesList(); 
    } catch(e) { alert("Σφάλμα κατά τη διαγραφή."); }
}

// ==========================================
// 📚 DICTIONARY CMS LOGIC (ΑΝΤΙΚΑΤΑΣΤΑΣΗ ΕΔΩ)
// ==========================================

let cmsSearchTimeout = null;

// 1. Live Αναζήτηση για Edit
async function searchDictionaryCMS() {
    const input = document.getElementById('cms-search').value.trim();
    const resultsContainer = document.getElementById('cms-search-results');
    
    if (input.length < 2) {
        resultsContainer.classList.add('hidden');
        return;
    }

    clearTimeout(cmsSearchTimeout);
    cmsSearchTimeout = setTimeout(async () => {
        try {
            const res = await fetch(`${API}/api/dictionary/search?q=${input}&type=all`);
            const data = await res.json();
            
            resultsContainer.innerHTML = "";
            if (data.length === 0) {
                resultsContainer.innerHTML = "<div class='p-3 text-sm text-gray-500'>Δεν βρέθηκε κάτι...</div>";
            } else {
                data.forEach(item => {
                    let emoji = '👤';
                    if (item.type === 'team') emoji = '🛡️';
                    if (item.type === 'stadium') emoji = '🏟️';
                    if (item.type === 'location') emoji = '🌍';

                    resultsContainer.innerHTML += `
                        <div onclick='loadEntityForEdit(${JSON.stringify(item).replace(/'/g, "&apos;")})' class="p-3 border-b border-white/5 hover:bg-slate-700 cursor-pointer flex justify-between items-center transition">
                            <span class="text-white text-sm font-bold">${emoji} ${item.name}</span>
                            <span class="text-xs text-emerald-400 font-mono">ID: ${item.id}</span>
                        </div>
                    `;
                });
            }
            resultsContainer.classList.remove('hidden');
        } catch (e) { console.error(e); }
    }, 300);
}

// 2. Φόρτωμα Στοιχείων στη Φόρμα όταν κάνεις κλικ σε αποτέλεσμα
function loadEntityForEdit(item) {
    document.getElementById('cms-search-results').classList.add('hidden');
    document.getElementById('cms-search').value = "";

    document.getElementById('cms-form-title').innerText = `✏️ Επεξεργασία: ${item.name}`;
    document.getElementById('cms-form-title').classList.replace('text-emerald-400', 'text-amber-400');
    
    document.getElementById('dict-id').value = item.id;
    document.getElementById('dict-name').value = item.name;
    document.getElementById('dict-type').value = item.type;
    document.getElementById('dict-position').value = item.position || "";
    document.getElementById('dict-aliases').value = (item.aliases && item.aliases.length > 0) ? item.aliases.join(', ') : "";
    const popularKey = Object.keys(item).find(k => k.toLowerCase() === 'ispopular');
    document.getElementById('dict-popular').checked = popularKey ? !!item[popularKey] : false;
    
    if (item.birthDate) {
        document.getElementById('dict-birthdate').value = new Date(item.birthDate).toISOString().split('T')[0];
    } else {
        document.getElementById('dict-birthdate').value = "";
    }

    document.getElementById('cms-btn-delete').classList.remove('hidden');
}

// 3. Καθαρισμός Φόρμας (Για να βάλεις ΝΕΟ)
function clearDictionaryForm() {
    document.getElementById('cms-form-title').innerText = `✨ Νέα Εγγραφή`;
    document.getElementById('cms-form-title').classList.replace('text-amber-400', 'text-emerald-400');
    
    document.getElementById('dict-id').value = "";
    document.getElementById('dict-name').value = "";
    document.getElementById('dict-type').value = "player";
    document.getElementById('dict-position').value = "";
    document.getElementById('dict-birthdate').value = "";
    document.getElementById('dict-aliases').value = "";
    document.getElementById('dict-popular').checked = false;
    
    document.getElementById('cms-btn-delete').classList.add('hidden');
}

// 4. Αποθήκευση (Είτε κάνει ADD είτε κάνει UPDATE)
async function saveDictionaryEntity() {
    const id = document.getElementById('dict-id').value;
    const name = document.getElementById('dict-name').value.trim();
    const type = document.getElementById('dict-type').value;
    const position = document.getElementById('dict-position').value.trim();
    const birthDate = document.getElementById('dict-birthdate').value;
    const aliasesRaw = document.getElementById('dict-aliases').value.trim();
    const isPopular = document.getElementById('dict-popular').checked;

    if (!name) return alert("Παρακαλώ γράψε το επίσημο όνομα!");

    let aliases = aliasesRaw ? aliasesRaw.split(',').map(a => a.trim().toLowerCase()).filter(a => a !== "") : [];
    if (!aliases.includes(name.toLowerCase())) aliases.unshift(name.toLowerCase());

    const payload = {
        id: id || null,
        name: name,
        type: type,
        position: position || null,
        birthDate: birthDate ? new Date(birthDate).toISOString() : null,
        aliases: aliases,
        isPopular: isPopular
    };

    try {
        const res = await authFetch(`${API}/api/admin/dictionary/save`, {
            method: 'POST',
            headers: {},
            body: JSON.stringify(payload)
        });

        if (res.ok) {
            alert(id ? "✅ Ενημερώθηκε επιτυχώς!" : "✅ Η νέα οντότητα δημιουργήθηκε!");
            clearDictionaryForm();
        } else {
            alert("❌ Αποτυχία αποθήκευσης.");
        }
    } catch (e) { console.error(e); }
}

// 5. Διαγραφή (DELETE)
async function deleteDictionaryEntity() {
    const id = document.getElementById('dict-id').value;
    const name = document.getElementById('dict-name').value;

    if (!id) return;
    if (!confirm(`⚠️ Είσαι ΣΙΓΟΥΡΟΣ ότι θες να διαγράψεις οριστικά το "${name}";\nΑυτό δεν αναιρείται!`)) return;

    try {
        const res = await authFetch(`${API}/api/admin/dictionary/delete/${id}`, { method: 'DELETE' });
        if (res.ok) {
            alert("🗑️ Διαγράφηκε επιτυχώς!");
            clearDictionaryForm();
        }
    } catch (e) { console.error(e); }
}

// ==========================================
// 🧹 HELPERS: ΚΑΘΑΡΙΣΜΟΣ DROPDOWNS ΣΤΟ ADMIN
// ==========================================
function closeAdminAllLists() {
    const lists = document.querySelectorAll("#modal-admin-list, .autocomplete-items");
    lists.forEach(list => list.remove());
}

document.addEventListener("click", function (e) {
    if (!e.target.closest('.relative')) {
        closeAdminAllLists();
    }
});
// ==========================================
// 👥 STAFF / TEAM MANAGEMENT (μόνο SUPERADMIN)
// Διαχείριση προσωπικού — ξεχωριστό από μελλοντικό σύστημα παικτών
// ==========================================
const STAFF_ROLES = ['EDITOR', 'ADMIN', 'SUPERADMIN'];

function staffRoleBadge(role) {
    const map = {
        SUPERADMIN: 'bg-amber-500/15 text-amber-400 border-amber-500/40',
        ADMIN:      'bg-emerald-500/15 text-emerald-400 border-emerald-500/40',
        EDITOR:     'bg-blue-500/15 text-blue-400 border-blue-500/40'
    };
    const cls = map[role] || 'bg-slate-500/15 text-slate-400 border-slate-500/40';
    return `<span class="text-[10px] font-black uppercase tracking-widest px-2 py-0.5 rounded border ${cls}">${role}</span>`;
}

async function loadStaffList() {
    const container = document.getElementById('staff-list');
    if (!container) return;
    container.innerHTML = "<p class='text-gray-500 text-sm animate-pulse'>Φόρτωση...</p>";
    try {
        const res = await authFetch(`${API}/api/admin/staff`);
        if (!res.ok) {
            const d = await res.json().catch(() => ({}));
            container.innerHTML = `<p class='text-rose-400 text-sm'>${d.error || 'Σφάλμα φόρτωσης.'}</p>`;
            return;
        }
        const staff = await res.json();
        renderStaffList(staff);
    } catch (e) {
        container.innerHTML = "<p class='text-rose-400 text-sm'>Σφάλμα σύνδεσης.</p>";
    }
}

function renderStaffList(staff) {
    const container = document.getElementById('staff-list');
    if (!container) return;
    const myUsername = getAdminUsername();

    if (!staff || staff.length === 0) {
        container.innerHTML = "<p class='text-gray-500 text-sm'>Δεν υπάρχουν λογαριασμοί.</p>";
        return;
    }

    container.innerHTML = staff.map(u => {
        const isMe = u.username === myUsername;
        const created = u.createdAt ? new Date(u.createdAt).toLocaleDateString('el-GR') : '';
        const safeName = String(u.username).replace(/'/g, "\\'");
        const roleOptions = STAFF_ROLES.map(r => `<option value="${r}" ${r === u.role ? 'selected' : ''}>${r}</option>`).join('');
        return `
            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-900/60 border border-white/10 rounded-xl p-4">
                <div class="flex items-center gap-3 flex-wrap">
                    <span class="text-white font-bold">${u.username}</span>
                    ${isMe ? '<span class="text-[10px] text-gray-500 font-bold uppercase">(εσύ)</span>' : ''}
                    ${staffRoleBadge(u.role)}
                    <span class="text-[11px] text-gray-500">${created}</span>
                </div>
                <div class="flex items-center gap-2 flex-wrap">
                    <select onchange="updateStaffRole('${u.id}', this.value)" ${isMe ? 'disabled' : ''}
                        class="input-field-admin bg-slate-900 text-xs font-bold py-1.5 ${isMe ? 'opacity-50 cursor-not-allowed' : ''}">
                        ${roleOptions}
                    </select>
                    <button onclick="openStaffEdit('${u.id}', 'username', '${safeName}')" class="px-3 py-1.5 rounded-lg font-bold bg-slate-800 text-gray-300 hover:text-white text-xs transition">✏️ Username</button>
                    <button onclick="openStaffEdit('${u.id}', 'password', '${safeName}')" class="px-3 py-1.5 rounded-lg font-bold bg-slate-800 text-amber-400 hover:text-amber-300 text-xs transition">🔑 Κωδικός</button>
                    <button onclick="deleteStaff('${u.id}', '${safeName}')" ${isMe ? 'disabled' : ''}
                        class="px-3 py-1.5 rounded-lg font-bold bg-rose-900/50 text-rose-400 hover:bg-rose-600 hover:text-white text-xs transition border border-rose-500/30 ${isMe ? 'opacity-30 cursor-not-allowed' : ''}">🗑️</button>
                </div>
            </div>
        `;
    }).join('');
}

async function createStaff() {
    const username = document.getElementById('staff-new-username').value.trim();
    const password = document.getElementById('staff-new-password').value;
    const role = document.getElementById('staff-new-role').value;
    const msg = document.getElementById('staff-create-msg');

    const show = (text, ok) => {
        msg.textContent = text;
        msg.className = `text-xs mt-3 ${ok ? 'text-emerald-400' : 'text-rose-400'}`;
        msg.classList.remove('hidden');
    };

    if (!username || !password) { show('Συμπλήρωσε username και password.', false); return; }

    try {
        const res = await authFetch(`${API}/api/admin/staff/create`, {
            method: 'POST',
            body: JSON.stringify({ username, password, role })
        });
        const data = await res.json();
        if (!res.ok) { show(data.error || 'Σφάλμα.', false); return; }
        show(data.message || 'Δημιουργήθηκε.', true);
        document.getElementById('staff-new-username').value = '';
        document.getElementById('staff-new-password').value = '';
        document.getElementById('staff-new-role').value = 'EDITOR';
        loadStaffList();
    } catch (e) {
        show('Σφάλμα σύνδεσης.', false);
    }
}

async function updateStaffRole(id, newRole) {
    try {
        const res = await authFetch(`${API}/api/admin/staff/update/${id}`, {
            method: 'POST',
            body: JSON.stringify({ role: newRole })
        });
        const data = await res.json();
        if (!res.ok) { alert(data.error || 'Σφάλμα αλλαγής ρόλου.'); }
        loadStaffList();
    } catch (e) {
        alert('Σφάλμα σύνδεσης.');
        loadStaffList();
    }
}

function openStaffEdit(id, field, username) {
    document.getElementById('staff-edit-id').value = id;
    document.getElementById('staff-edit-field').value = field;
    const title = document.getElementById('staff-edit-title');
    const label = document.getElementById('staff-edit-label');
    const input = document.getElementById('staff-edit-input');
    const msg = document.getElementById('staff-edit-msg');
    msg.classList.add('hidden');
    input.value = '';

    if (field === 'username') {
        title.textContent = `ΑΛΛΑΓΗ USERNAME — ${username}`;
        label.textContent = 'Νέο username';
        input.type = 'text';
        input.value = username;
    } else {
        title.textContent = `ΝΕΟΣ ΚΩΔΙΚΟΣ — ${username}`;
        label.textContent = 'Νέος κωδικός';
        input.type = 'password';
    }
    document.getElementById('staff-edit-modal').classList.replace('hidden', 'flex');
    setTimeout(() => input.focus(), 50);
}

function closeStaffEdit() {
    document.getElementById('staff-edit-modal').classList.replace('flex', 'hidden');
}

async function submitStaffEdit() {
    const id = document.getElementById('staff-edit-id').value;
    const field = document.getElementById('staff-edit-field').value;
    const value = document.getElementById('staff-edit-input').value;
    const msg = document.getElementById('staff-edit-msg');

    const show = (text, ok) => {
        msg.textContent = text;
        msg.className = `text-xs ${ok ? 'text-emerald-400' : 'text-rose-400'}`;
        msg.classList.remove('hidden');
    };

    if (field === 'password' && value.length < 1) { show('Δώσε νέο κωδικό.', false); return; }
    if (field === 'username' && !value.trim()) { show('Δώσε username.', false); return; }

    const body = (field === 'username') ? { username: value.trim() } : { newPassword: value };

    try {
        const res = await authFetch(`${API}/api/admin/staff/update/${id}`, {
            method: 'POST',
            body: JSON.stringify(body)
        });
        const data = await res.json();
        if (!res.ok) { show(data.error || 'Σφάλμα.', false); return; }
        closeStaffEdit();
        loadStaffList();
    } catch (e) {
        show('Σφάλμα σύνδεσης.', false);
    }
}

async function deleteStaff(id, username) {
    if (!confirm(`Σίγουρα θέλεις να διαγράψεις ΟΡΙΣΤΙΚΑ τον χρήστη "${username}";`)) return;
    try {
        const res = await authFetch(`${API}/api/admin/staff/delete/${id}`, { method: 'DELETE' });
        const data = await res.json();
        if (!res.ok) { alert(data.error || 'Σφάλμα διαγραφής.'); return; }
        loadStaffList();
    } catch (e) {
        alert('Σφάλμα σύνδεσης.');
    }
}
// ==========================================
// 📢 ANNOUNCEMENTS / POPUP-BANNER (μόνο SUPERADMIN)
// Διαχείριση των ανακοινώσεων του site
// ==========================================
const TARGET_PAGE_LABELS = { all: '🌐 Παντού', home: '🏠 Αρχική', 'couch-play': '🛋️ Couch Play' };
const DISMISS_MODE_LABELS = { once: '👁️ Μία φορά', every: '🔁 Κάθε φορά', interval: '🔢 Κάθε Χ επισκέψεις' };
const ANN_TYPE_META = {
    info:        { icon: '🔵', label: 'Info',        accent: '#3b82f6' },
    warning:     { icon: '🟡', label: 'Προσοχή',      accent: '#f59e0b' },
    celebration: { icon: '🟢', label: 'Πανηγυρικό',   accent: '#10b981' },
    urgent:      { icon: '🔴', label: 'Επείγον',      accent: '#e11d48' }
};
const ANN_FORMAT_LABELS = { modal: '🪟 Modal', banner: '📏 Banner' };
const ANN_POSITION_LABELS = { center: 'Κέντρο', 'top-left': 'Πάνω-Αρ.', 'top-right': 'Πάνω-Δεξ.', 'bottom-left': 'Κάτω-Αρ.', 'bottom-right': 'Κάτω-Δεξ.' };

let currentAnnouncementsList = []; // κρατάμε το τελευταίο fetch για edit/duplicate/preview χωρίς re-fetch

function isoToLocalInputValue(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    const pad = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function toggleAnnPositionField() {
    const format = document.getElementById('ann-format').value;
    const wrapper = document.getElementById('ann-position-wrapper');
    if (!wrapper) return;
    wrapper.classList.toggle('hidden', format === 'banner');
}

function toggleAnnIntervalFields() {
    const mode = document.getElementById('ann-dismiss').value;
    const wrapper = document.getElementById('ann-interval-wrapper');
    if (!wrapper) return;
    wrapper.classList.toggle('hidden', mode !== 'interval');
}

async function loadAnnouncementsList() {
    const container = document.getElementById('announcements-list');
    if (!container) return;
    container.innerHTML = "<p class='text-gray-500 text-sm animate-pulse'>Φόρτωση...</p>";
    try {
        const res = await authFetch(`${API}/api/admin/announcements`);
        if (!res.ok) {
            const d = await res.json().catch(() => ({}));
            container.innerHTML = `<p class='text-rose-400 text-sm'>${d.error || 'Σφάλμα φόρτωσης.'}</p>`;
            return;
        }
        const list = await res.json();
        currentAnnouncementsList = list;
        renderAnnouncementsList(list);
    } catch (e) {
        container.innerHTML = "<p class='text-rose-400 text-sm'>Σφάλμα σύνδεσης.</p>";
    }
}

function renderAnnouncementsList(list) {
    const container = document.getElementById('announcements-list');
    if (!container) return;

    if (!list || list.length === 0) {
        container.innerHTML = "<p class='text-gray-500 text-sm'>Δεν υπάρχουν ανακοινώσεις.</p>";
        return;
    }

    container.innerHTML = list.map(a => {
        const meta = ANN_TYPE_META[a.type] || ANN_TYPE_META.info;
        const statusBadge = a.isActive
            ? `<span class="text-[10px] font-black uppercase tracking-widest px-2 py-0.5 rounded-full" style="background:rgba(16,185,129,.15);color:#10b981;border:1px solid rgba(16,185,129,.3);">✅ ΕΝΕΡΓΗ</span>`
            : `<span class="text-[10px] font-black uppercase tracking-widest px-2 py-0.5 rounded-full" style="background:rgba(100,116,139,.15);color:#94a3b8;border:1px solid rgba(100,116,139,.3);">⚫ ΑΝΕΝΕΡΓΗ</span>`;
        const typeBadge = `<span class="text-[10px] font-bold uppercase tracking-widest px-2 py-0.5 rounded-full bg-slate-800 text-gray-300 border border-white/10">${meta.icon} ${meta.label}</span>`;
        const formatBadge = `<span class="text-[10px] font-bold uppercase tracking-widest px-2 py-0.5 rounded-full bg-slate-800 text-gray-400 border border-white/10">${ANN_FORMAT_LABELS[a.displayFormat] || a.displayFormat}</span>`;
        const targetBadge = `<span class="text-[10px] font-bold uppercase tracking-widest px-2 py-0.5 rounded-full bg-slate-800 text-gray-400 border border-white/10">${TARGET_PAGE_LABELS[a.targetPage] || a.targetPage}</span>`;
        const dismissBadge = `<span class="text-[10px] font-bold uppercase tracking-widest px-2 py-0.5 rounded-full bg-slate-800 text-gray-400 border border-white/10">${DISMISS_MODE_LABELS[a.dismissMode] || a.dismissMode}</span>`;
        const urgentBadge = a.forceShow ? `<span class="text-[10px] font-black uppercase tracking-widest px-2 py-0.5 rounded-full" style="background:rgba(225,29,72,.15);color:#fb7185;border:1px solid rgba(225,29,72,.3);">🚨 FORCE</span>` : '';
        const priorityBadge = a.priority ? `<span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-800 text-amber-400 border border-white/10">⭐ P${a.priority}</span>` : '';

        return `
            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-900/60 border border-white/10 rounded-xl p-4">
                <div class="flex-1 min-w-0">
                    <div class="flex items-center gap-2 flex-wrap mb-1.5">
                        ${statusBadge}${typeBadge}${formatBadge}${targetBadge}${dismissBadge}${urgentBadge}${priorityBadge}
                    </div>
                    ${a.title ? `<p class="text-white font-bold text-sm truncate">${a.title}</p>` : ''}
                    <p class="text-gray-400 text-xs truncate">${a.message}</p>
                </div>
                <div class="flex items-center gap-2 shrink-0">
                    <button onclick="duplicateAnnouncement('${a.id}')" class="px-3 py-1.5 rounded-lg font-bold bg-slate-800 text-gray-300 hover:text-white text-xs transition" title="Αντιγραφή">📋</button>
                    <button onclick="editAnnouncement('${a.id}')" class="px-3 py-1.5 rounded-lg font-bold bg-slate-800 text-gray-300 hover:text-white text-xs transition">✏️ Edit</button>
                    <button onclick="deleteAnnouncement('${a.id}')" class="px-3 py-1.5 rounded-lg font-bold bg-rose-900/50 text-rose-400 hover:bg-rose-600 hover:text-white text-xs transition border border-rose-500/30">🗑️</button>
                </div>
            </div>
        `;
    }).join('');
}

function findAnnouncementById(id) {
    return currentAnnouncementsList.find(a => a.id === id) || null;
}

function fillAnnouncementForm(a) {
    document.getElementById('ann-title').value = a.title || '';
    document.getElementById('ann-icon').value = a.icon || '';
    document.getElementById('ann-message').value = a.message || '';
    document.getElementById('ann-image-url').value = a.imageUrl || '';
    document.getElementById('ann-cta-text').value = a.ctaText || '';
    document.getElementById('ann-cta-link').value = a.ctaLink || '';
    document.getElementById('ann-type').value = a.type || 'info';
    document.getElementById('ann-format').value = a.displayFormat || 'modal';
    document.getElementById('ann-position').value = a.position || 'center';
    document.getElementById('ann-delay').value = (a.delaySeconds ?? 0);
    document.getElementById('ann-auto-dismiss').value = a.autoDismissSeconds || '';
    document.getElementById('ann-priority').value = (a.priority ?? 0);
    document.getElementById('ann-start-date').value = isoToLocalInputValue(a.startDate);
    document.getElementById('ann-end-date').value = isoToLocalInputValue(a.endDate);
    document.getElementById('ann-target').value = a.targetPage || 'all';
    document.getElementById('ann-dismiss').value = a.dismissMode || 'once';
    document.getElementById('ann-visit-interval').value = a.visitInterval || '';
    document.getElementById('ann-visit-interval-after-click').value = a.visitIntervalAfterClick || '';
    document.getElementById('ann-active').checked = a.isActive !== false;
    document.getElementById('ann-force-show').checked = !!a.forceShow;
    document.getElementById('ann-ack-text').value = a.ackButtonText || '';
    toggleAnnPositionField();
    toggleAnnIntervalFields();
}

function editAnnouncement(id) {
    const a = findAnnouncementById(id);
    if (!a) return;
    document.getElementById('ann-id').value = a.id;
    fillAnnouncementForm(a);
    document.getElementById('ann-form-title').innerText = '✏️ ΕΠΕΞΕΡΓΑΣΙΑ ΑΝΑΚΟΙΝΩΣΗΣ';
    document.getElementById('ann-form-title').classList.replace('text-emerald-400', 'text-amber-400');
    document.getElementById('ann-message').scrollIntoView({ behavior: 'smooth', block: 'center' });
}

function duplicateAnnouncement(id) {
    const a = findAnnouncementById(id);
    if (!a) return;
    document.getElementById('ann-id').value = ''; // κενό id -> θα δημιουργηθεί ΝΕΑ εγγραφή
    fillAnnouncementForm(a);
    document.getElementById('ann-form-title').innerText = '📋 ΑΝΤΙΓΡΑΦΟ ΑΝΑΚΟΙΝΩΣΗΣ';
    document.getElementById('ann-form-title').classList.replace('text-emerald-400', 'text-amber-400');
    document.getElementById('ann-message').scrollIntoView({ behavior: 'smooth', block: 'center' });
}

function clearAnnouncementForm() {
    document.getElementById('ann-id').value = '';
    fillAnnouncementForm({});
    document.getElementById('ann-form-title').innerText = '➕ ΝΕΑ ΑΝΑΚΟΙΝΩΣΗ';
    document.getElementById('ann-form-title').classList.replace('text-amber-400', 'text-emerald-400');
}

function getAnnouncementFormData() {
    return {
        id: document.getElementById('ann-id').value || null,
        title: document.getElementById('ann-title').value.trim(),
        message: document.getElementById('ann-message').value.trim(),
        icon: document.getElementById('ann-icon').value.trim(),
        imageUrl: document.getElementById('ann-image-url').value.trim(),
        ctaText: document.getElementById('ann-cta-text').value.trim(),
        ctaLink: document.getElementById('ann-cta-link').value.trim(),
        type: document.getElementById('ann-type').value,
        displayFormat: document.getElementById('ann-format').value,
        position: document.getElementById('ann-position').value,
        delaySeconds: document.getElementById('ann-delay').value,
        autoDismissSeconds: document.getElementById('ann-auto-dismiss').value || null,
        priority: document.getElementById('ann-priority').value,
        startDate: document.getElementById('ann-start-date').value ? new Date(document.getElementById('ann-start-date').value).toISOString() : null,
        endDate: document.getElementById('ann-end-date').value ? new Date(document.getElementById('ann-end-date').value).toISOString() : null,
        dismissMode: document.getElementById('ann-dismiss').value,
        visitInterval: document.getElementById('ann-visit-interval').value || null,
        visitIntervalAfterClick: document.getElementById('ann-visit-interval-after-click').value || null,
        forceShow: document.getElementById('ann-force-show').checked,
        ackButtonText: document.getElementById('ann-ack-text').value.trim(),
        isActive: document.getElementById('ann-active').checked,
        targetPage: document.getElementById('ann-target').value
    };
}

async function saveAnnouncement() {
    const payload = getAnnouncementFormData();
    if (!payload.message) return alert('Γράψε το κείμενο της ανακοίνωσης!');

    try {
        const res = await authFetch(`${API}/api/admin/announcements/save`, {
            method: 'POST',
            body: JSON.stringify(payload)
        });
        const data = await res.json();
        if (!res.ok) { alert(data.error || 'Σφάλμα αποθήκευσης.'); return; }
        clearAnnouncementForm();
        loadAnnouncementsList();
    } catch (e) {
        alert('Σφάλμα σύνδεσης.');
    }
}

async function deleteAnnouncement(id) {
    if (!confirm('⚠️ Σίγουρα θέλεις να διαγράψεις οριστικά αυτή την ανακοίνωση;')) return;
    try {
        const res = await authFetch(`${API}/api/admin/announcements/delete/${id}`, { method: 'DELETE' });
        const data = await res.json();
        if (!res.ok) { alert(data.error || 'Σφάλμα διαγραφής.'); return; }
        loadAnnouncementsList();
    } catch (e) {
        alert('Σφάλμα σύνδεσης.');
    }
}

// ── PREVIEW (χρησιμοποιεί ΤΙΣ ΤΡΕΧΟΥΣΕΣ τιμές της φόρμας, χωρίς να τις αποθηκεύει) ──
function previewAnnouncement() {
    const d = getAnnouncementFormData();
    if (!d.message) { alert('Γράψε πρώτα κείμενο για να δεις preview!'); return; }
    const meta = ANN_TYPE_META[d.type] || ANN_TYPE_META.info;
    const icon = d.icon || meta.icon;

    const ctaHtml = (d.ctaText && d.ctaLink)
        ? `<a href="${d.ctaLink}" target="_blank" style="display:block;margin-top:.75rem;padding:.65rem 1rem;background:${meta.accent};color:#fff;font-weight:800;font-size:.8rem;text-align:center;border-radius:.6rem;text-decoration:none;">${d.ctaText}</a>`
        : '';
    const imgHtml = d.imageUrl
        ? `<img src="${d.imageUrl}" style="width:100%;border-radius:.6rem;margin-bottom:.75rem;max-height:160px;object-fit:cover;">`
        : '';
    const titleHtml = d.title ? `<div style="font-weight:900;font-size:1.05rem;color:#fff;margin-bottom:.35rem;">${d.title}</div>` : '';
    const isCornerPos = d.position && d.position !== 'center';
    const ackHtml = (!isCornerPos && d.ackButtonText)
        ? `<button type="button" style="width:100%;margin-top:1rem;padding:.65rem 1rem;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.12);color:#fff;font-weight:800;font-size:.75rem;text-transform:uppercase;letter-spacing:.04em;border-radius:.6rem;cursor:default;">${d.ackButtonText}</button>`
        : '';

    let html;
    if (d.displayFormat === 'banner') {
        html = `
            <div style="background:rgba(5,15,34,.98);border:1px solid ${meta.accent}55;border-radius:.9rem;padding:1rem 1.25rem;display:flex;align-items:center;gap:.75rem;box-shadow:0 10px 40px rgba(0,0,0,.5);">
                <span style="font-size:1.4rem;">${icon}</span>
                <div style="flex:1;color:#fff;font-size:.9rem;">${titleHtml}${d.message}</div>
            </div>
            <p style="text-align:center;color:#64748b;font-size:.7rem;margin-top:.5rem;text-transform:uppercase;letter-spacing:.05em;">Banner — εμφανίζεται πάνω στη σελίδα</p>
        `;
    } else {
        html = `
            <div style="background:rgba(5,15,34,.98);border:1px solid ${meta.accent}66;border-radius:1.1rem;padding:1.5rem;text-align:center;box-shadow:0 0 40px ${meta.accent}22, 0 20px 50px rgba(0,0,0,.6);">
                <div style="font-size:2.2rem;margin-bottom:.5rem;">${icon}</div>
                ${imgHtml}
                ${titleHtml}
                <div style="color:#e5e7eb;font-size:.9rem;line-height:1.5;">${d.message}</div>
                ${ctaHtml}
                ${ackHtml}
                <div style="margin-top:1rem;padding-top:.4rem;border-top:1px solid rgba(255,255,255,.08);color:#64748b;font-size:.65rem;text-transform:uppercase;letter-spacing:.05em;">Θέση: ${ANN_POSITION_LABELS[d.position] || d.position}${(!isCornerPos && !d.ackButtonText) ? ' · Μόνο το Χ (χωρίς κουμπί)' : ''}</div>
            </div>
        `;
    }

    document.getElementById('ann-preview-content').innerHTML = html;
    document.getElementById('ann-preview-modal').classList.replace('hidden', 'flex');
}

function closeAnnPreview() {
    document.getElementById('ann-preview-modal').classList.replace('flex', 'hidden');
}
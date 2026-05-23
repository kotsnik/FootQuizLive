let players = { p1: { name: "", score: 0, color: '#3b82f6', x2Used: false }, p2: { name: "", score: 0, color: '#ef4444', x2Used: false } }; 
let currentTurn = 'p1', clickedButton = null, quizData = null, currentQuestion = null, selectedQuizFile = ""; 
let totalQuestions = 0, answeredQuestions = 0, isPenaltyMode = false, penaltyIndex = 0, penaltyP1Correct = null, penaltyP2Correct = null;
let top5Found = [false, false, false, false, false], top5Mistakes = 0, top5CorrectCount = 0;
let isX2Active = false;
let tpFoundCount = 0;
let tpFoundList = [];

const sfxClick = new Audio('sounds/click.mp3');
const sfxCorrect = new Audio('sounds/correct.MP3'); 
const sfxWrong = new Audio('sounds/wrong.mp3');
const sfxX2 = new Audio('sounds/x2.wav');
const sfxWin = new Audio('sounds/win.mp3');

sfxCorrect.volume = 0.6;
sfxWrong.volume = 0.4;

document.addEventListener("DOMContentLoaded", loadQuizMenu);

async function loadQuizMenu() {
    if (!sessionStorage.getItem('hasSeenDiscord')) {
        document.getElementById('discord-modal').classList.replace('hidden', 'flex');
        sessionStorage.setItem('hasSeenDiscord', 'true');
    }

    try {
        const response = await fetch('data/quiz-index.json');
        const quizList = await response.json();
        const container = document.getElementById('menu-container');
        container.innerHTML = ""; 

        const themes = {
            "default": { border: "border-emerald-500 hover:border-yellow-400", text: "text-emerald-400", glow: "" },
            "red":     { border: "border-red-600 hover:border-red-400", text: "text-red-500", glow: "bg-red-900/30 shadow-[0_0_15px_rgba(220,38,38,0.5)]" },
            "orange":  { border: "border-orange-500 hover:border-orange-300", text: "text-orange-500", glow: "bg-orange-900/30 shadow-[0_0_15px_rgba(249,115,22,0.5)]" },
            "blue":    { border: "border-blue-500 hover:border-blue-300", text: "text-blue-400", glow: "bg-blue-900/30 shadow-[0_0_15px_rgba(59,130,246,0.5)]" },
            "gold":    { border: "border-yellow-500 hover:border-yellow-300", text: "text-yellow-400", glow: "bg-yellow-900/30 shadow-[0_0_15px_rgba(234,179,8,0.5)]" },
            "white":   { border: "border-gray-300 hover:border-white", text: "text-white", glow: "bg-white/10 shadow-[0_0_15px_rgba(255,255,255,0.4)]" }
        };

        quizList.forEach(quiz => {
            const activeTheme = themes[quiz.theme] || themes["default"];
            const logoHtml = quiz.logo ? `<img src="${quiz.logo}" alt="Logo" class="w-14 h-14 object-contain mr-4 shrink-0">` : "";

            container.innerHTML += `
                <button onclick="selectQuiz('${quiz.file}')" class="flex justify-between items-center glass-panel border-2 ${activeTheme.border} ${activeTheme.glow} transition p-4 mb-4 w-full">
                    <div class="flex items-center text-left flex-1 pr-4">
                        ${logoHtml}
                        <span class="text-xl font-bold text-white leading-tight">${quiz.title}</span>
                    </div>
                    <span class="${activeTheme.text} font-black shrink-0">PLAY →</span>
                </button>
            `;
        });
    } catch (error) { 
        console.error("Index not found", error); 
    }
}

function goToPage(pageId) {
    if (pageId !== 'page-winner') {
        sfxWin.pause();
        sfxWin.currentTime = 0;
    }
    window.location.hash = pageId;

    document.querySelectorAll('.page-section').forEach(s => s.classList.remove('active'));
    
    const targetPage = document.getElementById(pageId);
    if (targetPage) {
        targetPage.classList.add('active');
    }
}

function selectQuiz(fileName) { 
    selectedQuizFile = fileName; 
    goToPage('page-names'); 
}

async function initGame() {
    players.p1.name = document.getElementById('p1-input').value.trim() || "P1";
    players.p2.name = document.getElementById('p2-input').value.trim() || "P2";
    document.getElementById('board-p1-name').innerText = players.p1.name;
    document.getElementById('board-p2-name').innerText = players.p2.name;
    players.p1.score = 0; players.p2.score = 0; 
    document.getElementById('score-1').innerText = "0"; 
    document.getElementById('score-2').innerText = "0";
    
    currentTurn = 'p1'; answeredQuestions = 0; isPenaltyMode = false; penaltyIndex = 0;
    players.p1.x2Used = false;
    players.p2.x2Used = false;
    isX2Active = false;
    document.getElementById('regular-board').classList.remove('hidden'); 
    document.getElementById('penalty-board').classList.remove('flex'); 
    document.getElementById('penalty-board').classList.add('hidden');

    try {
        // ANTI-CHEAT URL: Ζητάμε τα δεδομένα από τη βάση
        const response = await fetch('http://localhost:5000/api/quiz/' + selectedQuizFile); 
                       
        if (!response.ok) throw new Error("Δεν βρέθηκε το επεισόδιο στη βάση");
        
        quizData = await response.json();
        document.getElementById('quiz-main-title').innerText = quizData.quizTitle;
        buildTable(); 
        updateTurnUI(); 
        goToPage('page-game');
    } catch (error) { 
        console.error(error);
        alert(`Σφάλμα φόρτωσης επεισοδίου από το server!`); 
        goToPage('page-select'); 
    }
}

function confirmExitGame() { 
    if (confirm("Είσαι σίγουρος;")) goToPage('page-select'); 
}

function buildTable() {
    const tbody = document.getElementById('quiz-table-body'); 
    tbody.innerHTML = ""; 
    totalQuestions = 0; 
    quizData.categories.forEach(cat => {
        const categoryLogo = cat.logo ? cat.logo : '⚽';
        let row = `<tr class="border-b border-emerald-500/30">
            <td class="p-3 md:p-6 text-left flex items-center gap-4 text-white uppercase">
                <div class="flex-shrink-0 w-10 h-10 bg-emerald-500/10 rounded-xl flex items-center justify-center border border-emerald-500/20 shadow-inner">
                    <span class="text-2xl drop-shadow-md">${categoryLogo}</span>
                </div>
                <span class="font-black tracking-wider">${cat.name}</span>
            </td>`;
        for (let i = 1; i <= 3; i++) {
            let q = cat.questions.find(qu => qu.level === i);
            if (q) { 
                totalQuestions++; 
                row += `<td class="p-2 md:p-4"><button class="btn-points" onclick="openQ(this, '${cat.name}', ${i})">${q.points}</button></td>`; 
            } else { 
                row += `<td class="p-2 md:p-4"></td>`; 
            }
        }
        row += `</tr>`; 
        tbody.innerHTML += row;
    });
}

// 🔒 Η ΝΕΑ ΣΥΝΑΡΤΗΣΗ ΓΙΑ ΤΟ ANTI-CHEAT (Τραβάει τις απαντήσεις κρυφά στο κλικ)
async function openQ(btn, catName, lvl) {
    clickedButton = btn; 
    currentQuestion = quizData.categories.find(c => c.name === catName).questions.find(q => q.level === lvl);
    
    try {
        const response = await fetch('http://localhost:5000/api/quiz/validate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ questionId: currentQuestion.id, playerAnswer: "INIT" })
        });
        const data = await response.json();
        
        // "Κουμπώνουμε" τις απαντήσεις πάνω στην ερώτηση ΜΟΝΟ τώρα που άνοιξε!
        currentQuestion.correctAnswers = data.correctAnswers || [];
        currentQuestion.correctAnswer = currentQuestion.correctAnswers[0] || "";
        currentQuestion.answerImage = data.answerImage;
        
        if (currentQuestion.type === 'multiple_choice' && currentQuestion.options) {
            currentQuestion.correctIndex = currentQuestion.options.findIndex(opt => opt === currentQuestion.correctAnswer);
        }
    } catch (e) {
        console.error("Σφάλμα Anti-Cheat:", e);
    }

    document.getElementById('modal-category').innerText = `${catName} - ${currentQuestion.points} ΠΟΝΤΟΙ`;
    document.getElementById('modal-question-text').innerHTML = currentQuestion.questionText;
    document.getElementById('modal-cancel-btn').classList.remove('hidden'); 
    
    ['type-standard', 'judge-section', 'type-higher-lower', 'auto-result-section', 'type-top-5', 'type-multiple-choice', 'type-who-am-i', 'type-50-50','type-three-peat'].forEach(id => {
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
    else if (currentQuestion.type === 'top_5') { 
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
        document.getElementById('whoami-input').value = ""; 
        document.getElementById('correct-answer-text').innerText = currentQuestion.correctAnswer; 
        document.getElementById('type-who-am-i').classList.replace('hidden', 'flex'); 
    } 
    else if (currentQuestion.type === 'club_combo') {
        document.getElementById('answer-input').value = ""; 
        document.getElementById('correct-answer-text').innerText = currentQuestion.correctAnswer; 
        document.getElementById('type-standard').classList.replace('hidden', 'flex');
        document.getElementById('clubcombo-warning-modal').classList.replace('hidden', 'flex');            
    }
    else if (currentQuestion.type === 'three_peat') { 
        resetThreePeat(); 
        document.getElementById('type-three-peat').classList.replace('hidden', 'flex'); 
    }
    else { 
        document.getElementById('answer-input').value = ""; 
        document.getElementById('correct-answer-text').innerText = currentQuestion.correctAnswer; 
        document.getElementById('type-standard').classList.replace('hidden', 'flex'); 
    }
    
    document.getElementById('question-modal').classList.replace('hidden', 'flex');
}

function cancelQuestion() { 
    document.getElementById('question-modal').classList.replace('flex', 'hidden'); 
    clickedButton = null; 
}

function revealAnswer() { 
    document.getElementById('type-standard').classList.replace('flex', 'hidden'); 
    document.getElementById('judge-section').classList.replace('hidden', 'flex'); 

    if (currentQuestion.answerImage) {
        document.getElementById('modal-image').src = currentQuestion.answerImage;
        document.getElementById('modal-image-container').classList.replace('hidden', 'flex');
    }
}        

function revealWhoAmIAnswer() { 
    document.getElementById('type-who-am-i').classList.replace('flex', 'hidden'); 
    document.getElementById('judge-section').classList.replace('hidden', 'flex'); 
}

function answerQuestion(isCorrect) { 
    if (isCorrect) { 
        sfxCorrect.currentTime = 0;
        if (localStorage.getItem("footQuiz_muted") !== "true") sfxCorrect.play().catch(e => console.log(e));
        updateScore(currentQuestion.points); 
    } else {
        sfxWrong.currentTime = 0;
        if (localStorage.getItem("footQuiz_muted") !== "true") sfxWrong.play().catch(e => console.log(e));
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

function showAutoResult(isCorrect, correctAnswerText) {
    document.getElementById('modal-cancel-btn').classList.add('hidden');
    document.getElementById('auto-result-section').classList.replace('hidden', 'flex');
    document.getElementById('auto-correct-answer').innerText = correctAnswerText;
    
    if (isCorrect) {
        if (localStorage.getItem("footQuiz_muted") !== "true") sfxCorrect.play();
        document.getElementById('auto-result-message').innerText = "ΣΩΣΤΟ! ✅"; 
        document.getElementById('auto-result-message').className = "text-4xl font-black mb-4 text-emerald-400";
        if(!isPenaltyMode) updateScore(currentQuestion.points); 
        else { if(currentTurn === 'p1') penaltyP1Correct = true; else penaltyP2Correct = true; }
    } else {
        if (localStorage.getItem("footQuiz_muted") !== "true") sfxWrong.play();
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
    document.getElementById('top5-input').value = "";
    
    for(let i=0; i<5; i++) { 
        let s = document.querySelector(`#slot-${i} span`); 
        s.classList.add('hidden'); 
        s.classList.remove('text-rose-400', 'text-emerald-400', 'text-white'); 
    }
    document.getElementById('top5-warning-modal').classList.remove('hidden');
}

function guessTop5() {
    let guess = document.getElementById('top5-input').value.trim().toLowerCase(); 
    document.getElementById('top5-input').value = ""; 
    if(guess === "") return;
    
    let foundIndex = -1;
    for(let i=0; i<currentQuestion.correctAnswers.length; i++) { 
        let isMatch = Array.isArray(currentQuestion.correctAnswers[i]) 
            ? currentQuestion.correctAnswers[i].some(ans => ans.toLowerCase() === guess)
            : currentQuestion.correctAnswers[i].toLowerCase() === guess;

        if(!top5Found[i] && isMatch) { 
            foundIndex = i; 
            break; 
        } 
    }
    
    if(foundIndex !== -1) {
        top5Found[foundIndex] = true; 
        top5CorrectCount++;
        document.getElementById('top5-found-text').innerText = `Βρέθηκαν: ${top5CorrectCount}/5`;
        
        let slot = document.querySelector(`#slot-${foundIndex} span`); 
        let displayName = Array.isArray(currentQuestion.correctAnswers[foundIndex]) ? currentQuestion.correctAnswers[foundIndex][0] : currentQuestion.correctAnswers[foundIndex];
        slot.innerText = displayName; 
        slot.classList.remove('hidden', 'text-white', 'text-rose-400'); 
        slot.classList.add('text-emerald-400');
        
        sfxCorrect.currentTime = 0;
        if (localStorage.getItem("footQuiz_muted") !== "true") sfxCorrect.play().catch(e => console.log(e));
        
        if(top5CorrectCount === 5) endGameTop5();
    } else {
        top5Mistakes++; 
        document.getElementById('top5-lives-text').innerText = `Λάθη: ${top5Mistakes}/1`;
        
        sfxWrong.currentTime = 0;
        if (localStorage.getItem("footQuiz_muted") !== "true") sfxWrong.play().catch(e => console.log(e));
        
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
            let slot = document.querySelector(`#slot-${i} span`); 
            let displayName = Array.isArray(currentQuestion.correctAnswers[i]) ? currentQuestion.correctAnswers[i][0] : currentQuestion.correctAnswers[i];
            slot.innerText = displayName; 
            slot.classList.remove('hidden', 'text-white', 'text-emerald-400'); 
            slot.classList.add('text-rose-400'); 
        } 
    }
}

function takePenalty() {
    document.getElementById('modal-image-container').classList.replace('flex', 'hidden');
    document.getElementById('modal-image-container').classList.add('hidden'); 
    document.getElementById('modal-image').src = '';

    if (!quizData.penalties || quizData.penalties.length === 0) {
        quizData.penalties = [
            { questionText: "Ποιος παίκτης έχει τα περισσότερα Μουντιάλ;", options: ["Πελέ", "Μαραντόνα"], correctIndex: 0 },
            { questionText: "Ποια ομάδα έχει τα περισσότερα πρωταθλήματα Αγγλίας;", options: ["Μάντσεστερ Γ.", "Λίβερπουλ"], correctIndex: 0 }
        ];
    }

    currentQuestion = quizData.penalties[penaltyIndex % quizData.penalties.length];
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
}

function guess5050(idx) { 
    document.getElementById('type-50-50').classList.replace('flex', 'hidden'); 
    showAutoResult(idx === currentQuestion.correctIndex, currentQuestion.options[currentQuestion.correctIndex]); 
    penaltyIndex++; 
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
    sfxWin.currentTime = 0;
    if (localStorage.getItem("footQuiz_muted") !== "true") sfxWin.play().catch(e => console.log(e));

    document.getElementById('winner-name-display').innerText = name;
    document.getElementById('winner-score-display').innerText = finalScoreText;
    
    goToPage('page-winner');

    setTimeout(() => {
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

document.getElementById('answer-input').addEventListener('keypress', function (e) { if (e.key === 'Enter' && !document.getElementById('type-standard').classList.contains('hidden')) revealAnswer(); });
document.getElementById('top5-input').addEventListener('keypress', function (e) { if (e.key === 'Enter' && !document.getElementById('top5-input-area').classList.contains('hidden')) guessTop5(); });
document.getElementById('whoami-input').addEventListener('keypress', function (e) { if (e.key === 'Enter' && !document.getElementById('type-who-am-i').classList.contains('hidden')) revealWhoAmIAnswer(); });
document.getElementById('tp-input').addEventListener('keypress', function (e) { 
    if (e.key === 'Enter' && !document.getElementById('type-three-peat').classList.contains('hidden')) guessThreePeat(); 
});
document.addEventListener('click', function(event) {
    if (event.target.closest('button') || event.target.closest('a')) {
        if (localStorage.getItem("footQuiz_muted") !== "true") {
            let clickClone = sfxClick.cloneNode();
            clickClone.volume = 0.4;
            clickClone.play().catch(e => console.log("Αναμονή για ήχο..."));
        }
    }
});

function activateX2() {
    if (players[currentTurn].x2Used && !isX2Active) return; 

    const btnX2 = document.getElementById('btn-x2');

    if (!isX2Active) {
        isX2Active = true;
        if (localStorage.getItem("footQuiz_muted") !== "true") sfxX2.play();
        btnX2.classList.replace('bg-purple-600', 'bg-yellow-500');
        btnX2.classList.replace('border-purple-800', 'border-yellow-700');
    } else {
        isX2Active = false;
        if (localStorage.getItem("footQuiz_muted") !== "true") sfxClick.play(); 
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
    document.getElementById('tp-input').value = "";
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
    let guess = document.getElementById('tp-input').value.trim().toLowerCase();
    document.getElementById('tp-input').value = "";
    if (guess === "") return;

    let matchedArray = currentQuestion.correctAnswers.find(arr => 
        Array.isArray(arr) ? arr.some(v => v.toLowerCase() === guess) : arr.toLowerCase() === guess
    );

    if (matchedArray) {
        let primaryName = Array.isArray(matchedArray) ? matchedArray[0] : matchedArray; 
        let isAlreadyFound = tpFoundList.includes(primaryName);

        if (!isAlreadyFound) {
            tpFoundList.push(primaryName);
            
            let slot = document.getElementById(`tp-slot-${tpFoundCount}`);
            slot.innerText = primaryName.toUpperCase(); 
            slot.classList.replace('bg-black/40', 'bg-emerald-900/60');
            slot.classList.replace('border-emerald-500', 'border-yellow-400');
            
            tpFoundCount++;
            
            sfxCorrect.currentTime = 0;
            if (localStorage.getItem("footQuiz_muted") !== "true") sfxCorrect.play().catch(e=>console.log(e));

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
    if (localStorage.getItem("footQuiz_muted") !== "true") sfxWrong.play().catch(e=>console.log(e));
    
    document.getElementById('modal-cancel-btn').classList.add('hidden');
    document.getElementById('tp-input-area').classList.add('hidden');
    
    let missedAnswers = currentQuestion.correctAnswers
        .map(arr => Array.isArray(arr) ? arr[0] : arr) 
        .filter(primaryName => !tpFoundList.includes(primaryName)); 
    
    let missedHtml = missedAnswers.map(ans => `<span class="bg-gray-800 text-rose-400 px-3 py-1 rounded border border-rose-500/50 font-bold">${ans}</span>`).join('');
    document.getElementById('tp-missed-list').innerHTML = missedHtml;
    
    document.getElementById('tp-game-over').classList.replace('hidden', 'flex');
}

window.closeThreePeatWarning = function() {
    document.getElementById('threepeat-warning-modal').classList.add('hidden');
    document.getElementById('tp-input').focus(); 
};  
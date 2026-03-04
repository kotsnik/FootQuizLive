// Κάνουμε import τα εργαλεία του Firebase (Προσθέσαμε το 'get' για να ψάχνουμε δωμάτια)
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";
import { getDatabase, ref, push, set, get, onValue, onDisconnect, remove, update  } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-database.js";

// Το Firebase Config σου
const firebaseConfig = {
    apiKey: "AIzaSyDEt-TuNH1BGbtd4dPqmXhDmrv0OCweenk",
    authDomain: "foot-quiz-1602c.firebaseapp.com",
    databaseURL: "https://foot-quiz-1602c-default-rtdb.europe-west1.firebasedatabase.app",
    projectId: "foot-quiz-1602c",
    storageBucket: "foot-quiz-1602c.firebasestorage.app",
    messagingSenderId: "420880908240",
    appId: "1:420880908240:web:9d9f5d6eec1626f39b03d5",
    measurementId: "G-T3LMGB6YFP"
};

// Αρχικοποίηση
const app = initializeApp(firebaseConfig);
const db = getDatabase(app);

// DOM Elements (Τα στοιχεία του HTML)
const playerNameInput = document.getElementById("playerName");
const actionButtons = document.getElementById("action-buttons");
const createLobbyBtn = document.getElementById("createLobbyBtn");
const joinLobbyBtn = document.getElementById("joinLobbyBtn");
const roomCodeInput = document.getElementById("roomCodeInput");

const lobbyWaitingArea = document.getElementById("lobby-waiting-area");
const displayRoomCode = document.getElementById("displayRoomCode");
const playersList = document.getElementById("playersList");
const playerCount = document.getElementById("playerCount");
const startGameBtn = document.getElementById("startGameBtn");
const waitingMessage = document.getElementById("waitingMessage");

// Μεταβλητές Παιχνιδιού
let currentRoomCode = null;
let myPlayerRef = null;
let isHost = false;

// Συνάρτηση για δημιουργία τυχαίου κωδικού (π.χ. K7B9X)
function generateRoomCode() {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    let result = '';
    for (let i = 0; i < 5; i++) {
        result += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return result;
}

// --------------------------------------------------------
// 1. ΛΟΓΙΚΗ CREATE LOBBY (HOST)
// --------------------------------------------------------
createLobbyBtn.addEventListener("click", async () => {
    let name = playerNameInput.value.trim();
    if (name === "") {
        name = "Player-" + Math.floor(Math.random() * 10000);
    }
    // Φτιάχνουμε κωδικό και τον ορίζουμε ως Host
    currentRoomCode = generateRoomCode();
    isHost = true;

    // Δημιουργούμε το δωμάτιο στη βάση
    const roomRef = ref(db, `rooms/${currentRoomCode}`);
    await set(roomRef, {
        gameState: "waiting", // Το παιχνίδι είναι στην αναμονή
        createdAt: Date.now()
    });

    // Βάζουμε τον παίκτη μέσα στο δωμάτιο
    const playersRef = ref(db, `rooms/${currentRoomCode}/players`);
    myPlayerRef = push(playersRef);
    onDisconnect(myPlayerRef).remove(); // Αν κλείσει την καρτέλα, φεύγει

    await set(myPlayerRef, {
        name: name,
        isHost: true
    });

    // Αλλάζουμε την οθόνη
    showWaitingArea(currentRoomCode);
    startGameBtn.classList.remove("hidden"); // Εμφανίζουμε το START μόνο στον Host
});

// --------------------------------------------------------
// 2. ΛΟΓΙΚΗ JOIN LOBBY (PLAYER)
// --------------------------------------------------------
joinLobbyBtn.addEventListener("click", async () => {
   let name = playerNameInput.value.trim(); // Ξανά, 'let name' αντί για 'const name'
    const code = roomCodeInput.value.trim().toUpperCase();
    
    // Αν δεν έβαλε όνομα, του δίνουμε ένα τυχαίο
    if (name === "") {
        name = "Player-" + Math.floor(Math.random() * 10000);
    }
    
    if (code === "") return alert("Βάλε τον κωδικό του δωματίου για να μπεις!");
    // Ελέγχουμε αν υπάρχει το δωμάτιο στη βάση
    const roomRef = ref(db, `rooms/${code}`);
    const snapshot = await get(roomRef);

    if (snapshot.exists()) {
        const roomData = snapshot.val();
        
        if (roomData.gameState !== "waiting") {
            return alert("Αυτό το παιχνίδι έχει ήδη ξεκινήσει!");
        }

        currentRoomCode = code;
        isHost = false;

        // Βάζουμε τον παίκτη στο δωμάτιο
        const playersRef = ref(db, `rooms/${currentRoomCode}/players`);
        myPlayerRef = push(playersRef);
        onDisconnect(myPlayerRef).remove();

        await set(myPlayerRef, {
            name: name,
            isHost: false
        });

        // Αλλάζουμε την οθόνη
        showWaitingArea(currentRoomCode);
        waitingMessage.classList.remove("hidden"); // Δείχνουμε το "Περιμένουμε τον Host..."

    } else {
        alert("Δεν βρέθηκε δωμάτιο με αυτόν τον κωδικό. Τσέκαρε το ξανά!");
    }
});

// --------------------------------------------------------
// 3. UI ΚΑΙ LIVE ΕΝΗΜΕΡΩΣΗ ΠΑΙΚΤΩΝ
// --------------------------------------------------------
function showWaitingArea(code) {
    // Κρύβουμε ΟΛΟ το div του ονόματος (και τα κενά του)
    document.getElementById("name-container").classList.add("hidden"); 
    actionButtons.classList.add("hidden");
    
    // Εμφανίζουμε το Lobby
    lobbyWaitingArea.classList.remove("hidden");
    displayRoomCode.innerText = code;

    // Ξεκινάμε να "ακούμε" ζωντανά ποιοι μπαίνουν στο δωμάτιο
    listenToPlayers(code);

    listenToGameState(code);
}

function listenToPlayers(code) {
    const playersRef = ref(db, `rooms/${code}/players`);
    
    onValue(playersRef, (snapshot) => {
        playersList.innerHTML = '';
        let count = 0;

        if (snapshot.exists()) {
            const players = snapshot.val();
            
            for (const key in players) {
                count++;
                const p = players[key];
                
                const li = document.createElement("li");
                li.className = "bg-blue-800/60 p-2 rounded-lg text-yellow-300 font-bold tracking-wide";
                // Αν είναι Host βάζουμε μια κορώνα δίπλα στο όνομά του!
                li.innerText = p.name + (p.isHost ? " 👑" : ""); 
                playersList.appendChild(li);
            }
        }
        playerCount.innerText = count;
    });
}

// --------------------------------------------------------
// 4. ΑΥΤΟΜΑΤΗ ΑΝΑΓΝΩΡΙΣΗ LINK (DIRECT INVITE)
// --------------------------------------------------------
window.addEventListener("DOMContentLoaded", () => {
    // Ψάχνουμε το URL για το κομμάτι "?room=..."
    const urlParams = new URLSearchParams(window.location.search);
    const roomFromUrl = urlParams.get('room');

    if (roomFromUrl) {
        // Αν υπάρχει κωδικός στο link, τον γράφουμε αυτόματα στο input
        roomCodeInput.value = roomFromUrl.toUpperCase();
        
        // Κάνουμε αυτόματα focus στο πεδίο του Ονόματος για να είναι έτοιμος ο παίκτης!
        playerNameInput.focus();
    }
});

const copyLinkBtn = document.getElementById("copyLinkBtn");

if (copyLinkBtn) {
    copyLinkBtn.addEventListener("click", () => {
        // Φτιάχνουμε το πλήρες link
        const inviteLink = `${window.location.origin}${window.location.pathname}?room=${currentRoomCode}`;
        
        // Το αντιγράφουμε στο πρόχειρο (clipboard) του παίκτη
        navigator.clipboard.writeText(inviteLink).then(() => {
            // Αλλάζουμε το κείμενο για 2 δευτερόλεπτα για να καταλάβει ότι έγινε
            const originalText = copyLinkBtn.innerHTML;
            copyLinkBtn.innerHTML = "✅ Αντιγράφηκε!";
            setTimeout(() => { copyLinkBtn.innerHTML = originalText; }, 2000);
        });
    });
}

// --------------------------------------------------------
// 5. ΛΟΓΙΚΗ ΕΞΥΠΝΟΥ ΚΟΥΜΠΙΟΥ "ΠΙΣΩ"
// --------------------------------------------------------
const backBtn = document.getElementById("backBtn");

backBtn.addEventListener("click", async () => {
    // Ελέγχουμε αν είμαστε μέσα στο Lobby (δηλαδή αν το μαύρο κουτί ΕΙΝΑΙ ορατό)
    if (!lobbyWaitingArea.classList.contains("hidden")) {
        
        // 1. Διαγράφουμε τον παίκτη (ή το δωμάτιο) από τη Firebase
        if (myPlayerRef) {
            await remove(myPlayerRef); // Σβήνει τον εαυτό του
            
            // Αν είναι Host και βγει, διαγράφουμε όλο το δωμάτιο για να μην μείνει "φάντασμα"
            if (isHost && currentRoomCode) {
                const roomRef = ref(db, `rooms/${currentRoomCode}`);
                await remove(roomRef);
            }
        }

        // 2. Επαναφορά μεταβλητών
        currentRoomCode = null;
        isHost = false;
        myPlayerRef = null;

        // 3. Εμφανίζουμε ξανά την αρχική οθόνη του Multiplayer
        lobbyWaitingArea.classList.add("hidden");
        document.getElementById("name-container").classList.remove("hidden");
        actionButtons.classList.remove("hidden");
        
    } else {
        // Αν είμαστε στα κουμπιά Create/Join, πάμε στο κεντρικό μενού του παιχνιδιού
        window.location.href = "index.html"; // Σιγουρέψου ότι αυτό είναι το σωστό όνομα του αρχικού μενού!
    }
});

// --------------------------------------------------------
// 6. ΕΝΑΡΞΗ ΠΑΙΧΝΙΔΙΟΥ ΚΑΙ ΣΥΓΧΡΟΝΙΣΜΟΣ ΟΘΟΝΩΝ
// --------------------------------------------------------
const gameScreen = document.getElementById("game-screen");

// Ο Host πατάει το START GAME
startGameBtn.addEventListener("click", async () => {
    if (isHost && currentRoomCode) {
        const roomRef = ref(db, `rooms/${currentRoomCode}`);
        // Αλλάζουμε την κατάσταση του παιχνιδιού στη βάση
        await update(roomRef, {
            gameState: "playing"
        });
    }
});

// Συνάρτηση που "ακούει" το δωμάτιο για να δει πότε ξεκινάει
function listenToGameState(code) {
    const roomRef = ref(db, `rooms/${code}`);
    
    onValue(roomRef, (snapshot) => {
        if (snapshot.exists()) {
            const roomData = snapshot.val();
            
            // Αν το παιχνίδι ξεκίνησε, αλλάζουμε οθόνη σε ΟΛΟΥΣ τους παίκτες ταυτόχρονα!
            if (roomData.gameState === "playing") {
                // Κρύβουμε το Lobby (και τους τίτλους αν θέλουμε)
                lobbyWaitingArea.classList.add("hidden");
                // Μπορούμε να κρύψουμε και το Logo για να έχουμε χώρο
                document.querySelector("img[alt='FootQuiz Logo']").classList.add("hidden");
                
                // Εμφανίζουμε το Ταμπλό του παιχνιδιού
                gameScreen.classList.remove("hidden");
                gameScreen.classList.add("flex"); // Tailwind class για σωστή στοίχιση
            }
        }
    });
}
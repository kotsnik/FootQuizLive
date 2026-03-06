// sound.js - Διαχειρίζεται το Mute σε όλες τις σελίδες

document.addEventListener("DOMContentLoaded", () => {
    const muteBtn = document.getElementById("globalMuteBtn");
    const bgMusic = document.getElementById("bgMusic"); // Αν έχεις background μουσική
    
    if (!muteBtn) return;

    // Διαβάζουμε τι είχε επιλέξει ο παίκτης την τελευταία φορά
    let isMuted = localStorage.getItem("footQuiz_muted") === "true";
    
    // Αλλάζουμε το εικονίδιο και τη μουσική με το που φορτώσει η σελίδα
    muteBtn.innerText = isMuted ? "🔇" : "🔊";
    if (bgMusic) bgMusic.muted = isMuted;

    // Όταν πατάει το κουμπί
    muteBtn.addEventListener("click", () => {
        isMuted = !isMuted; // Αλλάζει η κατάσταση
        
        // Αποθήκευση στη μνήμη του browser
        localStorage.setItem("footQuiz_muted", isMuted);
        
        // Αλλαγή εικονιδίου
        muteBtn.innerText = isMuted ? "🔇" : "🔊";
        
        // Κλείνουμε/Ανοίγουμε live τη background μουσική (αν υπάρχει)
        if (bgMusic) bgMusic.muted = isMuted;
    });
});

// -------------------------------------------------------------------
// Η "ΕΞΥΠΝΗ" ΣΥΝΑΡΤΗΣΗ ΓΙΑ ΗΧΗΤΙΚΑ ΕΦΕ (Κλικ, Σωστό, Λάθος κλπ)
// -------------------------------------------------------------------
window.playSound = function(soundUrl) {
    // Κοιτάμε αν ο παίκτης έχει πατήσει το Mute
    const isMuted = localStorage.getItem("footQuiz_muted") === "true";
    
    // Αν ΔΕΝ είναι muted, παίζουμε τον ήχο!
    if (!isMuted) {
        const audio = new Audio(soundUrl);
        // Το βάζουμε σε try-catch γιατί οι browsers μερικές φορές μπλοκάρουν τον ήχο
        audio.play().catch(error => console.log("Ο ήχος μπλοκαρίστηκε από τον browser:", error));
    }
};
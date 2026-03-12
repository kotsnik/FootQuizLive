// Ορίζουμε τον ήχο του κλικ
const sfxClick = new Audio('sounds/click.mp3');

document.addEventListener('click', function(event) {
    // Προσθέσαμε το '[onclick]' για να πιάνει ΚΑΙ τις μεγάλες κάρτες του μενού!
    if (event.target.closest('button') || 
        event.target.closest('a') || 
        event.target.closest('.group') || 
        event.target.closest('[onclick]')) {
        
        // Ελέγχουμε αν ο παίκτης έχει πατήσει το Mute
        const isMuted = localStorage.getItem("footQuiz_muted") === "true";

        // Αν ΔΕΝ είναι Mute, τότε παίζουμε το κλικ!
        if (!isMuted) {
            let clickClone = sfxClick.cloneNode();
            clickClone.volume = 0.4; // Απαλή ένταση 40%
            clickClone.play().catch(e => console.log("Αναμονή για κλικ..."));
        }
    }
});
// ==========================================
// HAMBURGER MENU (Πλοήγηση)
// ==========================================
document.addEventListener('DOMContentLoaded', () => {
    const menuBtn = document.getElementById('menu-btn');
    const closeBtn = document.getElementById('close-menu-btn');
    const sideMenu = document.getElementById('side-menu');
    const menuOverlay = document.getElementById('menu-overlay');

    if (menuBtn && closeBtn && sideMenu && menuOverlay) {
        console.log("Το μενού βρέθηκε και είναι έτοιμο!"); // Για να βλέπουμε αν τρέχει
        
        function toggleMenu() {
            sideMenu.classList.toggle('-translate-x-full');
            menuOverlay.classList.toggle('hidden');
        }

        menuBtn.addEventListener('click', toggleMenu);
        closeBtn.addEventListener('click', toggleMenu);
        menuOverlay.addEventListener('click', toggleMenu);
    } else {
        console.log("ΠΡΟΣΟΧΗ: Κάποιο κουμπί του μενού λείπει από το HTML.");
    }
});

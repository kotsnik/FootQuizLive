// Ορίζουμε τον ήχο του κλικ
const sfxClick = new Audio('sounds/click.mp3');

document.addEventListener('click', function(event) {
    // Προσθέσαμε το '[onclick]' για να πιάνει ΚΑΙ τις μεγάλες κάρτες του μενού!
    if (event.target.closest('button') || 
        event.target.closest('a') || 
        event.target.closest('.group') || 
        event.target.closest('[onclick]')) {
        
        let clickClone = sfxClick.cloneNode();
        clickClone.volume = 0.4; // Απαλή ένταση 40%
        clickClone.play().catch(e => console.log("Αναμονή για κλικ..."));
    }
});
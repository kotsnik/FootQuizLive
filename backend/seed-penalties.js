const { PrismaClient } = require('./generated/prisma');
const prisma = new PrismaClient();

const penalties = [
  { questionText: "Ποιά ομάδα έχει περισσότερα πρωταθλήματα Γερμανίας;", optionA: "Borussia Dortmund", optionB: "FC Nuremberg", correctIndex: 1 },
  { questionText: "Ποιός έχει περρισότερες συμμετοχές στο Champions League;", optionA: "Robert Lewandowski", optionB: "Karim Benzema", correctIndex: 1 },
  { questionText: "Ποιά μεταγραφή του Neymar ήταν πιο ακριβή;", optionA: "Σάντος->Μπαρτσελόνα", optionB: "PSG->Αλ Χιλάλ", correctIndex: 1 },
  { questionText: "Ποιος έχει περισσότερα γκολ στην καριέρα του;", optionA: "Zlatan Ibrahimović", optionB: "Robert Lewandowski", correctIndex: 1 },
  { questionText: "Ποια χώρα έχει κατακτήσει περισσότερα Euro;", optionA: "Ισπανία", optionB: "Γερμανία", correctIndex: 0 },
  { questionText: "Ποιός έχει περρισότερα γκόλ στο Champions League;", optionA: "Kylian Mbappé", optionB: "Raul", correctIndex: 1 },
  { questionText: "Ποιά είναι η δεύτερη υπηκοότητα του Jeremie Frimpong;", optionA: "Σουρινάμ", optionB: "Γκάνα", correctIndex: 1 },
  { questionText: "Πόσα Uefa Super Cup έχει η Ρεάλ Μαδρίτης;", optionA: "6", optionB: "8", correctIndex: 0 },
  { questionText: "Ποιός έχει παραπάνω goal με την φανέλα της Ρεάλ Μαδρίτης;", optionA: "Vinicius Junior", optionB: "Gonzalo Higuaín", correctIndex: 1 },
  { questionText: "Ποίος έχει παραπάνω εμφανίσεις με την φάνελα της Ρεάλ Μαδρίτης;", optionA: "Roberto Carlos", optionB: "Marcelo", correctIndex: 1 },
  { questionText: "Ποια ομάδα έχει περισσότερα Champions League;", optionA: "Inter", optionB: "Manchester United", correctIndex: 1 },
  { questionText: "Ποιος έχει περισσότερες ασίστ στην ιστορία της Premier League;", optionA: "Cesc Fàbregas", optionB: "Frank Lampard", correctIndex: 1 },
  { questionText: "Ποια ομάδα έχει περισσότερα πρωταθλήματα Ιταλίας;", optionA: "Milan", optionB: "Inter", correctIndex: 1 },
  { questionText: "Ποιος έχει περισσότερες συμμετοχές στην ιστορία της LaLiga;", optionA: "Joaquín", optionB: "Sergio Ramos", correctIndex: 0 },
  { questionText: "Ποίον πούλησε πιο ακριβά η Ρεάλ Μαδρίτης;", optionA: "Achraf Hakimi", optionB: "Raphaël Varane", correctIndex: 0 },
  { questionText: "Η δεύτερη υπηκοότητα του Marco Asensio είναι η Ολλανδία.", optionA: "ΣΩΣΤΟ", optionB: "ΛΑΘΟΣ", correctIndex: 0 },
  { questionText: "Ο Neymar έχει περισσότερες ασίστ στην καριέρα του απο τον Cristiano Ronaldo;", optionA: "ΣΩΣΤΟ", optionB: "ΛΑΘΟΣ", correctIndex: 1 },
  { questionText: "Ποιός έχει περρισότερα γκόλ στην Premier League;", optionA: "Steven Gerrard", optionB: "Dwight Yorke", correctIndex: 1 },
  { questionText: "Ποια μεταγραφή κόστισε περισσότερα χρήματα;", optionA: "Enzo Fernández (στην Τσέλσι)", optionB: "Jude Bellingham (στη Ρεάλ Μαδρίτης)", correctIndex: 1 },
  { questionText: "Ποιά απο τις παρακάτω ομάδες έχει περισσότερα Europa Leagues/UEFA Cups;", optionA: "Real Madrid", optionB: "Man United", correctIndex: 0 },
  { questionText: "Ποιος έχει σημειώσει περισσότερα γκολ στην ιστορία της Premier League;", optionA: "Sadio Mané", optionB: "Didier Drogba", correctIndex: 0 },
  { questionText: "Ποιος έχει τις περισσότερες ασίστ στην ιστορία του Champions League;", optionA: "Ryan Giggs", optionB: "Cristiano Ronaldo", correctIndex: 1 },
  { questionText: "Πόσα πρωταθλήματα έχει ο Ολυμπιακός;", optionA: "38", optionB: "48", correctIndex: 1 },
  { questionText: "Ποιος από τους δύο έχει δεχτεί περισσότερες κόκκινες κάρτες στην Premier League;", optionA: "Patrick Vieira", optionB: "Roy Keane", correctIndex: 0 },
  { questionText: "Ποιά ομάδα έχει περισσότερα πρωταθλήματα;", optionA: "ARIS", optionB: "PAOK", correctIndex: 1 },
  { questionText: "Ποια ομάδα έχει τις περισσότερες κατακτήσεις FA CUP;", optionA: "Manchester United", optionB: "Liverpool", correctIndex: 0 },
  { questionText: "Ποια ομάδα έχει τις περισσότερες κατακτήσεις UEFA Super Cup;", optionA: "Liverpool", optionB: "Barcelona", correctIndex: 1 },
  { questionText: "Ποιος παίχτης έχει περισσότερες assists στο UEFA Champions League;", optionA: "Kevin De Bruyne", optionB: "Vinicius Jr", correctIndex: 1 },
  { questionText: "Ποιος παίχτης έχει τα περισσότερα γκόλ στο UEFA Europa League;", optionA: "Henrik Larsson", optionB: "Rademel Falcao", correctIndex: 0 },
  { questionText: "Ποια ομάδα έχει περισσότερες κατακτήσεις Ligue 1;", optionA: "AS Monaco", optionB: "Olympique Marseille", correctIndex: 1 },
  { questionText: "Ποιός έχει παραπάνω goal στο Champions League;", optionA: "Lamine Yamal", optionB: "Ferran Torres", correctIndex: 1 },
  { questionText: "Η Μπαρτσελόνα έχει 28 Πρωταθλήματα Ισπανίας;", optionA: "ΣΩΣΤΟ", optionB: "ΛΑΘΟΣ", correctIndex: 0 },
  { questionText: "Ποιος είναι μεγαλύτερος σε ηλικία;", optionA: "Γιούργκεν Κλοπ", optionB: "Ζοσέ Μουρίνιο", correctIndex: 1 },
  { questionText: "Τι ποσό έδωσε η Άρσεναλ για να αποκτήσει τον Martín Zubimendi;", optionA: "70m €", optionB: "75m €", correctIndex: 0 },
  { questionText: "Ο Lamine Yamal είναι ο 2ος νεότερος που έχει αγωνιστεί στην LaLiga;", optionA: "ΝΑΙ", optionB: "ΟΧΙ", correctIndex: 1 },
  { questionText: "Ο Sergio Ramos έχει κατακτήσει 3 Champions League;", optionA: "ΣΩΣΤΟ", optionB: "ΛΑΘΟΣ", correctIndex: 1 },
  { questionText: "Ποιος είναι ο νεότερος σκόρερ στην ιστορία του Champions League;", optionA: "Lamine Yamal", optionB: "Ansu Fati", correctIndex: 1 },
  { questionText: "Ποιός απο τους παρακάτω έχει περισσότερες συμμετοχές ως συμπαίκτης του Thomas Muller;", optionA: "Lahm", optionB: "Kimmich", correctIndex: 1 },
  { questionText: "Ποιός απο τους παρακάτω έχει περισσότερες συμμετοχές ως συμπαίκτης του Luka Modric;", optionA: "Toni Kroos", optionB: "Karim Benzema", correctIndex: 1 },
  { questionText: "Ποια είναι η μοναδική τούρκικη ομάδα που έχει κατακτήσει το Κύπελλο ΟΥΕΦΑ/Europa League;", optionA: "Galatasaray", optionB: "Fenerbahce", correctIndex: 0 },
  { questionText: "Ποια ομάδα έχει τις περισσότερες κατακτήσεις Community Shield;", optionA: "Arsenal", optionB: "Man United", correctIndex: 1 },
  { questionText: "Ποιά μεταγραφή ήταν πιο ακριβή;", optionA: "Darwin Núñez->Liverpool", optionB: "Martín Zubimendi->Arsenal", correctIndex: 0 },
  { questionText: "Ποια Εθνική ομάδα έχει χάσει τους περισσότερους τελικούς Μουντιάλ;", optionA: "Netherlands", optionB: "Germany", correctIndex: 1 },
  { questionText: "Η Λάρισα (ΑΕΛ) έχει 2 πρωταθλήματα Ελλάδος;", optionA: "ΣΩΣΤΟ", optionB: "ΛΑΘΟΣ", correctIndex: 1 },
  { questionText: "Ποιός εκτέλεσε το κόρνερ στο γκόλ της Εθνικής στον τελικό του Euro 2004;", optionA: "Basinas", optionB: "Giannakopoulos", correctIndex: 0 },
  { questionText: "Ποιός έχει περισσότερες συμμετοχές με την φανέλα της Εθνικής Ελλάδος;", optionA: "Katsouranis", optionB: "Torosidis", correctIndex: 0 },
  { questionText: "Ποιά ομάδα έχει περισσότερα πρωταθλήματα Αγγλίας;", optionA: "Chelsea", optionB: "Arsenal", correctIndex: 1 },
  { questionText: "Ποιος είναι ο πρώτος σκόρερ στην ιστορία της Serie A;", optionA: "Silvio Piola", optionB: "Francesco Totti", correctIndex: 0 },
  { questionText: "Ποιος προπονητής έχει κοουτσάρει τα περισσότερα ματς στην ιστορία του Champions League;", optionA: "Carlo Ancelotti", optionB: "Sir Alex Ferguson", correctIndex: 0 },
  { questionText: "Ποια είναι η ακριβότερη πώληση στην ιστορία του Άγιαξ;", optionA: "Antony", optionB: "Frenkie de Jong", correctIndex: 0 },
  { questionText: "Ποια Εθνική ομάδα έχει τις περισσότερες κατακτήσεις Copa America (μέχρι το 2026);", optionA: "Uruguay", optionB: "Argentina", correctIndex: 1 },
  { questionText: "Ποιος τερματοφύλακας έχει τα περισσότερα Clean Sheets στην ιστορία της Premier League;", optionA: "Petr Cech", optionB: "David James", correctIndex: 0 },
  { questionText: "Ποια ομάδα έχει χάσει τους περισσότερους τελικούς Champions League στην ιστορία;", optionA: "Juventus", optionB: "Bayern Munich", correctIndex: 0 },
  { questionText: "Ποιος απο τους 2 προπονητές έχει κατακτήσει περισσότερες φορές το Champions League;", optionA: "Sir Alex Ferguson", optionB: "Bob Paisley", correctIndex: 1 },
  { questionText: "Ποιός έχει περρισότερα γκόλ στην Premier League;", optionA: "Robin van Persie", optionB: "Michael Owen", correctIndex: 1 },
  { questionText: "Ποιός έχει περρισότερες ασίστ στην Premier League;", optionA: "Steven Gerrard", optionB: "David Silva", correctIndex: 1 },
  { questionText: "Ποιός έχει περρισότερες συμμετοχές στην Premier League;", optionA: "James Milner", optionB: "Ryan Giggs", correctIndex: 0 },
  { questionText: "Ποιανού παίκτη η μεταγραφή έσπασε πρώτη το φράγμα των 100 εκατομμυρίων ευρώ;", optionA: "Cristiano Ronaldo", optionB: "Gareth Bale", correctIndex: 1 },
  { questionText: "Ποιός έχει περισσότερες συμμετοχές με την φανέλα της Εθνικής Ελλάδος;", optionA: "Άγγελος Χαριστέας", optionB: "Αντώνης Νικοπολίδης", correctIndex: 1 },
  { questionText: "Ποιός είχε περισσότερα γκολ στο Champions League την περσινή σεζον (24/25);", optionA: "Antoine Griezmann", optionB: "Vaggelis Pavlidis", correctIndex: 1 },
  { questionText: "Ποιος από τους δύο έχει δεχτεί περισσότερες κόκκινες κάρτες στην καριέρα του;", optionA: "Sergio Ramos", optionB: "Pepe", correctIndex: 0 },
];

async function main() {
  console.log(`Inserting ${penalties.length} penalties...`);
  const result = await prisma.penalty.createMany({ data: penalties });
  console.log(`✅ Done! Inserted ${result.count} penalties.`);
}

main()
  .catch(e => { console.error('❌ Error:', e); process.exit(1); })
  .finally(() => prisma.$disconnect());

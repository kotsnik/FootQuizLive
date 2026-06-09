const fs = require('fs');
const path = require('path');
const csv = require('csv-parser');
const { PrismaClient } = require('./generated/prisma');
const prisma = new PrismaClient();

// 🏆 Η MASTER ΛΙΣΤΑ ΜΕ LEGENDS & ΔΙΕΘΝΕΙΣ ΠΡΟΠΟΝΗΤΕΣ
const hardcodedLegends = [
    // --- ALL-TIME CLASSICS ---
    "Sir Alex Ferguson", "Arsene Wenger", "Johan Cruyff", "Rinus Michels", 
    "Jupp Heynckes", "Ottmar Hitzfeld", "Vicente del Bosque", "Marcello Lippi", 
    "Fabio Capello", "Arrigo Sacchi", "Giovanni Trapattoni", "Louis van Gaal", 
    "Sven-Goran Eriksson", "Guus Hiddink", "Bob Paisley", "Brian Clough", 
    "Helenio Herrera", "Valeriy Lobanovskyi", "Matt Busby", "Bill Shankly", 
    "Ernst Happel", "Franz Beckenbauer", "Mario Zagallo", "Tele Santana", 
    "Carlos Bilardo", "Cesar Luis Menotti", "Enzo Bearzot", "Bela Guttmann", 
    "Kenny Dalglish", "Raymond Goethals", "Bobby Robson", "Howard Kendall",

    // --- MODERN GIANTS & ACTIVE ---
    "Pep Guardiola", "Carlo Ancelotti", "Jurgen Klopp", "Jose Mourinho", 
    "Zinedine Zidane", "Diego Simeone", "Xabi Alonso", "Hansi Flick", 
    "Thomas Tuchel", "Antonio Conte", "Luis Enrique", "Mikel Arteta", 
    "Unai Emery", "Simone Inzaghi", "Massimiliano Allegri", "Mauricio Pochettino", 
    "Ruben Amorim", "Julian Nagelsmann", "Erik ten Hag", "Roberto De Zerbi", 
    "Luciano Spalletti", "Claudio Ranieri", "Rafael Benitez", "Gian Piero Gasperini", 
    "Thiago Motta", "Stefano Pioli", "Maurizio Sarri", "Xavi Hernandez",
    "Eddie Howe", "David Moyes", "Brendan Rodgers", "Christophe Galtier", 
    "Marco Rose", "Oliver Glasner", "Arne Slot", "Vincent Kompany",

    // --- NATIONAL TEAMS GIANTS ---
    "Lionel Scaloni", "Didier Deschamps", "Luis de la Fuente", "Gareth Southgate", 
    "Joachim Low", "Roberto Martinez", "Marcelo Bielsa", "Jorge Sampaoli", 
    "Zlatko Dalic", "Aliou Cisse", "Carlos Queiroz", "Luiz Felipe Scolari",

    // --- GREEK & SUPER LEAGUE LEGENDS ---
    "Otto Rehhagel", "Fernando Santos", "Ernesto Valverde", "Dusan Bajevic", 
    "Ivan Jovanovic", "Matias Almeyda", "Razvan Lucescu", "Jose Luis Mendilibar", 
    "Michel", "Angelos Anastasiadis", "Takis Lemonis", "Giorgos Donis", 
    "Yannis Anastasiou", "Marinos Ouzounidis", "Traianos Dellas", "Akis Mantzios", 
    "Alketas Panagoulias", "Jacek Gmoch", "Hector Cuper", "Ewald Lienen", 
    "Andrea Stramaccioni", "Laszlo Boloni", "Diego Alonso", "Rui Vitoria", 
    "Vladan Ivic", "Leonardo Jardim", "Marco Silva", "Abel Ferreira", 
    "Besnik Hasi", "Paulo Bento", "Oleg Blokhin", "Henk ten Cate", 
    "Lorenzo Serra Ferrer", "Victor Sanchez", "Sotiris Sylaidopoulos"
];

async function startImport() {
  // 🧹 1. ΚΑΘΑΡΙΣΜΟΣ ΠΡΩΤΑ: Διώχνουμε όσους είχαν το tag MANAGER
  console.log("🧹 1. Καθαρισμός των παλιών εγγραφών MANAGER από τη βάση...");
  await prisma.footballEntity.deleteMany({ 
      where: { 
          type: 'player',
          position: 'MANAGER'
      } 
  });
  await prisma.footballEntity.deleteMany({ where: { type: 'manager' } });

  // 🔍 2. ΕΛΕΓΧΟΣ ΥΠΑΡΧΟΝΤΩΝ ΠΑΙΚΤΩΝ (Τώρα θα βρει μόνο τους καθαρούς παίκτες από το players.csv)
  console.log("🔍 2. Έλεγχος των εναπομεινάντων παικτών στην PostgreSQL...");
  const dbPlayers = await prisma.footballEntity.findMany({
      where: { type: 'player' },
      select: { name: true }
  });

  const existingNamesSet = new Set(dbPlayers.map(p => p.name.toLowerCase().trim()));
  console.log(`📊 Βρέθηκαν ${existingNamesSet.size} πραγματικοί παίκτες στη βάση δεδομένων.`);

  console.log("⏳ 3. Ανάγνωση του clubs.csv και συγχώνευση με τη Master Λίστα...");
  const rawManagersList = new Set(hardcodedLegends);
  const csvFilePath = path.join(__dirname, 'clubs.csv');

  if (!fs.existsSync(csvFilePath)) {
    console.error("❌ Το αρχείο clubs.csv δεν βρέθηκε!");
    process.exit(1);
  }

  fs.createReadStream(csvFilePath)
    .pipe(csv())
    .on('data', (row) => {
      const coach = row.coach_name;
      if (coach) {
        const cleanCoach = coach.trim();
        if (cleanCoach !== "" && cleanCoach.length > 3) {
            rawManagersList.add(cleanCoach);
        }
      }
    })
    .on('end', async () => {
      console.log(`📊 Συνολικά μαζεύτηκαν ${rawManagersList.size} υποψήφιοι προπονητές.`);
      console.log("⏳ 4. Φιλτράρισμα διπλοεγγραφών με παίκτες και προετοιμασία...");
      
      const payload = [];
      let skippedCount = 0;

      for (const managerName of rawManagersList) {
          const lowerName = managerName.toLowerCase().trim();

          // Αν υπάρχει ήδη σαν παίκτης (π.χ. Arteta), τον κάνουμε skip για να μην μπει διπλός
          if (existingNamesSet.has(lowerName)) {
              skippedCount++;
              continue; 
          }

          // Μπαίνουν ως καθαροί παίκτες χωρίς κανένα tag (position: null)
          payload.push({
              name: managerName,
              type: 'player',
              position: null, 
              aliases: [lowerName],
              birthDate: null
          });

          existingNamesSet.add(lowerName);
      }

      console.log(`🚫 Παρακάμφθηκαν ${skippedCount} προπονητές που υπάρχουν ήδη ως κανονικοί παίκτες.`);
      
      if (payload.length === 0) {
          console.log("ℹ️ Δεν βρέθηκε κανένας νέος προπονητής.");
          await prisma.$disconnect();
          return;
      }

      console.log(`🚀 5. Εισαγωγή ${payload.length} προπονητών στην PostgreSQL...`);
      try {
          await prisma.footballEntity.createMany({
            data: payload,
            skipDuplicates: true
          });
          console.log(`🎉 ΟΛΟΚΛΗΡΩΘΗΚΕ ΕΠΙΤΥΧΩΣ! Όλοι οι προπονητές επέστρεψαν στη βάση ως καθαροί παίκτες!`);
      } catch (error) {
          console.error("❌ Σφάλμα κατά την αποθήκευση:", error);
      }
      await prisma.$disconnect();
    });
}

startImport();
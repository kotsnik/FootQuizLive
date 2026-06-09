const fs = require('fs');
const path = require('path');
const csv = require('csv-parser');
const { PrismaClient } = require('./generated/prisma');
const prisma = new PrismaClient();

// 🔥 Έξυπνη συνάρτηση που μετατρέπει το "manchester-united" σε "Manchester United"
function formatClubCodeToShortName(code) {
    if (!code) return null;
    
    // Αλλαγή της παύλας με κενό
    let words = code.replace(/-/g, ' ').split(' ');
    
    // Κάνουμε Capitalize κάθε λέξη (εκτός αν είναι fc/afc που τα θέλουμε κεφαλαία)
    let cleanWords = words.map(word => {
        let w = word.toLowerCase();
        if (w === 'fc') return 'FC';
        if (w === 'afc') return 'AFC';
        return word.charAt(0).toUpperCase() + word.slice(1);
    });
    
    return cleanWords.join(' ').trim();
}

async function startImport() {
  // 🧹 ΕΔΩ ΓΙΝΕΤΑΙ Η ΑΝΤΙΚΑΤΑΣΤΑΣΗ: Σβήνουμε οριστικά τα παλιά μεγάλα ονόματα!
  console.log("🧹 Καθαρισμός προηγούμενων ομάδων από την PostgreSQL...");
  await prisma.footballEntity.deleteMany({ 
      where: { type: 'team' } 
  });

  console.log("⏳ Ανάγνωση του clubs.csv και αυτόματη δημιουργία Short Names...");
  const uniqueTeams = new Set();
  const csvFilePath = path.join(__dirname, 'clubs.csv');

  if (!fs.existsSync(csvFilePath)) {
    console.error("❌ Το αρχείο clubs.csv δεν βρέθηκε στο φάκελο backend!");
    process.exit(1);
  }

  fs.createReadStream(csvFilePath)
    .pipe(csv())
    .on('data', (row) => {
      // Τραβάμε το club_code που έχει τα κρυφά short names
      const code = row.club_code;
      if (code) {
        const shortName = formatClubCodeToShortName(code);
        if (shortName) {
            uniqueTeams.add(shortName);
        }
      }
    })
    .on('end', async () => {
      console.log(`📊 Δημιουργήθηκαν ${uniqueTeams.size} μοναδικές ομάδες με Short Names.`);
      console.log("⏳ Μαζική εισαγωγή των νέων Short Names στην PostgreSQL...");

      const teamsPayload = Array.from(uniqueTeams).map(teamName => {
         return {
             name: teamName,
             type: 'team',
             aliases: [teamName.toLowerCase()], 
             position: null,
             birthDate: null
         };
      });

      try {
          await prisma.footballEntity.createMany({
            data: teamsPayload,
            skipDuplicates: true
          });
          console.log('🎉 ΟΛΟΚΛΗΡΩΘΗΚΕ! Όλες οι παλιές ομάδες διαγράφηκαν και αντικαταστάθηκαν με τα short names!');
      } catch (error) {
          console.error(`❌ Σφάλμα κατά την εισαγωγή:`, error);
      }
      await prisma.$disconnect();
    });
}

startImport();
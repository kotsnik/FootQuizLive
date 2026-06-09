const fs = require('fs');
const path = require('path');
const csv = require('csv-parser');
const { PrismaClient } = require('./generated/prisma');
const prisma = new PrismaClient();

// Συναρτησούλα για να μετατρέπει τις θέσεις σε σύντομα badges (όπως στο FIFA/Transfermarkt)
function mapPosition(subPosition) {
    if (!subPosition) return null;
    const pos = subPosition.toLowerCase().trim();
    
    if (pos.includes('centre-forward') || pos.includes('second striker')) return 'ST';
    if (pos.includes('left winger')) return 'LW';
    if (pos.includes('right winger')) return 'RW';
    if (pos.includes('central midfield')) return 'CM';
    if (pos.includes('defensive midfield')) return 'CDM';
    if (pos.includes('attacking midfield')) return 'CAM';
    if (pos.includes('centre-back')) return 'CB';
    if (pos.includes('left-back')) return 'LB';
    if (pos.includes('right-back')) return 'RB';
    if (pos.includes('goalkeeper')) return 'GK';
    
    return subPosition; // Αν είναι κάτι άλλο, κράτα το ως έχει
}

async function startImport() {
  console.log("⏳ Ξεκινάει η ανάγνωση του players.csv...");
  
  const players = [];
  const csvFilePath = path.join(__dirname, 'players.csv');

  if (!fs.existsSync(csvFilePath)) {
    console.error("❌ Το αρχείο players.csv δεν βρέθηκε στο φάκελο backend!");
    process.exit(1);
  }

  fs.createReadStream(csvFilePath)
    .pipe(csv())
    .on('data', (row) => {
      // row.name -> Miroslav Klose
      // row.sub_position -> Centre-Forward
      // row.date_of_birth -> 1978-06-09 00:00:00
      if (row.name) {
        players.push({
          name: row.name.trim(),
          type: 'player',
          aliases: [row.name.trim().toLowerCase()], // Αρχικό alias το αγγλικό όνομα με μικρά
          position: mapPosition(row.sub_position || row.position),
          birthDate: row.date_of_birth ? row.date_of_birth.split(' ')[0] : null // Κρατάει μόνο το "1978-06-09"
        });
      }
    })
    .on('end', async () => {
      console.log(`📊 Διαβάστηκαν ${players.length} παίκτες από το αρχείο.`);
      console.log("⏳ Γίνεται μαζική εισαγωγή στην PostgreSQL (σε πακέτα των 5000 για ταχύτητα)...");

      // Επειδή οι παίκτες μπορεί να είναι χιλιάδες, τους σπάμε σε 5000άδες για να μην κρασάρει η PostgreSQL
      const chunkSize = 5000;
      for (let i = 0; i < players.length; i += chunkSize) {
        const chunk = players.slice(i, i + chunkSize);
        try {
          await prisma.footballEntity.createMany({
            data: chunk,
            skipDuplicates: true // Αν υπάρχει ήδη ίδιο όνομα, το προσπερνάει
          });
          console.log(`📦 Περάστηκαν οι πρώτοι ${Math.min(i + chunkSize, players.length)} παίκτες...`);
        } catch (error) {
          console.error(`❌ Σφάλμα στο batch ${i}:`, error);
        }
      }

      console.log('🎉 ΟΛΟΚΛΗΡΩΘΗΚΕ! Όλοι οι παίκτες είναι πλέον μέσα στη βάση δεδομένων σου!');
      await prisma.$disconnect();
    });
}

startImport();
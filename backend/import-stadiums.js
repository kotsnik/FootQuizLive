const fs = require('fs');
const path = require('path');
const csv = require('csv-parser');
const { PrismaClient } = require('./generated/prisma');
const prisma = new PrismaClient();

async function startImport() {
  console.log("🧹 Καθαρισμός προηγούμενων γηπέδων από την PostgreSQL...");
  await prisma.footballEntity.deleteMany({
      where: { type: 'stadium' }
  });

  console.log("⏳ Ανάγνωση του clubs.csv για εξαγωγή σταδίων...");
  const uniqueStadiums = new Set();
  const csvFilePath = path.join(__dirname, 'clubs.csv');

  if (!fs.existsSync(csvFilePath)) {
    console.error("❌ Το αρχείο clubs.csv δεν βρέθηκε στο φάκελο backend!");
    process.exit(1);
  }

  fs.createReadStream(csvFilePath)
    .pipe(csv())
    .on('data', (row) => {
      // Τραβάμε το όνομα του σταδίου από τη στήλη stadium_name
      const stadium = row.stadium_name;
      
      if (stadium) {
        const cleanStadium = stadium.trim();
        // Φιλτράρουμε άδεια πεδία ή πολύ μικρά ονόματα
        if (cleanStadium !== "" && cleanStadium.length > 2) {
            uniqueStadiums.add(cleanStadium);
        }
      }
    })
    .on('end', async () => {
      console.log(`📊 Βρέθηκαν ${uniqueStadiums.size} μοναδικά γήπεδα στο αρχείο.`);
      console.log("⏳ Προετοιμασία και μορφοποίηση για την PostgreSQL...");

      // Φτιάχνουμε το payload για τη βάση
      const stadiumsPayload = Array.from(uniqueStadiums).map(stadiumName => {
         return {
             name: stadiumName,
             type: 'stadium',
             aliases: [stadiumName.toLowerCase()],
             position: null, // Τα γήπεδα δεν έχουν θέση στο γήπεδο
             birthDate: null  // Τα γήπεδα δεν έχουν ηλικία
         };
      });

      console.log("🚀 Εισαγωγή των γηπέδων στη βάση δεδομένων...");
      
      const chunkSize = 5000;
      for (let i = 0; i < stadiumsPayload.length; i += chunkSize) {
        const chunk = stadiumsPayload.slice(i, i + chunkSize);
        try {
            await prisma.footballEntity.createMany({
              data: chunk,
              skipDuplicates: true
            });
            console.log(`📦 Περάστηκαν ${Math.min(i + chunkSize, stadiumsPayload.length)} / ${stadiumsPayload.length} γήπεδα...`);
        } catch (error) {
            console.error("❌ Σφάλμα κατά το batch insert:", error);
        }
      }

      console.log('🎉 ΟΛΟΚΛΗΡΩΘΗΚΕ! Όλα τα γήπεδα φορτώθηκαν με επιτυχία στην PostgreSQL!');
      await prisma.$disconnect();
    });
}

startImport();
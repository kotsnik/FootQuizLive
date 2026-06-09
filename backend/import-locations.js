const fs = require('fs');
const path = require('path');
const csv = require('csv-parser');
const { PrismaClient } = require('./generated/prisma');
const prisma = new PrismaClient();

// Χρησιμοποιούμε Set για να εξαφανίσουμε κάθε πιθανότητα διπλότυπου!
const uniqueNames = new Set();

function readCsvFile(fileName) {
    return new Promise((resolve, reject) => {
        const filePath = path.join(__dirname, fileName);
        if (!fs.existsSync(filePath)) {
            console.log(`⚠️  Το αρχείο ${fileName} δεν βρέθηκε, προσπερνάται.`);
            return resolve();
        }

        fs.createReadStream(filePath)
            .pipe(csv())
            .on('data', (row) => {
                // Όλα τα αρχεία σου έχουν τη στήλη "name"
                if (row.name) {
                    const cleanName = row.name.trim();
                    // Φιλτράρουμε τυχόν περίεργα ή άδεια lines
                    if (cleanName !== "" && cleanName.length > 1) {
                        uniqueNames.add(cleanName);
                    }
                }
            })
            .on('end', () => {
                console.log(`✅ Ολοκληρώθηκε η ανάγνωση του ${fileName}`);
                resolve();
            })
            .on('error', (err) => reject(err));
    });
}

async function startImport() {
    console.log("🧹 Καθαρισμός παλιών τοποθεσιών από την PostgreSQL...");
    await prisma.footballEntity.deleteMany({
        where: { type: 'location' }
    });

    try {
        // Διαβάζουμε και τα 3 αρχεία στη σειρά
        console.log("⏳ Ανάγνωση αρχείων γεωγραφίας...");
        await readCsvFile('regions.csv');
        await readCsvFile('countries.csv');
        await readCsvFile('cities.csv');

        console.log(`\n📊 Συνολικά βρέθηκαν ${uniqueNames.size} ΜΟΝΑΔΙΚΕΣ τοποθεσίες (χωρίς διπλότυπα).`);
        console.log("⏳ Προετοιμασία payload για την PostgreSQL...");

        // Μετατροπή του Set σε Array για το Prisma
        const locationsPayload = Array.from(uniqueNames).map(locName => {
            return {
                name: locName,
                type: 'location',
                aliases: [locName.toLowerCase()],
                position: null,
                birthDate: null
            };
        });

        console.log("🚀 Εισαγωγή στην PostgreSQL σε batches των 5000 εγγραφών...");
        const chunkSize = 5000;
        for (let i = 0; i < locationsPayload.length; i += chunkSize) {
            const chunk = locationsPayload.slice(i, i + chunkSize);
            await prisma.footballEntity.createMany({
                data: chunk,
                skipDuplicates: true
            });
            console.log(`📦 Περάστηκαν ${Math.min(i + chunkSize, locationsPayload.length)} / ${locationsPayload.length} τοποθεσίες...`);
        }

        console.log("\n🎉 ΟΛΟΚΛΗΡΩΘΗΚΕ ΕΠΙΤΥΧΩΣ! Η γεωγραφική σου βάση είναι έτοιμη και πεντάκαθαρη!");

    } catch (error) {
        console.error("❌ Κάτι πήγε στραβά κατά την εισαγωγή:", error);
    } finally {
        await prisma.$disconnect();
    }
}

startImport();
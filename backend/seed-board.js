const { PrismaClient } = require('./generated/prisma');
const prisma = new PrismaClient();

async function main() {
  // Καθαρίζουμε παλιές ερωτήσεις για μια καθαρή δοκιμή
  await prisma.question.deleteMany();

  console.log('⏳ Χτίζουμε το ταμπλό "COUCH PLAY VOL 1"...');

  // ΚΑΤΗΓΟΡΙΑ: ΙΣΤΟΡΙΑ (1, 2 και 3 Πόντοι)
  await prisma.question.createMany({
    data: [
      {
        quizSlug: 'vol-1', boardCategory: 'ΙΣΤΟΡΙΑ', points: 1, category: 'history', format: 'input',
        questionText: 'Ποια χώρα κατέκτησε το Μουντιάλ του 2022;',
        customAnswers: ['Αργεντινή']
      },
      {
        quizSlug: 'vol-1', boardCategory: 'ΙΣΤΟΡΙΑ', points: 2, category: 'history', format: 'multiple_choice',
        questionText: 'Ποιος προπονητής πήρε το Euro 2004 με την Ελλάδα;',
        options: ['Φερνάντο Σάντος', 'Ότο Ρεχάγκελ', 'Γκουστάβο Πογέτ', 'Τζον Φαν Σιπ'],
        customAnswers: ['Ότο Ρεχάγκελ'] // <-- Το αλλάξαμε σε customAnswers
      },
      {
        quizSlug: 'vol-1', boardCategory: 'ΙΣΤΟΡΙΑ', points: 3, category: 'history', format: 'higher_lower',
        questionText: 'Ο Πελέ έχει πετύχει HIGHER ή LOWER από 700 επίσημα γκολ;',
        customAnswers: ['higher']
      }
    ]
  });

  // ΚΑΤΗΓΟΡΙΑ: CHAMPIONS LEAGUE (1, 2 και 3 Πόντοι)
  await prisma.question.createMany({
    data: [
      {
        quizSlug: 'vol-1', boardCategory: 'CHAMPIONS LEAGUE', points: 1, category: 'ucl', format: 'input',
        questionText: 'Ποια ομάδα έχει τα περισσότερα Champions League;',
        customAnswers: ['Ρεάλ Μαδρίτης']
      },
      {
        quizSlug: 'vol-1', boardCategory: 'CHAMPIONS LEAGUE', points: 2, category: 'ucl', format: 'input',
        questionText: 'Ποια χρονιά έγινε το θαύμα της Κωνσταντινούπολης (Λίβερπουλ - Μίλαν);',
        customAnswers: ['2005']
      },
      {
        quizSlug: 'vol-1', boardCategory: 'CHAMPIONS LEAGUE', points: 3, category: 'ucl', format: '3peat',
        questionText: 'Βρες 3 παίκτες που έκαναν το 3-peat με τη Ρεάλ (2016-2018).',
        customAnswers: ['ronaldo', 'benzema', 'modric', 'kroos', 'marcelo', 'ramos'] // <-- Το αλλάξαμε σε customAnswers
      }
    ]
  });

  console.log('✅ Το επεισόδιο "vol-1" είναι έτοιμο στη βάση!');
}

main()
  .catch(e => console.error(e))
  .finally(async () => await prisma.$disconnect());
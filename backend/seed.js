const { PrismaClient } = require('./generated/prisma');
const prisma = new PrismaClient();

async function main() {
  // Καθαρισμός παλιών δεδομένων για να μην γίνονται διπλοεγγραφές αν το ξανατρέξεις
  await prisma.question.deleteMany();
  await prisma.footballEntity.deleteMany();

  console.log('🧹 Καθαρίστηκε η βάση δεδομένων...');

  // 1. ΔΗΜΙΟΥΡΓΙΑ ΠΟΔΟΣΦΑΙΡΙΚΩΝ ΟΝΤΟΤΗΤΩΝ (Το Λεξικό σου)
  const messi = await prisma.footballEntity.create({ data: { name: 'Lionel Messi', type: 'player' } });
  const ronaldo = await prisma.footballEntity.create({ data: { name: 'Cristiano Ronaldo', type: 'player' } });
  const benzema = await prisma.footballEntity.create({ data: { name: 'Karim Benzema', type: 'player' } });
  const modric = await prisma.footballEntity.create({ data: { name: 'Luka Modric', type: 'player' } });
  const realMadrid = await prisma.footballEntity.create({ data: { name: 'Real Madrid', type: 'team' } });

  console.log('📚 Το λεξικό (Entities) εμπλουτίστηκε!');

  // 2. ΕΡΩΤΗΣΗ: 3-Peat Streak (Pool σωστών απαντήσεων)
  await prisma.question.create({
    data: {
      questionText: 'Βρες 3 παίκτες που έκαναν το 3-peat στο Champions League με τη Real Madrid (2016-2018). Πρέπει να βρεις 3 ΣΕΡΙ σωστούς χωρίς λάθος!',
      category: '3peat',
      format: '3peat',
      expectedAnswerType: 'player',
      correctAnswers: [ronaldo.id, benzema.id, modric.id], // Ο server θα ελέγχει αν τα IDs που δίνει ο χρήστης είναι μέσα εδώ
      customAnswers: [],
      options: [],
      hints: ['Όλοι τους έχουν κατακτήσει τουλάχιστον μία Χρυσή Μπάλα.'],
    }
  });

  // 3. ΕΡΩΤΗΣΗ: Photo Quiz / Guess the Logo (Αρχική θολή εικόνα -> Αποκάλυψη μετά)
  await prisma.question.create({
    data: {
      questionText: 'Ποιας ομάδας είναι αυτό το σήμα;',
      category: 'guess_the_logo',
      format: 'input',
      expectedAnswerType: 'team',
      correctAnswers: [realMadrid.id],
      customAnswers: [],
      options: [],
      hints: [],
      imageUrl: 'https://your-storage.com/logos/blurred-real.png', // Η pixelated/θολή φωτό
      revealedImageUrl: 'https://your-storage.com/logos/clear-real.png' // Η κανονική φωτό που θα σκάει ΜΕΤΑ την απάντηση
    }
  });

  // 4. ΕΡΩΤΗΣΗ: Who Am I / Career Path (Με λίστα από Hints που ανοίγουν σταδιακά)
  await prisma.question.create({
    data: {
      questionText: 'Ποιος είναι αυτός ο παίκτης;',
      category: 'who_am_i',
      format: 'input',
      expectedAnswerType: 'player',
      correctAnswers: [messi.id],
      customAnswers: [],
      options: [],
      hints: [
        'Hint 1: Ξεκίνησε από τις ακαδημίες της Newell\'s Old Boys.',
        'Hint 2: Μετακόμισε στην Ευρώπη για χάρη της Μπαρσελόνα.',
        'Hint 3: Σήκωσε το Μουντιάλ το 2022 ως αρχηγός.'
      ]
    }
  });

  // 5. ΕΡΩΤΗΣΗ: Guess the Score (Ελεύθερο κείμενο που δεν υπάρχει στο λεξικό)
  await prisma.question.create({
    data: {
      questionText: 'Ποιο ήταν το σκορ στον τελικό του Μουντιάλ 2022 (παράταση, πριν τα πέναλτι);',
      category: 'guess_the_score',
      format: 'input',
      correctAnswers: [],
      customAnswers: ['3-3'], // Εδώ αποθηκεύουμε το σκορ ως string
      options: [],
      hints: ['Μπαπέ και Μέσι έκαναν όργια.']
    }
  });

  console.log('🌱 Το Seeding ολοκληρώθηκε με απόλυτη επιτυχία!');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
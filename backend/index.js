const express = require('express');
const cors = require('cors');
const { PrismaClient } = require('./generated/prisma');
require('dotenv').config();

const app = express();
const prisma = new PrismaClient();
const PORT = process.env.PORT || 5000;

// Middleware
app.use(cors());
app.use(express.json());

// 1. HEALTH CHECK ROUTE
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', message: 'FootQuiz Backend is running perfectly!' });
});

// 2. GET RANDOM QUESTION (Φέρνει μια τυχαία ερώτηση χωρίς να αποκαλύπτει τις σωστές απαντήσεις!)
app.get('/api/questions/random', async (req, res) => {
  try {
    // Παίρνουμε όλες τις ερωτήσεις (σε ένα μεγάλο production app θα γινόταν πιο optimized, αλλά για τώρα είναι super)
    const questions = await prisma.question.findMany();
    if (questions.length === 0) {
      return res.status(404).json({ error: 'Δεν βρέθηκαν ερωτήσεις στη βάση.' });
    }

    // Διαλέγουμε μία τυχαία
    const randomIndex = Math.floor(Math.random() * questions.length);
    const question = questions[randomIndex];

    // ΑΦΑΙΡΟΥΜΕ τις σωστές απαντήσεις πριν τις στείλουμε στο frontend για να μην γίνει cheat!
    const { correctAnswers, customAnswers, ...safeQuestion } = question;

    res.json(safeQuestion);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Σφάλμα κατά τη μεταφορά της ερώτησης.' });
  }
});

// 3. AUTOCOMPLETE SUGGESTIONS (Όταν ο χρήστης πληκτρολογεί στο input, π.χ. "Me" -> βγάζει "Lionel Messi")
app.get('/api/entities/suggest', async (req, res) => {
  const { query, type } = req.query; // π.χ. ?query=messi&type=player

  if (!query || query.length < 2) {
    return res.json([]);
  }

  try {
    const suggestions = await prisma.footballEntity.findMany({
      where: {
        name: {
          contains: query,
          mode: 'insensitive' // Αγνοεί μικρά/κεφαλαία και τόνους
        },
        ...(type && { type }) // Αν του ζητήσουμε μόνο παίκτες ή μόνο ομάδες, φιλτράρει ανάλογα
      },
      take: 5 // Επιστρέφει max 5 αποτελέσματα για να είναι καθαρό το dropdown
    });

    res.json(suggestions);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Σφάλμα κατά το search.' });
  }
});

// 4. VALIDATE ANSWER (Ελέγχει αν η απάντηση είναι σωστή και επιστρέφει αν πέτυχε + την κρυφή εικόνα!)
app.post('/api/questions/validate', async (req, res) => {
  const { questionId, playerAnswer, entityId } = req.body;

  try {
    const question = await prisma.question.findUnique({
      where: { id: parseInt(questionId) }
    });

    if (!question) {
      return res.status(404).json({ error: 'Η ερώτηση δεν βρέθηκε.' });
    }

    let isCorrect = false;

    // Έλεγχος ανάλογα με το format
    if (question.format === '3peat') {
      // Στο 3peat ελέγχουμε αν το entityId που έστειλε ο χρήστης υπάρχει μέσα στο pool των σωστών απαντήσεων
      isCorrect = question.correctAnswers.includes(entityId);
    } 
    else if (entityId && question.correctAnswers.length > 0) {
      // Για κανονικά inputs που βασίζονται στο λεξικό (Entity ID)
      isCorrect = question.correctAnswers.includes(entityId);
    } 
    else if (playerAnswer && question.customAnswers.length > 0) {
      // Για custom απαντήσεις (π.χ. σκορ "3-3" ή "Higher")
      isCorrect = question.customAnswers.some(
        ans => ans.trim().toLowerCase() === playerAnswer.trim().toLowerCase()
      );
    }

    // Επιστρέφουμε το αποτέλεσμα ΚΑΙ την κρυφή revealed εικόνα (αν υπάρχει) για να την δείξει το frontend
    res.json({
      isCorrect,
      revealedImageUrl: question.revealedImageUrl || null,
      // Στέλνουμε πίσω και τις σωστές απαντήσεις ΜΟΝΟ τώρα που το παιχνίδι τελείωσε/απάντησε ο χρήστης
      correctAnswers: question.customAnswers.length > 0 ? question.customAnswers : question.correctAnswers
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Σφάλμα κατά την επαλήθευση.' });
  }
});

// 5. GET ΟΛΟΚΛΗΡΟ ΕΠΕΙΣΟΔΙΟ (COUCH PLAY BOARD)
app.get('/api/quiz/:slug', async (req, res) => {
  try {
    const slug = req.params.slug; // π.χ. "vol-1"

    // Φέρνουμε όλες τις ερωτήσεις που ανήκουν σε αυτό το επεισόδιο
    const questions = await prisma.question.findMany({
      where: { quizSlug: slug }
    });

    if (questions.length === 0) {
      return res.status(404).json({ error: 'Το επεισόδιο δεν βρέθηκε.' });
    }

    // Ομαδοποίηση ανά κατηγορία (boardCategory) για να χτιστεί το ταμπλό
    const categoriesMap = {};

    questions.forEach(q => {
      if (!categoriesMap[q.boardCategory]) {
        categoriesMap[q.boardCategory] = {
          name: q.boardCategory,
          logo: '⚽', // Αργότερα μπορούμε να βάλουμε custom logos ανά κατηγορία
          questions: []
        };
      }

      // Προσαρμογή των δεδομένων στη μορφή που περιμένει το UI σου
      categoriesMap[q.boardCategory].questions.push({
        id: q.id, // Το στέλνουμε για να μπορούμε να κάνουμε validate κρυφά
        level: q.points, 
        points: q.points,
        type: q.format,
        questionText: q.questionText,
        image: q.imageUrl || null,
        answerImage: q.revealedImageUrl || null,
        
        // ⚠️ ΠΡΟΣΩΡΙΝΑ: Στέλνουμε τα data "χύμα" για να μην σπάσει το script-couch.js σου.
        // Στο επόμενο βήμα, θα σβήσουμε τις απαντήσεις από εδώ και θα τις ελέγχουμε με ασφάλεια μέσω του server!
        options: q.options || [],
        clues: q.hints || [],
        correctAnswer: q.customAnswers[0] || "",
        correctAnswers: q.format === 'top5' || q.format === '3peat' ? [q.customAnswers] : [] 
      });
    });

    // Μετατροπή σε JSON που καταλαβαίνει το παιχνίδι σου
    const responseData = {
      quizTitle: `COUCH PLAY - ${slug.toUpperCase()}`,
      categories: Object.values(categoriesMap)
    };

    res.json(responseData);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Σφάλμα φόρτωσης επεισοδίου.' });
  }
});

// 5. GET ΟΛΟΚΛΗΡΟ ΕΠΕΙΣΟΔΙΟ (ANTI-CHEAT VERSION)
app.get('/api/quiz/:slug', async (req, res) => {
  try {
    const slug = req.params.slug;
    const questions = await prisma.question.findMany({ where: { quizSlug: slug } });

    if (questions.length === 0) return res.status(404).json({ error: 'Το επεισόδιο δεν βρέθηκε.' });

    const categoriesMap = {};
    questions.forEach(q => {
      if (!categoriesMap[q.boardCategory]) {
        categoriesMap[q.boardCategory] = { name: q.boardCategory, logo: '⚽', questions: [] };
      }

      // ΠΡΟΣΟΧΗ: ΚΡΥΒΟΥΜΕ ΤΙΣ ΑΠΑΝΤΗΣΕΙΣ! Δεν στέλνουμε τίποτα στο frontend.
      categoriesMap[q.boardCategory].questions.push({
        id: q.id, // Χρειαζόμαστε το ID για να ρωτήσουμε τον Δικαστή αργότερα
        level: q.points, 
        points: q.points,
        type: q.format,
        questionText: q.questionText,
        image: q.imageUrl || null,
        options: q.options || [],
        clues: q.hints || []
      });
    });

    res.json({
      quizTitle: `COUCH PLAY - ${slug.toUpperCase()}`,
      categories: Object.values(categoriesMap)
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Σφάλμα φόρτωσης επεισοδίου.' });
  }
});

// 6. VALIDATE ΑΠΑΝΤΗΣΗΣ (Ο ΚΡΥΦΟΣ ΔΙΚΑΣΤΗΣ)
app.post('/api/quiz/validate', async (req, res) => {
  const { questionId, playerAnswer } = req.body;

  try {
    // Βρίσκουμε την ερώτηση στη βάση
    const question = await prisma.question.findUnique({ where: { id: parseInt(questionId) } });
    if (!question) return res.status(404).json({ error: 'Η ερώτηση δεν βρέθηκε.' });

    // Μετατρέπουμε την απάντηση σε πεζά γράμματα για να μην κόβει λάθος λόγω κεφαλαίων
    const normalizedPlayerAnswer = String(playerAnswer).trim().toLowerCase();

    // Ψάχνουμε αν αυτό που έγραψε ο παίκτης υπάρχει μέσα στις σωστές απαντήσεις της βάσης
    const isCorrect = question.customAnswers.some(
      ans => ans.trim().toLowerCase() === normalizedPlayerAnswer
    );

    // Επιστρέφουμε την ετυμηγορία
    res.json({
      isCorrect: isCorrect,
      // Στέλνουμε πίσω όλες τις σωστές απαντήσεις ΜΟΝΟ ΤΩΡΑ (αφού μάντεψε) για να τις δείξει η οθόνη!
      correctAnswers: question.customAnswers, 
      answerImage: question.revealedImageUrl || null
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Σφάλμα κατά την επαλήθευση.' });
  }
});

// Εκκίνηση Server
app.listen(PORT, () => {
  console.log(`🚀 Server running on http://localhost:${PORT}`);
});
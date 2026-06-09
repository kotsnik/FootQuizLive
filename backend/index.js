const express = require('express');
const path = require('path');
const cors = require('cors');
const { PrismaClient } = require('./generated/prisma');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcrypt');
require('dotenv').config();

const app = express();
const prisma = new PrismaClient();
const PORT = process.env.PORT || 5000;
const JWT_SECRET = process.env.JWT_SECRET || 'footquiz-admin-secret-2024';

// Middleware
app.use(cors({
  origin: '*', // Επιτρέπει κλήσεις από παντού για δοκιμή
  methods: ['GET', 'POST', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));
app.use(express.json());

// TEST ROUTE
app.get('/api/test', (req, res) => {
  res.send('Ο server λειτουργεί και διαβάζει το index.js!');
});

// ==========================================
// 🔐 AUTH MIDDLEWARE & ENDPOINTS
// ==========================================

// Middleware: ελέγχει JWT — αν EDITOR κάνει DELETE → 403
function authenticateAdmin(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'Απαιτείται σύνδεση.' });
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.adminUser = decoded;
    // EDITOR δεν μπορεί DELETE
    if (req.method === 'DELETE' && decoded.role !== 'SUPERADMIN') {
      return res.status(403).json({ error: 'Δεν έχεις δικαίωμα διαγραφής.' });
    }
    next();
  } catch {
    return res.status(401).json({ error: 'Άκυρο ή ληγμένο token.' });
  }
}

// LOGIN
app.post('/api/admin/login', async (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) return res.status(400).json({ error: 'Συμπλήρωσε username και password.' });
  try {
    const user = await prisma.adminUser.findUnique({ where: { username } });
    if (!user) return res.status(401).json({ error: 'Λάθος στοιχεία.' });
    const valid = await bcrypt.compare(password, user.password);
    if (!valid) return res.status(401).json({ error: 'Λάθος στοιχεία.' });
    const token = jwt.sign(
      { id: user.id, username: user.username, role: user.role },
      JWT_SECRET,
      { expiresIn: '24h' }
    );
    res.json({ token, role: user.role, username: user.username });
  } catch (error) {
    res.status(500).json({ error: 'Σφάλμα κατά το login.' });
  }
});

// SETUP: Δημιουργία πρώτου SUPERADMIN (μόνο αν δεν υπάρχει ήδη κανείς)
app.post('/api/admin/setup', async (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) return res.status(400).json({ error: 'Συμπλήρωσε username και password.' });
  try {
    const count = await prisma.adminUser.count();
    if (count > 0) return res.status(403).json({ error: 'Υπάρχει ήδη admin χρήστης. Χρησιμοποίησε το login.' });
    const hashed = await bcrypt.hash(password, 10);
    const user = await prisma.adminUser.create({
      data: { username, password: hashed, role: 'SUPERADMIN' }
    });
    res.json({ message: `✅ SUPERADMIN "${user.username}" δημιουργήθηκε επιτυχώς!` });
  } catch (error) {
    res.status(500).json({ error: 'Σφάλμα κατά τη δημιουργία.' });
  }
});

// 🔥 Η DYNAMIC ΛΙΣΤΑ ΚΑΤΗΓΟΡΙΩΝ ΠΟΥ ΜΠΟΡΕΙ ΝΑ ΜΕΓΑΛΩΝΕΙ/ΜΙΚΡΑΙΝΕΙ Live
let dbCategories = [
    "📖ΙΣΤΟΡΙΑ",
    "🌍ΓΕΩΓΡΑΦΙΑ",
    "🔝TOP 5",
    "🏆3-PEAT",
    "👤WHO AM I?",
    "🔢MULTIPLE CHOICE",
    "👥TEAMATES WEB",
    "📊HIGHER/LOWER",
    "📅GUESS THE YEAR",
    "🧩MISSING XI",
    "🛫CAREER PATH",
    "🗣️GOSSIP",
    "🧑🏻‍💼MANAGER ID",
    "📷PHOTO QUIZ",
    "🤹🏻50/50",
    "🛑GUESS THE LOGO",
    "📟GUESS THE SCORE"
];

// 1. HEALTH CHECK ROUTE
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', message: 'FootQuiz Backend is running perfectly!' });
});

// 2. GET RANDOM QUESTION
app.get('/api/questions/random', async (req, res) => {
  try {
    const questions = await prisma.question.findMany();
    if (questions.length === 0) return res.status(404).json({ error: 'Δεν βρέθηκαν ερωτήσεις στη βάση.' });

    const randomIndex = Math.floor(Math.random() * questions.length);
    const question = questions[randomIndex];

    const { correctAnswers, customAnswers, ...safeQuestion } = question;
    res.json(safeQuestion);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Σφάλμα κατά τη μεταφορά της ερώτησης.' });
  }
});

// 3. GET ΟΛΟΚΛΗΡΟ ΕΠΕΙΣΟΔΙΟ (ANTI-CHEAT VERSION)
app.get('/api/quiz/:slug', async (req, res) => {
  try {
    const slug = req.params.slug;
    const questions = await prisma.question.findMany({ where: { quizSlug: slug } });

    if (questions.length === 0) return res.status(404).json({ error: 'Το επεισόδιο δεν βρέθηκε.' });

    // Φέρνουμε το πραγματικό title του quiz από τον πίνακα Quiz
    const quizInfo = await prisma.quiz.findUnique({ where: { slug: slug } });

    const categoriesMap = {};
    questions.forEach(q => {
      if (!categoriesMap[q.boardCategory]) {
        categoriesMap[q.boardCategory] = { name: q.boardCategory, logo: '⚽', questions: [] };
      }

      // ΠΡΟΣΟΧΗ: ΚΡΥΒΟΥΜΕ ΤΙΣ ΑΠΑΝΤΗΣΕΙΣ! Δεν στέλνουμε τίποτα στο frontend.
      categoriesMap[q.boardCategory].questions.push({
        id: q.id, 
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
      quizTitle: (quizInfo && quizInfo.title) ? quizInfo.title : slug.replace(/-/g, ' ').toUpperCase(),
      categories: Object.values(categoriesMap)
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Σφάλμα φόρτωσης επεισοδίου.' });
  }
});

app.post('/api/quiz/validate', async (req, res) => {
  const { questionId, playerAnswer } = req.body;
  
  console.log("--- DEBUG VALIDATE ---");
  console.log("Player ID:", questionId, "Player Answer:", playerAnswer);

  try {
    const question = await prisma.question.findUnique({ where: { id: parseInt(questionId) } });
    if (!question) return res.status(404).json({ error: 'Η ερώτηση δεν βρέθηκε.' });
    // Πρόσθεσε αυτό για να δούμε τι ακριβώς έχουμε στα χέρια μας
    console.log("--- FULL QUESTION OBJECT FROM DB ---");
    console.log(JSON.stringify(question, null, 2)); 
    console.log("-------------------------------------");

    const normalizedPlayerAnswer = String(playerAnswer || "").trim().toLowerCase();
    let isCorrect = false;
    let displayAnswers = [];  // Εμφανίζονται στην αποκάλυψη (primary)
    let validAnswers = [];    // Όλα τα αποδεκτά (primary + aliases + alternatives)

    // 1. Custom primary answers (κείμενο χωρίς entity)
    if (question.customAnswers && question.customAnswers.length > 0) {
      displayAnswers.push(...question.customAnswers);
      validAnswers.push(...question.customAnswers.map(a => String(a).trim().toLowerCase()));
    }

    // 2. Entity IDs → resolve σε ονόματα + aliases
    if (question.correctAnswers && question.correctAnswers.length > 0) {
      const entityIds = question.correctAnswers.map(id => parseInt(id)).filter(id => !isNaN(id));
      const entities = await prisma.footballEntity.findMany({ where: { id: { in: entityIds } } });

      entityIds.forEach(id => {
        const entity = entities.find(e => e.id === id);
        if (entity) {
          displayAnswers.push(entity.name);
          validAnswers.push(entity.name.trim().toLowerCase());
          if (entity.aliases?.length) entity.aliases.forEach(a => validAnswers.push(a.trim().toLowerCase()));
        }
      });
    }

    // 3. Alternative answers — αποδεκτές ΚΑΙ εμφανίζονται στην αποκάλυψη
    if (question.alternativeAnswers && question.alternativeAnswers.length > 0) {
      question.alternativeAnswers.forEach(alt => {
        validAnswers.push(alt.trim().toLowerCase());
        displayAnswers.push(alt); // Εμφανίζονται και αυτές στην αποκάλυψη
      });
    }

    // 4. Έλεγχος απάντησης
    if (playerAnswer !== "INIT") {
      isCorrect = validAnswers.some(a => a === normalizedPlayerAnswer);
    }

    // requiredCount: πόσα inputs χρειάζεται να συμπληρώσει ο παίκτης
    const primaryCount = (question.correctAnswers?.length || 0) + (question.customAnswers?.length || 0);

    // requiresLock: true αν έχει entities από το λεξικό (χρειάζεται autocomplete)
    // false αν είναι μόνο custom κείμενα (π.χ. χρονιές, σκορ)
    const requiresLock = question.correctAnswers.length > 0;

    // 🔥 ANSWER EXTRAS: canonical αποθήκευση = [entities..., customs..., alts...]
    // Τα ξαναβάζουμε στη σειρά των displayAnswers (customs → entities → alts)
    const _extras = question.answerExtras || [];
    const _nE = question.correctAnswers?.length || 0;
    const _nC = question.customAnswers?.length || 0;
    const _entityExtras = _extras.slice(0, _nE);
    const _customExtras = _extras.slice(_nE, _nE + _nC);
    const _altExtras = _extras.slice(_nE + _nC);
    const displayExtras = [..._customExtras, ..._entityExtras, ..._altExtras];

    // extraText: το extra της απάντησης που βρήκε ο παίκτης (ή της 1ης στην αποκάλυψη)
    let extraText = "";
    if (displayExtras.length > 0) {
      if (playerAnswer !== "INIT" && isCorrect) {
        const mi = displayAnswers.findIndex(a => String(a).trim().toLowerCase() === normalizedPlayerAnswer);
        extraText = (mi !== -1 ? displayExtras[mi] : displayExtras[0]) || "";
      } else {
        extraText = displayExtras[0] || "";
      }
    }

    console.log("Display answers:", displayAnswers);
    console.log("Valid answers (incl. aliases + alternatives):", validAnswers);
    console.log("Is Correct:", isCorrect);

    res.json({
      isCorrect: isCorrect,
      correctAnswer: displayAnswers.length > 0 ? displayAnswers[0] : null,
      correctAnswers: displayAnswers,
      answerExtras: displayExtras,
      extraText: extraText,
      requiredCount: primaryCount,
      requiresLock: requiresLock,
      answerImage: question.revealedImageUrl || null
    });

  } catch (error) {
    console.error("Σφάλμα στο Validate:", error);
    res.status(500).json({ error: 'Σφάλμα κατά την επαλήθευση.' });
  }
});
// ==========================================
// 🔍 ΑΝΑΖΗΤΗΣΗ ΟΝΤΟΤΗΤΩΝ (AUTOCOMPLETE & CMS) - ΔΙΟΡΘΩΜΕΝΟ!
// ==========================================
app.get('/api/dictionary/search', async (req, res) => {
    const { q, type } = req.query;
    if (!q) return res.json([]);

    try {
        // startsWith σε οποιαδήποτε λέξη:
        // "q%"   = ξεκινάει με q
        // "% q%" = υπάρχει λέξη μετά από κενό που ξεκινάει με q
        const startPattern = q + '%';
        const wordPattern  = '% ' + q + '%';

        let results;
        if (type && type !== 'all' && type !== 'custom') {
            results = await prisma.$queryRaw`
                SELECT * FROM "FootballEntity"
                WHERE (
                    name ILIKE ${startPattern}
                    OR name ILIKE ${wordPattern}
                    OR EXISTS (SELECT 1 FROM unnest(aliases) AS a WHERE a ILIKE ${startPattern})
                )
                AND type = ${type}
                LIMIT 30
            `;
        } else {
            results = await prisma.$queryRaw`
                SELECT * FROM "FootballEntity"
                WHERE
                    name ILIKE ${startPattern}
                    OR name ILIKE ${wordPattern}
                    OR EXISTS (SELECT 1 FROM unnest(aliases) AS a WHERE a ILIKE ${startPattern})
                LIMIT 30
            `;
        }

        // Βρίσκει το isPopular field ανεξάρτητα αν το $queryRaw το επιστρέφει ως isPopular ή ispopular
        const getPopular = (entity) => {
            const key = Object.keys(entity).find(k => k.toLowerCase() === 'ispopular');
            return key ? !!entity[key] : false;
        };

        // isPopular πρώτοι, μετά αλφαβητικά
        results.sort((a, b) => {
            const aPop = getPopular(a);
            const bPop = getPopular(b);
            if (aPop && !bPop) return -1;
            if (!aPop && bPop) return 1;
            return a.name.localeCompare(b.name);
        });

        res.json(results.slice(0, 15));
    } catch (error) {
        console.error("❌ Σφάλμα κατά την αναζήτηση:", error);
        res.status(500).json({ error: "Σφάλμα αναζήτησης" });
    }
});


// ==========================================
// ADMIN PANEL APIs (ΤΟ ΣΤΡΑΤΗΓΕΙΟ)
// ==========================================

// 6. ΠΡΟΣΘΗΚΗ ΝΕΟΥ ΠΑΙΚΤΗ/ΟΜΑΔΑΣ ΣΤΟ ΛΕΞΙΚΟ
app.post('/api/admin/dictionary', async (req, res) => {
  try {
    const { name, type } = req.body;
    
    // Ελέγχουμε αν υπάρχει ήδη για να μη γεμίσει η βάση διπλότυπα
    const existing = await prisma.footballEntity.findFirst({
      where: { name: { equals: name, mode: 'insensitive' } }
    });
    
    if (existing) {
      return res.status(400).json({ error: 'Αυτή η εγγραφή υπάρχει ήδη στο λεξικό!' });
    }

    const newEntity = await prisma.footballEntity.create({
      data: { name, type }
    });
    
    res.json({ message: 'Προστέθηκε επιτυχώς!', entity: newEntity });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Σφάλμα κατά την προσθήκη στο λεξικό.' });
  }
});

// 7. ΔΗΜΙΟΥΡΓΙΑ ΝΕΑΣ ΕΡΩΤΗΣΗΣ ΓΙΑ ΤΟ ΤΑΜΠΛΟ
app.post('/api/admin/questions', async (req, res) => {
  try {
    const data = req.body;
    
    const newQuestion = await prisma.question.create({
      data: {
        questionText: data.questionText,
        category: data.category || 'general',
        format: data.format || 'input',
        quizSlug: data.quizSlug,           // π.χ. "vol-1"
        boardCategory: data.boardCategory, // π.χ. "CHAMPIONS LEAGUE"
        points: parseInt(data.points),     // π.χ. 1, 2, ή 3
        correctAnswers: data.correctAnswers || [], // Εδώ μπαίνουν τα IDs (π.χ. [15])
        customAnswers: data.customAnswers || [],   // Εδώ μπαίνουν τα κείμενα (π.χ. ["2-1"])
        options: data.options || [],
        hints: data.hints || []
      }
    });
    
    res.json({ message: 'Η ερώτηση αποθηκεύτηκε επιτυχώς!', question: newQuestion });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Σφάλμα κατά την αποθήκευση της ερώτησης.' });
  }
});

// A1. ΦΕΡΝΕΙ ΟΛΑ ΤΑ ΔΙΑΘΕΣΙΜΑ ΚΟΥΙΖ ΓΙΑ ΤΗ ΛΙΣΤΑ ΤΟΥ ADMIN & ΤΟΥ COUCH PLAY
app.get('/api/admin/quizzes', async (req, res) => {
  try {
    const isAdmin = req.query.admin === 'true';

    // Αν ?admin=true → απαιτεί auth
    if (isAdmin) {
      const authHeader = req.headers['authorization'];
      const token = authHeader && authHeader.split(' ')[1];
      if (!token) return res.status(401).json({ error: 'Απαιτείται σύνδεση.' });
      try { jwt.verify(token, JWT_SECRET); } catch { return res.status(401).json({ error: 'Άκυρο token.' }); }
    }

    // Admin βλέπει ΟΛΑ, το game βλέπει μόνο published
    const quizzes = await prisma.quiz.findMany({
      where: isAdmin ? {} : { isPublished: true },
      orderBy: { createdAt: 'desc' }
    });

    const questionsCount = await prisma.question.groupBy({
      by: ['quizSlug'],
      _count: { id: true }
    });

    const result = quizzes.map(q => {
      const qCount = questionsCount.find(c => c.quizSlug === q.slug);
      return {
        slug: q.slug,
        title: q.title,
        category: q.category,
        color: q.color,
        releaseDate: q.releaseDate,
        icon: q.icon,
        isPublished: q.isPublished,
        createdAt: q.createdAt,
        totalQuestions: qCount ? qCount._count.id : 0
      };
    });

    res.json(result);
  } catch (error) {
    console.error("Σφάλμα στο A1:", error);
    res.status(500).json({ error: 'Σφάλμα κατά τη λήψη των κουίζ.' });
  }
});

// A2. ΦΕΡΝΕΙ ΟΛΟΚΛΗΡΟ ΤΟ ΚΟΥΙΖ ΜΕ ΤΙΣ ΚΡΥΦΕΣ ΑΠΑΝΤΗΣΕΙΣ + ΤΑ ΘΕΜΑΤΑ (ΓΙΑ EDIT)
app.get('/api/admin/quiz/:slug', authenticateAdmin, async (req, res) => {
  try {
    const slug = req.params.slug;
    const questions = await prisma.question.findMany({ where: { quizSlug: slug } });
    const quizDetails = await prisma.quiz.findUnique({ where: { slug: slug } });

    // Resolve όλα τα entity IDs με μία DB call
    const allEntityIds = [...new Set(questions.flatMap(q => q.correctAnswers).filter(id => !isNaN(id)))];
    const entities = allEntityIds.length > 0
      ? await prisma.footballEntity.findMany({ where: { id: { in: allEntityIds } } })
      : [];
    const entityMap = Object.fromEntries(entities.map(e => [e.id, e]));

    const questionsWithUiAnswers = questions.map(q => {
      let uiAnswers = [];

      // answerExtras canonical order = [entities..., customs..., alts...]
      const extras = q.answerExtras || [];
      const nEntities = q.correctAnswers.length;
      const isMC = ['multiple_choice', '50_50'].includes(q.format);
      // Για MC, το customAnswers[0] είναι η σωστή επιλογή (όχι κανονικό uiAnswer)
      const nCustoms = isMC ? 0 : q.customAnswers.length;
      const entityExtras = extras.slice(0, nEntities);
      const customExtras = extras.slice(nEntities, nEntities + (isMC ? q.customAnswers.length : nCustoms));
      const altExtras = extras.slice(nEntities + (isMC ? q.customAnswers.length : nCustoms));

      // Primary: entity IDs → uiAnswers με role='required'
      let eIdx = 0;
      q.correctAnswers.forEach(id => {
        const entity = entityMap[parseInt(id)];
        if (entity) uiAnswers.push({ type: entity.type, text: entity.name, id: String(entity.id), role: 'required', extra: entityExtras[eIdx] || '' });
        eIdx++;
      });

      // Primary: custom texts → uiAnswers με role='required'
      if (!isMC) {
        q.customAnswers.forEach((text, i) => uiAnswers.push({ type: 'custom', text, id: '', role: 'required', extra: customExtras[i] || '' }));
      }

      // Alternative: → uiAnswers με role='alternative'
      if (q.alternativeAnswers?.length) {
        q.alternativeAnswers.forEach((text, i) => uiAnswers.push({ type: 'custom', text, id: '', role: 'alternative', extra: altExtras[i] || '' }));
      }

      // MC: correctIndex + optionExtras (extra μόνο στη σωστή επιλογή)
      let correctIndex = 0;
      let optionExtras = [];
      if (isMC && q.customAnswers.length > 0) {
        const idx = (q.options || []).indexOf(q.customAnswers[0]);
        correctIndex = idx !== -1 ? idx : 0;
        // Το extra της σωστής επιλογής ήταν αποθηκευμένο στο customExtras (μετά τα entities)
        const mcExtra = extras[nEntities] || '';
        optionExtras = (q.options || []).map((opt, i) => (i === correctIndex ? mcExtra : ''));
      }

      return { ...q, uiAnswers, correctIndex, options: q.options || [], optionExtras };
    });

    res.json({ details: quizDetails, questions: questionsWithUiAnswers });
  } catch (error) {
    console.error("Σφάλμα στο A2:", error);
    res.status(500).json({ error: 'Σφάλμα κατά τη λήψη των δεδομένων επεξεργασίας.' });
  }
});

// A3. ΜΑΖΙΚΗ ΑΠΟΘΗΚΕΥΣΗ/ΕΝΗΜΕΡΩΣΗ ΟΛΟΥ ΤΟΥ ΚΟΥΙΖ
app.post('/api/admin/quiz/save', authenticateAdmin, async (req, res) => {
  // 🔥 ΕΔΩ ΗΤΑΝ ΤΟ ΛΑΘΟΣ: Προσθέσαμε το releaseDate για να το "πιάνει" από το Admin
  const { quizSlug, quizTitle, category, color, icon, releaseDate, isPublished, questions } = req.body;
  
  // EDITOR δεν μπορεί να κάνει Publish
  if (req.adminUser.role !== 'SUPERADMIN' && isPublished) {
    return res.status(403).json({ error: 'Μόνο ο SUPERADMIN μπορεί να κάνει Publish ένα Quiz.' });
  }
  
  if (!quizSlug) return res.status(400).json({ error: "Το slug είναι υποχρεωτικό." });

  try {
    await prisma.$transaction([
      // 1. Ενημερώνει ή Δημιουργεί την καταχώρηση στον πίνακα Quiz
      prisma.quiz.upsert({
        where: { slug: quizSlug },
        update: { 
            title: quizTitle || quizSlug,
            category: category || 'classic',
            color: color || 'emerald',
            icon: icon || null,
            releaseDate: releaseDate || null,
            isPublished: !!isPublished
        },
        create: { 
            slug: quizSlug, 
            title: quizTitle || quizSlug,
            category: category || 'classic',
            color: color || 'emerald',
            icon: icon || null,
            releaseDate: releaseDate || null,
            isPublished: !!isPublished
        }
      }),
      // 2. Διαγράφει τις παλιές ερωτήσεις
      prisma.question.deleteMany({ where: { quizSlug: quizSlug } }),
      // 3. Βάζει τις νέες με τον ΣΩΣΤΟ ΔΙΑΧΩΡΙΣΜΟ απαντήσεων
      prisma.question.createMany({
        data: questions.map(q => {
          
          let finalCorrectIds = [];
          let finalCustomTexts = [];
          let finalAlternativeTexts = [];
          // Extras παράλληλα σε κάθε bucket (canonical order: entities → customs → alts)
          let entityExtras = [];
          let customExtras = [];
          let altExtras = [];

          if (q.uiAnswers && Array.isArray(q.uiAnswers)) {
              q.uiAnswers.forEach(ans => {
                  if (!ans.text || !ans.text.trim()) return; // skip empty
                  const extra = (ans.extra || '').trim();

                  if (ans.role === 'alternative') {
                      // Εναλλακτική: αποδεκτή αλλά δεν εμφανίζεται στην αποκάλυψη
                      finalAlternativeTexts.push(ans.text.trim());
                      altExtras.push(extra);
                  } else {
                      // Primary required answer
                      if (ans.type === 'custom') {
                          finalCustomTexts.push(ans.text.trim());
                          customExtras.push(extra);
                      } else {
                          if (ans.id) {
                              finalCorrectIds.push(parseInt(ans.id));
                              entityExtras.push(extra);
                          } else {
                              finalCustomTexts.push(ans.text.trim());
                              customExtras.push(extra);
                          }
                      }
                  }
              });
          }

          if (['multiple_choice', '50_50'].includes(q.format) && q.options && q.correctIndex !== undefined) {
              finalCustomTexts.push(q.options[q.correctIndex]);
              // Extra της σωστής επιλογής (αν υπάρχει optionExtras array)
              const optExtra = (q.optionExtras && q.optionExtras[q.correctIndex]) ? String(q.optionExtras[q.correctIndex]).trim() : '';
              customExtras.push(optExtra);
          }

          // answerExtras = [entities..., customs..., alts...]  (ίδια σειρά με A2 uiAnswers)
          const finalAnswerExtras = [...entityExtras, ...customExtras, ...altExtras];

          return {
            quizSlug: quizSlug,
            boardCategory: q.boardCategory.toUpperCase().trim(),
            points: parseInt(q.points),
            format: q.format,
            questionText: q.questionText,
            imageUrl: q.imageUrl || null,
            revealedImageUrl: q.revealedImageUrl || null,
            correctAnswers: finalCorrectIds,
            customAnswers: finalCustomTexts,
            alternativeAnswers: finalAlternativeTexts,
            answerExtras: finalAnswerExtras,
            options: q.options || [],
            hints: q.hints || [],
            category: 'general'
          };
        })
      })
    ]);
    res.json({ message: 'Το κουίζ αποθηκεύτηκε επιτυχώς!' });
  } catch (error) {
    console.error("Σφάλμα στο Save Quiz:", error);
    res.status(500).json({ error: 'Σφάλμα κατά τη μαζική αποθήκευση.' });
  }
});
// A4. ΟΡΙΣΤΙΚΗ ΔΙΑΓΡΑΦΗ ΟΛΟΥ ΤΟΥ ΚΟΥΙΖ ΚΑΙ ΤΩΝ ΕΡΩΤΗΣΕΩΝ ΤΟΥ
app.delete('/api/admin/quiz/delete/:slug', authenticateAdmin, async (req, res) => {
  const slug = req.params.slug;
  try {
    // Χρησιμοποιούμε transaction για να σβήσουμε πρώτα τις ερωτήσεις και μετά το κουίζ
    await prisma.$transaction([
      // 1. Σβήνουμε τις ερωτήσεις (για να μην υπάρχουν "ορφανές")
      prisma.question.deleteMany({
        where: { quizSlug: slug }
      }),
      // 2. Σβήνουμε το ίδιο το Κουίζ από τον πίνακα Quiz
      prisma.quiz.delete({
        where: { slug: slug }
      })
    ]);

    res.json({ 
      message: `Το κουίζ "${slug.toUpperCase()}" και οι ερωτήσεις του διαγράφηκαν οριστικά!` 
    });
  } catch (error) {
    console.error("Σφάλμα κατά τη διαγραφή του κουίζ:", error);
    // Αν το κουίζ δεν υπάρχει καν (π.χ. έχει ήδη διαγραφεί), να μην "σκάει" με 500 αλλά να το προσπερνάει
    if (error.code === 'P2025') {
       return res.json({ message: "Το κουίζ έχει ήδη διαγραφεί." });
    }
    res.status(500).json({ error: 'Αποτυχία κατά τη διαγραφή του κουίζ από τη βάση δεδομένων.' });
  }
});

// ==========================================
// API ΚΑΤΗΓΟΡΙΩΝ (ΓΙΑ ΤΟ ADMIN PANEL)
// ==========================================

// C1. ΣΤΕΛΝΕΙ ΟΛΕΣ ΤΙΣ ΚΑΤΗΓΟΡΙΕΣ ΣΤΟ FRONTEND
app.get('/api/admin/categories', authenticateAdmin, (req, res) => {
  res.json(dbCategories);
});

// C2. ΠΡΟΣΘΗΚΗ ΝΕΑΣ ΚΑΤΗΓΟΡΙΑΣ
app.post('/api/admin/categories/add', authenticateAdmin, (req, res) => {
  const { name } = req.body;
  if (!name) return res.status(400).json({ error: 'Το όνομα είναι υποχρεωτικό.' });
  
  const formattedName = name.toUpperCase().trim();
  if (!dbCategories.includes(formattedName)) {
    dbCategories.push(formattedName);
  }
  res.json({ message: 'Η κατηγορία προστέθηκε!', categories: dbCategories });
});

// C3. ΔΙΑΓΡΑΦΗ ΚΑΤΗΓΟΡΙΑΣ
app.delete('/api/admin/categories/delete', authenticateAdmin, (req, res) => {
  const { name } = req.body;
  if (!name) return res.status(400).json({ error: 'Το όνομα είναι υποχρεωτικό.' });

  // Αφαιρεί την κατηγορία από τον πίνακα
  dbCategories = dbCategories.filter(cat => cat !== name);
  
  res.json({ message: 'Η κατηγορία διαγράφηκε!', categories: dbCategories });
});

// ==========================================
// PENALTY APIs (ΞΑΦΝΙΚΟΣ ΘΑΝΑΤΟΣ & MULTIPLAYER)
// ==========================================

// P1. ΦΕΡΝΕΙ ΤΥΧΑΙΑ ΠΕΝΑΛΤΙ (ΜΕ ANTI-REPEAT LOGIC)
app.post('/api/penalties/random', async (req, res) => {
  try {
    // 🧠 ANTI-REPEAT ΛΟΓΙΚΗ: Το frontend θα μας στέλνει τα IDs που έχει ήδη παίξει ο χρήστης
    const { playedIds } = req.body || { playedIds: [] };
    
    // Φέρνουμε όσα πέναλτι ΔΕΝ έχουν αυτό το ID
    let penalties = await prisma.penalty.findMany({
        where: {
            id: { notIn: playedIds.map(id => parseInt(id)) }
        }
    });

    // Αν τα έχει παίξει ΟΛΑ (άδειασε η δεξαμενή), του τα ξαναδίνουμε όλα από την αρχή!
    if (penalties.length === 0) {
        penalties = await prisma.penalty.findMany();
    }

    // Ανακατεύει τη λίστα για να βγουν τυχαία
    const shuffled = penalties.sort(() => 0.5 - Math.random());
    res.json(shuffled);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Σφάλμα φόρτωσης πέναλτι.' });
  }
});

// P2. [ADMIN] ΦΕΡΝΕΙ ΟΛΑ ΤΑ ΠΕΝΑΛΤΙ ΓΙΑ ΤΗ ΛΙΣΤΑ ΣΤΟ ΣΤΡΑΤΗΓΕΙΟ
app.get('/api/admin/penalties', authenticateAdmin, async (req, res) => {
  try {
    const penalties = await prisma.penalty.findMany({ orderBy: { id: 'desc' } });
    res.json(penalties);
  } catch (error) {
    res.status(500).json({ error: 'Σφάλμα φόρτωσης λίστας πέναλτι.' });
  }
});

// P3. [ADMIN] ΑΠΟΘΗΚΕΥΣΗ (ADD Ή EDIT) ΠΕΝΑΛΤΙ
app.post('/api/admin/penalties/save', authenticateAdmin, async (req, res) => {
  try {
    const { id, questionText, optionA, optionB, correctIndex } = req.body;
    
    if (!questionText || !optionA || !optionB || correctIndex === undefined) {
      return res.status(400).json({ error: 'Λείπουν πεδία!' });
    }

    if (id) {
        // Αν υπάρχει ID, κάνουμε Edit
        const updated = await prisma.penalty.update({
            where: { id: parseInt(id) },
            data: { questionText, optionA, optionB, correctIndex: parseInt(correctIndex) }
        });
        res.json({ message: 'Το πέναλτι ενημερώθηκε!', penalty: updated });
    } else {
        // Αν δεν υπάρχει ID, κάνουμε Add
        const newPenalty = await prisma.penalty.create({
          data: { questionText, optionA, optionB, correctIndex: parseInt(correctIndex) }
        });
        res.json({ message: 'Το πέναλτι προστέθηκε!', penalty: newPenalty });
    }
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Σφάλμα κατά την αποθήκευση του πέναλτι.' });
  }
});

// P4. [ADMIN] ΔΙΑΓΡΑΦΗ ΠΕΝΑΛΤΙ
app.delete('/api/admin/penalties/delete/:id', authenticateAdmin, async (req, res) => {
  try {
    await prisma.penalty.delete({
      where: { id: parseInt(req.params.id) }
    });
    res.json({ message: 'Το πέναλτι διαγράφηκε οριστικά!' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Σφάλμα διαγραφής.' });
  }
});


// ==========================================
// 📚 DICTIONARY CMS (ADMIN PANEL CRUD)
// ==========================================

// 1. ΑΠΟΘΗΚΕΥΣΗ (ADD ή EDIT)
app.post('/api/admin/dictionary/save', authenticateAdmin, async (req, res) => {
    const { id, name, type, position, birthDate, aliases } = req.body;
    
    try {
        if (id) {
            // Αν υπάρχει ID, κάνουμε EDIT (Update)
            const updated = await prisma.footballEntity.update({
                where: { id: parseInt(id) },
                data: { name, type, position, birthDate, aliases }
            });
            res.json({ message: 'Η οντότητα ενημερώθηκε επιτυχώς!', entity: updated });
        } else {
            // Αν ΔΕΝ υπάρχει ID, κάνουμε ADD (Create)
            const created = await prisma.footballEntity.create({
                data: { name, type, position, birthDate, aliases }
            });
            res.json({ message: 'Η νέα οντότητα δημιουργήθηκε!', entity: created });
        }
    } catch (error) {
        res.status(500).json({ error: "Σφάλμα κατά την αποθήκευση." });
    }
});

// 2. ΔΙΑΓΡΑΦΗ (DELETE)
app.delete('/api/admin/dictionary/delete/:id', authenticateAdmin, async (req, res) => {
    try {
        await prisma.footballEntity.delete({
            where: { id: parseInt(req.params.id) }
        });
        res.json({ message: 'Η οντότητα διαγράφηκε οριστικά!' });
    } catch (error) {
        res.status(500).json({ error: "Σφάλμα κατά τη διαγραφή." });
    }
});
// ==========================================
// STATIC FILES & SPA ROUTING
// ==========================================

// 1. Σερβίρουμε τα στατικά αρχεία από τον root φάκελο (όπου είναι το index.html και το style.css)
// Το __dirname είναι το /backend, οπότε το '..' πάει στον φάκελο που είναι και το admin.html
app.use(express.static(path.join(__dirname, '..')));

// 2. Αν ο χρήστης ζητήσει το admin.html, στείλ' το
app.get('/admin.html', (req, res) => {
    res.sendFile(path.join(__dirname, '../admin.html'));
});

// 3. (Προαιρετικό) Αν είναι SPA (Single Page Application) και θέλεις το site να μην "σκάει" με refresh:
// Αντεγράφησε αυτή τη γραμμή στο τέλος, πριν το app.listen, 
// ώστε κάθε άγνωστο route να πηγαίνει στο index.html
app.get('*', (req, res) => {
    res.sendFile(path.join(__dirname, '../index.html'));
});

// Εκκίνηση Server
app.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
});
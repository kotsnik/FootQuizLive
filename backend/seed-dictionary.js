const { PrismaClient } = require('./generated/prisma');
const prisma = new PrismaClient();

async function main() {
  console.log('⏳ Αδειάζουμε το παλιό λεξικό...');
  await prisma.footballEntity.deleteMany();

  console.log('⏳ Γεμίζουμε το Λεξικό με παίκτες και ομάδες...');

  const dictionaryData = [
    // ΠΑΙΚΤΕΣ
    { name: 'Lionel Messi', type: 'player' },
    { name: 'Cristiano Ronaldo', type: 'player' },
    { name: 'Ronaldinho', type: 'player' },
    { name: 'Ronaldo Nazario', type: 'player' },
    { name: 'Diego Maradona', type: 'player' },
    { name: 'Pele', type: 'player' },
    { name: 'Zinedine Zidane', type: 'player' },
    { name: 'Thierry Henry', type: 'player' },
    { name: 'Andres Iniesta', type: 'player' },
    { name: 'Xavi', type: 'player' },
    { name: 'Karim Benzema', type: 'player' },
    { name: 'Luka Modric', type: 'player' },
    { name: 'Toni Kroos', type: 'player' },
    { name: 'Sergio Ramos', type: 'player' },
    { name: 'Marcelo', type: 'player' },
    
    // ΟΜΑΔΕΣ
    { name: 'Real Madrid', type: 'team' },
    { name: 'Barcelona', type: 'team' },
    { name: 'Manchester United', type: 'team' },
    { name: 'Liverpool', type: 'team' },
    { name: 'AC Milan', type: 'team' },
    { name: 'Bayern Munich', type: 'team' },
    { name: 'Arsenal', type: 'team' }
  ];

  await prisma.footballEntity.createMany({
    data: dictionaryData
  });

  console.log(`✅ Το λεξικό γέμισε με ${dictionaryData.length} εγγραφές!`);
}

main()
  .catch(e => console.error(e))
  .finally(async () => await prisma.$disconnect());
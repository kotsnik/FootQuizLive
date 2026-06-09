const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcrypt');

const prisma = new PrismaClient();

async function main() {
    const username = process.argv[2];
    const password = process.argv[3];
    const role = process.argv[4];

    if (!username || !password || !role) {
        console.log("⚠️ ΛΑΘΟΣ. Χρήση: node createUser.js <username> <password> <role>");
        process.exit(1);
    }

    try {
        const hashedPassword = await bcrypt.hash(password, 10);
        
        const user = await prisma.adminUser.create({
            data: {
                username: username,
                password: hashedPassword,
                role: role.toUpperCase()
            }
        });
        
        console.log(`✅ ΕΠΙΤΥΧΙΑ! Δημιουργήθηκε ο χρήστης "${user.username}" με ρόλο: ${user.role}`);
    } catch (error) {
        console.error("❌ Σφάλμα (μήπως υπάρχει ήδη το username;):", error.message);
    } finally {
        await prisma.$disconnect();
    }
}

main();
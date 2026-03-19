const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
async function main() {
  try {
    const assessment = await prisma.assessment.findFirst();
    console.log('Assessment keys:', Object.keys(assessment || {}));
    console.log('Difficulty field exists:', 'difficulty' in (assessment || {}));
  } catch (e) {
    console.error('Error:', e.message);
  } finally {
    await prisma.$disconnect();
  }
}
main();

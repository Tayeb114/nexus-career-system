const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
async function main() {
  try {
    const user = await prisma.user.findFirst();
    if (!user) {
      console.log('No user found');
      return;
    }
    console.log('Testing create with User ID:', user.id);
    const assessment = await prisma.assessment.create({
      data: {
        userId: user.id,
        quizScore: 80,
        questions: [{
          question: 'Test?',
          answer: 'Yes',
          userAnswer: 'Yes',
          isCorrect: true,
          explanation: 'Testing'
        }],
        category: 'Full-stack Web Dev',
        difficulty: 'Beginner',
        improvementTip: 'Great job'
      }
    });
    console.log('Success!', assessment.id);
  } catch (e) {
    console.error('CRITICAL ERROR:', e.message);
  } finally {
    await prisma.$disconnect();
  }
}
main();

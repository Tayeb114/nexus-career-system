import { getAssessments, getUserIndustryDefaults } from "@/actions/interview";
import StatsCards from "./_components/stats-cards";
import PerformanceChart from "./_components/performace-chart";
import QuizList from "./_components/quiz-list";
import StartQuizCard from "./_components/start-quiz-card";

export default async function InterviewPrepPage() {
  const [assessments, { industryName, specialization, industryId }] =
    await Promise.all([getAssessments(), getUserIndustryDefaults()]);

  return (
    <div className="container mx-auto space-y-8 py-6">
      <div className="flex flex-col space-y-2 mx-2">
        <h1 className="text-6xl font-bold gradient-title">
          Interview Preparation
        </h1>
        <p className="text-muted-foreground">
          Master your next interview with AI-powered mock assessments
        </p>
      </div>

      <div className="space-y-8">
        <div className="mx-2">
          {/* key forces remount whenever the user's profile industry/specialization changes */}
          <StartQuizCard
            key={`${industryId}-${specialization}`}
            defaultIndustry={industryName}
            defaultSpecialization={specialization}
            defaultIndustryId={industryId}
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <StatsCards assessments={assessments} />
          <PerformanceChart assessments={assessments} />
        </div>

        <QuizList assessments={assessments} />
      </div>
    </div>
  );
}

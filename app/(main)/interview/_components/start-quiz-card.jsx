"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Zap, Brain, Loader2 } from "lucide-react";
import { generateQuiz } from "@/actions/interview";

// Map each industry id to a curated set of assessment roles relevant to it.
const INDUSTRY_ROLE_MAP = {
  tech: ["Full-stack Web Dev", "Data Science", "DevOps", "Cybersecurity", "Mobile App Dev (Flutter/React Native)"],
  finance: ["Financial Analyst", "Risk Management", "FinTech Product Manager", "Quantitative Analyst", "Wealth Management Advisor"],
  healthcare: ["Healthcare IT Specialist", "Clinical Data Analyst", "Health Informatics", "Medical Device Engineer", "Biotech Researcher"],
  manufacturing: ["Industrial Engineer", "Operations Manager", "Supply Chain Analyst", "Quality Assurance Engineer", "Automation Engineer"],
  retail: ["E-commerce Manager", "Retail Data Analyst", "Supply Chain Specialist", "Category Manager", "CX Product Manager"],
  media: ["Digital Marketing Strategist", "Content Producer", "Game Developer", "Data Journalist", "Social Media Analyst"],
  education: ["EdTech Product Manager", "Instructional Designer", "Learning Data Analyst", "Curriculum Developer", "Online Learning Specialist"],
  energy: ["Energy Analyst", "Sustainability Engineer", "Renewable Energy Consultant", "Grid Operations Engineer", "Environmental Scientist"],
  consulting: ["Management Consultant", "IT Consultant", "Business Analyst", "Digital Transformation Lead", "Strategy Consultant"],
  telecom: ["Network Engineer", "5G Solutions Architect", "Telecom Data Analyst", "Cloud Communications Developer", "Network Security Specialist"],
  transportation: ["Logistics Analyst", "Supply Chain Engineer", "Autonomous Systems Engineer", "Fleet Operations Manager", "Last-Mile Delivery Optimizer"],
  agriculture: ["AgTech Analyst", "Precision Agriculture Specialist", "Food Systems Engineer", "Agricultural Data Scientist", "Sustainability Consultant"],
  construction: ["Construction Project Manager", "Real Estate Analyst", "BIM Specialist", "Smart Buildings Engineer", "Urban Planner"],
  hospitality: ["Hospitality Operations Manager", "Travel Tech Product Manager", "Revenue Manager", "Guest Experience Designer", "Event Operations Lead"],
  nonprofit: ["Program Manager", "Impact Data Analyst", "Social Enterprise Strategist", "Community Development Lead", "Fundraising & Grants Manager"],
};

const ALL_ROLES = [
  "Full-stack Web Dev",
  "Data Science",
  "DevOps",
  "Cybersecurity",
  "Mobile App Dev (Flutter/React Native)",
];

const DIFFICULTIES = ["Beginner", "Intermediate", "Advanced"];
const DIFFICULTY_STYLES = {
  Beginner: "border-emerald-500/60 text-emerald-500 bg-emerald-500/10",
  Intermediate: "border-amber-500/60 text-amber-500 bg-amber-500/10",
  Advanced: "border-rose-500/60 text-rose-500 bg-rose-500/10",
};

export default function StartQuizCard({ defaultIndustry, defaultSpecialization, defaultIndustryId }) {
  const router = useRouter();

  const availableRoles = INDUSTRY_ROLE_MAP[defaultIndustryId] || ALL_ROLES;

  const getDefaultRole = () => {
    if (defaultSpecialization) {
      const direct = availableRoles.find(
        (r) => r.toLowerCase() === defaultSpecialization.toLowerCase()
      );
      if (direct) return direct;
      const specWords = defaultSpecialization.toLowerCase().split(/[\s&/]+/);
      const fuzzy = availableRoles.find((r) =>
        specWords.some((word) => word.length > 3 && r.toLowerCase().includes(word))
      );
      if (fuzzy) return fuzzy;
    }
    return availableRoles[0];
  };

  const [selectedRole, setSelectedRole] = useState(getDefaultRole());
  const [difficulty, setDifficulty] = useState("Beginner");
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState(null);

  const handleStart = async () => {
    setIsGenerating(true);
    setError(null);
    try {
      // Generate questions directly — no navigation until we have the data
      const questions = await generateQuiz(selectedRole, difficulty, defaultIndustry);

      // Store pre-generated questions so the Quiz component skips its own fetch
      sessionStorage.setItem(
        "nexus_quiz_pregenerated",
        JSON.stringify({
          questions,
          role: selectedRole,
          difficulty,
          industry: defaultIndustry || "",
          timestamp: Date.now(),
        })
      );

      // Navigate to the mock page — it will read from sessionStorage immediately
      const params = new URLSearchParams({
        role: selectedRole,
        difficulty,
        ...(defaultIndustry ? { industry: defaultIndustry } : {}),
        pregenerated: "true",
      });
      router.push(`/interview/mock?${params.toString()}`);
    } catch (err) {
      console.error("[StartQuizCard] generation failed:", err);
      setError("Failed to generate questions. Please try again.");
      setIsGenerating(false);
    }
  };

  return (
    <Card className="border border-white/10 bg-white/5 backdrop-blur-sm shadow-xl relative overflow-hidden">
      {/* Loading overlay */}
      {isGenerating && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-4 bg-background/85 backdrop-blur-sm rounded-xl">
          <Brain className="h-12 w-12 text-primary animate-pulse" />
          <div className="text-center space-y-1">
            <p className="text-lg font-semibold text-foreground">
              Preparing your{" "}
              <span
                className={
                  difficulty === "Beginner"
                    ? "text-emerald-500"
                    : difficulty === "Intermediate"
                    ? "text-amber-500"
                    : "text-rose-500"
                }
              >
                {difficulty}
              </span>{" "}
              <span className="text-primary">{selectedRole}</span> interview…
            </p>
            {defaultIndustry && (
              <p className="text-sm text-muted-foreground">
                {defaultIndustry} · tailored questions
              </p>
            )}
          </div>
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Loader2 className="h-3 w-3 animate-spin" />
            This usually takes 5–10 seconds
          </div>
        </div>
      )}

      <CardHeader className="space-y-1">
        <CardTitle className="flex items-center gap-2 text-2xl">
          <Zap className="h-6 w-6 text-primary" />
          Adaptive Interview Engine
        </CardTitle>
        <CardDescription>
          Choose your target role and difficulty, then launch a personalised
          10-question assessment instantly.
          {defaultIndustry && (
            <span className="ml-1 inline-flex items-center gap-1 text-primary font-medium">
              · {defaultIndustry} context active
            </span>
          )}
        </CardDescription>
      </CardHeader>

      <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Role Selector — filtered by industry */}
        <div className="space-y-2">
          <Label className="text-sm font-medium text-foreground/80">
            Target Role
          </Label>
          <Select
            value={selectedRole}
            onValueChange={setSelectedRole}
            key={`${defaultIndustryId}-${defaultSpecialization}`}
            disabled={isGenerating}
          >
            <SelectTrigger className="bg-white/5 border-white/15 hover:border-white/30 transition-colors h-11">
              <SelectValue placeholder="Select a role" />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                {defaultIndustry && <SelectLabel>{defaultIndustry} Roles</SelectLabel>}
                {availableRoles.map((role) => (
                  <SelectItem key={role} value={role}>
                    {role}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
        </div>

        {/* Difficulty Segmented Control */}
        <div className="space-y-2">
          <Label className="text-sm font-medium text-foreground/80">
            Difficulty Level
          </Label>
          <div className="flex gap-2 h-11">
            {DIFFICULTIES.map((level) => (
              <Button
                key={level}
                type="button"
                variant="outline"
                size="sm"
                disabled={isGenerating}
                onClick={() => setDifficulty(level)}
                className={`flex-1 transition-all duration-150 font-semibold h-full ${
                  difficulty === level
                    ? DIFFICULTY_STYLES[level]
                    : "border-white/10 bg-white/5 text-muted-foreground hover:bg-white/10"
                }`}
              >
                {level}
              </Button>
            ))}
          </div>
        </div>
      </CardContent>

      {error && (
        <div className="px-6 pb-2 text-sm text-red-400">{error}</div>
      )}

      <CardFooter>
        <Button
          onClick={handleStart}
          disabled={isGenerating}
          className="w-full gap-2 h-11 text-lg"
        >
          {isGenerating ? (
            <>
              <Loader2 className="h-5 w-5 animate-spin" />
              Generating questions…
            </>
          ) : (
            <>
              <Zap className="h-5 w-5" />
              Start New Assessment
            </>
          )}
        </Button>
      </CardFooter>
    </Card>
  );
}

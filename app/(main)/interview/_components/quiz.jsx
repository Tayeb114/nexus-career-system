"use client";

import { useState, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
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
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { generateQuiz, saveQuizResult } from "@/actions/interview";
import QuizResult from "./quiz-result";
import useFetch from "@/hooks/use-fetch";
import { BarLoader } from "react-spinners";
import { Brain, Zap } from "lucide-react";

// ── Constants ──────────────────────────────────────────────────────────────
const ROLES = [
  "Full-stack Web Dev",
  "Data Science",
  "DevOps",
  "Cybersecurity",
  "Mobile App Dev (Flutter/React Native)",
];

const DIFFICULTIES = ["Beginner", "Intermediate", "Advanced"];

const DIFFICULTY_STYLES = {
  Beginner:
    "border-emerald-500/60 text-emerald-500 bg-emerald-500/10",
  Intermediate:
    "border-amber-500/60 text-amber-500 bg-amber-500/10",
  Advanced:
    "border-rose-500/60 text-rose-500 bg-rose-500/10",
};

// ── Component ──────────────────────────────────────────────────────────────
export default function Quiz() {
  const [currentQuestion, setCurrentQuestion] = useState(0);
  const [answers, setAnswers] = useState([]);
  const [showExplanation, setShowExplanation] = useState(false);

  // Adaptive state
  const searchParams = useSearchParams();
  const [selectedRole, setSelectedRole] = useState(
    searchParams.get("role") || "Full-stack Web Dev"
  );
  const [difficulty, setDifficulty] = useState(
    searchParams.get("difficulty") || "Beginner"
  );
  const industryFromParams = searchParams.get("industry");
  const isPregenerated = searchParams.get("pregenerated") === "true";

  const {
    loading: generatingQuiz,
    fn: generateQuizFn,
    data: quizData,
    setData,
  } = useFetch(generateQuiz);

  const {
    loading: savingResult,
    fn: saveQuizResultFn,
    data: resultData,
    setData: setResultData,
  } = useFetch(saveQuizResult);

  // Auto-start: check sessionStorage first, then fall back to Gemini call
  useEffect(() => {
    if (!searchParams.get("role") || !searchParams.get("difficulty")) return;

    // If StartQuizCard already generated the questions, use them immediately
    if (isPregenerated) {
      try {
        const stored = sessionStorage.getItem("nexus_quiz_pregenerated");
        if (stored) {
          const parsed = JSON.parse(stored);
          // Validate freshness (5-minute TTL)
          if (Date.now() - parsed.timestamp < 5 * 60 * 1000 && Array.isArray(parsed.questions)) {
            sessionStorage.removeItem("nexus_quiz_pregenerated"); // consume once
            setData(parsed.questions);
            return; // skip Gemini call
          }
        }
      } catch {
        // sessionStorage parse error — fall through to normal generation
      }
    }

    // Normal path: generate via Gemini
    generateQuizFn(selectedRole, difficulty, industryFromParams);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (quizData) {
      setAnswers(new Array(quizData.length).fill(null));
    }
  }, [quizData]);

  const handleAnswer = (answer) => {
    const newAnswers = [...answers];
    newAnswers[currentQuestion] = answer;
    setAnswers(newAnswers);
  };

  const handleNext = () => {
    if (currentQuestion < quizData.length - 1) {
      setCurrentQuestion(currentQuestion + 1);
      setShowExplanation(false);
    } else {
      finishQuiz();
    }
  };

  const calculateScore = () => {
    let correct = 0;
    answers.forEach((answer, index) => {
      if (answer === quizData[index].correctAnswer) correct++;
    });
    return (correct / quizData.length) * 100;
  };

  const finishQuiz = async () => {
    const score = calculateScore();
    try {
      await saveQuizResultFn(quizData, answers, score, selectedRole, difficulty, industryFromParams);
      toast.success("Quiz completed!");
    } catch (error) {
      toast.error(error.message || "Failed to save quiz results");
    }
  };

  const startNewQuiz = () => {
    setCurrentQuestion(0);
    setAnswers([]);
    setShowExplanation(false);
    setResultData(null);
    generateQuizFn(selectedRole, difficulty, industryFromParams);
  };

  // ── Loading state ────────────────────────────────────────────────────────
  if (generatingQuiz) {
    const industryLabel = industryFromParams ? ` · ${industryFromParams} context` : "";
    const difficultyColor =
      difficulty === "Beginner"
        ? "text-emerald-500"
        : difficulty === "Intermediate"
        ? "text-amber-500"
        : "text-rose-500";
    return (
      <div className="flex flex-col items-center justify-center gap-6 py-16 px-4 mx-2">
        <Brain className="h-14 w-14 text-primary animate-pulse" />
        <div className="text-center space-y-1">
          <p className="text-xl font-semibold text-foreground">
            Generating your personalised interview…
          </p>
          <p className="text-sm text-muted-foreground">
            <span className={`font-bold ${difficultyColor}`}>{difficulty}</span>
            {" · "}
            <span className="text-primary font-medium">{selectedRole}</span>
            <span className="text-muted-foreground">{industryLabel}</span>
          </p>
        </div>
        <div className="w-64 space-y-2">
          <BarLoader width="100%" color="hsl(var(--primary))" />
          <p className="text-xs text-muted-foreground text-center">
            Crafting industry-specific questions — this takes 5–15 seconds
          </p>
        </div>
      </div>
    );
  }

  // ── Results ──────────────────────────────────────────────────────────────
  if (resultData) {
    return (
      <div className="mx-2">
        <QuizResult result={resultData} onStartNew={startNewQuiz} />
      </div>
    );
  }

  // ── Start screen ─────────────────────────────────────────────────────────
  if (!quizData) {
    return (
      <Card className="mx-2 border border-white/10 bg-white/5 backdrop-blur-sm shadow-xl">
        <CardHeader className="space-y-1">
          <CardTitle className="flex items-center gap-2 text-2xl">
            <Zap className="h-6 w-6 text-primary" />
            Adaptive Interview Engine
          </CardTitle>
          <CardDescription>
            Choose your target role and difficulty, then generate a personalised
            10-question assessment.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-6">
          {/* Role Selector */}
          <div className="space-y-2">
            <Label className="text-sm font-medium text-foreground/80">
              Target Role
            </Label>
            <Select value={selectedRole} onValueChange={setSelectedRole}>
              <SelectTrigger className="bg-white/5 border-white/15 hover:border-white/30 transition-colors">
                <SelectValue placeholder="Select a role" />
              </SelectTrigger>
              <SelectContent>
                {ROLES.map((role) => (
                  <SelectItem key={role} value={role}>
                    {role}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Difficulty Segmented Control */}
          <div className="space-y-2">
            <Label className="text-sm font-medium text-foreground/80">
              Difficulty
            </Label>
            <div className="flex gap-2">
              {DIFFICULTIES.map((level) => (
                <Button
                  key={level}
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setDifficulty(level)}
                  className={`flex-1 transition-all duration-150 font-semibold ${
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

          {/* Preview pill */}
          <div className="rounded-lg border border-white/10 bg-white/5 px-4 py-3 text-sm text-muted-foreground">
            10 questions · 3 real-world scenarios ·{" "}
            <span className="font-medium text-foreground">{difficulty}</span> {selectedRole}
            {industryFromParams && (
              <span className="ml-2 text-primary font-medium">· {industryFromParams} context</span>
            )}
          </div>
        </CardContent>

        <CardFooter>
          <Button
            onClick={startNewQuiz}
            className="w-full gap-2"
          >
            <Zap className="h-4 w-4" />
            Start Quiz
          </Button>
        </CardFooter>
      </Card>
    );
  }

  // ── Active quiz ───────────────────────────────────────────────────────────
  const question = quizData[currentQuestion];

  return (
    <Card className="mx-2">
      <CardHeader>
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <CardTitle>
            Question {currentQuestion + 1} of {quizData.length}
          </CardTitle>
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <span
              className={`px-2 py-0.5 rounded-full border font-medium ${DIFFICULTY_STYLES[difficulty]}`}
            >
              {difficulty}
            </span>
            <span className="px-2 py-0.5 rounded-full border border-primary/40 text-primary bg-primary/10 font-medium">
              {selectedRole}
            </span>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        <p className="text-lg font-medium">{question.question}</p>
        <RadioGroup
          onValueChange={handleAnswer}
          value={answers[currentQuestion]}
          className="space-y-2"
        >
          {question.options.map((option, index) => (
            <div key={index} className="flex items-center space-x-2">
              <RadioGroupItem value={option} id={`option-${index}`} />
              <Label htmlFor={`option-${index}`}>{option}</Label>
            </div>
          ))}
        </RadioGroup>

        {showExplanation && (
          <div className="mt-4 p-4 bg-muted rounded-lg">
            <p className="font-medium">Explanation:</p>
            <p className="text-muted-foreground">{question.explanation}</p>
          </div>
        )}
      </CardContent>

      <CardFooter className="flex justify-between">
        {!showExplanation && (
          <Button
            onClick={() => setShowExplanation(true)}
            variant="outline"
            disabled={!answers[currentQuestion]}
          >
            Show Explanation
          </Button>
        )}
        <Button
          onClick={handleNext}
          disabled={!answers[currentQuestion] || savingResult}
          className="ml-auto"
        >
          {savingResult ? (
            <BarLoader width={60} color="white" />
          ) : currentQuestion < quizData.length - 1 ? (
            "Next Question"
          ) : (
            "Finish Quiz"
          )}
        </Button>
      </CardFooter>
    </Card>
  );
}

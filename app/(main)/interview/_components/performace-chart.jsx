"use client";

import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useEffect, useState } from "react";
import { format } from "date-fns";

export default function PerformanceChart({ assessments }) {
  const [chartData, setChartData] = useState([]);

  useEffect(() => {
    if (assessments) {
      const formattedData = assessments.map((assessment) => ({
        date: format(new Date(assessment.createdAt), "MMM dd"),
        fullDate: format(new Date(assessment.createdAt), "MMM dd, yyyy HH:mm"),
        score: assessment.quizScore,
        category: assessment.category,
        difficulty: assessment.difficulty,
        createdAt: assessment.createdAt,
      }));
      setChartData(formattedData);
    }
  }, [assessments]);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="gradient-title text-3xl md:text-4xl">
          Performance Trend
        </CardTitle>
        <CardDescription>Your quiz scores over time</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="h-[300px]">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis
                dataKey="createdAt"
                tickFormatter={(str) => format(new Date(str), "MMM dd")}
              />
              <YAxis domain={[0, 100]} />
              <Tooltip
                content={({ active, payload }) => {
                  if (active && payload?.length) {
                    const data = payload[0].payload;
                    return (
                      <div className="bg-background border rounded-lg p-3 shadow-md space-y-1">
                        <p className="text-sm font-bold">
                          Score: {payload[0].value}%
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {data.fullDate}
                        </p>
                        <div className="flex flex-col gap-1 mt-2">
                          {data.category && (
                            <span className="text-[10px] px-2 py-0.5 rounded-full border border-primary/40 text-primary bg-primary/5 w-fit">
                              {data.category}
                            </span>
                          )}
                          {data.difficulty && (
                            <span className={`text-[10px] px-2 py-0.5 rounded-full border w-fit ${
                              data.difficulty === "Beginner"
                                ? "border-emerald-500/60 text-emerald-600 dark:text-emerald-400 bg-emerald-500/5"
                                : data.difficulty === "Intermediate"
                                ? "border-amber-500/60 text-amber-600 dark:text-amber-400 bg-amber-500/5"
                                : "border-rose-500/60 text-rose-600 dark:text-rose-400 bg-rose-500/5"
                            }`}>
                              {data.difficulty}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  }
                  return null;
                }}
              />
              <Line
                type="monotone"
                dataKey="score"
                stroke="hsl(var(--primary))"
                strokeWidth={2}
                dot={{ r: 4, strokeWidth: 2 }}
                activeDot={{ r: 6, strokeWidth: 0 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </CardContent>
    </Card>
  );
}

import { NextResponse } from "next/server";
import { db } from "@/lib/prisma";
import { GoogleGenerativeAI } from "@google/generative-ai";

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || "", { apiVersion: "v1beta" });

const model = genAI.getGenerativeModel({ model: "gemini-flash-latest" }, { apiVersion: "v1beta" });


// 15-second timeout wrapper for AI generation
async function generateWithTimeout(prompt, timeoutMs = 15000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error("AI_TIMEOUT"));
    }, timeoutMs);

    model
      .generateContent(prompt)
      .then((result) => {
        clearTimeout(timer);
        resolve(result);
      })
      .catch((err) => {
        clearTimeout(timer);
        reject(err);
      });
  });
}

async function generateInsightsFromAI(industry, country) {
  // Keep the prompt short and structured to avoid token overruns
  const prompt = `Career data expert. Return ONLY valid JSON (no markdown) for '${industry}' in '${country}'.

Salary: annual integers. BDT for Bangladesh, JPY for Japan, USD elsewhere.
BD ranges: 400000-3500000. US ranges: 80000-250000. JP: multiply US by 150.

{
  "salaryRanges": [{"role":"string","min":0,"max":0,"median":0}],
  "growthRate": 7.5,
  "demandLevel": "High",
  "topSkills": ["skill1","skill2","skill3","skill4","skill5"],
  "marketOutlook": "Positive: brief description",
  "keyTrends": ["trend1","trend2","trend3","trend4","trend5"],
  "recommendedSkills": ["skill1","skill2","skill3","skill4","skill5"]
}

Rules:
- 5 roles in salaryRanges, named specifically for '${industry}'
- Skills/trends must be relevant to '${industry}' in '${country}'
- For Bangladesh: growthRate 6.0-8.0, mention Digital Bangladesh 2041
- For USA/Global: growthRate 9.0-12.0, mention AI Infrastructure`;

  const result = await generateWithTimeout(prompt, 14000);
  const text = result.response.text();
  const cleanedText = text.replace(/```(?:json)?\n?/g, "").trim();
  return JSON.parse(cleanedText);
}

function getFallbackData(industry, country) {
  const isBD = country.toLowerCase() === "bangladesh";
  const isJP = country.toLowerCase() === "japan";

  const parts = industry.split("-");
  const specLabel =
    parts
      .slice(1)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(" ") || industry;

  let baseSalaryRanges = [];
  if (isBD) {
    baseSalaryRanges = [
      { role: `Junior ${specLabel} Specialist`, min: 400000, max: 700000, median: 550000 },
      { role: `Mid-Level ${specLabel} Engineer`, min: 800000, max: 1500000, median: 1150000 },
      { role: `Senior ${specLabel} Architect`, min: 1800000, max: 3500000, median: 2650000 },
      { role: `Lead ${specLabel} Analyst`, min: 2000000, max: 4000000, median: 3000000 },
      { role: `Head of ${specLabel}`, min: 3000000, max: 6000000, median: 4500000 },
    ];
  } else {
    const mult = isJP ? 150 : 1;
    baseSalaryRanges = [
      { role: `Junior ${specLabel} Specialist`, min: 80000 * mult, max: 120000 * mult, median: 100000 * mult },
      { role: `Mid-Level ${specLabel} Engineer`, min: 130000 * mult, max: 180000 * mult, median: 155000 * mult },
      { role: `Senior ${specLabel} Architect`, min: 160000 * mult, max: 250000 * mult, median: 205000 * mult },
      { role: `Lead ${specLabel} Analyst`, min: 140000 * mult, max: 200000 * mult, median: 170000 * mult },
      { role: `Head of ${specLabel}`, min: 200000 * mult, max: 350000 * mult, median: 275000 * mult },
    ];
  }

  const fallbackGrowth = isBD ? 7.2 : isJP ? 5.5 : 11.0;
  const fallbackOutlook = isBD
    ? "Positive: Digital Bangladesh 2041 scaling SME Digitalization."
    : isJP
    ? "Neutral: Labor shortage driving automation across enterprise layers."
    : "Positive: AI Infrastructure and Cyber Resilience boosting demand.";

  return {
    salaryRanges: baseSalaryRanges,
    growthRate: fallbackGrowth,
    demandLevel: "High",
    topSkills: [
      `${specLabel} Strategy`,
      "Data-Driven Decision Making",
      "Cloud Infrastructure",
      "Cross-functional Leadership",
      "Agile Delivery",
    ],
    marketOutlook: fallbackOutlook,
    keyTrends: [
      `Increased AI adoption within ${specLabel}`,
      "Shift towards remote-first teams",
      "Emphasis on cross-functional collaboration",
      "Growing security and compliance requirements",
      "Continuous upskilling culture",
    ],
    recommendedSkills: [
      `Advanced ${specLabel}`,
      "AI-Assisted Workflows",
      "Systems Thinking",
      "Data Analytics",
      "Stakeholder Management",
    ],
  };
}

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const industry = searchParams.get("industry");
  const country = searchParams.get("country") || "Bangladesh";
  const forceRefresh = searchParams.get("refresh") === "true";

  if (!industry) {
    return NextResponse.json({ error: "Industry is required" }, { status: 400 });
  }

  const uniqueKey = `${industry}-${country}`;
  const now = new Date();

  try {
    const storedData = await db.industryInsight.findUnique({
      where: { industry: uniqueKey },
    });

    // Serve from cache if fresh
    if (storedData && !forceRefresh && storedData.nextUpdate > now) {
      return NextResponse.json(storedData);
    }

    // Try AI generation with a hard 15s timeout
    let generatedData;
    let usedFallback = false;

    try {
      generatedData = await generateInsightsFromAI(industry, country);
    } catch (aiError) {
      const isTimeout = aiError.message === "AI_TIMEOUT";
      const isQuota = aiError.message?.includes("429") || aiError.status === 429 || aiError.message?.toLowerCase().includes("quota");
      
      console.error(
        isTimeout
          ? `[Insights API] 15s timeout for ${uniqueKey} — serving fallback`
          : isQuota
          ? `[Insights API] Quota exceeded (429) for ${uniqueKey} — serving fallback`
          : `[Insights API] Gemini error for ${uniqueKey}:`,
        isTimeout || isQuota ? "" : aiError.message
      );

      // If stale data exists, prefer it over generic fallback
      if (storedData) {
        return NextResponse.json({
          ...storedData,
          _fallback: true,
          _reason: isTimeout ? "timeout" : isQuota ? "quota" : "ai_error",
        });
      }

      generatedData = getFallbackData(industry, country);
      usedFallback = true;
    }

    const savedData = await db.industryInsight.upsert({
      where: { industry: uniqueKey },
      update: {
        ...generatedData,
        lastUpdated: now,
        // If we used fallback, set a shorter nextUpdate so we retry sooner
        nextUpdate: new Date(
          now.getTime() + (usedFallback ? 30 * 60 * 1000 : 7 * 24 * 60 * 60 * 1000)
        ),
      },
      create: {
        industry: uniqueKey,
        ...generatedData,
        lastUpdated: now,
        nextUpdate: new Date(
          now.getTime() + (usedFallback ? 30 * 60 * 1000 : 7 * 24 * 60 * 60 * 1000)
        ),
      },
    });

    return NextResponse.json({ ...savedData, _fallback: usedFallback });
  } catch (error) {
    console.error("Error in insights API:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

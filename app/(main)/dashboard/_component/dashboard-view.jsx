"use client";

import React, { useState, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar,
  Legend,
} from "recharts";
import {
  BriefcaseIcon,
  LineChart,
  TrendingUp,
  TrendingDown,
  Brain,
  Search,
  Target,
  MapPin,
} from "lucide-react";
import { format, formatDistanceToNow } from "date-fns";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SelectGroup,
  SelectLabel,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";

import { industries } from "@/lib/constants";

const COUNTRIES = [
  { label: "South Asia", options: ["Bangladesh"] },
  { label: "Americas", options: ["United States", "Canada"] },
  { label: "Europe", options: ["United Kingdom", "Germany", "Netherlands"] },
  { label: "Asia/Oceania", options: ["Japan", "Singapore", "Australia"] },
  { label: "Middle East", options: ["United Arab Emirates"] },
];

function parseIndustry(industryString) {
  if (!industryString) return { initIndustry: "tech", initSpecialization: "Software Development" };
  
  for (const ind of industries) {
    if (industryString.startsWith(ind.id + "-")) {
      const subSlug = industryString.slice(ind.id.length + 1);
      const matchedSub = ind.subIndustries.find(sub => sub.toLowerCase().replace(/ /g, "-") === subSlug);
      if (matchedSub) {
        return { initIndustry: ind.id, initSpecialization: matchedSub };
      }
    }
  }
  // Legacy fallback
  for (const ind of industries) {
    const matchedSub = ind.subIndustries.find(sub => sub === industryString);
    if (matchedSub) {
      return { initIndustry: ind.id, initSpecialization: matchedSub };
    }
  }
  
  return { initIndustry: "tech", initSpecialization: "Software Development" };
}

export default function DashboardView({ userSkills = [], defaultIndustry }) {
  const searchParams = useSearchParams();
  
  // Priority: URL params > defaultIndustry from profile
  const urlIndustry = searchParams.get("industry");
  const urlCountry = searchParams.get("country");

  // Parse whichever source wins
  const { initIndustry, initSpecialization } = urlIndustry
    ? parseIndustry(urlIndustry)
    : parseIndustry(defaultIndustry);

  const [searchIndustry, setSearchIndustry] = useState(initIndustry);
  const [searchSpecialization, setSearchSpecialization] = useState(initSpecialization);
  const [searchCountry, setSearchCountry] = useState(urlCountry || "Bangladesh");
  const [insights, setInsights] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  // widgetKey — updated after every successful fetch — forces Recharts to remount
  const [widgetKey, setWidgetKey] = useState(`${initIndustry}-${initSpecialization}-init`);

  // Track whether the current fetch is a filter-change (needs cache-bust) vs initial load
  const [isFreshFetch, setIsFreshFetch] = useState(false);

  useEffect(() => {
    const fetchInsights = async () => {
      if (!searchIndustry || !searchSpecialization) return;

      // Always clear old data immediately so stale widgets never bleed through
      setInsights(null);
      setIsLoading(true);

      try {
        const formattedIndustry = `${searchIndustry}-${searchSpecialization
          .toLowerCase()
          .replace(/ /g, "-")}`;

        // Use ?refresh=true on user-triggered filter changes to bust the DB cache
        const refreshParam = isFreshFetch ? "&refresh=true" : "";
        const url = `/api/insights?industry=${encodeURIComponent(
          formattedIndustry
        )}&country=${encodeURIComponent(searchCountry)}${refreshParam}`;

        const response = await fetch(url);
        if (response.ok) {
          const data = await response.json();
          setInsights(data);
          // New widgetKey forces every chart and list to fully remount
          setWidgetKey(
            `${searchIndustry}-${searchSpecialization}-${searchCountry}-${Date.now()}`
          );
        }
      } catch (err) {
        console.error("[Dashboard] fetch failed:", err);
      } finally {
        setIsLoading(false);
        setIsFreshFetch(false);
      }
    };
    fetchInsights();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchIndustry, searchSpecialization, searchCountry]);

  // When the user clicks "Explore Insights" — update state directly (no router push)
  const handleSearch = (e) => {
    e.preventDefault();
    if (searchIndustry && searchSpecialization) {
      // Mark the next fetch as user-triggered so it gets ?refresh=true
      setIsFreshFetch(true);
      // Re-trigger the useEffect by forcing a re-call via a fresh state object
      // (state values may already be set, so we set them again explicitly)
      setSearchIndustry((prev) => prev);
      setSearchSpecialization((prev) => prev);
      setSearchCountry((prev) => prev);
      // Actually trigger via deps-change — use a helper
      handleForceRefetch();
    }
  };

  const handleForceRefetch = () => {
    // Clear insights immediately and re-trigger via a tiny state bump
    setInsights(null);
    setIsLoading(true);

    const formattedIndustry = `${searchIndustry}-${searchSpecialization
      .toLowerCase()
      .replace(/ /g, "-")}`;
    const url = `/api/insights?industry=${encodeURIComponent(
      formattedIndustry
    )}&country=${encodeURIComponent(searchCountry)}&refresh=true`;

    fetch(url)
      .then((r) => r.json())
      .then((data) => {
        setInsights(data);
        setWidgetKey(
          `${searchIndustry}-${searchSpecialization}-${searchCountry}-${Date.now()}`
        );
      })
      .catch(console.error)
      .finally(() => setIsLoading(false));
  };

  const selectedIndustryObj = industries.find((ind) => ind.id === searchIndustry);
  const isSearching = isLoading;

  const getCurrencySettings = (country) => {
    const c = (country || "").toLowerCase();
    if (c === "bangladesh") {
      return { code: "BDT", locale: "en-BD", name: "Bangladeshi Taka", symbol: "৳" };
    }
    if (c === "japan") {
      return { code: "JPY", locale: "ja-JP", name: "Japanese Yen", symbol: "¥" };
    }
    return { code: "USD", locale: "en-US", name: "US Dollar", symbol: "$" };
  };

  const currencyConfig = getCurrencySettings(searchCountry);

  const formatCurrency = (value) => {
    return new Intl.NumberFormat(currencyConfig.locale, {
      style: 'currency',
      currency: currencyConfig.code, 
      notation: 'standard',
      maximumFractionDigits: 0
    }).format(value);
  };

  if (isLoading || !insights) {
    const loadingLabel = searchSpecialization && searchCountry
      ? `Analyzing ${searchCountry} market for ${searchSpecialization}…`
      : "Loading market insights…";
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-3">
          <div className="h-2 w-2 rounded-full bg-primary animate-pulse" />
          <span className="text-sm text-muted-foreground animate-pulse font-medium">
            {loadingLabel}
          </span>
        </div>
        <Card className="p-6 bg-background/60 backdrop-blur-md border-muted/50 h-[88px] w-full animate-pulse flex gap-4 items-center">
          <div className="h-10 flex-1 bg-muted/40 rounded-md"></div>
          <div className="h-10 flex-1 bg-muted/40 rounded-md"></div>
          <div className="h-10 flex-1 bg-muted/40 rounded-md"></div>
          <div className="h-10 w-32 bg-muted/40 rounded-md"></div>
        </Card>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map(i => (
             <Card key={i} className="h-[120px] bg-background/60 backdrop-blur-md border-muted/50 animate-pulse" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Card className="h-[500px] col-span-1 bg-background/60 backdrop-blur-md border-muted/50 animate-pulse" />
          <Card className="h-[500px] col-span-1 bg-background/60 backdrop-blur-md border-muted/50 animate-pulse" />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Card className="h-[300px] bg-background/60 backdrop-blur-md border-muted/50 animate-pulse" />
          <Card className="h-[300px] bg-background/60 backdrop-blur-md border-muted/50 animate-pulse" />
        </div>
      </div>
    );
  }

  const salaryData = insights.salaryRanges.map((range) => ({
    name: range.role,
    min: Math.round(range.min / 12),
    max: Math.round(range.max / 12),
    median: Math.round(range.median / 12),
  }));

  const skillGapData = insights.topSkills.map((skill) => {
    const userHas = userSkills.some(
      (uSkill) => uSkill.toLowerCase() === skill.toLowerCase()
    );
    return {
      skill,
      "Industry Needs": 100,
      "Your Skill": userHas ? 100 : 0,
    };
  });

  const getDemandLevelColor = (level) => {
    switch (level.toLowerCase()) {
      case "high": return "bg-green-500";
      case "medium": return "bg-yellow-500";
      case "low": return "bg-red-500";
      default: return "bg-gray-500";
    }
  };

  const rawOutlook = insights.marketOutlook || "Neutral: Market stable";
  const [sentiment, ...descParts] = rawOutlook.split(":");
  const outlookText = descParts.length > 0 ? descParts.join(":").trim() : rawOutlook;
  
  const getMarketOutlookInfo = (outlook) => {
    const s = (outlook || "").toLowerCase();
    if (s.includes("positive")) return { icon: TrendingUp, color: "text-green-500" };
    if (s.includes("negative")) return { icon: TrendingDown, color: "text-red-500" };
    return { icon: LineChart, color: "text-yellow-500" };
  };

  const OutlookIcon = getMarketOutlookInfo(sentiment).icon;
  const outlookColor = getMarketOutlookInfo(sentiment).color;
  const lastUpdatedDate = format(new Date(insights.lastUpdated), "dd/MM/yyyy");
  const nextUpdateDistance = formatDistanceToNow(new Date(insights.nextUpdate), { addSuffix: true });

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <Badge variant="outline">Last updated: {lastUpdatedDate}</Badge>
      </div>

      <Card className="p-6 bg-background/60 backdrop-blur-md border-muted/50">
        <form onSubmit={handleSearch} className="flex flex-col md:flex-row items-center gap-4 w-full">
          <div className="relative flex-1 w-full">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground z-10" />
            <Select 
              value={searchIndustry}
              onValueChange={(val) => {
                setSearchIndustry(val);
                setSearchSpecialization("");
              }}
              disabled={isSearching || isLoading}
            >
              <SelectTrigger className="w-full bg-background/50 border-muted pl-9">
                <SelectValue placeholder="Industry" />
              </SelectTrigger>
              <SelectContent>
                {industries.map((ind) => (
                  <SelectItem key={ind.id} value={ind.id}>{ind.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="relative flex-1 w-full">
            <Select 
              value={searchSpecialization}
              onValueChange={setSearchSpecialization}
              disabled={isSearching || isLoading || !searchIndustry}
            >
              <SelectTrigger className="w-full bg-background/50 border-muted">
                <SelectValue placeholder="Specialization" />
              </SelectTrigger>
              <SelectContent>
                {selectedIndustryObj?.subIndustries.map((sub) => (
                  <SelectItem key={sub} value={sub}>{sub}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="relative flex-1 w-full">
            <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground z-10" />
            <Select 
              value={searchCountry}
              onValueChange={setSearchCountry}
              disabled={isSearching || isLoading}
            >
              <SelectTrigger className="w-full bg-background/50 border-muted pl-9">
                <SelectValue placeholder="Country" />
              </SelectTrigger>
              <SelectContent>
                {COUNTRIES.map((group) => (
                  <SelectGroup key={group.label}>
                    <SelectLabel>{group.label}</SelectLabel>
                    {group.options.map((country) => (
                      <SelectItem key={country} value={country}>{country}</SelectItem>
                    ))}
                  </SelectGroup>
                ))}
              </SelectContent>
            </Select>
          </div>

          <Button
            type="submit"
            className="w-full md:w-auto md:min-w-[150px]"
            disabled={isLoading || !searchIndustry || !searchSpecialization}
          >
            {isLoading ? "Loading..." : "Explore Insights"}
          </Button>
        </form>
      </Card>

      {/* All widgets fade together during refetch */}
      <div className={`space-y-6 transition-opacity duration-300 ${isLoading ? "opacity-40 pointer-events-none" : "opacity-100"}`}>

      {/* Market Overview Cards */}
      <div
        key={`overview-${widgetKey}`}
        className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 animate-in fade-in duration-500"
      >
        <Card className="bg-background/60 backdrop-blur-md border-muted/50">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Market Outlook</CardTitle>
            <OutlookIcon className={`h-4 w-4 ${outlookColor}`} />
          </CardHeader>
          <CardContent>
            <div className="text-sm font-medium leading-tight mb-2 tracking-tight">{outlookText}</div>
            <p className="text-xs text-muted-foreground">Next update {nextUpdateDistance}</p>
          </CardContent>
        </Card>

        <Card className="bg-background/60 backdrop-blur-md border-muted/50">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Industry Growth</CardTitle>
            <TrendingUp className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {insights.growthRate ? `${insights.growthRate.toFixed(1)}%` : "Loading..."}
            </div>
            <Progress value={insights.growthRate || 0} className="mt-2" />
          </CardContent>
        </Card>

        <Card className="bg-background/60 backdrop-blur-md border-muted/50">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Demand Level</CardTitle>
            <BriefcaseIcon className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{insights.demandLevel}</div>
            <div className={`h-2 w-full rounded-full mt-2 ${getDemandLevelColor(insights.demandLevel)}`} />
          </CardContent>
        </Card>

        <Card className="bg-background/60 backdrop-blur-md border-muted/50">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Top Skills</CardTitle>
            <Brain className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-1">
              {insights.topSkills.map((skill) => (
                <Badge key={skill} variant="secondary">{skill}</Badge>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card 
          className="col-span-1 bg-background/60 backdrop-blur-md border-muted/50"
        >
          <CardHeader>
            <CardTitle>Monthly Salary Ranges by Role ({searchCountry})</CardTitle>
            <CardDescription className="text-sm text-muted-foreground">
              All figures shown are estimated monthly take-home pay in {currencyConfig.name}.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-[400px] w-full pr-4">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart key={`salary-chart-${widgetKey}`} data={salaryData} margin={{ left: 20 }}>
                  <XAxis dataKey="name" tick={{ fontSize: 12 }} angle={-45} textAnchor="end" height={80} />
                  <YAxis tickFormatter={formatCurrency} width={80} tick={{ fontSize: 12 }} tickCount={4} />
                  <Tooltip
                    cursor={{ fill: "transparent" }}
                    content={({ active, payload, label }) => {
                      if (active && payload && payload.length) {
                        return (
                          <div className="bg-background/90 backdrop-blur-md border border-muted/50 rounded-lg p-4 shadow-xl text-sm">
                            <p className="font-semibold mb-3 border-b border-muted pb-2">{label}</p>
                            {payload.map((item) => (
                              <div key={item.name} className="flex items-center justify-between gap-6 py-1">
                                <span className="flex items-center gap-2 text-muted-foreground">
                                  <div className="w-2 h-2 rounded-full" style={{ backgroundColor: item.fill }}></div>
                                  {item.name}
                                </span>
                                <span className="font-medium text-foreground">
                                  {formatCurrency(item.value)}
                                </span>
                              </div>
                            ))}
                          </div>
                        );
                      }
                      return null;
                    }}
                  />
                  <Bar dataKey="min" fill="#3b82f6" name="Monthly Min" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="median" fill="#2563eb" name="Monthly Median" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="max" fill="#1d4ed8" name="Monthly Max" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
              {salaryData.length === 0 && (
                <div className="text-center text-muted-foreground pt-4">
                  No data available for this industry.
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Skill Gap Heatmap */}
        <Card 
          className="col-span-1 bg-background/60 backdrop-blur-md border-muted/50"
        >
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Target className="w-5 h-5 text-primary" />
              Skill Gap Heatmap
            </CardTitle>
            <CardDescription>
              Comparing your current skills with industry demands
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-[400px]">
              <ResponsiveContainer width="100%" height="100%">
                <RadarChart key={`radar-${widgetKey}`} cx="50%" cy="50%" outerRadius="65%" data={skillGapData}>
                  <PolarGrid stroke="#334155" />
                  <PolarAngleAxis dataKey="skill" tick={{ fill: "#94a3b8", fontSize: 12 }} />
                  <PolarRadiusAxis angle={30} domain={[0, 100]} tick={false} axisLine={false} />
                  
                  <Radar
                    name="Industry Needs"
                    dataKey="Industry Needs"
                    stroke="#ef4444"
                    fill="#ef4444"
                    fillOpacity={0.2}
                  />
                  
                  <Radar
                    name="Your Skill"
                    dataKey="Your Skill"
                    stroke="#22c55e"
                    fill="#22c55e"
                    fillOpacity={0.6}
                  />
                  
                  <Legend />
                  <Tooltip 
                    content={({ active, payload }) => {
                      if (active && payload && payload.length) {
                        const hasSkill = payload.find(p => p.dataKey === "Your Skill")?.value === 100;
                        return (
                          <div className="bg-background/90 backdrop-blur-md border rounded-lg p-2 shadow-md text-sm">
                            <span className="font-semibold">{payload[0].payload.skill}</span>
                            <div className="mt-1">
                              Status: <span className={hasSkill ? "text-green-500 font-bold" : "text-red-500 font-bold"}>
                                {hasSkill ? "Covered ✓" : "Missing ✕"}
                              </span>
                            </div>
                          </div>
                        );
                      }
                      return null;
                    }}
                  />
                </RadarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      </div>

      <div 
        key={`trends-${widgetKey}`}
        className="grid grid-cols-1 md:grid-cols-2 gap-4"
      >
        <Card className="bg-background/60 backdrop-blur-md border-muted/50">
          <CardHeader>
            <CardTitle>Key Industry Trends</CardTitle>
            <CardDescription>
              Current trends shaping the industry
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="space-y-4">
              {insights.keyTrends.map((trend, index) => (
                <li key={index} className="flex items-start space-x-2">
                  <div className="h-2 w-2 mt-2 rounded-full bg-primary" />
                  <span>{trend}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>

        <Card className="bg-background/60 backdrop-blur-md border-muted/50">
          <CardHeader>
            <CardTitle>Recommended Skills</CardTitle>
            <CardDescription>Skills to consider developing</CardDescription>
          </CardHeader>
          <CardContent>
            <div key={`rec-skills-${widgetKey}`} className="flex flex-wrap gap-2">
              {insights.recommendedSkills.map((skill, i) => (
                <Badge key={`${widgetKey}-${i}`} variant="outline">
                  {skill}
                </Badge>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Close the outer fade wrapper */}
      </div>
    </div>
  );
}

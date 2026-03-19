"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  AlertTriangle,
  Download,
  Edit,
  Loader2,
  Monitor,
  Save,
  Brain,
  Zap,
  RefreshCcw,
  WifiOff,
} from "lucide-react";
import { toast } from "sonner";
import dynamic from "next/dynamic";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { saveResume, generatePerfectResume, getResume } from "@/actions/resume";
import ResumeLibrary from "./resume-library";
import { EntryForm } from "./entry-form";
import useFetch from "@/hooks/use-fetch";
import { useUser } from "@clerk/nextjs";
import { entriesToMarkdown } from "@/app/lib/helper";
import { resumeSchema } from "@/app/lib/schema";

// Fix: Use dynamic import for the Markdown Editor to avoid "self is not defined" during SSR
const MDEditor = dynamic(() => import("@uiw/react-md-editor"), { ssr: false });
const MarkdownPreview = dynamic(() => import("@uiw/react-md-editor").then((mod) => mod.default.Markdown), {
  ssr: false,
});

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

const COUNTDOWN_SECONDS = 60;

export default function ResumeBuilder({ initialContent }) {
  const [activeTab, setActiveTab] = useState("edit");
  const [previewContent, setPreviewContent] = useState(initialContent || "");
  const [activeResumeId, setActiveResumeId] = useState(null);
  const { user } = useUser();
  const [resumeMode, setResumeMode] = useState("preview");

  const [copilotPrompt, setCopilotPrompt] = useState("");
  const [isGeneratingAi, setIsGeneratingAi] = useState(false);
  const [aiGeneratedResume, setAiGeneratedResume] = useState(null);
  const [isSyncing, setIsSyncing] = useState(false);

  // Rate-limit / offline state
  const [isAiOffline, setIsAiOffline] = useState(false);
  const [countdown, setCountdown] = useState(0);
  const countdownRef = useRef(null);

  const {
    control,
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(resumeSchema),
    defaultValues: {
      contactInfo: {},
      summary: "",
      skills: "",
      experience: [],
      education: [],
      projects: [],
    },
  });

  const {
    loading: isSaving,
    fn: saveResumeFn,
    data: saveResult,
    error: saveError,
  } = useFetch(saveResume);

  const formValues = watch();



  // ─── Countdown logic ────────────────────────────────────────────────────
  const startCountdown = useCallback(() => {
    setCountdown(COUNTDOWN_SECONDS);
    countdownRef.current = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          clearInterval(countdownRef.current);
          setIsAiOffline(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  }, []);

  useEffect(() => () => clearInterval(countdownRef.current), []);

  // ─── Form parsing helpers ────────────────────────────────────────────────
  const syncFormWithMarkdown = (markdown) => {
    if (!markdown) return;

    // Helper to extract section content
    const getSection = (title) => {
      const regex = new RegExp(`##\\s*${title}\\s*\\n([\\s\\S]*?)(?=\\n##|$)`, "i");
      const match = markdown.match(regex);
      return match ? match[1].trim() : null;
    };

    // 1. Text fields
    const summary = getSection("Professional Summary");
    if (summary) setValue("summary", summary);

    const skills = getSection("Skills");
    if (skills) setValue("skills", skills);

    const emailMatch = markdown.match(/([a-zA-Z0-9._-]+@[a-zA-Z0-9._-]+\.[a-zA-Z0-9._-]+)/i);
    if (emailMatch) setValue("contactInfo.email", emailMatch[1]);

    // 2. Complex Arrays (Parse the structured markdown produced by helper.js)
    const parseEntries = (title) => {
      const section = getSection(title);
      if (!section) return [];

      const entries = [];
      const entryBlocks = section.split(/###\s+/).filter(Boolean);

      entryBlocks.forEach((block) => {
        // Expected format: "Title @ Organization\nDate - Date\n\nDescription"
        const lines = block.split("\n").filter((l) => l.trim());
        if (lines.length < 2) return;

        const firstLine = lines[0].split(" @ ");
        const dateLine = lines[1];
        const description = lines.slice(2).join("\n").trim();

        if (firstLine.length >= 2) {
          const isCurrent = dateLine.toLowerCase().includes("present");
          const dates = dateLine.split(" - ");
          
          entries.push({
            title: firstLine[0].trim(),
            organization: firstLine[1].trim(),
            startDate: dates[0]?.trim() || "",
            endDate: isCurrent ? "" : dates[1]?.trim() || "",
            current: isCurrent,
            description: description,
          });
        }
      });
      return entries;
    };

    const experience = parseEntries("Work Experience");
    if (experience.length) setValue("experience", experience);

    const education = parseEntries("Education");
    if (education.length) setValue("education", education);

    const projects = parseEntries("Projects");
    if (projects.length) setValue("projects", projects);
  };


  const loadLastSave = async () => {
    setIsSyncing(true);
    try {
      const dbResume = await getResume();
      if (dbResume?.content) {
        setPreviewContent(dbResume.content);
        syncFormWithMarkdown(dbResume.content);
        toast.success("Last saved version restored.");
      } else {
        toast.info("No saved resume found in database.");
      }
    } catch {
      toast.error("Failed to load last save.");
    } finally {
      setIsSyncing(false);
    }
  };

  // ─── On mount ───────────────────────────────────────────────────────────
  useEffect(() => {
    if (initialContent) {
      setActiveTab("preview");
      syncFormWithMarkdown(initialContent);
    } else {
      loadLastSave();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ─── Form → Markdown sync ───────────────────────────────────────────────
  useEffect(() => {
    if (activeTab === "edit") {
      const newContent = getCombinedContent();
      setPreviewContent(newContent ? newContent : initialContent);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formValues, activeTab]);

  // ─── Save feedback ───────────────────────────────────────────────────────
  useEffect(() => {
    if (saveResult && !isSaving) {
      toast.success("Resume saved successfully!");
    }
    if (saveError) toast.error(saveError.message || "Failed to save resume");
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [saveResult, saveError, isSaving]);

  // ─── AI generation ────────────────────────────────────────────────────
  const handleGenerateResume = async () => {
    setIsAiOffline(false); // Reset offline state on every new attempt
    setIsGeneratingAi(true);
    setAiGeneratedResume(null);
    try {
      const result = await generatePerfectResume(copilotPrompt, previewContent);

      // Rate-limit detected
      if (result?.rateLimit) {
        setIsAiOffline(true);
        startCountdown();
        toast.error("AI quota reached. Entering manual mode.");
        return;
      }

      const rawText = result?.text ?? result;
      if (!rawText) throw new Error("Empty response");

      const match = rawText.match(/```(?:markdown)?\n([\s\S]*?)```/i);
      const cleanMarkdown = match ? match[1].trim() : rawText.trim();

      setAiGeneratedResume(cleanMarkdown);
      toast.success("Sync Successful!");
    } catch (err) {
      console.error(err);
      toast.error("Failed to generate AI resume.");
    } finally {
      setIsGeneratingAi(false);
    }
  };

  const handleApplyAiResume = () => {
    if (!aiGeneratedResume) return;
    setIsSyncing(true);
    setActiveTab("preview");
    setResumeMode("preview");
    setTimeout(() => {
      setPreviewContent(aiGeneratedResume);
      syncFormWithMarkdown(aiGeneratedResume);
      setAiGeneratedResume(null);
      setCopilotPrompt("");
      setIsSyncing(false);
    }, 150);
  };

  const handleTryReconnect = () => {
    clearInterval(countdownRef.current);
    setIsAiOffline(false);
    setCountdown(0);
    toast.info("AI Co-Pilot reconnected. Try your prompt again.");
  };

  // ─── Load from library ───────────────────────────────────────────────────
  const handleLoadFromLibrary = (content, id) => {
    setIsSyncing(true);
    setActiveTab("preview");
    setResumeMode("preview");
    if (id) setActiveResumeId(id);
    setTimeout(() => {
      setPreviewContent(content);
      syncFormWithMarkdown(content);
      setIsSyncing(false);
    }, 150);
  };
  const getContactMarkdown = () => {
    const { contactInfo } = formValues;
    const parts = [];
    if (contactInfo?.email) parts.push(`📧 ${contactInfo.email}`);
    if (contactInfo?.mobile) parts.push(`📱 ${contactInfo.mobile}`);
    if (contactInfo?.linkedin)
      parts.push(`💼 [LinkedIn](${contactInfo.linkedin})`);
    if (contactInfo?.twitter)
      parts.push(`🐦 [Twitter](${contactInfo.twitter})`);
    return parts.length > 0
      ? `## <div align="center">${user?.fullName}</div>\n\n<div align="center">\n\n${parts.join(" | ")}\n\n</div>`
      : "";
  };

  const getCombinedContent = () => {
    const { summary, skills, experience, education, projects } = formValues;
    return [
      getContactMarkdown(),
      summary && `## Professional Summary\n\n${summary}`,
      skills && `## Skills\n\n${skills}`,
      entriesToMarkdown(experience, "Work Experience"),
      entriesToMarkdown(education, "Education"),
      entriesToMarkdown(projects, "Projects"),
    ]
      .filter(Boolean)
      .join("\n\n");
  };

  // ─── PDF export ───────────────────────────────────────────────────────
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);

  const generatePDF = async () => {
    setIsGeneratingPdf(true);
    try {
      const element = document.getElementById("resume-pdf");
      
      // Fix: Import html2pdf dynamically inside the function to ensure it only runs on the client
      const html2pdf = (await import("html2pdf.js/dist/html2pdf.min.js")).default;
      
      await html2pdf()

        .set({
          margin: [15, 15],
          filename: "resume.pdf",
          image: { type: "jpeg", quality: 0.98 },
          html2canvas: { scale: 2 },
          jsPDF: { unit: "mm", format: "a4", orientation: "portrait" },
        })
        .from(element)
        .save();
    } catch (error) {
      console.error("PDF generation error:", error);
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  const onSubmit = async () => {
    const formattedContent = previewContent
      .replace(/\n\s*\n/g, "\n\n")
      .trim();
    const saved = await saveResumeFn(formattedContent, activeResumeId);
    if (saved?.id) setActiveResumeId(saved.id);
  };

  // ─── Render ───────────────────────────────────────────────────────────
  return (
    <div data-color-mode="light" className="space-y-4">
      <div className="flex flex-col md:flex-row justify-between items-center gap-2">
        <h1 className="font-bold gradient-title text-5xl md:text-6xl flex items-center gap-4">
          Resume Builder
          <span className="text-xs font-normal text-muted-foreground bg-muted px-2 py-1 rounded-md">v2.1</span>
        </h1>
        <div className="flex items-center gap-2 flex-wrap justify-end">

          <Button
            variant="outline"
            onClick={loadLastSave}
            disabled={isSyncing || isSaving}
          >
            {isSyncing ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <RefreshCcw className="mr-2 h-4 w-4" />
            )}
            {isSyncing ? "Syncing..." : "Reload Save"}
          </Button>
          <Button
            variant="destructive"
            onClick={handleSubmit(onSubmit)}
            disabled={isSaving || isSyncing}
          >
            {isSaving ? (
              <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Saving...</>
            ) : (
              <><Save className="mr-2 h-4 w-4" />Save Resume</>
            )}
          </Button>
          <Button onClick={generatePDF} disabled={isGeneratingPdf || isSyncing}>
            {isGeneratingPdf ? (
              <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Generating PDF...</>
            ) : (
              <><Download className="mr-2 h-4 w-4" />Download PDF</>
            )}
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* ── Co-Pilot Sidebar ── */}
        <div className="lg:col-span-1 space-y-4">
          <Card className="bg-background/60 backdrop-blur-md border-muted/50 p-0 shadow-sm sticky top-4">
            <CardHeader className="p-4 pb-3 border-b border-muted/20">
              <CardTitle className="text-lg font-bold flex items-center gap-2">
                {isAiOffline ? (
                  <WifiOff className="w-5 h-5 text-amber-500" />
                ) : (
                  <Brain className="w-5 h-5 text-primary" />
                )}
                Nexus Co-Pilot
                {isAiOffline && (
                  <span className="ml-auto text-xs font-normal text-amber-500 bg-amber-500/10 px-2 py-0.5 rounded-full">
                    Cooling Down
                  </span>
                )}
              </CardTitle>
              <CardDescription className="text-xs leading-relaxed mt-1">
                {isAiOffline
                  ? "Rate limit reached. Editor and Save are fully functional."
                  : "Describe what to change and we'll apply it contextually!"}
              </CardDescription>
            </CardHeader>
            <CardContent className="p-4 pt-4 space-y-4">
              {/* Rate-limit warning banner */}
              {isAiOffline && (
                <Alert className="border-amber-500/50 bg-amber-500/10 text-amber-700 dark:text-amber-400">
                  <WifiOff className="h-4 w-4" />
                  <AlertDescription className="text-xs leading-relaxed">
                    The AI Co-Pilot is cooling down (Rate Limit reached). You can still edit your Markdown manually or Save your progress.
                    {countdown > 0 && (
                      <span className="block mt-1 font-semibold">
                        Try again in {countdown}s
                      </span>
                    )}
                    <Button
                      variant="link"
                      className="p-0 h-auto text-amber-900 dark:text-amber-200 underline mt-2 text-xs"
                      onClick={handleTryReconnect}
                    >
                      Force Reset (Manual Overwrite)
                    </Button>
                  </AlertDescription>
                </Alert>
              )}

              <Textarea
                placeholder='e.g. "Rewrite my summary to be more aggressive" or "Add Kaggle to Projects..."'
                value={copilotPrompt}
                onChange={(e) => setCopilotPrompt(e.target.value)}
                className="min-h-[120px] text-sm bg-background/50 border-muted resize-y"
                disabled={isAiOffline || isSyncing}
              />

              {isAiOffline ? (
                <Button
                  className="w-full border-amber-500 text-amber-600 hover:bg-amber-500/10"
                  variant="outline"
                  onClick={handleTryReconnect}
                  disabled={countdown > 0}
                >
                  <RefreshCcw className="w-4 h-4 mr-2" />
                  {countdown > 0 ? `Try Reconnecting (${countdown}s)` : "Try Reconnecting"}
                </Button>
              ) : (
                <Button
                  className="w-full bg-primary hover:bg-primary/90 text-primary-foreground transition-all"
                  onClick={handleGenerateResume}
                  disabled={isGeneratingAi || !copilotPrompt.trim() || isSyncing}
                >
                  {isGeneratingAi ? (
                    <><Loader2 className="w-4 h-4 animate-spin mr-2" />Thinking...</>
                  ) : (
                    <><Zap className="w-4 h-4 mr-2" />Live Edit</>
                  )}
                </Button>
              )}

              {aiGeneratedResume && !isSyncing && (
                <div className="p-3 border border-green-500/30 bg-green-500/10 rounded-md space-y-3 animate-in fade-in slide-in-from-top-2">
                  <p className="text-xs text-green-700 dark:text-green-400 font-medium">
                    ✨ Edits synthesized! Apply them to your canvas?
                  </p>
                  <Button
                    className="w-full font-semibold shadow-sm"
                    variant="default"
                    onClick={handleApplyAiResume}
                  >
                    Apply to Resume
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* ── Main Editor ── */}
        <div className="lg:col-span-3">
          <Tabs value={activeTab} onValueChange={setActiveTab}>
            <TabsList>
              <TabsTrigger value="edit">Form</TabsTrigger>
              <TabsTrigger value="preview">Markdown</TabsTrigger>
            </TabsList>

            <TabsContent value="edit">
              <form onSubmit={handleSubmit(onSubmit)} className="space-y-8 relative">
                {isSyncing && (
                  <div className="absolute inset-0 z-50 bg-background/50 backdrop-blur-sm rounded-lg flex items-center justify-center border border-muted">
                    <div className="flex flex-col items-center gap-2 text-primary">
                      <Loader2 className="h-8 w-8 animate-spin" />
                      <span className="font-semibold text-sm">Syncing UI...</span>
                    </div>
                  </div>
                )}

                <div className="space-y-4">
                  <h3 className="text-lg font-medium">Contact Information</h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-4 border rounded-lg bg-muted/50">
                    <div className="space-y-2">
                      <label className="text-sm font-medium">Email</label>
                      <Input {...register("contactInfo.email")} type="email" placeholder="your@email.com" />
                      {errors.contactInfo?.email && (
                        <p className="text-sm text-red-500 flex items-center gap-1">
                          <AlertTriangle className="w-3 h-3" />{errors.contactInfo.email.message}
                        </p>
                      )}
                    </div>
                    <div className="space-y-2">
                      <label className="text-sm font-medium">Mobile Number</label>
                      <Input {...register("contactInfo.mobile")} type="tel" placeholder="+880 1XXX XXXXXX" />
                    </div>
                    <div className="space-y-2">
                      <label className="text-sm font-medium">LinkedIn URL</label>
                      <Input {...register("contactInfo.linkedin")} type="url" placeholder="https://linkedin.com/in/..." />
                    </div>
                    <div className="space-y-2">
                      <label className="text-sm font-medium">Twitter/X Profile</label>
                      <Input {...register("contactInfo.twitter")} type="url" placeholder="https://twitter.com/..." />
                    </div>
                  </div>
                </div>

                <div className="space-y-4">
                  <h3 className="text-lg font-medium">Professional Summary</h3>
                  <Controller
                    name="summary"
                    control={control}
                    render={({ field }) => (
                      <Textarea {...field} className="h-32" placeholder="Write a compelling professional summary..." />
                    )}
                  />
                  {errors.summary && <p className="text-sm text-red-500">{errors.summary.message}</p>}
                </div>

                <div className="space-y-4">
                  <h3 className="text-lg font-medium">Skills</h3>
                  <Controller
                    name="skills"
                    control={control}
                    render={({ field }) => (
                      <Textarea {...field} className="h-32" placeholder="List your key skills..." />
                    )}
                  />
                  {errors.skills && <p className="text-sm text-red-500">{errors.skills.message}</p>}
                </div>

                <div className="space-y-4">
                  <h3 className="text-lg font-medium">Work Experience</h3>
                  <Controller
                    name="experience"
                    control={control}
                    render={({ field }) => (
                      <EntryForm type="Experience" entries={field.value} onChange={field.onChange} />
                    )}
                  />
                </div>

                <div className="space-y-4">
                  <h3 className="text-lg font-medium">Education</h3>
                  <Controller
                    name="education"
                    control={control}
                    render={({ field }) => (
                      <EntryForm type="Education" entries={field.value} onChange={field.onChange} />
                    )}
                  />
                </div>

                <div className="space-y-4">
                  <h3 className="text-lg font-medium">Projects</h3>
                  <Controller
                    name="projects"
                    control={control}
                    render={({ field }) => (
                      <EntryForm type="Project" entries={field.value} onChange={field.onChange} />
                    )}
                  />
                </div>
              </form>
            </TabsContent>

            <TabsContent value="preview" className="relative">
              {isSyncing && (
                <div className="absolute inset-0 z-50 bg-background/50 backdrop-blur-sm rounded-lg flex items-center justify-center border border-muted mt-8">
                  <div className="flex flex-col items-center gap-2 text-primary">
                    <Loader2 className="h-8 w-8 animate-spin" />
                    <span className="font-semibold text-sm">Syncing Editor...</span>
                  </div>
                </div>
              )}

              <Button
                variant="link"
                type="button"
                className="mb-2 p-0 h-auto"
                onClick={() => setResumeMode(resumeMode === "preview" ? "edit" : "preview")}
                disabled={isSyncing}
              >
                {resumeMode === "preview" ? (
                  <span className="flex items-center text-muted-foreground hover:text-foreground">
                    <Edit className="h-4 w-4 mr-2" />Switch to Edit Mode
                  </span>
                ) : (
                  <span className="flex items-center text-primary">
                    <Monitor className="h-4 w-4 mr-2" />Switch to Preview Mode
                  </span>
                )}
              </Button>

              {resumeMode !== "preview" && (
                <div className="flex p-3 gap-2 items-start border-2 border-yellow-600/50 bg-yellow-500/10 text-yellow-600 rounded-md mb-4">
                  <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5" />
                  <span className="text-sm leading-relaxed">
                    Warning: Manual Markdown edits will be overwritten if you make updates via the "Form" tab. Save immediately to preserve changes.
                  </span>
                </div>
              )}

              <div className="border rounded-lg shadow-sm">
                <MDEditor
                  value={previewContent || ""}
                  onChange={setPreviewContent}
                  height={800}
                  preview={resumeMode}
                  className="rounded-lg overflow-hidden"
                />
              </div>
              <div className="hidden">
                <div id="resume-pdf" className="p-8">
                  <MarkdownPreview
                    source={previewContent || ""}
                    style={{ background: "white", color: "black", fontFamily: "Inter, sans-serif" }}
                  />
                </div>
              </div>
            </TabsContent>
          </Tabs>
        </div>
      </div>
    </div>
  );
}

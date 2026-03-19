"use client";

import React, { useState, useEffect, useCallback } from "react";
import { Trash2, FileText, Loader2, X, BookOpen, CheckCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { getAllResumes, deleteResume } from "@/actions/resume";
import { format } from "date-fns";

export default function ResumeLibrary({ onLoad, currentContent }) {
  const [isOpen, setIsOpen] = useState(false);
  const [resumes, setResumes] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [activeId, setActiveId] = useState(null);

  const fetchResumes = useCallback(async () => {
    setIsLoading(true);
    try {
      const data = await getAllResumes();
      setResumes(data);
    } catch {
      toast.error("Failed to load saved resumes.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen) fetchResumes();
  }, [isOpen, fetchResumes]);

  const handleLoad = (resume) => {
    onLoad(resume.content);
    setActiveId(resume.id);
    toast.success(`Loaded "${resume.title || "Resume"}" into editor`);
    setIsOpen(false);
  };

  const handleDelete = async (id, e) => {
    e.stopPropagation();
    setDeletingId(id);
    try {
      await deleteResume(id);
      setResumes((prev) => prev.filter((r) => r.id !== id));
      toast.success("Resume deleted.");
    } catch {
      toast.error("Failed to delete resume.");
    } finally {
      setDeletingId(null);
    }
  };

  const getSnippet = (content) => {
    if (!content) return "No preview available.";
    // Strip markdown symbols and grab first 100 chars
    return content
      .replace(/#+\s/g, "")
      .replace(/\*\*/g, "")
      .replace(/\*/g, "")
      .replace(/`/g, "")
      .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
      .replace(/\n+/g, " ")
      .trim()
      .slice(0, 120)
      .concat("…");
  };

  return (
    <>
      {/* Trigger Button */}
      <Button variant="outline" onClick={() => setIsOpen(true)} className="flex items-center gap-2">
        <BookOpen className="h-4 w-4" />
        My Resumes
        {resumes.length > 0 && (
          <span className="ml-1 bg-primary/20 text-primary text-xs rounded-full px-2 py-0.5">
            {resumes.length}
          </span>
        )}
      </Button>

      {/* Backdrop */}
      {isOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm"
          onClick={() => setIsOpen(false)}
        />
      )}

      {/* Slide-over Panel */}
      <div
        className={`fixed right-0 top-0 h-full z-50 w-full max-w-md border-l border-white/10 shadow-2xl transition-transform duration-300 ease-in-out flex flex-col
          ${isOpen ? "translate-x-0" : "translate-x-full"}`}
        style={{ background: "#0A0A0A" }}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-5 border-b border-white/10">
          <div>
            <h2 className="text-white font-bold text-lg tracking-tight">My Resumes</h2>
            <p className="text-white/40 text-xs mt-0.5">
              {resumes.length} saved draft{resumes.length !== 1 ? "s" : ""}
            </p>
          </div>
          <Button
            variant="ghost"
            size="icon"
            className="text-white/60 hover:text-white hover:bg-white/10"
            onClick={() => setIsOpen(false)}
          >
            <X className="h-5 w-5" />
          </Button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-3">
          {isLoading ? (
            <div className="flex flex-col items-center justify-center h-48 gap-3">
              <Loader2 className="h-7 w-7 animate-spin text-white/40" />
              <p className="text-white/40 text-sm">Loading resumes…</p>
            </div>
          ) : resumes.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-48 gap-3 text-center">
              <FileText className="h-10 w-10 text-white/20" />
              <p className="text-white/40 text-sm">No saved resumes yet.<br />Click "Save Resume" to create your first draft.</p>
            </div>
          ) : (
            resumes.map((resume) => (
              <div
                key={resume.id}
                onClick={() => handleLoad(resume)}
                className={`group relative rounded-xl border p-4 cursor-pointer transition-all duration-200
                  ${activeId === resume.id
                    ? "border-primary/60 bg-primary/10"
                    : "border-white/10 bg-white/5 hover:border-white/25 hover:bg-white/10"
                  }`}
              >
                {/* Title row */}
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    {activeId === resume.id ? (
                      <CheckCircle className="h-4 w-4 shrink-0 text-primary" />
                    ) : (
                      <FileText className="h-4 w-4 shrink-0 text-white/40 group-hover:text-white/70" />
                    )}
                    <span className="text-white/90 font-medium text-sm truncate">
                      {resume.title || "Untitled Resume"}
                    </span>
                  </div>

                  {/* Delete button */}
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 shrink-0 text-white/30 hover:text-red-400 hover:bg-red-500/10 opacity-0 group-hover:opacity-100 transition-opacity"
                    onClick={(e) => handleDelete(resume.id, e)}
                    disabled={deletingId === resume.id}
                  >
                    {deletingId === resume.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="h-3.5 w-3.5" />
                    )}
                  </Button>
                </div>

                {/* Date */}
                <p className="text-white/30 text-xs mt-1 ml-6">
                  {format(new Date(resume.updatedAt), "MMM d, yyyy · h:mm a")}
                </p>

                {/* Snippet */}
                <p className="text-white/50 text-xs mt-2 ml-6 leading-relaxed line-clamp-2">
                  {getSnippet(resume.content)}
                </p>

                {/* Load pill (appears on hover) */}
                <div className="absolute bottom-3 right-3 opacity-0 group-hover:opacity-100 transition-opacity">
                  <span className="text-xs text-primary bg-primary/15 px-2 py-0.5 rounded-full font-medium">
                    Load →
                  </span>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-white/10">
          <p className="text-white/30 text-xs text-center">
            Each "Save Resume" click creates a new versioned draft.
          </p>
        </div>
      </div>
    </>
  );
}

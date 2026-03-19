"use server";

import { db } from "@/lib/prisma";
import { auth } from "@clerk/nextjs/server";
import { GoogleGenerativeAI } from "@google/generative-ai";
import { revalidatePath } from "next/cache";

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY, { apiVersion: "v1beta" });

const model = genAI.getGenerativeModel({ model: "gemini-flash-latest" }, { apiVersion: "v1beta" });


// ─── Derive a title from markdown content ────────────────────────────────────
function deriveTitleFromContent(content) {
  if (!content) return "Untitled Resume";
  // Try to find an H1 heading
  const h1Match = content.match(/^#\s+(.+)$/m);
  if (h1Match) return h1Match[1].trim().slice(0, 60);
  // Fall back to first non-empty line
  const firstLine = content.split("\n").find((l) => l.trim());
  return firstLine ? firstLine.replace(/^#+\s*/, "").trim().slice(0, 60) : "Untitled Resume";
}

// ─── Save (always creates a new draft) ──────────────────────────────────────
export async function saveResume(content, existingId = null) {
  const { userId } = await auth();
  if (!userId) throw new Error("Unauthorized");

  const user = await db.user.findUnique({ where: { clerkUserId: userId } });
  if (!user) throw new Error("User not found");

  const title = deriveTitleFromContent(content);

  try {
    let resume;
    if (existingId) {
      // Update an existing draft
      resume = await db.resume.update({
        where: { id: existingId, userId: user.id },
        data: { content, title, updatedAt: new Date() },
      });
    } else {
      // Create a brand-new draft
      resume = await db.resume.create({
        data: { userId: user.id, content, title },
      });
    }
    revalidatePath("/resume");
    return resume;
  } catch (error) {
    console.error("Error saving resume:", error);
    throw new Error("Failed to save resume");
  }
}

// ─── Get all resumes for this user ──────────────────────────────────────────
export async function getAllResumes() {
  const { userId } = await auth();
  if (!userId) throw new Error("Unauthorized");

  const user = await db.user.findUnique({ where: { clerkUserId: userId } });
  if (!user) throw new Error("User not found");

  return await db.resume.findMany({
    where: { userId: user.id },
    select: { id: true, title: true, content: true, updatedAt: true },
    orderBy: { updatedAt: "desc" },
  });
}

// ─── Get single resume (for backward compat) ────────────────────────────────
export async function getResume() {
  const { userId } = await auth();
  if (!userId) throw new Error("Unauthorized");

  const user = await db.user.findUnique({ where: { clerkUserId: userId } });
  if (!user) throw new Error("User not found");

  return await db.resume.findFirst({
    where: { userId: user.id },
    orderBy: { updatedAt: "desc" },
  });
}

// ─── Delete a single resume ──────────────────────────────────────────────────
export async function deleteResume(id) {
  const { userId } = await auth();
  if (!userId) throw new Error("Unauthorized");

  const user = await db.user.findUnique({ where: { clerkUserId: userId } });
  if (!user) throw new Error("User not found");

  // Verify ownership before deleting
  const resume = await db.resume.findUnique({ where: { id } });
  if (!resume || resume.userId !== user.id) throw new Error("Forbidden");

  await db.resume.delete({ where: { id } });
  revalidatePath("/resume");
  return { ok: true };
}

// ─── Improve with AI ─────────────────────────────────────────────────────────
export async function improveWithAI({ current, type }) {
  const { userId } = await auth();
  if (!userId) throw new Error("Unauthorized");

  const user = await db.user.findUnique({
    where: { clerkUserId: userId },
    include: { industryInsight: true },
  });
  if (!user) throw new Error("User not found");

  const prompt = `
    As an expert resume writer, improve the following ${type} description for a ${user.industry} professional.
    Make it more impactful, quantifiable, and aligned with industry standards.
    Current content: "${current}"

    Requirements:
    1. Use action verbs
    2. Include metrics and results where possible
    3. Highlight relevant technical skills
    4. Keep it concise but detailed
    5. Focus on achievements over responsibilities
    6. Use industry-specific keywords
    
    Format the response as a single paragraph without any additional text or explanations.
  `;

  try {
    const result = await model.generateContent(prompt);
    return result.response.text().trim();
  } catch (error) {
    console.error("Error improving content:", error);
    throw new Error("Failed to improve content");
  }
}

// ─── Generate Perfect Resume (AI Co-Pilot) ───────────────────────────────────
export async function generatePerfectResume(promptText, currentMarkdown = null) {
  const { userId } = await auth();
  if (!userId) throw new Error("Unauthorized");

  const user = await db.user.findUnique({
    where: { clerkUserId: userId },
    select: { skills: true, experience: true },
  });
  if (!user) throw new Error("User not found");

  const skillsStr = user.skills?.length
    ? user.skills.join(", ")
    : "No specific skills listed";

  let baseContext = "";
  if (currentMarkdown) {
    // Token Optimization: Truncate if too long to prevent TPM/Rate-Limit issues
    const MAX_MARKDOWN_LENGTH = 6000;
    let processedMarkdown = currentMarkdown;
    if (currentMarkdown.length > MAX_MARKDOWN_LENGTH) {
      processedMarkdown =
        currentMarkdown.substring(0, MAX_MARKDOWN_LENGTH) +
        "\n\n...[Content truncated for token optimization]...";
    }

    baseContext = `
    Use the provided Markdown as a base. When the user asks for a change, return the ENTIRE updated Markdown document inside a code block.
    CRITICAL: YOU MUST RETURN THE COMPLETE DOCUMENT FROM START TO FINISH. Do not output partial changes. Do not use conversational filler.
    
    CURRENT MARKDOWN:
    ${processedMarkdown}
    `;
  } else {
    baseContext = `
    The user is a CS student at ULAB applying for a Junior Data Science role in Bangladesh. 
    Their current skills are [${skillsStr}]. 
    Based on 2026 trends, add highly relevant missing skills like Python, Kaggle, Pandas, and Scikit-Learn.
    `;
  }

  const prompt = `
    Task: Update the following Markdown resume based on this request: "${promptText}"
    
    ${baseContext}
    
    Rules:
    - Return ONLY the COMPLETE updated Markdown.
    - Wrap in a \`\`\`markdown block.
    - No conversational text.
  `;

  console.log("AI Prompt (truncated for log):", prompt.substring(0, 500));

  try {
    const result = await model.generateContent(prompt);
    const text = result.response.text().trim();
    return { ok: true, text };
  } catch (error) {
    console.error("FULL GEMINI ERROR:", JSON.stringify(error, null, 2));
    console.error("Error Message:", error.message);
    const isRateLimit =
      error?.status === 429 ||
      error?.message?.toLowerCase().includes("quota") ||
      error?.message?.toLowerCase().includes("rate") ||
      error?.message?.toLowerCase().includes("429");
    if (isRateLimit) {
      return { ok: false, rateLimit: true, text: null };
    }

    // Generic fallback
    const fallbackMessage = `
> **Notice:** The Gemini AI token is currently exhausted. 
> Prompt intercepted: "${promptText}"
> Last Updated: ${new Date().toLocaleTimeString()}`;

    const mockText = currentMarkdown
      ? currentMarkdown
      : `# ULAB CS Student (Mocked Fallback)
*Junior Data Science Candidate*

## Professional Summary
Passionate CS student from ULAB applying for Junior Data Science roles in Bangladesh.

## Skills
- **Programming**: Python, SQL, Java
- **Data Science**: Pandas, Scikit-Learn, NumPy, Matplotlib, Kaggle

## Work Experience
**Data Science Intern** | LocalTech (Dhaka) | 2025 - Present
- Conducted exploratory data analysis using Pandas.
- Built predictive models with Scikit-Learn.

## Education
**ULAB** — B.Sc. Computer Science and Engineering | Exp. 2027

## Projects
**Kaggle House Pricing Prediction**
- Achieved top 15% accuracy using Random Forest and Linear Regression.`;

    return { ok: true, text: `\`\`\`markdown\n${mockText}\n${fallbackMessage}\n\`\`\`` };
  }
}

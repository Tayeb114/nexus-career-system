"use server";

import { db } from "@/lib/prisma";
import { auth } from "@clerk/nextjs/server";
import { revalidatePath } from "next/cache";

export async function updateUser(data) {
  const { userId } = await auth();
  if (!userId) throw new Error("Unauthorized");

  const user = await db.user.findUnique({
    where: { clerkUserId: userId },
  });

  if (!user) throw new Error("User not found");

  try {
    // Ensure skills is always an array
    const skills = Array.isArray(data.skills)
      ? data.skills
      : typeof data.skills === "string" && data.skills.trim()
      ? data.skills.split(",").map((s) => s.trim()).filter(Boolean)
      : [];

    // Ensure experience is an integer
    const experience =
      typeof data.experience === "number"
        ? data.experience
        : parseInt(data.experience, 10) || 0;

    // Update the user directly — no longer gate on IndustryInsight existence
    // (IndustryInsight is now managed by the /api/insights route on demand)
    const updatedUser = await db.user.update({
      where: { id: user.id },
      data: {
        industry: data.industry,
        experience,
        bio: data.bio || null,
        skills,
      },
    });

    revalidatePath("/");
    revalidatePath("/dashboard");
    revalidatePath("/profile");
    revalidatePath("/interview");
    return { success: true, ...updatedUser };
  } catch (error) {
    console.error("Error updating user:", error.message);
    throw new Error("Failed to update profile: " + error.message);
  }
}

export async function getUserOnboardingStatus() {
  const { userId } = await auth();
  if (!userId) throw new Error("Unauthorized");

  try {
    const user = await db.user.findUnique({
      where: { clerkUserId: userId },
      select: { industry: true },
    });

    return {
      isOnboarded: !!user?.industry,
    };
  } catch (error) {
    console.error("Error checking onboarding status:", error);
    throw new Error("Failed to check onboarding status");
  }
}

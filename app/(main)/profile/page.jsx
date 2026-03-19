import { db } from "@/lib/prisma";
import { auth, currentUser } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { industries } from "@/lib/constants";
import ProfileForm from "./_components/profile-form";
import { Card, CardContent } from "@/components/ui/card";
import { Mail, User } from "lucide-react";

export default async function ProfilePage() {
  const { userId } = await auth();
  if (!userId) redirect("/sign-in");

  const clerkUser = await currentUser();
  const user = await db.user.findUnique({
    where: { clerkUserId: userId },
  });

  if (!user) redirect("/onboarding");

  return (
    <div className="container mx-auto px-4 py-10 mt-16">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
        {/* Left Column: User Info Summary */}
        <div className="md:col-span-1">
          <Card className="bg-background/60 backdrop-blur-md border-muted/50 overflow-hidden">
            <div className="h-24 bg-gradient-to-r from-blue-600 to-purple-600" />
            <CardContent className="pt-0 -mt-12 flex flex-col items-center">
              <div className="w-24 h-24 rounded-full border-4 border-background shadow-xl overflow-hidden bg-muted">
                {clerkUser?.imageUrl ? (
                  <img src={clerkUser.imageUrl} alt="Avatar" className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center">
                    <User className="w-12 h-12 text-muted-foreground" />
                  </div>
                )}
              </div>
              
              <div className="mt-4 text-center">
                <h2 className="text-2xl font-bold">{clerkUser?.firstName} {clerkUser?.lastName}</h2>
                <div className="flex items-center justify-center gap-2 text-muted-foreground mt-1">
                  <Mail className="w-4 h-4" />
                  <span className="text-sm">{clerkUser?.emailAddresses[0]?.emailAddress}</span>
                </div>
              </div>

              <div className="w-full border-t border-muted mt-6 pt-6 space-y-4">
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Account Type</span>
                  <span className="font-medium">Professional</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Member Since</span>
                  <span className="font-medium">
                    {new Date(clerkUser?.createdAt).toLocaleDateString()}
                  </span>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Right Column: Profile Form */}
        <div className="md:col-span-2">
          <ProfileForm user={user} industries={industries} />
        </div>
      </div>
    </div>
  );
}

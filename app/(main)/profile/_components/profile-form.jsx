"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Save } from "lucide-react";
import { toast } from "sonner";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { updateUser } from "@/actions/user";

// Parse DB industry string like "tech-software-development" into { industryId, subIndustry }
function parseIndustry(industryString, industries) {
  if (!industryString) return { industryId: "", subIndustry: "" };
  for (const ind of industries) {
    if (industryString.startsWith(ind.id + "-")) {
      const subSlug = industryString.slice(ind.id.length + 1);
      const matchedSub = ind.subIndustries.find(
        (sub) => sub.toLowerCase().replace(/ /g, "-") === subSlug
      );
      if (matchedSub) return { industryId: ind.id, subIndustry: matchedSub };
    }
  }
  return { industryId: "", subIndustry: "" };
}

const ProfileForm = ({ user, industries }) => {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  const { industryId: initIndustryId, subIndustry: initSubIndustry } =
    parseIndustry(user?.industry, industries);

  const [selectedIndustryId, setSelectedIndustryId] = useState(initIndustryId);
  const [selectedSubIndustry, setSelectedSubIndustry] = useState(initSubIndustry);
  const [experience, setExperience] = useState(user?.experience ?? "");
  const [skills, setSkills] = useState(user?.skills?.join(", ") ?? "");
  const [bio, setBio] = useState(user?.bio ?? "");
  const [errors, setErrors] = useState({});

  const selectedIndustryObj = industries.find((i) => i.id === selectedIndustryId);

  const validate = () => {
    const newErrors = {};
    if (!selectedIndustryId) newErrors.industry = "Please select an industry";
    if (!selectedSubIndustry) newErrors.subIndustry = "Please select a specialization";
    const exp = parseInt(experience, 10);
    if (isNaN(exp) || exp < 0 || exp > 50) {
      newErrors.experience = "Experience must be between 0 and 50 years";
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;

    setLoading(true);
    try {
      const formattedIndustry = `${selectedIndustryId}-${selectedSubIndustry
        .toLowerCase()
        .replace(/ /g, "-")}`;

      const skillsArray = skills
        ? skills.split(",").map((s) => s.trim()).filter(Boolean)
        : [];

      const result = await updateUser({
        industry: formattedIndustry,
        experience: parseInt(experience, 10),
        bio: bio || null,
        skills: skillsArray,
      });

      if (result?.success) {
        toast.success("Profile updated successfully!");
        router.push("/dashboard");
        router.refresh();
      }
    } catch (error) {
      console.error("Profile update error:", error);
      toast.error(error.message || "Failed to update profile");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card className="w-full bg-background/60 backdrop-blur-md border-muted/50">
      <CardHeader>
        <CardTitle className="text-2xl">Professional Information</CardTitle>
        <CardDescription>
          Update your professional details to keep your insights accurate.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={onSubmit} className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Industry */}
            <div className="space-y-2">
              <Label htmlFor="industry">Industry</Label>
              <Select
                value={selectedIndustryId}
                onValueChange={(val) => {
                  setSelectedIndustryId(val);
                  setSelectedSubIndustry("");
                  setErrors((e) => ({ ...e, industry: undefined }));
                }}
              >
                <SelectTrigger id="industry" className="bg-background/50 border-muted">
                  <SelectValue placeholder="Select an industry" />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectLabel>Industries</SelectLabel>
                    {industries.map((ind) => (
                      <SelectItem key={ind.id} value={ind.id}>
                        {ind.name}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
              {errors.industry && (
                <p className="text-sm text-red-500">{errors.industry}</p>
              )}
            </div>

            {/* Specialization */}
            <div className="space-y-2">
              <Label htmlFor="subIndustry">Specialization</Label>
              <Select
                value={selectedSubIndustry}
                onValueChange={(val) => {
                  setSelectedSubIndustry(val);
                  setErrors((e) => ({ ...e, subIndustry: undefined }));
                }}
                disabled={!selectedIndustryId}
              >
                <SelectTrigger id="subIndustry" className="bg-background/50 border-muted">
                  <SelectValue placeholder="Select your specialization" />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectLabel>Specializations</SelectLabel>
                    {selectedIndustryObj?.subIndustries.map((sub) => (
                      <SelectItem key={sub} value={sub}>
                        {sub}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
              {errors.subIndustry && (
                <p className="text-sm text-red-500">{errors.subIndustry}</p>
              )}
            </div>
          </div>

          {/* Experience */}
          <div className="space-y-2">
            <Label htmlFor="experience">Years of Experience</Label>
            <Input
              id="experience"
              type="number"
              min="0"
              max="50"
              placeholder="Enter years of experience"
              className="bg-background/50 border-muted"
              value={experience}
              onChange={(e) => {
                setExperience(e.target.value);
                setErrors((err) => ({ ...err, experience: undefined }));
              }}
            />
            {errors.experience && (
              <p className="text-sm text-red-500">{errors.experience}</p>
            )}
          </div>

          {/* Skills */}
          <div className="space-y-2">
            <Label htmlFor="skills">Skills</Label>
            <Input
              id="skills"
              placeholder="e.g., Python, JavaScript, Project Management"
              className="bg-background/50 border-muted"
              value={skills}
              onChange={(e) => setSkills(e.target.value)}
            />
            <p className="text-sm text-muted-foreground">
              Separate multiple skills with commas
            </p>
          </div>

          {/* Bio */}
          <div className="space-y-2">
            <Label htmlFor="bio">Professional Bio</Label>
            <Textarea
              id="bio"
              placeholder="Tell us about your professional background..."
              className="h-32 bg-background/50 border-muted"
              value={bio}
              onChange={(e) => setBio(e.target.value)}
            />
          </div>

          <Button type="submit" className="w-full md:w-auto" disabled={loading}>
            {loading ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Updating...
              </>
            ) : (
              <>
                <Save className="mr-2 h-4 w-4" />
                Save Changes
              </>
            )}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
};

export default ProfileForm;

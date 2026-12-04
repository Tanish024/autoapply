import type { JobPosting, JobScore, Profile } from "../types";
import { DEFAULT_CLAUDE_MODEL } from "./storage";

const CLAUDE_API_URL = "https://api.anthropic.com/v1/messages";

export interface CoverLetterInput {
  apiKey: string;
  model?: string;
  profile: Profile;
  resumeText: string;
  jobTitle: string;
  company: string;
  jobDescription: string;
}

export interface CustomQuestionInput extends CoverLetterInput {
  question: string;
}

/** Formats a compact, factual summary of the user's Profile for AI prompts. */
export function formatProfileFacts(profile: Profile, resumeText: string): string {
  try {
    const expLines = profile.experience.map(
      (e) => `- ${e.title} at ${e.company} (${e.startDate}–${e.current ? "Present" : e.endDate}): ${e.description}`
    );
    const projLines = profile.projects.map(
      (p) => `- ${p.name}: ${p.description} [${p.technologies.join(", ")}]`
    );
    const eduLines = profile.education.map(
      (ed) => `- ${ed.degree} ${ed.field} at ${ed.school} (${ed.startYear}-${ed.endYear})`
    );

    return [
      `Name: ${profile.fullName}`,
      `Location: ${profile.location}`,
      `Years of Experience: ${profile.yearsOfExperience}`,
      `Skills: ${profile.skills.join(", ")}`,
      expLines.length ? `Experience:\n${expLines.join("\n")}` : "",
      projLines.length ? `Projects:\n${projLines.join("\n")}` : "",
      eduLines.length ? `Education:\n${eduLines.join("\n")}` : "",
      resumeText.trim() ? `Resume Text:\n${resumeText.slice(0, 3500)}` : ""
    ]
      .filter(Boolean)
      .join("\n\n");
  } catch (error) {
    console.error("Failed to format profile facts:", error);
    return resumeText.slice(0, 3500);
  }
}

/** Sends a prompt to the Anthropic Claude Messages API with clear error mapping. */
export async function callClaudeMessages(
  apiKey: string,
  model: string,
  prompt: string,
  maxTokens = 800
): Promise<string> {
  if (!apiKey.trim()) {
    throw new Error("Missing Claude API key. Please add your key in Options.");
  }

  let response: Response;
  try {
    response = await fetch(CLAUDE_API_URL, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": apiKey.trim(),
        "anthropic-version": "2023-06-01",
        "anthropic-dangerous-direct-browser-access": "true"
      },
      body: JSON.stringify({
        model: model.trim() || DEFAULT_CLAUDE_MODEL,
        max_tokens: maxTokens,
        messages: [{ role: "user", content: prompt }]
      })
    });
  } catch (error) {
    console.error("Network failure calling Claude API:", error);
    throw new Error("Network error contacting Claude API. Check your internet connection.");
  }

  if (response.status === 429) {
    throw new Error("Claude API rate limit reached (429). Please wait and try again.");
  }
  if (response.status === 401 || response.status === 403) {
    throw new Error("Invalid Claude API key. Please check your key in Options.");
  }
  if (!response.ok) {
    const errorText = await response.text().catch(() => "");
    throw new Error(`Claude API error (${response.status}): ${errorText || response.statusText}`);
  }

  try {
    const data = (await response.json()) as {
      content?: Array<{ type: string; text?: string }>;
    };
    const textBlock = data.content?.find((block) => block.type === "text")?.text?.trim() ?? "";
    if (!textBlock) {
      throw new Error("Claude returned an empty response.");
    }
    return textBlock;
  } catch (error) {
    console.error("Failed to decode Claude response:", error);
    throw error instanceof Error ? error : new Error("Invalid response from Claude API.");
  }
}

/** Parses JSON array of job scores from Claude's text response. */
export function parseScoreResponse(rawText: string, jobs: JobPosting[]): JobScore[] {
  try {
    const jsonMatch = rawText.match(/\[[\s\S]*\]/);
    if (!jsonMatch) {
      throw new Error("Claude response did not contain a JSON array.");
    }
    const parsed = JSON.parse(jsonMatch[0]) as Array<{
      jobId?: string;
      score?: number;
      summary?: string;
      matchedSkills?: string[];
      missingSkills?: string[];
    }>;

    return parsed.map((item, idx) => ({
      jobId: item.jobId || jobs[idx]?.id || `job-${idx}`,
      score: Math.max(0, Math.min(100, Math.round(Number(item.score ?? 0)))),
      summary: String(item.summary ?? "No summary provided."),
      matchedSkills: Array.isArray(item.matchedSkills) ? item.matchedSkills.map(String) : [],
      missingSkills: Array.isArray(item.missingSkills) ? item.missingSkills.map(String) : []
    }));
  } catch (error) {
    console.error("Failed to parse Claude score response:", error);
    throw error;
  }
}

/** Calls the Claude API using the user's own API key to score jobs against their resume. */
export async function scoreJobsWithClaude(
  apiKey: string,
  resumeText: string,
  jobs: JobPosting[],
  model = DEFAULT_CLAUDE_MODEL
): Promise<JobScore[]> {
  try {
    if (!resumeText.trim()) {
      throw new Error("Resume text is missing. Add your resume in Options.");
    }
    if (jobs.length === 0) {
      return [];
    }

    const compactJobs = jobs.slice(0, 10).map((job) => ({
      jobId: job.id,
      title: job.title,
      company: job.company,
      location: job.location,
      salary: job.salary ?? "",
      description: job.description.slice(0, 1200)
    }));

    const prompt = [
      "Score each job from 0 to 100 against the candidate resume.",
      "Return ONLY a JSON array of objects with keys: jobId, score, summary, matchedSkills, missingSkills.",
      "",
      `RESUME:\n${resumeText.slice(0, 4000)}`,
      "",
      `JOBS:\n${JSON.stringify(compactJobs, null, 2)}`
    ].join("\n");

    const textBlock = await callClaudeMessages(apiKey, model, prompt, 1500);
    return parseScoreResponse(
      textBlock,
      compactJobs.map((j, i) => jobs[i] ?? { ...jobs[0], id: j.jobId })
    );
  } catch (error) {
    console.error("Failed to score jobs with Claude:", error);
    throw error;
  }
}

/** Generates a concise (<=250 words), human-toned cover letter/note using only profile facts. */
export async function generateCoverLetter(input: CoverLetterInput): Promise<string> {
  try {
    const facts = formatProfileFacts(input.profile, input.resumeText);
    const prompt = [
      "Write a short cover note / cover letter for this job application.",
      "STRICT RULES:",
      "- Use ONLY the provided profile and resume facts. NEVER invent or fabricate experience, companies, titles, metrics, or skills.",
      "- Be concise: 250 words or less.",
      "- Use a direct, human tone. No clichés (avoid 'thrilled', 'passionate', 'rockstar', 'hit the ground running').",
      "",
      `TARGET ROLE: ${input.jobTitle} at ${input.company}`,
      `JOB DESCRIPTION:\n${input.jobDescription.slice(0, 2000)}`,
      "",
      `CANDIDATE PROFILE FACTS:\n${facts}`
    ].join("\n");

    return await callClaudeMessages(
      input.apiKey,
      input.model ?? DEFAULT_CLAUDE_MODEL,
      prompt,
      500
    );
  } catch (error) {
    console.error("Failed to generate cover letter:", error);
    throw error;
  }
}

/** Answers an open-text application question concisely using only profile facts. */
export async function answerCustomQuestion(input: CustomQuestionInput): Promise<string> {
  try {
    const facts = formatProfileFacts(input.profile, input.resumeText);
    const prompt = [
      "Answer this job application question on behalf of the candidate.",
      "STRICT RULES:",
      "- Use ONLY the provided profile and resume facts. NEVER fabricate experience or skills.",
      "- Be concise (2-5 sentences), natural, and direct. No clichés.",
      "",
      `ROLE: ${input.jobTitle} at ${input.company}`,
      `JOB DESCRIPTION:\n${input.jobDescription.slice(0, 1500)}`,
      `QUESTION: ${input.question}`,
      "",
      `CANDIDATE PROFILE FACTS:\n${facts}`
    ].join("\n");

    return await callClaudeMessages(
      input.apiKey,
      input.model ?? DEFAULT_CLAUDE_MODEL,
      prompt,
      400
    );
  } catch (error) {
    console.error("Failed to answer custom question:", error);
    throw error;
  }
}

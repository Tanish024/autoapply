import * as pdfjsLib from "pdfjs-dist";

export interface ParsedResumeFields {
  email: string;
  phone: string;
  githubUrl: string;
  portfolioUrl: string;
  otherUrls: string[];
  skills: string[];
  rawText: string;
}

const KNOWN_SKILLS = [
  "TypeScript",
  "JavaScript",
  "React",
  "Next.js",
  "Node.js",
  "Python",
  "Go",
  "Rust",
  "Java",
  "C++",
  "SQL",
  "PostgreSQL",
  "MongoDB",
  "Redis",
  "GraphQL",
  "REST",
  "Docker",
  "Kubernetes",
  "AWS",
  "GCP",
  "Azure",
  "Terraform",
  "Tailwind CSS",
  "HTML",
  "CSS",
  "Git",
  "CI/CD",
  "PyTorch",
  "TensorFlow",
  "FastAPI",
  "Django",
  "Express",
  "Vitest",
  "Jest",
  "Playwright"
];

/** Converts a File/Blob to a base64 string without the data URL prefix. */
export function arrayBufferToBase64(buffer: ArrayBuffer): string {
  try {
    const bytes = new Uint8Array(buffer);
    let binary = "";
    for (let i = 0; i < bytes.byteLength; i += 1) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
  } catch (error) {
    console.error("Failed to convert buffer to base64:", error);
    throw error;
  }
}

/** Decodes a base64 string into a Uint8Array for pdf.js parsing. */
export function base64ToUint8Array(base64: string): Uint8Array {
  try {
    const clean = base64.includes(",") ? base64.split(",")[1] : base64;
    const binary = atob(clean);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch (error) {
    console.error("Failed to decode base64 to Uint8Array:", error);
    throw error;
  }
}

/** Extracts plain text from PDF bytes using pdfjs-dist. */
export async function extractTextFromPdfBytes(bytes: Uint8Array): Promise<string> {
  try {
    pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
      "pdfjs-dist/build/pdf.worker.min.mjs",
      import.meta.url
    ).toString();

    const loadingTask = pdfjsLib.getDocument({ data: bytes });
    const pdf = await loadingTask.promise;
    const pages: string[] = [];

    for (let pageNum = 1; pageNum <= pdf.numPages; pageNum += 1) {
      const page = await pdf.getPage(pageNum);
      const content = await page.getTextContent();
      const strings = content.items
        .map((item) => ("str" in item ? item.str : ""))
        .filter(Boolean);
      pages.push(strings.join(" "));
    }

    return pages.join("\n").trim();
  } catch (error) {
    console.error("Failed to extract text from PDF:", error);
    throw error;
  }
}

/** Rule-based extractor for email, phone, links, and skills from resume text. */
export function parseResumeText(text: string): ParsedResumeFields {
  try {
    const emailMatch = text.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
    const phoneMatch = text.match(/(?:\+?\d{1,3}[\s.-]?)?(?:\(\d{3}\)|\d{3})[\s.-]?\d{3}[\s.-]?\d{4}/);

    const urlMatches = text.match(/https?:\/\/[^\s),;]+/gi) ?? [];
    const uniqueUrls = Array.from(
      new Set(urlMatches.map((u) => u.replace(/[.,;]+$/, "")))
    ).filter((u) => !u.toLowerCase().includes("linkedin.com"));

    const githubUrl = uniqueUrls.find((u) => u.toLowerCase().includes("github.com")) ?? "";
    const otherCandidates = uniqueUrls.filter((u) => u !== githubUrl);
    const portfolioUrl = otherCandidates[0] ?? "";
    const otherUrls = otherCandidates.slice(1);

    const skillSet = new Set<string>();
    const lowerText = text.toLowerCase();
    for (const skill of KNOWN_SKILLS) {
      const escaped = skill.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const regex = new RegExp(`(?:^|[^a-z0-9])${escaped.toLowerCase()}(?:$|[^a-z0-9])`, "i");
      if (regex.test(lowerText)) {
        skillSet.add(skill);
      }
    }

    const skillsLineMatch = text.match(/(?:skills|technologies|tech stack)\s*[:-]\s*([^\n]+)/i);
    if (skillsLineMatch?.[1]) {
      const tokens = skillsLineMatch[1]
        .split(/[,|•·]/)
        .map((t) => t.trim())
        .filter((t) => t.length > 1 && t.length <= 32);
      for (const token of tokens) {
        skillSet.add(token);
      }
    }

    return {
      email: emailMatch?.[0] ?? "",
      phone: phoneMatch?.[0]?.trim() ?? "",
      githubUrl,
      portfolioUrl,
      otherUrls,
      skills: Array.from(skillSet),
      rawText: text
    };
  } catch (error) {
    console.error("Failed to parse resume text:", error);
    return {
      email: "",
      phone: "",
      githubUrl: "",
      portfolioUrl: "",
      otherUrls: [],
      skills: [],
      rawText: text
    };
  }
}

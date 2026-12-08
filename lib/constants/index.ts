import { FEATURE_FLAGS } from "@/lib/config/features";

export const PRODUCT_INFO = {
  name: "ADYK GITRIUM",
  tagline: "THE TRUSTED VAULT OF CODE EVIDENCE",
  statement: "Don't just claim your engineering skills. Prove them through your work.",
  description:
    "Gitrium is an evidence-backed developer intelligence platform that analyzes your GitHub repositories, contributions, project history and development activity to build an evidence-backed view of your engineering skills.",
  company: "ADYK Multi Venture Company",
  founder: {
    name: "Rejiesh Ashwanth V",
    builtBy: "Rejiesh Ashwanth V",
    launchBy: "ADYK Multi Venture Company",
    role: "Founder & Lead Architect",
    linkedin: "https://www.linkedin.com/in/rejiesh-ashwanth-v-33ab1b37b",
    x: "https://x.com/rejieshashhh",
  },
  social: {
    linkedin: "https://www.linkedin.com/in/adyk-a-multi-venture-company-38782a431",
    instagram: "https://www.instagram.com/buildby.adyk",
    x: "https://x.com/adyk_inn",
  },
};

export const NAV_LINKS = [
  { label: "Product", href: "#what-gitrium-does" },
  { label: "Features", href: "#features" },
  { label: "Evidence Graph", href: "#evidence-graph" },
  { label: "Integrity", href: "#integrity" },
  { label: "About", href: "#about" },
  { label: "Dashboard", href: "/dashboard" },
];

export const MOBILE_NAV_LINKS = [
  { label: "Product", href: "#what-gitrium-does" },
  { label: "Features", href: "#features" },
  { label: "Evidence Graph", href: "#evidence-graph" },
  { label: "Integrity", href: "#integrity" },
  { label: "About", href: "#about" },
  { label: "Dashboard", href: "/dashboard" },
  { label: "Contact", href: "#contact" },
];

export const DASHBOARD_NAV = [
  { label: "Overview", href: "/dashboard", icon: "LayoutDashboard" },
  { label: "Repositories", href: "/repositories", icon: "GitFork" },
  { label: "Contributions", href: "/contributions", icon: "GitCommit" },
  { label: "Skills", href: "/skills", icon: "Cpu" },
  { label: "Evidence", href: "/evidence", icon: "FileCode" },
  { label: "Code Integrity", href: "/integrity", icon: "ShieldCheck" },
  { label: "Code Defense", href: "/code-defense", icon: "ClipboardCheck" },
  { label: "Project Analysis", href: "/analysis", icon: "Scan" },
  ...(FEATURE_FLAGS.CAREER_MATCH
    ? [{ label: "Career Match", href: "/career", icon: "Briefcase" }]
    : []),
  { label: "Reports", href: "/reports", icon: "FileText" },
  { label: "Profile", href: "/profile", icon: "UserCheck" },
  { label: "Settings", href: "/settings", icon: "Settings" },
];

export const ANALYSIS_STAGES = [
  { id: 1, title: "Connecting to your project", description: "Verifying repository access and branch references" },
  { id: 2, title: "Reading project structure", description: "Checking folders, configuration files, and project layout" },
  { id: 3, title: "Reviewing development history", description: "Analyzing commits, code changes, and activity over time" },
  { id: 4, title: "Mapping contributions", description: "Reviewing your commits, author activity, and pull requests" },
  { id: 5, title: "Finding technologies", description: "Detecting programming languages, frameworks, packages, and tools" },
  { id: 6, title: "Understanding your work", description: "Reviewing code structure, project growth, and architecture patterns" },
  { id: 7, title: "Building your skill evidence", description: "Identifying practical evidence for languages, frameworks, and tools" },
  { id: 8, title: "Checking project consistency", description: "Reviewing development cadence and activity patterns" },
  { id: 9, title: "Connecting skills and projects", description: "Linking verified project work to your developer profile" },
  { id: 10, title: "Preparing your insights", description: "Generating clear summaries, strengths, and recommended next steps" },
];

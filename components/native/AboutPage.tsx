import DocPage, { type DocCopy } from "./DocPage";
import copy from "@/content/about.json";

const about = copy as unknown as DocCopy;

const related = [
  { label: "Open the teleprompter", href: "/" },
  { label: "Autocue online", href: "/autocue-online/" },
  { label: "Pricing", href: "/pricing/" },
  { label: "Privacy policy", href: "/privacy/" },
  { label: "Contact & support", href: "/contact/" },
];

export default function AboutPage() {
  return <DocPage copy={about} related={related} />;
}

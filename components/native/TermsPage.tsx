import DocPage, { type DocCopy } from "./DocPage";
import copy from "@/content/terms.json";

export default function TermsPage() {
  return <DocPage copy={copy as unknown as DocCopy} />;
}

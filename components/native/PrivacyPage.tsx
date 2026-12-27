import DocPage, { type DocCopy } from "./DocPage";
import copy from "@/content/privacy.json";

export default function PrivacyPage() {
  return <DocPage copy={copy as unknown as DocCopy} />;
}

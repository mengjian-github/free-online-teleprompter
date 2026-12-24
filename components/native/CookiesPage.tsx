import DocPage, { type DocCopy } from "./DocPage";
import copy from "@/content/cookies.json";

export default function CookiesPage() {
  return <DocPage copy={copy as unknown as DocCopy} />;
}

import DocPage, { type DocCopy } from "./DocPage";
import copy from "@/content/refund.json";

export default function RefundPage() {
  return <DocPage copy={copy as unknown as DocCopy} />;
}

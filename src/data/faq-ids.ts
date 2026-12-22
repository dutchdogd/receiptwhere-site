// Stable anchor ids for the FAQ (Chat, 2026-12-13), keyed by the exact heading text in
// source/receiptwhere-faq.md. A link like /faq/#scan-tips keeps working when answers
// change; change an id only on purpose. The build fails if a group or question has
// no id, or if an id here matches no heading.
export const FAQ_GROUP_IDS: Record<string, string> = {
  "Getting started": "getting-started",
  "Scanning and reading": "scanning",
  "Keeping receipts": "keeping",
  "Using your receipts long term": "long-term",
  "Privacy and security": "privacy",
};

export const FAQ_IDS: Record<string, string> = {
  // Getting started
  "What is ReceiptWhere?": "what-is-receiptwhere",
  "What is self-driving record keeping?": "self-driving",
  "Who is it for?": "who-is-it-for",
  "Which devices does it work on?": "devices",
  "Where is ReceiptWhere available?": "availability",
  "How much does it cost?": "pricing",
  // Scanning and reading
  "How do I get the best scan?": "scan-tips",
  "Why does a receipt show a mistake or a question mark?": "read-errors",
  "What should I do if a receipt can't be read at all?": "unreadable-receipt",
  "Can I forward email receipts?": "email-forwarding",
  "What kinds of documents can I add?": "document-types",
  // Keeping receipts
  "How long should I keep my receipts?": "how-long-to-keep",
  "How long does ReceiptWhere keep my receipts?": "how-long-we-keep",
  "Can I throw away the paper receipt after scanning?": "paper-receipts",
  "How much can I store?": "storage",
  // Using your receipts long term
  "What can I do with my receipts later?": "long-term-use",
  "Can I export my receipts?": "export",
  "What's next for ReceiptWhere?": "whats-next",
  "Do you offer free courses?": "free-course", // was "Do you have a free course?"; id kept (Chat, 2026-12-18)
  // Privacy and security
  "Is my data safe?": "data-safety",
  "Do you sell my data or show ads?": "no-selling",
  "Does ReceiptWhere give tax advice?": "tax-advice",
  "How do I delete a receipt or my account?": "delete",
  "How do I contact you?": "contact",
};

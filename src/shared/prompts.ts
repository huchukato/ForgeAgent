import type { Prompt } from "./types";

export const SEED_PROMPTS: Prompt[] = [
  { id: "change-length", name: "Change length", template: "Change the length of the following text to be @{{length}}, return the updated text only:\n\n@{{text}}", variables: [{ name: "text", type: "input" }, { name: "length", type: "select", options: ["shorter", "longer", "half the length", "twice the length"] }] },
  { id: "change-tone", name: "Change tone", template: "Rewrite the following text in a @{{tone}} tone, return the updated text only:\n\n@{{text}}", variables: [{ name: "text", type: "input" }, { name: "tone", type: "select", options: ["professional", "casual", "friendly", "direct", "polite"] }] },
  { id: "explain", name: "Explain", template: "Explain the following in simple terms:\n\n@{{text}}", variables: [{ name: "text", type: "input" }] },
  { id: "fix-grammar", name: "Fix grammar", template: "Fix the grammar and spelling of the following text, return the corrected text only:\n\n@{{text}}", variables: [{ name: "text", type: "input" }] },
  { id: "improve-writing", name: "Improve writing", template: "Improve the writing of the following text, keep the meaning, return the improved text only:\n\n@{{text}}", variables: [{ name: "text", type: "input" }] },
  { id: "summarize", name: "Summarize", template: "Summarize the following text:\n\n@{{text}}", variables: [{ name: "text", type: "input" }] },
  { id: "translate", name: "Translate", template: "Translate the following text to @{{language}}, return the translation only:\n\n@{{text}}", variables: [{ name: "text", type: "input" }, { name: "language", type: "input" }] },
];

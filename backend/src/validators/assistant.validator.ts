import { z } from "zod";

export const assistantHistoryItemSchema = z.object({
  role: z.enum(["user", "assistant"]),
  content: z
    .string()
    .trim()
    .min(1, "History message cannot be empty")
    .max(1500, "History message is too long"),
});

export const assistantChatBodySchema = z.object({
  message: z
    .string()
    .trim()
    .min(1, "Please enter a question or message")
    .max(1000, "Message must be 1000 characters or fewer"),
  history: z
    .array(assistantHistoryItemSchema)
    .max(10, "Conversation history is limited to the last 10 messages")
    .optional()
    .default([]),
});

export type AssistantHistoryItem = z.infer<typeof assistantHistoryItemSchema>;
export type AssistantChatInput = z.infer<typeof assistantChatBodySchema>;

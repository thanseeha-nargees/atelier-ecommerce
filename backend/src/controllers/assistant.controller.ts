import type { NextFunction, Request, Response } from "express";
import { runShoppingAssistant } from "../services/assistant.service.js";
import type { AssistantChatInput } from "../validators/assistant.validator.js";

export async function assistantChatHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const result = await runShoppingAssistant(req.body as AssistantChatInput);
    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

import { logger } from "@/logger";
import { showError } from "@/state/error";

export const handleError = (error: unknown, userMessage?: string): void => {
  logger.error(userMessage ?? "Unexpected error", error);
  showError(userMessage ?? (error instanceof Error ? error.message : "Unexpected error"));
};

export const validationError = (name: string, errors: { instancePath: string; message?: string }[] | null | undefined): Error =>
  new Error(`Invalid ${name}: ${(errors ?? []).map(x => `${x.instancePath || "/"} ${x.message}`).join("; ")}`);
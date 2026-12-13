import { FORM_FIELDS } from "@/constants";
import { HttpError } from "@/types";

const DUPLICATE_KEY = 11000;

export function isDuplicateKeyError(error: unknown): error is { code: number } {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === DUPLICATE_KEY
  );
}

export function isDuplicateEmailError(error: unknown): boolean {
  if (!isDuplicateKeyError(error) || !("keyPattern" in error)) return false;

  const { keyPattern } = error;
  return (
    typeof keyPattern === "object" &&
    keyPattern !== null &&
    FORM_FIELDS.EMAIL in keyPattern
  );
}

export function emailInUseError(statusCode: number, email: string) {
  const message = "Email already in use";
  return new HttpError(statusCode, message, [
    {
      type: "field",
      path: FORM_FIELDS.EMAIL,
      location: "body",
      msg: message,
      value: email,
    },
  ]);
}

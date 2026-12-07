export const minPasswordLength = 15;
export const maxPasswordLength = 128;
export const passwordHint = "Use 15 to 128 characters. A phrase with several words works well.";

export function validNewPassword(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length >= minPasswordLength &&
    value.length <= maxPasswordLength
  );
}

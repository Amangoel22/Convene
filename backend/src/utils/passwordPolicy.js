export const passwordError =
  "Use at least 8 characters with an uppercase letter and a special character (maximum 72 UTF-8 bytes).";
export function validPassword(value) {
  return (
    typeof value === "string" &&
    Array.from(value.trim()).length >= 8 &&
    /\p{Lu}/u.test(value) &&
    /[\p{P}\p{S}]/u.test(value) &&
    Buffer.byteLength(value) <= 72
  );
}

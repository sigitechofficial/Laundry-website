/** Shortest password the server accepts (backend services/Customer/authService.js). */
export const MIN_PASSWORD_LENGTH = 6;

/** What is wrong with the "Change password" form, or "" when it can be sent. */
export function changePasswordProblem({ current = "", next = "", confirm = "" } = {}) {
  if (!current) return "Please enter your current password";
  if (!next) return "Please enter a new password";
  if (next.length < MIN_PASSWORD_LENGTH) {
    return `Your new password must be at least ${MIN_PASSWORD_LENGTH} characters`;
  }
  if (next !== confirm) return "The new passwords do not match";
  if (next === current) return "Your new password must be different from the current one";
  return "";
}

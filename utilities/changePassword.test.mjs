import assert from "node:assert/strict";
import { test } from "node:test";
import { changePasswordProblem } from "./changePassword.js";

test("change password form: what is missing or wrong", () => {
  const form = { current: "old-pass", next: "new-pass", confirm: "new-pass" };
  assert.equal(changePasswordProblem(form), "");
  assert.match(changePasswordProblem(), /current password/);
  assert.match(changePasswordProblem({ ...form, current: "" }), /current password/);
  assert.match(changePasswordProblem({ ...form, next: "" }), /enter a new password/);
  assert.match(changePasswordProblem({ ...form, next: "abc", confirm: "abc" }), /at least 6/);
  assert.match(changePasswordProblem({ ...form, confirm: "new-pasS" }), /do not match/);
  assert.match(changePasswordProblem({ ...form, next: "old-pass", confirm: "old-pass" }), /different/);
});

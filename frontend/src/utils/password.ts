// Password rules. Keep these the same as the Cognito user pool password policy.
export const PASSWORD_RULES: { text: string; test: (p: string) => boolean }[] = [
  { text: 'At least 8 characters', test: (p) => p.length >= 8 },
  { text: 'At most 64 characters', test: (p) => p.length <= 64 },
  { text: 'Uppercase letter (A-Z)', test: (p) => /[A-Z]/.test(p) },
  { text: 'Lowercase letter (a-z)', test: (p) => /[a-z]/.test(p) },
  { text: 'Number (0-9)', test: (p) => /\d/.test(p) },
  { text: 'No spaces', test: (p) => !/\s/.test(p) },
];

/** First rule the password breaks, or '' if it passes all of them. */
export function passwordProblem(p: string) {
  return PASSWORD_RULES.find((r) => !r.test(p))?.text ?? '';
}

export const USERNAME_RULE = /^[A-Za-z0-9._-]{3,30}$/;

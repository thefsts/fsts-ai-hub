import tseslint from "typescript-eslint";

export default tseslint.config(
  {
    ignores: [
      "**/node_modules/**",
      "**/dist/**",
      "**/build/**",
      "**/out/**",
      "**/.turbo/**",
      "**/coverage/**",
      "**/.convex/**",
      "convex/_generated/**",
    ],
  },
  ...tseslint.configs.recommended,
  {
    rules: {
      // Baseline for the existing codebase: keep the recommended correctness
      // rules, but do not fail on the two stylistic rules the codebase
      // intentionally relies on (explicit `any` at external boundaries and
      // intentionally unused `_`-prefixed catch/args).
      "@typescript-eslint/no-explicit-any": "off",
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_", caughtErrors: "none" },
      ],
    },
  },
);

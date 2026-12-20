import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Browser checks are executable CommonJS scripts. Keep the import rule
  // for application code and constrain the scripts to their test utilities.
  {
    files: ["scripts/check-*.cjs"],
    rules: {
      "@typescript-eslint/no-require-imports": ["error", {
        allow: ["^node:(fs(/promises)?|path)$", "^@playwright/test$"],
      }],
    },
  },
  {
    rules: {
      // React Compiler advisory rules are too aggressive for this dashboard's
      // existing client state patterns. Keep correctness rules such as
      // rules-of-hooks enabled, but do not fail CI on advisory refactors.
      "react-hooks/error-boundaries": "off",
      "react-hooks/purity": "off",
      "react-hooks/set-state-in-effect": "off",
      "react-hooks/static-components": "off",
      "react-hooks/preserve-manual-memoization": "off",
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    ".next-*/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;

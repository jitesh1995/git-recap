// ESLint flat config. app.js is a classic browser <script> (no modules, no bundler),
// so it is linted as a script with browser globals.
import js from "@eslint/js";
import globals from "globals";

export default [
  js.configs.recommended,
  {
    files: ["app.js"],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: "script",
      globals: globals.browser,
    },
    rules: {
      // Empty catch blocks are used deliberately for best-effort browser APIs
      // (sessionStorage, navigator.share) and are commented at each site.
      "no-empty": ["error", { allowEmptyCatch: true }],
    },
  },
  {
    // Tests run in Node, not in the browser.
    files: ["test/**/*.js"],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: "commonjs",
      globals: globals.node,
    },
  },
];

// ESLint 9 flat config. Rules come from the former .eslintrc
// (node-style-guide + project overrides); formatting is left to Prettier.
const babelParser = require("@babel/eslint-parser");
const react = require("eslint-plugin-react");
const prettier = require("eslint-config-prettier");
const globals = require("globals");

// node-style-guide 3.x (inlined: the package targets ESLint <= 4)
const nodeStyleGuide = {
  "array-bracket-spacing": [2, "never"],
  "block-scoped-var": 2,
  "brace-style": [2, "1tbs"],
  camelcase: 1,
  curly: 2,
  "eol-last": 2,
  eqeqeq: [2, "smart"],
  "max-depth": [1, 3],
  "new-cap": 1,
  "no-extend-native": 2,
  "no-mixed-spaces-and-tabs": 2,
  "no-trailing-spaces": 2,
  "no-unused-vars": 1,
  "no-use-before-define": [2, "nofunc"],
  quotes: [2, "single", "avoid-escape"],
  "space-unary-ops": 2
};

module.exports = [
  { ignores: ["temp/**", "**/node_modules/**", "frontend/dist/**", "docker/data/**"] },
  {
    files: ["**/*.js"],
    languageOptions: {
      parser: babelParser,
      ecmaVersion: "latest",
      sourceType: "module",
      parserOptions: {
        requireConfigFile: false,
        babelOptions: {
          presets: ["@babel/preset-react"],
          plugins: [["@babel/plugin-proposal-decorators", { legacy: true }]]
        },
        ecmaFeatures: { jsx: true }
      },
      globals: { ...globals.browser, ...globals.node, ...globals.worker }
    },
    plugins: { react },
    settings: { react: { version: "detect" } },
    linterOptions: { reportUnusedDisableDirectives: "off" },
    rules: {
      ...nodeStyleGuide,
      "computed-property-spacing": [2, "never"],
      "keyword-spacing": [2, { before: true, after: true }],
      "max-len": [1, 120],
      "max-statements": [0],
      "new-cap": [0],
      "object-curly-spacing": [2, "always"],
      semi: [2, "always"],
      "react/jsx-uses-vars": [2],
      "react/jsx-uses-react": [2],
      "react/react-in-jsx-scope": [2]
    }
  },
  // must stay last: switches off every rule that conflicts with Prettier
  prettier
];

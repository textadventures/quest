// Tests for the local/no-raw-ui-text ESLint rule (eslint-rules/no-raw-ui-text.mjs).
import { test } from "node:test";
import { RuleTester } from "eslint";
import tseslint from "typescript-eslint";
import sveltePlugin from "eslint-plugin-svelte";
import rule from "../eslint-rules/no-raw-ui-text.mjs";

RuleTester.describe = (_name, fn) => fn();
RuleTester.it = (name, fn) => fn();
RuleTester.itOnly = RuleTester.it;

// The Svelte parser, as eslint-plugin-svelte's own config sets it up
const svelteParser = sveltePlugin.configs.recommended.find(c => c.languageOptions?.parser).languageOptions.parser;

const tester = new RuleTester({
    plugins: { svelte: sveltePlugin },
    languageOptions: { parser: svelteParser, parserOptions: { parser: tseslint.parser } },
});

const script = "<script lang=\"ts\">let a = $state(false); const t = (k: string) => k;</script>\n";
const valid = (code) => ({ code: script + code, filename: "C.svelte" });
const invalid = (code, messageIds) => ({ code: script + code, filename: "C.svelte", errors: messageIds.map(messageId => ({ messageId })) });

test("no-raw-ui-text", () => {
    tester.run("no-raw-ui-text", rule, {
        valid: [
            valid("<p>{t(\"x.y\")}</p>"),
            valid("<button title={t(\"x\")}>×</button>"),
            valid("<p>… · —</p>"),
            valid("<div class={a ? \"big\" : \"small\"} data-x=\"word\"></div>"),
            valid("<span style:text-decoration={a ? \"underline\" : \"none\"}></span>"),
            valid("<p>{a ? t(\"x\") : t(\"y\")}</p>"),
            valid("<p>{\"word\".length}</p>"),
            valid("<code>raw code</code><kbd>Ctrl</kbd>"),
            valid("<style>.x { color: red; }</style>"),
        ],
        invalid: [
            invalid("<p>Save</p>", ["text"]),
            invalid("<button aria-label=\"Close\">×</button>", ["attribute"]),
            invalid("<input placeholder=\"Search\" />", ["attribute"]),
            invalid("<p>{a ? \"Yes\" : \"No\"}</p>", ["text", "text"]),
            invalid("<p>{a && \"Shown\"}</p>", ["text"]),
            invalid("<p>{a || \"Fallback\"}</p>", ["text"]),
            invalid("<button title={a ? \"On\" : t(\"k\")}>×</button>", ["attribute"]),
        ],
    });
});

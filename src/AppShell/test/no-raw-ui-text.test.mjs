// Tests for the local ESLint rules in eslint-rules/: no-raw-ui-text and known-i18n-key.
import { test } from "node:test";
import { RuleTester } from "eslint";
import tseslint from "typescript-eslint";
import sveltePlugin from "eslint-plugin-svelte";
import rule from "../eslint-rules/no-raw-ui-text.mjs";
import knownKeyRule from "../eslint-rules/known-i18n-key.mjs";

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
            valid("<p>{t(\"a\" + \"b\")}</p>"),
            valid("<p>{`${a}`}</p>"),
            valid("<div class={`x-${a} big`}></div>"),
            valid("<input type=\"text\" value=\"Prefilled\" />"),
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
            invalid("<p>{a ?? \"Fallback\"}</p>", ["text"]),
            invalid("<p>{\"Hello \" + a}</p>", ["text"]),
            invalid("<button title={`Close ${a}`}>×</button>", ["attribute"]),
            invalid("<p>{`${a} items`}</p>", ["text"]),
            invalid("<input type=\"submit\" value=\"Send\" />", ["attribute"]),
            // Reported where the text starts in the source (the &nbsp; line), so
            // a disable comment above that line works
            { ...invalid("<p>\n&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;\nSave</p>", ["text"]), errors: [{ messageId: "text", line: 3 }] },
        ],
    });
});

test("known-i18n-key", () => {
    tester.run("known-i18n-key", knownKeyRule, {
        valid: [
            valid("<p>{t(\"common.cancel\")}</p>"),
            valid("<p>{t(someKey)}</p>"),
            valid("<p>{tPlural(\"previewPane.replayTitle\", 2)}</p>"),
            valid("<p>{other(\"no.such.key\")}</p>"),
        ],
        invalid: [
            invalid("<p>{t(\"common.cancle\")}</p>", ["missing"]),
            invalid("<p>{tPlural(\"no.such.plural\", 2)}</p>", ["missing"]),
        ],
    });
});

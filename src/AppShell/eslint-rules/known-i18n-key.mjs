// @ts-check
// Flags a t("key") or tPlural("key", n) call whose key isn't in
// static/locales/en.json. t() shows a missing key to the user as the raw key
// ("toolbar.addElemnt"), so a typo or a key never added would otherwise ship.
// For tPlural, the key needs at least its ".other" form.
//
// Only keys written as a string literal are checked; a key built at run time
// (t(`fonts.${kind}`)) can't be.

import { readFileSync } from "node:fs";
import { URL } from "node:url";

const en = JSON.parse(readFileSync(new URL("../static/locales/en.json", import.meta.url), "utf8"));

/** @type {import("eslint").Rule.RuleModule} */
export default {
    meta: {
        type: "problem",
        docs: { description: "Disallow t()/tPlural() keys that aren't in static/locales/en.json" },
        schema: [],
        messages: {
            missing: "\"{{key}}\" isn't in static/locales/en.json.",
        },
    },
    create(context) {
        return {
            /** @param {any} node */
            CallExpression(node) {
                const callee = node.callee;
                if (callee.type !== "Identifier" || (callee.name !== "t" && callee.name !== "tPlural")) return;
                const arg = node.arguments[0];
                if (arg?.type !== "Literal" || typeof arg.value !== "string") return;
                const key = callee.name === "t" ? arg.value : `${arg.value}.other`;
                if (!Object.hasOwn(en, key)) {
                    context.report({ node: arg, messageId: "missing", data: { key } });
                }
            },
        };
    },
};

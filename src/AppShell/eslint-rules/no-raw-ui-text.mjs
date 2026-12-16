// @ts-check
// Flags English left hardcoded in Svelte markup: text between tags, and static
// values of attributes a user sees or hears (title, placeholder, aria-label...).
// Every such string should come from t()/tPlural() and static/locales/en.json,
// so the editor can be translated.
//
// Text with no letters ("×", "…", "·") is fine. So is anything inside <script>,
// <style>, <code>, <kbd> and <pre>. For a string that is meant to stay as it is
// (a product name, a code sample), add a comment:
//     <!-- eslint-disable-next-line local/no-raw-ui-text -- product name -->

const VISIBLE_ATTRIBUTES = new Set([
    "title",
    "placeholder",
    "alt",
    "label",
    "aria-label",
    "aria-description",
    "aria-placeholder",
    "aria-roledescription",
    "aria-valuetext",
]);

const IGNORED_ELEMENTS = new Set(["code", "kbd", "pre", "script", "style", "svg"]);

const HAS_LETTER = /\p{L}/u;

/** @param {any} node */
function insideIgnoredElement(node) {
    for (let n = node.parent; n; n = n.parent) {
        if (n.type === "SvelteStyleElement" || n.type === "SvelteScriptElement") return true;
        if (n.type === "SvelteElement" && IGNORED_ELEMENTS.has(n.name?.name)) return true;
    }
    return false;
}

/** @type {import("eslint").Rule.RuleModule} */
export default {
    meta: {
        type: "problem",
        docs: { description: "Disallow hardcoded user-visible text in Svelte markup" },
        schema: [],
        messages: {
            text: "Hardcoded text \"{{text}}\": use t() with a key in static/locales/en.json.",
            attribute: "Hardcoded {{name}} \"{{text}}\": use t() with a key in static/locales/en.json.",
        },
    },
    create(context) {
        /** @param {string} s */
        const short = (s) => (s.length > 40 ? s.slice(0, 37) + "..." : s);

        /**
         * A string literal in a mustache tag reaches the page as-is when it is
         * the whole expression or a branch of ?:, &&, || or ??.
         * @param {any} node
         */
        function literalIsRendered(node) {
            let n = node;
            while (n.parent && (n.parent.type === "ConditionalExpression" || n.parent.type === "LogicalExpression")) {
                if (n.parent.type === "ConditionalExpression" && n.parent.test === n) return false;
                if (n.parent.type === "LogicalExpression" && n.parent.operator === "&&" && n.parent.left === n) return false;
                n = n.parent;
            }
            return n.parent?.type === "SvelteMustacheTag" ? n.parent : null;
        }

        return {
            /** @param {any} node */
            SvelteText(node) {
                const text = node.value.trim();
                if (!HAS_LETTER.test(text) || insideIgnoredElement(node)) return;
                // Report where the words start, not where the node's leading
                // whitespace does, so a disable comment on the line above works.
                const start = node.range[0] + node.value.search(/\S/);
                const loc = context.sourceCode.getLocFromIndex(start);
                context.report({ loc, messageId: "text", data: { text: short(text) } });
            },
            /** @param {any} node */
            SvelteAttribute(node) {
                const name = node.key?.name;
                if (typeof name !== "string" || !VISIBLE_ATTRIBUTES.has(name)) return;
                if (insideIgnoredElement(node)) return;
                for (const part of node.value) {
                    if (part.type === "SvelteLiteral" && HAS_LETTER.test(part.value)) {
                        context.report({ node: part, messageId: "attribute", data: { name, text: short(part.value.trim()) } });
                    }
                }
            },
            /** @param {any} node */
            Literal(node) {
                if (typeof node.value !== "string" || !HAS_LETTER.test(node.value)) return;
                const tag = literalIsRendered(node);
                if (!tag) return;
                // In an attribute, only the visible ones count; directives such
                // as style:color={...} never do.
                const parentType = tag.parent?.type ?? "";
                const attr = parentType === "SvelteAttribute" ? tag.parent : null;
                if (attr && !VISIBLE_ATTRIBUTES.has(attr.key?.name)) return;
                if (!attr && /Directive|Attribute/.test(parentType)) return;
                if (insideIgnoredElement(tag)) return;
                context.report({
                    node,
                    messageId: attr ? "attribute" : "text",
                    data: { name: attr?.key?.name ?? "", text: short(node.value.trim()) },
                });
            },
        };
    },
};

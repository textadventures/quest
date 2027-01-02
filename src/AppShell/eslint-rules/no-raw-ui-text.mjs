// @ts-check
// Flags English left hardcoded in Svelte markup: text between tags, static
// values of attributes a user sees or hears (title, placeholder, aria-label...),
// and string or template literals a mustache tag renders, including through
// ?:, &&, ||, ?? and +. Every such string should come from t()/tPlural() and
// static/locales/en.json, so the editor can be translated.
//
// Text with no letters ("×", "…", "·") is fine. So is anything inside <script>,
// <style>, <code>, <kbd>, <pre> and <svg>. For a string that is meant to stay as
// it is (a product name, a code sample), add a comment that says why:
//     <!-- eslint-disable-next-line local/no-raw-ui-text -- product name -->
// An HTML comment can't go between a tag's attributes, so for an attribute value
// like that, put the string in a constant in <script> with a comment instead.
//
// What it can't see: strings set in <script> or a .ts module and rendered later,
// {@const} values, and component props other than the attribute names below
// (literal props on components today are all classes, modes and the like).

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

// <input type="button|submit|reset" value="..."> shows its value as the label.
const BUTTON_INPUT_TYPES = new Set(["button", "submit", "reset"]);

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

/**
 * Whether an attribute's value is shown to the user.
 * @param {any} attr
 */
function isVisibleAttribute(attr) {
    const name = attr.key?.name;
    if (VISIBLE_ATTRIBUTES.has(name)) return true;
    if (name !== "value") return false;
    const element = attr.parent?.parent;
    if (element?.type !== "SvelteElement" || element.name?.name !== "input") return false;
    const type = element.startTag.attributes.find((/** @type {any} */ a) => a.type === "SvelteAttribute" && a.key?.name === "type");
    const typeValue = type?.value?.length === 1 && type.value[0].type === "SvelteLiteral" ? type.value[0].value : "";
    return BUTTON_INPUT_TYPES.has(typeValue);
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
         * A string in a mustache tag reaches the page when it is the whole
         * expression, a branch of ?:, &&, || or ??, part of a + concatenation,
         * or a part of a template literal. Returns the mustache tag, if so.
         * @param {any} node
         */
        function renderingTag(node) {
            let n = node;
            for (;;) {
                const p = n.parent;
                if (!p) return null;
                if (p.type === "ConditionalExpression") {
                    if (p.test === n) return null;
                } else if (p.type === "LogicalExpression") {
                    if (p.operator === "&&" && p.left === n) return null;
                } else if (p.type === "BinaryExpression") {
                    if (p.operator !== "+") return null;
                } else if (p.type === "TemplateLiteral") {
                    // A template literal's own parts are reported with it.
                } else {
                    return p.type === "SvelteMustacheTag" ? p : null;
                }
                n = p;
            }
        }

        /**
         * Reports a string literal or template literal that is rendered.
         * @param {any} node
         * @param {string} text
         */
        function checkExpression(node, text) {
            if (!HAS_LETTER.test(text)) return;
            const tag = renderingTag(node);
            if (!tag) return;
            // In an attribute, only the visible ones count; directives such
            // as style:color={...} never do.
            const parentType = tag.parent?.type ?? "";
            const attr = parentType === "SvelteAttribute" ? tag.parent : null;
            if (attr && !isVisibleAttribute(attr)) return;
            if (!attr && /Directive|Attribute/.test(parentType)) return;
            if (insideIgnoredElement(tag)) return;
            context.report({
                node,
                messageId: attr ? "attribute" : "text",
                data: { name: attr?.key?.name ?? "", text: short(text.trim()) },
            });
        }

        return {
            /** @param {any} node */
            SvelteText(node) {
                const text = node.value.trim();
                if (!HAS_LETTER.test(text) || insideIgnoredElement(node)) return;
                // Report where the text starts, not where the node's leading
                // whitespace does, so a disable comment on the line above works.
                // Search the source, not the value: an entity such as &nbsp; is
                // longer in the source than in the value.
                const raw = context.sourceCode.text.slice(node.range[0], node.range[1]);
                const start = node.range[0] + Math.max(0, raw.search(/[^\s]/));
                const loc = context.sourceCode.getLocFromIndex(start);
                context.report({ loc, messageId: "text", data: { text: short(text) } });
            },
            /** @param {any} node */
            SvelteAttribute(node) {
                const name = node.key?.name;
                if (typeof name !== "string" || !isVisibleAttribute(node)) return;
                if (insideIgnoredElement(node)) return;
                for (const part of node.value) {
                    if (part.type === "SvelteLiteral" && HAS_LETTER.test(part.value)) {
                        context.report({ node: part, messageId: "attribute", data: { name, text: short(part.value.trim()) } });
                    }
                }
            },
            /** @param {any} node */
            Literal(node) {
                if (typeof node.value === "string") checkExpression(node, node.value);
            },
            /** @param {any} node */
            TemplateLiteral(node) {
                if (node.parent?.type === "TaggedTemplateExpression") return;
                checkExpression(node, node.quasis.map((/** @type {any} */ q) => q.value.cooked ?? "").join(" "));
            },
        };
    },
};

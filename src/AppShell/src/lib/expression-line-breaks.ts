// A script command ends at the first line break that's outside a string, so an expression has
// to stay on one line, however its textbox wraps it.

// A string (left as it is), an escaped character outside one, or a line break with the
// whitespace around it.
const stringOrLineBreak = /"(?:\\[\s\S]|[^"\\])*"|\\[^\r\n]|[^\S\r\n]*[\r\n]\s*/g;

/** Turns line breaks outside strings into spaces. Those inside a string are part of its text. */
export function flattenLineBreaks(expression: string): string {
    return expression.replace(stringOrLineBreak, (match) => (/^["\\]/.test(match) ? match : " "));
}

/** Joins the lines of pasted text with spaces, dropping the line break a copied line ends with. */
export function joinPastedLines(text: string): string {
    return text.replace(/[\r\n]+$/, "").replace(/[^\S\r\n]*[\r\n]\s*/g, " ");
}

// Copy for forum (#3486): a script as a Markdown code block to paste into a post on the
// textadventures.co.uk forum, with a line saying where it's from, which helpers often ask.
// The line is in English whatever the editor's language, as the forum is.

// Where the script is, as a helper would write it: `shopkeeper.buy`, `npc.ask["dragon"]` for
// an item of a script dictionary, or just the element's name for its "script" attribute (a
// function's, command's or turn script's own script).
export function scriptSource(elementKey: string, attribute: string): string {
    const item = /^(.*)\[(.*)\]$/.exec(attribute);
    if (item) return `${elementKey}.${item[1]}["${item[2]}"]`;
    return attribute === "script" ? elementKey : `${elementKey}.${attribute}`;
}

// The fence is longer than any run of backticks in the code, so a ``` in a string can't end it.
export function forumSnippet(code: string, source: string, version: string | null): string {
    const longestRun = Math.max(0, ...(code.match(/`+/g) ?? []).map(run => run.length));
    const fence = "`".repeat(Math.max(3, longestRun + 1));
    const from = version ? `From \`${source}\` in Quest Viva ${version}` : `From \`${source}\` in Quest Viva`;
    return `${fence}\n${code}\n${fence}\n${from}\n`;
}

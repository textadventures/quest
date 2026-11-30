// Print a parsed file back from its tokens and their trivia. With no edits
// this reproduces the source exactly, which the round-trip test checks: the
// syntax tree loses nothing an editor would need to keep.

import type { ParsedFile } from "./ast.ts";

export function printTokens(file: ParsedFile): string {
  let out = "";
  for (const token of file.tokens) {
    for (const trivia of token.leading) out += trivia.text;
    out += token.text;
  }
  return out;
}

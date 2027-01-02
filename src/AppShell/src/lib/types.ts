export interface TreeNode {
  key: string
  text: string
  parent: string | null
  nodeType: string
  isLibrary: boolean
  // Authoritative — mirrors EditorController.CanDelete exactly (covers "game", the gamebook
  // player object, and any built-in library such as Core.aslx or a language file), so the UI
  // never needs its own guess at what's deletable.
  canDelete: boolean
  // Authoritative too — mirrors EditorController.CanCopy (everything but "game", the gamebook
  // player, libraries, JavaScript and templates), gating Cut/Copy in the tree.
  canCopy: boolean
  // The .aslx file this element was loaded from (e.g. "Core.aslx", "CoreTimers.aslx", or the
  // game's own file). Only meaningful for grouping when isLibrary is true.
  filename: string | null
  // User-assigned organisational folder name, currently only settable on Function elements via
  // "Move to folder" — purely a display grouping, like filename above, but author-controlled.
  folder: string | null
}

export interface ControlOption {
  value: string
  label: string
  // Optional sticky-header grouping for Combobox.svelte, e.g. "Game functions" vs "Library
  // functions" for the Call function picker. Consumers that don't set it get the old flat list.
  group?: string
}

export interface TextProcessorCommand {
  command: string
  info: string
  insertBefore: string
  insertAfter: string
}

export interface ExpressionFunctionInfo {
  name: string
  parameters: string[]
  isUserDefined: boolean
  // True for aslx Function elements that came from a library (Core/English or an added one)
  // rather than the game itself. Only meaningful when isUserDefined is true.
  isLibrary: boolean
}

export interface ControlInfo {
  attribute: string | null
  controlType: string
  caption: string | null
  options: ControlOption[] | null
  subEditors: ControlOption[] | null
  subAttribute: string | null
  textProcessorCommands: TextProcessorCommand[] | null
  addPrompt: string | null
  elementType?: string | null
  objectType?: string | null
  listFilter?: string | null
  source?: string | null
  advanced: boolean
  keyPrompt?: string | null
  valuePrompt?: string | null
  sourceExclude?: string | null
  sourceType?: string | null
  checkboxCaption?: string | null
  isWalkthrough?: boolean
  // <href> on a "label" control: a link, either a site-relative docs path (e.g.
  // /howto/world/wearables/), which goes to the docs site this editor build uses (docsUrlForPath),
  // an external URL, or "#" and a tree node's key, which selects that node.
  href?: string | null
  newFile?: string | null
  lockedAfterCreate?: boolean
  // <freetext/> - a "dropdown" control should let the user type a value not in its
  // <validvalues> list, instead of being restricted to picking one of the listed options.
  freetext?: boolean
  // <minimum>/<maximum>/<increment> - bounds and step for a "number"/"numberdouble" control.
  minimum?: number | null
  maximum?: number | null
  increment?: number | null
  // <nullable/> - clearing this control's value (emptying the text) removes the attribute
  // entirely (reverting to unset/inherited) instead of saving an explicit "". Matches the old
  // Quest 5 desktop editor's behaviour for the same hint.
  nullable?: boolean
  // <width> - fixed pixel width for this control, instead of the default flexible sizing.
  width?: number | null
  // <bold/> - renders a "label" control's caption in bold.
  bold?: boolean
  // <samerow/> - pack this control onto the same horizontal row as the previous control.
  sameRow?: boolean
  // Shown only because of <alsodisplayifset>: the element still has a value its other
  // visibility rules would hide, and that value still takes effect in the game.
  leftover?: boolean
  // <playertheme/> - on a "colour" control: empty means the player's own light or dark theme
  // colour, so ColourInput labels the empty state that way rather than "not set".
  playerTheme?: boolean
  // <resetoverrides/> - on a "dropdowntypes" control (the game's Theme): the captions of the
  // element's own settings that choosing a type, or the Reset button beside it, would clear.
  overrides?: string[] | null
  // <previews/> - on a "dropdowntypes" control (the game's Theme): how each type looks, for
  // ThemePicker to draw in place of a plain dropdown.
  previews?: DropdownTypePreview[] | null
  // <darkattribute> - on a "colour" control: the attribute of its dark mode counterpart, another
  // colour control in the same tab, shown beside it in a Light/Dark table (ColourGrid).
  darkAttribute?: string | null
  // <placeholder> - on a "csseditor" control: example text shown while it's empty.
  placeholder?: string | null
  // <blanklineafter> - on an "orderedlist" control: the boolean attribute that puts a blank line
  // after an item, with "{id}" for the item's ID.
  blankLineAfter?: string | null
  // <defaultcaption> - on a nullable "font" control: what its empty choice is called.
  defaultCaption?: string | null
  // <defaultfont> - on a nullable "font" control: the font its empty choice is shown in, when
  // that's not the device's system font.
  defaultFont?: string | null
  // <defaultfrom> - on a nullable "font" control: another font control's attribute, whose font
  // the empty choice means, and is shown in, once that one is set.
  defaultFrom?: string | null
  // <textfontcaption> - on the interface font's "font" control: what its choice of the game's
  // text font (TEXT_FONT) is called.
  textFontCaption?: string | null
}

// A theme's look (EditorController.GetDropdownTypePreviews). A null colour is the player's own,
// and a null darkBackground with a background means the theme has colours for one scheme only.
export interface DropdownTypePreview {
  type: string
  font: string | null
  background: string | null
  text: string | null
  link: string | null
  darkBackground: string | null
  darkText: string | null
  darkLink: string | null
}

export interface TabInfo {
  caption: string | null
  controls: ControlInfo[]
  // <helpurl> on the tab's editor definition - a site-relative documentation
  // path. Absent for tabs with no help target, which show no help affordance.
  helpUrl?: string | null
  // Set when the tab is shown only because its feature ("feature_..." checkbox, on the game when
  // leftoverFeatureOnGame) is turned off while the element still has settings for it.
  leftoverFeature?: string | null
  leftoverFeatureOnGame?: boolean
}

// What an element still has set for a feature that's being turned off - see
// WasmEditorBridge.GetFeatureLeftovers.
export interface FeatureLeftover {
  element: string
  labels: string[]
}

export interface EditorDataResponse {
  attributes: Record<string, string | null>
  tabs: TabInfo[]
  controls: ControlInfo[]
  isLibraryElement: boolean
  filename: string | null
}

export interface CompassDirectionInfo {
  direction: string
  typeKey: string
  inverseDirection: string
  inverseTypeKey: string
  exitKey: string | null
  to: string | null
  lookOnly: boolean
}

export interface ExitRowInfo {
  key: string
  alias: string | null
  to: string | null
  lookOnly: boolean
}

export interface ExitsData {
  compass: CompassDirectionInfo[]
  allExits: ExitRowInfo[]
  objects: ControlOption[]
}

export interface VerbInfo {
  attribute: string
  displayPattern: string
}

// Fields left at null/false are left out of the JSON (see ScriptDataJsonContext), so all but
// controlType are optional.
export interface ScriptControlData {
  controlType: string
  caption?: string | null
  attribute?: string | null
  value?: string | null
  simpleEditor?: string | null
  simpleLabel?: string | null
  source?: string | null
  options?: ControlOption[] | null
  scripts?: ScriptNodeData[] | null
  objectType?: string | null
  isFunctionPicker?: boolean
  isFunctionParams?: boolean
  breakBefore?: boolean
  // The expressionType (e.g. "set", "foreach") this control's <usetemplates> declares - see
  // ExpressionField.svelte, which renders a template picker instead of a plain ExpressionInput
  // when this is set and templates exist for that type.
  useTemplates?: string | null
  // Pre-fetched nested script trees for a "scriptdictionary" control (e.g. switch's "cases"),
  // one per dictionary key - lets the case-list editor render each case's script from initial
  // data without a further round trip, mirroring how "scripts" does this for a "script" control.
  cases?: CaseScriptData[] | null
  // <multiline/> - the "textbox" simple editor should render as a resizable textarea that
  // keeps embedded newlines instead of a single-line input.
  multiline?: boolean
  // <expand/> - this control should grow to fill the remaining width of its row instead of
  // being capped to a fixed max-width.
  expand?: boolean
  // <freetext/> - a "dropdown" controltype or expression's "dropdown" simpleeditor should let
  // the user type a value not in its <validvalues> list, instead of being restricted to
  // picking one of the listed options.
  freetext?: boolean
  // <minimum>/<maximum>/<increment> - bounds and step for a "number"/"numberdouble" simple
  // editor.
  minimum?: number | null
  maximum?: number | null
  increment?: number | null
  // <colour> - renders a "textbox" control's text in the given CSS colour name (e.g. "Red" for
  // @failed's fallback-script text, "Green" for a // comment) as warning/info styling.
  colour?: string | null
}

export interface ElseIfClauseData {
  id: string
  expression: string
  scripts: ScriptNodeData[]
}

export interface CaseScriptData {
  key: string
  scripts: ScriptNodeData[]
}

export interface ScriptNodeData {
  id: string
  type: "normal" | "if"
  displayString?: string
  // The editor definition's <appliesto> value (e.g. "msg",
  // "(function)OutputTextNoBr"), used to deep-link this command into the
  // documentation - see docsUrlForScriptKeyword. Absent when the script's
  // editor definition couldn't be resolved.
  keyword?: string
  controls?: ScriptControlData[]
  expression?: string
  thenScripts?: ScriptNodeData[]
  elseIfClauses?: ElseIfClauseData[]
  // Absent when the if has no else; an else with no scripts in it is an empty list.
  elseScripts?: ScriptNodeData[] | null
}

export interface ScriptBlockData {
  scripts: ScriptNodeData[]
}

export interface ScriptCommandInfo {
  keyword: string
  display: string
  add: string
  createString: string
  advanced: boolean
  common: string | null
}

export interface ScriptCategoryInfo {
  name: string
  commands: ScriptCommandInfo[]
  advanced: boolean
}

export interface ScriptCommandCategoriesData {
  categories: ScriptCategoryInfo[]
}

export interface ExpressionTemplateControlData {
  name: string
  controlType: string
  caption: string | null
  value: string | null
  simpleEditor: string | null
  simpleLabel: string | null
  options: ControlOption[] | null
  // <minimum>/<maximum>/<increment> - bounds and step for a "number"/"numberdouble" control.
  minimum?: number | null
  maximum?: number | null
  increment?: number | null
  // <breakbefore/> - starts this parameter on a new line, as for ScriptControlData.breakBefore.
  breakBefore?: boolean
}

export interface ExpressionTemplateData {
  templateName: string
  originalPattern: string
  controls: ExpressionTemplateControlData[]
}

export interface ExpressionTemplate {
  name: string
  createExpression: string
}

export interface AttributeDataItem {
  name: string
  value: string | null
  isInherited: boolean
  source: string
  isDefaultType: boolean
  type: string
}

export interface FullAttributeData {
  attributes: AttributeDataItem[]
  inheritedTypes: AttributeDataItem[]
}

// A problem the Editor's Check game finds (WasmEditorBridge.CheckGame, which runs what `qv check`
// runs). element and attribute say where, when that's known: attribute is a script's attribute, or
// for a script dictionary its attribute and key, such as giveto["Shopkeeper"]. filename is the
// included library the element comes from, or null for the game file itself.
export interface CheckProblem {
  message: string
  kind: string | null
  element: string | null
  attribute: string | null
  filename: string | null
  // message in a form that can be translated, when there is one (Engine's ProblemText)
  text: ProblemText | null
}

export interface ProblemText {
  code: string
  args: Record<string, string>
  reason: ProblemText | null
}

// An item in an "orderedlist" control (WasmEditorBridge.GetOrderedList)
export interface OrderedListItem {
  id: string
  shown: boolean
  // Always shown, with no checkbox (the map, among the panes)
  fixed?: boolean
}

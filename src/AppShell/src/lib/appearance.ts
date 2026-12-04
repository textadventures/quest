// How a game looks in the v2 player, worked out from its Appearance attributes, for the
// Appearance tab's preview (AppearancePreview.svelte). This mirrors two places, and has to be kept
// in step with them:
// - Core's choice of which colours reach the UI: HasOwnColours, HasDarkColours,
//   HasLightOnlyColours, InitTextDefaults and AddAccentToken (Engine/Core/CoreOutput.aslx), and
//   InitInterface's other tokens (Core.aslx, or GamebookCore.aslx for a gamebook).
// - v2's own colours and how it draws the tokens (WasmPlayer/ui-v2/styles/v2.css), and which
//   scheme a one-scheme game is drawn in (ui-v2/src/scheme.ts's hasDarkBackground).
import { toHexColour } from "./colour.js";
import { SYSTEM_UI_FONT, isTextFont } from "./fonts.js";

// v2's own colours, for a game that leaves them to the player (as ThemePicker's)
const PLAYER_LIGHT = { background: "#ffffff", text: "#1a1a1a", accent: "#1f6f78" };
const PLAYER_DARK = { background: "#18181b", text: "#e4e4e7", accent: "#7cc4cc" };

export interface SchemeLook {
    scheme: "light" | "dark";
    background: string;
    text: string;
    link: string;
    accent: string;
    // The margins either side of the page
    margin: string;
    muted: string;
    locationBackground: string;
    locationText: string;
    locationBorder: string | null;
    // The panes' headings: v2's tint of the accent unless the game sets its own
    paneHeadingBackground: string;
    paneHeadingText: string;
    // The border line, and the outline of a gamebook page's choices
    border: string;
    // What a gamebook page's choices sit on
    surface: string;
}

// Why a game is shown in one scheme only, whatever the player's choice
export type FixedReason = "lightOnlyColours" | "ownColours" | "ownDarkColours";

export interface AppearanceLook {
    // With fixedReason "lightOnlyColours": the colours that keep the game light, which have no dark
    // version ("colourblend" for a colour blend, which can't have one)
    missingDark: string[];
    // Whether the game has colours of its own (HasOwnColours), so an empty text, link or page
    // colour is Quest's classic Black, Blue or White rather than the player's own
    ownColours: boolean;
    // One scheme for a game whose colours are the same in light and dark mode, or both
    schemes: SchemeLook[];
    fixedReason: FixedReason | null;
    font: string;
    // The web font to load from Google Fonts, if any
    webFont: string | null;
    // The interface font (v2.css's --qv-font-ui): the game's interfacefont, the text font for
    // "text", or the system font
    uiFont: string;
    fontSizePt: number;
    underlineLinks: boolean;
    // The menu that opens from a link
    menu: MenuLook;
    // How the command bar is drawn (Core.aslx's InitInterface): an underline with a "›" in the
    // accent, typed straight onto the page after the game's prompt ("borderless"), or a box
    // with a glow ("shadow")
    commandBar: "underline" | "borderless" | "shadow";
    // The game's prompt, as text, for a borderless command bar. Empty means the "›".
    commandPrompt: string;
}

// The verb menu's font and colours, as AddMenuTokens sends them to v2
export interface MenuLook {
    // Empty for the interface font
    font: string;
    // A CSS size, empty for v2's 1rem
    size: string;
    // The game's own colours, which go together, or null for the page's
    colours: { background: string; text: string; hoverBackground: string; hoverText: string } | null;
}

export function computeAppearance(get: (attribute: string) => string | null): AppearanceLook {
    const str = (a: string) => (get(a) ?? "").trim();
    const bool = (a: string) => /^true$/i.test(str(a));
    const isDefault = (colour: string, def: string) => colour === "" || colour.toLowerCase() === def;

    const foreground = str("defaultforeground");
    const linkForeground = str("defaultlinkforeground");
    const background = str("defaultbackground");

    // HasSurfaceColours and HasLightOnlyColours: a colour text sits on gives the game its own
    // colours, and keeps it always light until it has a dark version too (a blend has none).
    const surfaces = Object.keys(DARK_SURFACES);
    const surface = bool("colourblend") || surfaces.some(a => str(a) !== "");
    const missingDark = [
        ...(bool("colourblend") ? ["colourblend"] : []),
        ...surfaces.filter(a => str(a) !== "" && str(DARK_SURFACES[a]) === ""),
    ];
    const lightOnly = missingDark.length > 0;
    const classic = bool("classicinterface");
    const ownColours = !(isDefault(foreground, "black") && isDefault(linkForeground, "blue") && isDefault(background, "white"))
        || bool("setbackgroundopacity") || (!classic && surface);
    const dark = !classic && !lightOnly && str("darkbackground") !== "";

    let accent = str("accentcolour");
    if (accent === "" && ownColours) accent = linkForeground || "Blue";
    const darkAccent = dark ? (str("darkaccentcolour") || str("darklinkforeground")) : "";

    // A margin, location bar, pane heading or border colour in this scheme: with dark colours, the dark scheme
    // has its dark version (or for a border, the light one), as AddSurfaceTokens sends them
    const pick = (scheme: "light" | "dark", attribute: string, darkAttribute: string) =>
        (scheme === "dark" && dark ? str(darkAttribute) : "") || str(attribute);
    const look = (scheme: "light" | "dark", bg: string, text: string, link: string | null, accentShown: string): SchemeLook => ({
        scheme,
        background: bg,
        text,
        link: link ?? accentShown,
        accent: accentShown,
        margin: pick(scheme, "marginscolour", "darkmarginscolour") || `color-mix(in srgb, ${text} 5%, ${bg})`,
        // With a background of the game's own, light or dark, v2's muted text is its text colour
        // (player.ts's data-qv-own-background).
        muted: ownColours || dark ? text : `color-mix(in srgb, ${text} 68%, ${bg})`,
        locationBackground: pick(scheme, "customlocationcolour", "darkcustomlocationcolour") || bg,
        locationText: pick(scheme, "customlocationtextcolour", "darkcustomlocationtextcolour") || text,
        locationBorder: pick(scheme, "customlocationbordercolour", "darkcustomlocationbordercolour") || null,
        paneHeadingBackground: pick(scheme, "paneheadingcolour", "darkpaneheadingcolour") || `color-mix(in srgb, ${accentShown} 14%, ${bg})`,
        paneHeadingText: pick(scheme, "paneheadingtextcolour", "darkpaneheadingtextcolour") || text,
        border: pick(scheme, "bordercolour", "darkbordercolour") || `color-mix(in srgb, ${text} 20%, ${bg})`,
        surface: `color-mix(in srgb, ${text} 5%, ${bg})`,
    });

    const light = ownColours
        ? look("light", background || "White", foreground || "Black", linkForeground || "Blue", accent || PLAYER_LIGHT.accent)
        : look("light", PLAYER_LIGHT.background, PLAYER_LIGHT.text, null, accent || PLAYER_LIGHT.accent);

    // An accent for both schemes was chosen for a light page, so the dark scheme lightens it,
    // unless the game's colours are for one scheme only (then it's drawn as given).
    const darkAccentShown = darkAccent || (accent ? `color-mix(in oklab, ${accent} 45%, white)` : PLAYER_DARK.accent);

    let schemes: SchemeLook[];
    let fixedReason: FixedReason | null = null;
    if (dark) {
        schemes = [light, look("dark", str("darkbackground"), str("darkforeground") || PLAYER_DARK.text,
            str("darklinkforeground") || null, darkAccentShown)];
    } else if (!ownColours) {
        schemes = [light, look("dark", PLAYER_DARK.background, PLAYER_DARK.text, null, darkAccentShown)];
    } else {
        // One scheme: drawn as dark if its background is, with its colours as given.
        const only = { ...light, scheme: isDarkColour(light.background) ? "dark" as const : "light" as const };
        schemes = [only];
        fixedReason = lightOnly ? "lightOnlyColours" : only.scheme === "dark" ? "ownDarkColours" : "ownColours";
    }

    const baseFont = str("defaultfont") || "Georgia, serif";
    const webFont = str("defaultwebfont") || null;
    const size = Number(str("defaultfontsize"));
    const font = webFont ? `'${webFont}', ${baseFont}` : baseFont;
    const interfaceFont = str("interfacefont");
    return {
        ownColours,
        missingDark: fixedReason === "lightOnlyColours" ? missingDark : [],
        schemes,
        fixedReason,
        font,
        webFont,
        uiFont: isTextFont(interfaceFont) ? font : interfaceFont || SYSTEM_UI_FONT,
        fontSizePt: Number.isFinite(size) && size > 0 ? size : 12,
        underlineLinks: get("underlinehyperlinks") === null || bool("underlinehyperlinks"),
        menu: menuLook(str, isDefault),
        commandBar: bool("borderlesscursor") ? "borderless" : bool("shadowbox") ? "shadow" : "underline",
        commandPrompt: bool("borderlesscursor") ? textOf(str("commandcursor")).trim() : "",
    };
}

function menuLook(str: (a: string) => string, isDefault: (colour: string, def: string) => boolean): MenuLook {
    // Quest 5's Arial at 9pt, which most older games store, counts as unset
    const font = str("menufont");
    const size = Number(str("menufontsize"));
    const colours = [str("menubackground"), str("menuforeground"), str("menuhoverbackground"), str("menuhoverforeground")];
    const own = !(isDefault(colours[0], "white") && isDefault(colours[1], "black")
        && isDefault(colours[2], "lightgrey") && isDefault(colours[3], "black"));
    return {
        font: font.toLowerCase() === "arial" ? "" : font,
        size: Number.isFinite(size) && size > 0 && size !== 9 ? `${size}pt` : "",
        colours: own ? {
            background: colours[0] || "White",
            text: colours[1] || "Black",
            hoverBackground: colours[2] || "LightGrey",
            hoverText: colours[3] || "Black",
        } : null,
    };
}

// A prompt may hold markup (v2 sets it as HTML), but the preview shows it as text
function textOf(html: string): string {
    const template = document.createElement("template");
    template.innerHTML = html;
    return template.content.textContent ?? "";
}

// The colours text sits on that have no dark mode default of the player's, each with its dark
// version (HasLightOnlyColours)
export const DARK_SURFACES: Record<string, string> = {
    marginscolour: "darkmarginscolour",
    customlocationcolour: "darkcustomlocationcolour",
    customlocationtextcolour: "darkcustomlocationtextcolour",
    paneheadingcolour: "darkpaneheadingcolour",
    paneheadingtextcolour: "darkpaneheadingtextcolour",
};

// What an empty text, link or page colour is once the game has colours of its own
// (InitTextDefaults's fallbacks)
export const CLASSIC_COLOURS: Record<string, string> = {
    defaultforeground: "Black",
    defaultlinkforeground: "Blue",
    defaultbackground: "White",
};

// As scheme.ts's hasDarkBackground: a relative luminance under 0.18
function isDarkColour(colour: string): boolean {
    const hex = toHexColour(colour);
    if (!hex) return false;
    const [r, g, b] = [1, 3, 5].map(i => {
        const v = parseInt(hex.slice(i, i + 2), 16) / 255;
        return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b < 0.18;
}

<script lang="ts">
    // The Room Descriptions tab's preview (a "roomdescriptionpreview" control): what the player
    // sees on going into a room, after a turn before it, in the game's font and colours. It
    // follows Core's ShowRoomDescription, OnEnterRoom and HandleCommand: the command echoed after
    // a blank line, the blank lines before the turn and on entering the room, clearing the screen,
    // and the automatic description's lines in their order, each with or without a blank line
    // after it. A blank line is drawn as an empty line with a faint dashed rule, so it can be seen.
    import { computeAppearance } from "#lib/appearance.js";
    import { t } from "#lib/i18n/index.js";

    let { get }: {
        // The game's value for an attribute, its own or its theme's
        get: (attribute: string) => string | null;
    } = $props();

    const LINES = ["youarein", "youcansee", "youcango", "description"] as const;
    type LineId = typeof LINES[number];

    const bool = (attribute: string) => /^true$/i.test((get(attribute) ?? "").trim());

    let look = $derived(computeAppearance(get));
    let scheme = $derived(look.schemes[0]);
    let links = $derived(bool("enablehyperlinks"));

    // ShowRoomDescription prints, for each number from 1 to 4, the lines with that number
    let order = $derived.by(() => {
        const number = (id: LineId) => {
            const n = Number(get(`autodescription_${id}`));
            return Number.isInteger(n) && n >= 1 && n <= 4 ? n : 0;
        };
        return [1, 2, 3, 4].flatMap(i => LINES.filter(id => number(id) === i));
    });

    type Row =
        | { kind: "blank" }
        | { kind: "earlier" | "command"; text: string }
        | { kind: "line"; id: LineId | "plain" };

    let rows = $derived.by((): Row[] => {
        const result: Row[] = [];
        const echo = bool("echocommand");
        const commandNewline = bool("command_newline");
        // The turn before, which clearing the screen takes away
        if (!bool("clearscreenonroomenter")) {
            if (echo) result.push({ kind: "blank" }, { kind: "earlier", text: `> ${t("roomDescriptionPreview.command1")}` });
            if (commandNewline) result.push({ kind: "blank" });
            result.push({ kind: "earlier", text: t("roomDescriptionPreview.response1") });
            if (echo) result.push({ kind: "blank" }, { kind: "command", text: `> ${t("roomDescriptionPreview.command2")}` });
            if (commandNewline) result.push({ kind: "blank" });
        }
        if (bool("changeroom_newline") && !commandNewline) result.push({ kind: "blank" });
        if (!bool("showdescriptiononenter")) return result;
        if (!bool("autodescription")) {
            result.push({ kind: "line", id: "plain" });
            return result;
        }
        for (const id of order) {
            result.push({ kind: "line", id });
            if (bool(`autodescription_${id}_newline`)) result.push({ kind: "blank" });
        }
        return result;
    });

    let shown = $derived(bool("showdescriptiononenter"));
</script>

{#snippet link(text: string)}
    {#if links}<span style:color={scheme.link} style:text-decoration={look.underlineLinks ? "underline" : "none"}>{text}</span>{:else}{text}{/if}
{/snippet}

{#snippet line(id: LineId | "plain")}
    {#if id === "youarein"}
        {#if bool("autodescription_youarein_useprefix")}
            {t("roomDescriptionPreview.youAreIn")}
        {:else}
            <b>{t("appearancePreview.room")}</b>
        {/if}
    {:else if id === "youcansee"}
        {t("roomDescriptionPreview.objectsBefore")}{@render link(t("appearancePreview.object1"))}{t("appearancePreview.textBetween")}{@render link(t("appearancePreview.object2"))}{t("appearancePreview.textAfter")}
    {:else if id === "youcango"}
        {t("roomDescriptionPreview.exitsBefore")}{@render link(t("roomDescriptionPreview.exit1"))}{t("roomDescriptionPreview.exitsBetween")}{@render link(t("roomDescriptionPreview.exit2"))}{t("roomDescriptionPreview.exitsAfter")}
    {:else}
        {t("roomDescriptionPreview.description")}
    {/if}
{/snippet}

<div class="flex flex-col gap-1 px-3 py-1.5" data-room-description-preview role="group" aria-label={t("roomDescriptionPreview.label")}>
    <div class="rd-margin rounded-container" style:background={scheme.margin}>
        <div
            class="rd-page"
            style:background={scheme.background}
            style:color={scheme.text}
            style:font-family={look.font}
            style:font-size="{look.fontSizePt}pt"
            style:--rd-rule="color-mix(in srgb, {scheme.text} 30%, transparent)"
        >
            {#each rows as row, i (i)}
                {#if row.kind === "blank"}
                    <div class="rd-blank" title={t("roomDescriptionPreview.blankLine")} data-rd-blank></div>
                {:else if row.kind === "line"}
                    <div data-rd-line={row.id}>{@render line(row.id)}</div>
                {:else}
                    <div class={{ "rd-earlier": row.kind === "earlier" }} data-rd-command={row.kind === "command" ? "" : undefined}>{row.text}</div>
                {/if}
            {/each}
        </div>
    </div>
    {#if !shown}
        <p class="text-xs text-surface-600-400 italic m-0" data-rd-hidden>{t("roomDescriptionPreview.notShown")}</p>
    {/if}
</div>

<style>
    .rd-margin {
        padding: 0.6rem 1.25rem;
        max-width: 32rem;
    }

    .rd-page {
        padding: 0.6rem 0.9rem;
        line-height: 1.6;
    }

    .rd-earlier {
        opacity: 0.55;
    }

    .rd-blank {
        height: 1.6em;
        background: repeating-linear-gradient(to right, var(--rd-rule) 0 4px, transparent 4px 8px) center / 100% 1px no-repeat;
    }
</style>

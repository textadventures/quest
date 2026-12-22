var _allowMenuFontSizeChange = true;
var _showGrid = false;
var _outputSections = new Array();
var numCommands = 0;
var thisCommand = 0;
var commandsList = new Array();
var inventoryVerbs = null;
var placesObjectsVerbs = null;
var verbButtonCount = 9;
var beginningOfCurrentTurnScrollPosition = 0;

// Tracks whether the player has made progress since the game started/loaded
// that hasn't been saved anywhere (slot or file) yet, so an accidental
// refresh/close can warn before silently discarding it (see beforeunload
// listener below). canSave mirrors the last value passed to
// WebPlayer.setCanSave (wasm-player.js keeps this in sync) — if saving isn't
// even offered, there's nothing the player could do about unsaved progress,
// so the warning is pointless. This is what keeps WasmPlayer's editor-preview
// mode, which reloads on every edit, from being nagged by the warning on
// every reload.
var hasUnsavedProgress = false;
var canSave = true;

function markUnsavedProgress() {
    hasUnsavedProgress = true;
}

function clearUnsavedProgress() {
    hasUnsavedProgress = false;
}

// Not in an embedded player (html.qv-embed, see wasm-player.js's embedded): it's part of a page
// such as the docs', and leaving that page is the reader's business, not the game's.
window.addEventListener("beforeunload", function (e) {
    if (!hasUnsavedProgress || !canSave) return;
    if (document.documentElement.classList.contains("qv-embed")) return;
    e.preventDefault();
    e.returnValue = "";
});

function initPlayerUI() {
    const gameBorder = document.getElementById("gameBorder");
    gameBorder.style.display = "block";

    // The verb menus' classic Arial at 9pt. 610 Core leaves the menu font out when a game
    // doesn't set one, so v2 can use its interface font (#2725); a game's own, from its tokens or
    // an older Core, replaces this.
    SetMenuFontName("Arial");
    SetMenuFontSize("9pt");

    addPaperScript();

    $("#txtCommand").bind("inview", function (event, visible) {
        // allows spacebar to scroll browser when txtCommand is not visible
        if (visible == true) {
            if (!_touchedElsewhere && !verbMenuHasFocus()) $("#txtCommand").focus();
        } else {
            $("#txtCommand").blur();
        }
    });

    $("body").keydown(function (e) {
        if (_waitMode) {
            endWait();
        }
    });

    // Excludes the accordion header buttons (.accordion-header-text) - the
    // multiOpenAccordion plugin below already styles those itself
    // (.ui-accordion-header etc.), and jQuery UI's own .button() widget would
    // wrap their text in a nested .ui-button-text span, breaking the plain
    // .html(text) writes setInterfaceString does against them.
    $("#gameBorder button:not(.accordion-header-text)").button();
    $("#gamePanesRunning").multiOpenAccordion({active: [0, 1, 2, 3]});
    $("#gamePanesRunning").on("multiopenaccordiontabshown multiopenaccordiontabhidden", function (event, ui) {
        ui.tab.children("button.accordion-header-text")
            .attr("aria-expanded", event.type === "multiopenaccordiontabshown");
    });
    showStatusVisible(false);

    const cmdSave = document.getElementById("cmdSave");
    cmdSave.addEventListener("click", window.WebPlayer?.onSaveClick ?? (async () => {
        await GameSaver.save();
    }));

    initElementList("#lstInventory", "inventoryLabel", function () { return inventoryVerbs; }, "cmdInventory");
    initElementList("#lstPlacesObjects", "placesObjectsLabel", function () { return placesObjectsVerbs; }, "cmdPlacesObjects");

    $("#cmdCompassNW").button({
        icons: {primary: "ui-icon-arrowthick-1-nw"}
    });
    $("#cmdCompassN").button({
        icons: {primary: "ui-icon-arrowthick-1-n"}
    });
    $("#cmdCompassNE").button({
        icons: {primary: "ui-icon-arrowthick-1-ne"}
    });
    $("#cmdCompassW").button({
        icons: {primary: "ui-icon-arrowthick-1-w"}
    });
    $("#cmdCompassE").button({
        icons: {primary: "ui-icon-arrowthick-1-e"}
    });
    $("#cmdCompassSW").button({
        icons: {primary: "ui-icon-arrowthick-1-sw"}
    });
    $("#cmdCompassS").button({
        icons: {primary: "ui-icon-arrowthick-1-s"}
    });
    $("#cmdCompassSE").button({
        icons: {primary: "ui-icon-arrowthick-1-se"}
    });
    $("#cmdCompassU").button({
        icons: {primary: "ui-icon-triangle-1-n"}
    });
    $("#cmdCompassD").button({
        icons: {primary: "ui-icon-triangle-1-s"}
    });
    // fix to make compass button icons centred
    $(".compassbutton span").css("left", "0.8em");

    $("#txtCommand").bind('webkitspeechchange', function () {
        sendCommand($("#txtCommand").val());
        $("#txtCommand").val("");
    });

    $(document).on("click", "a", function (e) {
        var href = $(this).attr("href");
        if (href) {
            goUrl(href);
        }
        e.preventDefault();
    });

    $(document).on("click", ".elementmenu", function (event) {
        if (!$(this).hasClass("disabled")) {
            event.preventDefault();
            event.stopPropagation();
            $(this).jjmenu_popup();
            $(this).blur();
            return false;
        }
    });

    $(document).on("click", ".exitlink", function () {
        if (!$(this).hasClass("disabled")) {
            sendCommand($(this).attr("data-command"));
        }
    });

    $(document).on("click", ".commandlink", function () {
        var $this = $(this);
        if (!$this.hasClass("disabled") && canSendCommand && !_dialogPending) {
            if ($this.data("deactivateonclick")) {
                $this.addClass("disabled");
                $this.data("deactivated", true);
            }
            sendCommand($this.attr("data-command"));
        }
    });

    // .cmdlink links (.elementmenu/.exitlink/.commandlink above, plus the bare
    // ShowMenu-style links with their own inline onclick) are all <a> elements
    // with no href, so activating one by keyboard needs an explicit Enter/Space
    // handler - the browser only auto-fires click on Enter for a real link/button.
    // Delegated here (not baked into each class's own click handler above) so it
    // covers every .cmdlink regardless of which Core.aslx function produced it,
    // and - unlike the tabindex="0" on the link markup itself, which only reaches
    // games saved after this change (see CLAUDE.md's Core library semantics) -
    // this part is shared player-chrome JS, so it also benefits any already-
    // published game whose links happen to already be focusable some other way.
    $(document).on("keydown", ".cmdlink", function (event) {
        if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            this.click();
        }
    });

    // ShowMenu (and anything built on it - Ask, disambiguation) renders each
    // choice as a bare <a class="cmdlink" onclick="ASLEvent(...)"> baked into the
    // game's own compiled script - unlike .commandlink, it gets no client-side
    // disable until the engine round-trip finishes and calls back
    // disableMenuOutputSection. That's invisible on a fast round-trip, but on a
    // slow one (e.g. WasmPlayer on an underpowered device) it leaves a long
    // window where an impatient second click fires another ASLEvent after the
    // engine has already cleared game.menucallback for the first, surfacing as
    // "Unexpected menu response". This runs after the clicked link's own inline
    // onclick (which fires at the target phase, before bubbling reaches this
    // document-level delegate), so it can't stop that first click, but it does
    // disable every live menu link before any subsequent click can be
    // processed. Exact-match selector so it only catches bare ShowMenu-style
    // links, not the compound-class .elementmenu/.exitlink/.commandlink ones
    // that are meant to stay clickable across multiple turns. Scoped to
    // #divOutput (where createNewDiv/msg append everything ShowMenu prints)
    // rather than the whole document - #endWaitLink is also a bare
    // class="cmdlink" for its styling, but lives in the static #endWaitDiv
    // chrome outside #divOutput and must stay clickable across repeated
    // wait()s; disabling it after the first would silently break every wait
    // after it. Living here (rather than in the aslx ShowMenu template) means
    // it protects every already-published game, not just ones re-exported
    // after a library fix.
    $(document).on("click", "#divOutput a[class=\"cmdlink\"]", function () {
        $("#divOutput a[class=\"cmdlink\"]").addClass("disabled").attr("onclick", null);
    });

    const sidebar = document.getElementById("sidebar");
    const cmdShowPanes = document.getElementById("cmdShowPanes");
    const gamePanes = document.getElementById("gamePanes");
    const gameContent = document.getElementById("gameContent");
    const gamePanel = document.getElementById("gamePanel");
    const gridPanel = document.getElementById("gridPanel");

    cmdShowPanes.addEventListener("click", function () {
        sidebar.style.display = (sidebar.style.display === "block") ? "none" : "block";
    });

    let gameWidth = 950;
    let arePanesVisible = true;

    const isWindowWide = () => window.innerWidth > gameWidth;
    let wasWide = isWindowWide();

    const doLayout = () => {
        let isWide = isWindowWide();

        // Published as a class so playercore.css can hang its larger touch
        // targets off the same threshold this function already owns, instead
        // of duplicating it as a media query - which setGameWidth() would then
        // have no way to move. See issue #2181.
        document.body.classList.toggle("qv-narrow", !isWide);
        refreshMenuFontSize();

        if (isWide && arePanesVisible) {
            sidebar.style.display = "block";
            sidebar.style.background = "initial";
            sidebar.style.boxShadow = "initial";
            cmdShowPanes.style.display = "none";
            gamePanes.style.left = "50%";
            gamePanes.style.marginLeft = (gameWidth / 2 - 220) + "px";
            if (!gameContent.dataset.qvGameWidth) gameContent.style.width = (gameWidth - 250) + "px";
            gamePanel.style.width = (gameWidth - 220) + "px";
            gridPanel.style.width = (gameWidth - 220) + "px";
            if (window.paper && paper.view) paper.view.viewSize.width = gameWidth - 220;
        } else {
            if (wasWide) {
                sidebar.style.display = "none";
            }
            // The drawer takes a pane colour scheme's background (setPanes), so a dark one
            // isn't a white panel with dark panes inside it (#2359).
            sidebar.style.background = _sidebarBackground || "#fff";
            sidebar.style.boxShadow = "-2px 0 5px rgba(0,0,0,0.5)";
            cmdShowPanes.style.display = arePanesVisible ? "inline" : "none";
            gamePanes.style.left = "initial";
            gamePanes.style.marginLeft = "0";
            if (!gameContent.dataset.qvGameWidth) gameContent.style.width = "initial";
            gamePanel.style.width = "100%";
            gridPanel.style.width = "100%";
            // "100%" here resolves to whichever is smaller: the actual window
            // (narrow/mobile) or #gameBorder's max-width cap (a wide window with
            // panes hidden, e.g. no places/inventory to show) — window.innerWidth
            // alone ignored that cap and stretched the paper.js view past the
            // visible (overflow: hidden) panel, throwing off its centering.
            if (window.paper && paper.view) paper.view.viewSize.width = Math.min(window.innerWidth, gameWidth);
        }

        // cmdShowPanes.style.display was just set above - recompute #qv-status's own
        // visibility now in case resizing past the narrow-window threshold is what
        // just made (or unmade) the hamburger button #qv-status's only visible child.
        updateStatusVisibility();

        // Budget the sticky picture frame against however tall the status bar
        // actually ended up - it used to subtract a hard-coded 30, which is
        // neither its narrow-layout height nor right at all when it isn't
        // showing. updateStatusVisibility() has just settled both, hence the
        // ordering here.
        updatePanelImageMaxHeight(`${(window.innerHeight - statusBarHeight()) * 0.5}px`);

        wasWide = isWide;
    }

    window.addEventListener("resize", doLayout);

    window.setGameWidth = function (width) {
        const gameBorder = document.getElementById("gameBorder");
        // A game that set #gameBorder's width itself keeps it - see noteGameLayoutWidths().
        if (!gameBorder.dataset.qvGameWidth) {
            gameBorder.style.maxWidth = width + "px";

            // playercore.css gives #qv-status box-sizing: border-box, so this cap is
            // the bar's whole width including its 1px borders - matching #gameBorder's
            // content box, which is what "width" is there (it's content-box, with its
            // own 1px borders outside that).
            const status = document.getElementById("qv-status");
            status.style.maxWidth = width + "px";
        }

        gameWidth = width;
        doLayout();
    };

    window.panesVisible = function (visible) {
        arePanesVisible = visible;
        var screenWidth = $("#gameBorder").width();

        if (visible) {
            $("#gamePanes").show();
        } else {
            $("#gamePanes").hide();
        }
        doLayout();
        updateExitStrip();
    };

    const updatePanelImageMaxHeight = (newMaxHeight) => {
        for (const sheet of document.styleSheets) {
            try {
                for (const rule of sheet.cssRules) {
                    if (rule.selectorText === 'div#gamePanel img') {
                        rule.style.maxHeight = newMaxHeight;
                        return;
                    }
                }
            } catch (e) {

            }
        }
    };

    // Fires from the picture frame's <img onload> (SetFramePicture/
    // JS.setPanelContents) once the image has actually finished loading and
    // #gamePanel has its real, final height — before that, stickyOverlayHeight()
    // only sees whatever height an unloaded <img> renders at (effectively 0),
    // so the turn's own scrollToEnd() call (fired the moment its text and the
    // <img> tag are added, well before the image itself has loaded) can
    // under-count the frame and land the turn's opening line where the
    // picture is about to appear. Re-targets scrollToTurnStart() at
    // lastScrollTurnStart — a snapshot of whichever turn start that original
    // call used — rather than re-reading beginningOfCurrentTurnScrollPosition,
    // which markScrollPosition() has typically already advanced to the next
    // turn's start by the time a real image finishes loading.
    window.setPanelHeight = function () {
        if (_showGrid) return;
        setTimeout(function () {
            scrollToTurnStart(lastScrollTurnStart);
        }, 100);
    };

    doLayout();
    ui_init();
    updateStatusVisibility();

    if (document.layers) document.captureEvents(Event.MOUSEDOWN);

    if (!_touchedElsewhere) $("#txtCommand").focus();
}

function loadHtml(html) {
    $("#divOutput").html(html);
    outputAddedSinceScroll = true;
    makeCmdlinksFocusable($("#divOutput"));
    // The injected HTML carries its own divOutputAlign<N> ids from whenever the
    // game was saved, but _currentDiv/_divCount (used by addText/createNewDiv)
    // are untouched by the line above. If a div was already created before this
    // ran (e.g. WasmPlayer's in-session restore resets output and creates div 1
    // before loadHtml overwrites #divOutput with the restored transcript),
    // _currentDiv keeps pointing at that now-detached node — every future
    // addText() call then silently appends to an invisible div instead of the
    // page, even though the command that produced it succeeded. Resetting here
    // makes the next addText() start a fresh div (via its getCurrentDiv()==null
    // check), numbered past whatever the restored transcript already used.
    _currentDiv = null;
    var maxDivId = 0;
    $("#divOutput [id^='divOutputAlign']").each(function () {
        var n = parseInt(this.id.slice("divOutputAlign".length), 10);
        if (n > maxDivId) maxDivId = n;
    });
    setDivCount(maxDivId);
}

function showStatusVisible(visible) {
    if (visible) {
        $("#statusVars").show();
        $("#statusVarsAccordion").show();
        $("#statusVarsLabel").show();
    } else {
        $("#statusVars").hide();
        $("#statusVarsAccordion").hide();
        $("#statusVarsLabel").hide();
    }
}

function markScrollPosition() {
    beginningOfCurrentTurnScrollPosition = $("#gameContent").height();
}

// Variable added by KV
var gameName = document.title;

function setGameName(text) {
    $("#gameTitle").remove();
    document.title = text;
    // Added by KV
    gameName = text;
}

var _waitMode = false;
var _pauseMode = false;
var _pauseTimer = null;

// True between endPause() and pauseEnded(), i.e. while the command bar is
// hidden only because a finished pause hasn't been able to restore it yet.
// Anything that snapshots the command bar's current visibility to restore it
// later (playSound's synchronous branch) has to count that as visible, or the
// pause's pending restore is swallowed and the command bar never comes back.
var _pauseRestorePending = false;

// Mirrors the v5+ engine's WorldModel._pendingCallbackCount > 0 (or a legacy
// game's outstanding wait/enter in V4Game): true whenever
// anything is suspended inside a TaskCompletionSource continuation (wait(),
// get input(), ask, show menu, pause) that a save/reload can't reconstruct -
// only world-model data is serialized, not "what the interpreter was doing".
// Starts true (Save disabled) until the engine's first setTurnPending(false)
// confirms a turn has genuinely finished with nothing outstanding, including
// chained/nested wait()s at game start - previously Save flickered briefly
// enabled between each one, since it was only gated on the narrower _waitMode.
var _turnPending = true;
var _gameFinished = false;

// _gameFinished deliberately does NOT gate this button (only _turnPending
// does): #cmdSave opens the combined Save/Load manager, and Load/Restart are
// still exactly what a player needs once the game has ended - disabling the
// whole button here previously locked those out too, with no other way back
// in (e.g. Electron has no page-reload to fall back on). See discussion #1828.
function updateSaveButtonEnabled() {
    $("#cmdSave").button(_turnPending ? "disable" : "enable");
}

function setTurnPending(pending) {
    _turnPending = pending;
    updateSaveButtonEnabled();
    updateExitStrip();
}

function beginPause(ms) {
    _pauseMode = true;
    $("#txtCommandDiv").hide();
    updateExitStrip();
    _pauseTimer = window.setTimeout(function () {
        endPause()
    }, ms);
}

function endPause() {
    if (!_pauseMode) return;
    _pauseMode = false;
    // The command bar deliberately stays hidden until pauseEnded() - showing it
    // here made it flash into view for the length of the round trip whenever the
    // resumed script went straight into another pause (same bug as endWait()).
    _pauseRestorePending = true;
    sendEndPause();
}

// Called by the platform's sendEndPause() once the engine has resumed the
// paused turn and run on to its next stopping point, so anything that turn did
// to the command bar has already happened: another pause (beginPause), the end of the game (disableInterface)
// or a synchronous sound (playSound), each of which owns the command bar until
// it restores it itself.
function pauseEnded() {
    _pauseRestorePending = false;
    updateExitStrip();
    if (_pauseMode || _gameFinished || _waitingForSoundToFinish) return;
    $("#txtCommandDiv").show();
    focusCommandInput();
}

function commandKey(e) {
    if (_waitMode) return false;
    switch (keyPressCode(e)) {
        case 13:
            runCommand();
            return false;
        case 38:
            thisCommand--;
            if (thisCommand == 0) thisCommand = numCommands;
            $("#txtCommand").val(commandsList[thisCommand]);
            e.preventDefault();
            break;
        case 40:
            thisCommand++;
            if (thisCommand > numCommands) thisCommand = 1;
            $("#txtCommand").val(commandsList[thisCommand]);
            e.preventDefault();
            break;
        case 27:
            thisCommand = numCommands + 1;
            $("#txtCommand").val("");
            e.preventDefault();
            break;
    }
}

function runCommand() {
    var command = $("#txtCommand").val();
    if (command.length > 0 && canSendCommand && !_dialogPending) {
        numCommands++;
        commandsList[numCommands] = command;
        thisCommand = numCommands + 1;
        sendCommand(command);
        $("#txtCommand").val("");
    }
}

// jQuery UI's dialog widget puts role="dialog"/aria-labelledby on the wrapper it
// creates around #msgbox (accessible via the "widget" API, not #msgbox itself -
// see _createWrapper in jquery-ui.min.js), wires aria-labelledby to the title bar
// automatically, and moves focus to the first button in the button pane on open -
// never to the wrapper itself. It does NOT wire the dialog's own body text
// (#msgboxCaption, set separately by each caller below) to anything.
//
// aria-describedby on the wrapper alone isn't enough: a screen reader computes a
// focused element's accessible description from *that element's own*
// aria-describedby, not an ancestor's, and jQuery UI's initial focus lands on a
// button, not the wrapper - confirmed by manual testing (VoiceOver/NVDA read the
// dialog's title on open but never the actual message). Setting it on the buttons
// too closes that gap regardless of which one ends up focused.
//
// That still reads button-before-message though ("Yes, button" - only *then* the
// question, since the description is announced as part of the focused button, not
// before it) - confirmed by manual testing again. jQuery UI's own _focusTabbable
// always prefers a tabbable control over the wrapper (see jquery-ui.min.js), so
// explicitly re-focusing the wrapper (tabIndex=-1, already set by its own
// _createWrapper) right after "open" overrides that: focus lands on the
// role="dialog" element itself first, which reads title + description together in
// the right order, and Tab from there reaches the buttons - the WAI-ARIA APG's
// "focus the dialog when content must be read before interaction" pattern.
function openMsgbox(options) {
    $("#msgbox").dialog(options);
    var $widget = $("#msgbox").dialog("widget");
    $widget.attr("aria-describedby", "msgboxCaption");
    $widget.find(".ui-dialog-buttonpane button").attr("aria-describedby", "msgboxCaption");
    $("#msgbox").dialog("open");
    $widget.trigger("focus");
}

function showQuestion(title) {
    dialogOpened();
    $("#msgboxCaption").html(title);

    var msgboxOptions = {
        modal: true,
        autoOpen: false,
        buttons: [
            {
                text: "Yes",
                click: function () {
                    msgboxSubmit(true);
                }
            },
            {
                text: "No",
                click: function () {
                    msgboxSubmit(false);
                }
            }
        ],
        closeOnEscape: false,
        open: function (event, ui) {
            $(".ui-dialog-titlebar-close").hide();
        }    // suppresses "close" button
    };

    openMsgbox(msgboxOptions);
}

function uiShow(element) {
    if (element == "#gamePanes") {
        panesVisible(true);
    } else {
        $(element).show();
        updateStatusVisibility();
    }
    updateExitStrip();
}

function uiHide(element) {
    if (element == "#gamePanes") {
        panesVisible(false);
    } else {
        $(element).hide();
        updateStatusVisibility();
    }
    updateExitStrip();
}

function updateStatusVisibility() {
    // #cmdDebug and #cmdShowPanes can each be visible on their own (editor-preview
    // sessions force Debug on regardless of location/save; #cmdShowPanes only shows
    // itself up on a narrow window - see doLayout()) - #qv-status must stay up
    // whenever any of the four buttons/location it hosts is actually showing.
    var anyVisible = isElementVisible("#location") || isElementVisible("#cmdSave")
        || isElementVisible("#cmdDebug") || isElementVisible("#cmdShowPanes");
    if (anyVisible) {
        $("#qv-status").show();
        // #qv-status is no longer a fixed height - on a narrow window it grows
        // to fit 44px touch targets (see playercore.css's .qv-narrow rules), so
        // measure its real bottom edge rather than repeating the height as a
        // constant here. Its 32px on the desktop layout is what the old 24/32
        // constants were describing: the panels sat flush with the bar's bottom
        // edge, and #gamePanes deliberately tucked 8px up under it.
        var statusHeight = statusBarHeight();
        // #qv-status is position: fixed, so it takes up no space in flow and
        // this margin is the whole of what holds the game text clear of it.
        // The 20px it used to be was picked against the 32px desktop bar,
        // leaving 18px of daylight - which a 50px narrow-layout bar closed to
        // nothing, running the text right up under it. Tracking the bar keeps
        // that daylight constant. It's expressed as an offset from the bar's
        // own height rather than computed from #gameContent's padding, so a
        // game setting its own custompaddingtop keeps exactly the spacing it
        // has today.
        $("#divOutput").css("margin-top", (statusHeight - 12) + "px");
        $("#gamePanes").css("top", (statusHeight - 8) + "px");
        $("#gridPanel").css("top", statusHeight + "px");
        $("#gamePanel").css("top", statusHeight + "px");
        // The narrow layout's pane overlay, which is opaque and would otherwise
        // sit over the bottom of the bar it drops down from. (In the wide
        // layout it's a transparent container and this is the 32px it already
        // had.) #gamePanes is laid out inside it there rather than positioned,
        // so this is what actually places the panes on a narrow window - its
        // own "top" above is only read by the wide layout.
        $("#sidebar").css("top", statusHeight + "px");
    } else {
        $("#qv-status").hide();
        $("#divOutput").css("margin-top", "0px");
        $("#gamePanes").css("top", "0px");
        $("#gridPanel").css("top", "0px");
        $("#gamePanel").css("top", "0px");
        $("#sidebar").css("top", "0px");
    }
}

function isElementVisible(element) {
    return $(element).css("display") != "none";
}

// doLayout() publishes its narrow/wide threshold as a class on <body> - see
// playercore.css's .qv-narrow rules.
function isNarrowLayout() {
    return document.body.classList.contains("qv-narrow");
}

// #qv-status's on-screen height, or 0 when it isn't showing at all. 32px on the
// desktop layout, but it grows to hold 44px touch targets on a narrow one, so
// nothing downstream should be assuming a number for it.
function statusBarHeight() {
    var $status = $("#qv-status");
    return ($status.length && isElementVisible($status)) ? $status.outerHeight() : 0;
}

var _animateScroll = true;

// The page's own scrollable content sits behind #qv-status (fixed) and
// whichever of #gamePanel/#gridPanel (sticky — the static picture frame
// feature, e.g. "The Shack") is showing a picture. Once scrolled past their
// natural flow position they float on top of whatever's beneath them, so a
// scroll target that ignores them can land content behind the frame instead
// of below it. #gamePanel/#gridPanel's own "top" CSS already accounts for
// #qv-status's height (see updateStatusVisibility()), so taking the deepest
// bottom edge of the three — rather than summing them — avoids double
// counting #qv-status when a picture is also showing.
function stickyOverlayHeight() {
    var bottom = 0;
    ["#qv-status", "#gamePanel", "#gridPanel"].forEach(function (selector) {
        var $el = $(selector);
        if ($el.length && isElementVisible($el)) {
            bottom = Math.max(bottom, (parseFloat($el.css("top")) || 0) + $el.outerHeight());
        }
    });
    return bottom;
}

// Snapshot of whichever turn-start position the most recent scrollToEnd()
// call actually used, kept separately from beginningOfCurrentTurnScrollPosition
// — see setPanelHeight()'s doc comment (above, in initPlayerUI()) for why.
var lastScrollTurnStart = 0;

// Scrolls just far enough that turnStart (the top of some turn's output)
// lands below the fixed/sticky chrome at the top of the viewport, rather than
// jumping straight to the bottom of the document — otherwise a long turn's
// opening lines scroll off the top (or behind the status bar/picture frame)
// before the player can read them. Never scrolls backward past wherever the
// player currently is (e.g. if they've scrolled up to reread), and never
// past the true bottom of the document.
//
// A turn can emit several OutputText calls, each triggering scrollToEnd(),
// and — for a walkthrough or any other rapid burst of turns — the next one
// can easily land while the previous call's animation is still running.
// easeInOutCubic decelerates to a near-stop at the end of every animation;
// restarting that curve from scratch on each interruption made the scroll
// visibly stutter (slow down, barely move, speed up, slow down again) rather
// than glide, with the final leg then covering whatever distance was left in
// one comparatively large jump once nothing interrupted it further. Only the
// very first call in a burst (starting from a stationary page) gets the
// eased curve; anything that interrupts an already-running scroll continues
// at the same steady rate instead of re-decelerating and re-accelerating.
//
// allowBackward (default false) lets the target move the scroll position
// *up*, not just down — normally refused so that a manual scroll-up to
// reread history doesn't get yanked back down by an unrelated later turn.
// clearScreen() passes true: a turn that clears the screen can still hit an
// ordinary turn-boundary scrollToEnd() call using the *pre-clear* turn start
// (SignalTurnSuspended's own call, queued before the script that called
// ClearScreen has necessarily finished, can still be based on wherever the
// old, now-discarded page happened to end) — clamped against the old,
// now-irrelevant document height, that can scroll to a wrong, much-too-far
// position before clearScreen's own correction below runs. Since the entire
// point of a clear is "nothing before this matters any more", its own
// correction must be allowed to override that, forward or backward.
function scrollToTurnStart(turnStart, allowBackward) {
    lastScrollTurnStart = turnStart;

    // A picture frame image that hasn't finished loading yet (successfully
    // or not) doesn't have its real size yet — #gamePanel/#gridPanel's
    // height right now is whatever an unloaded <img> renders at
    // (effectively 0), so any target computed against it would undercount
    // the frame and visibly place content where the picture is about to
    // appear, needing a jump to fix once it loads. Skip for now instead:
    // setPanelContents() wires up a load/error listener on every panel
    // image (on top of SetFramePicture's own <img onload>) that calls back
    // into here once the frame's real height is known, so this is never
    // left stuck — just deferred until the answer is actually right.
    var pendingImg = $("#gamePanel:visible img, #gridPanel:visible img").filter(function () {
        return !this.complete;
    })[0];
    if (pendingImg) {
        return;
    }

    if (!_animateScroll) {
        // Used while fast-forwarding a walkthrough — always jump straight to
        // the true end rather than following the turn-by-turn target below.
        $('html,body').stop(true, false).scrollTop(document.body.scrollHeight);
        focusCommandInput();
        return;
    }

    var headerHeight = stickyOverlayHeight();
    // turnStart is measured relative to #gameContent's own top (its height()
    // when markScrollPosition() ran), not the page's — #gameContent isn't
    // necessarily at page-top itself, since #gamePanel/#gridPanel (sticky,
    // but still flow-participating) reserve real layout space above it
    // whenever a picture is showing. Skipping this offset used to cancel out
    // by accident whenever the frame was already showing before the turn
    // started (its contribution to both this offset and headerHeight above
    // were equal), which is why it went unnoticed until the frame's size
    // changed *after* the turn had already been positioned.
    var pageTurnStart = $("#gameContent").offset().top + turnStart;
    var maxScrollTop = Math.max($(document).height() - $(window).height(), 0);
    var target = Math.min(Math.max(pageTurnStart - headerHeight - 20, 0), maxScrollTop);
    var currentScrollTop = Math.max($("body").scrollTop(), $("html").scrollTop());

    if (target !== currentScrollTop && (allowBackward || target > currentScrollTop)) {
        var wasAlreadyScrolling = $('html,body').is(":animated");
        var distance = Math.abs(target - currentScrollTop);
        var duration = Math.min(distance / 0.4, 2000);
        var easing = wasAlreadyScrolling ? "linear" : "easeInOutCubic";
        $('html,body').stop(true, false).animate({scrollTop: target}, duration, easing);
    }
    focusCommandInput();
}

// Focusing a text input opens a phone's on-screen keyboard, which covers half
// the screen. So while the player is using touch, #txtCommand is only
// refocused (at the end of a turn, or when it scrolls into view) if the last
// tap was on it: someone typing commands keeps their keyboard, but someone
// tapping links or just reading has to tap the input to bring it up (#2674).
// A touch-first device starts that way; a mouse click switches back to always
// refocusing, for touchscreen laptops.
var _touchedElsewhere = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
document.addEventListener("pointerdown", function (e) {
    _touchedElsewhere = e.pointerType !== "mouse"
        && !(e.target instanceof Element && e.target.closest("#txtCommand"));
}, true);

// Plain jQuery .focus() calls the native HTMLElement.focus(), which — for an
// element not already focused — asks the browser to scroll it into view.
// #txtCommand sits right after all of #divOutput, so whenever it isn't
// already focused (page just loaded, on mobile before the on-screen keyboard
// has been tapped, focus lost to a click/selection elsewhere) that silently
// jumped straight to the document's bottom, undoing every calculation above.
// {preventScroll: true} keeps the input usable (typing still works
// immediately) without fighting the scroll position we just computed.
//
// Also guards against focusing the input while it's genuinely hidden (mid
// wait()/pause()) — needed by waitEnded()/pauseEnded(), which share this
// same function to restore focus once the command bar comes back.
function focusCommandInput() {
    if (_touchedElsewhere) return;
    if (verbMenuHasFocus()) return;
    if (!isElementVisible("#txtCommandDiv") || !isElementVisible("#txtCommand")) return;
    document.getElementById("txtCommand")?.focus({preventScroll: true});
}

// True while the player is in an open verb menu. Nothing the game does by itself
// (a turn ending, a picture finishing loading and re-scrolling, the command bar
// scrolling into view) should take focus out of one: the menu's keys (arrows,
// Enter, Escape) only work while one of its items has focus, so a game that had just
// loaded could leave the player in a menu they can't close from the keyboard.
function verbMenuHasFocus() {
    var active = document.activeElement;
    return !!(active && active.closest && active.closest("div[id^=jjmenu]"));
}

// What scrollToEnd() last scrolled for, so it can leave the page alone when
// nothing has been added since: an event an author's script sends in the
// background, say, which shouldn't pull a player who has scrolled up to read
// back down to the end. The height catches output an author's script adds to
// the page itself; the flag, output added through addText() after something
// was taken away (a cleared screen, or a ShowMenu's options).
var outputAddedSinceScroll = true;
var outputHeightAtLastScroll = 0;

// beginningOfCurrentTurnScrollPosition is set by markScrollPosition() before
// the turn began (see its own doc comment).
function scrollToEnd() {
    var height = $("#gameContent").height();
    if (!outputAddedSinceScroll && height <= outputHeightAtLastScroll + 1) {
        focusCommandInput();
        return;
    }
    outputAddedSinceScroll = false;
    outputHeightAtLastScroll = height;
    scrollToTurnStart(beginningOfCurrentTurnScrollPosition);
}

// An output image that's still downloading when its turn scrolls renders at
// (effectively) 0x0, so scrollToTurnStart() clamps against a document that's
// shorter than it's about to be — once the image arrives, the rest of it and
// the command bar below it end up off the bottom of the screen. Re-scroll
// once it loads, the same way setPanelHeight() does for the picture frame.
// load/error don't bubble, hence the capture-phase listener; it's on
// document rather than #divOutput because swapInPlayerUi() replaces the
// whole body on every boot/restart.
document.addEventListener("load", rescrollAfterOutputImage, true);
document.addEventListener("error", rescrollAfterOutputImage, true);

function rescrollAfterOutputImage(e) {
    if (e.target.tagName !== "IMG" || !$(e.target).closest("#divOutput").length) return;
    setTimeout(function () {
        scrollToTurnStart(lastScrollTurnStart);
    }, 100);
}

// Natural sizes of images wasm-player.js has already downloaded (see
// getResourceUrl's preload), keyed by URL — applied to matching <img> tags as
// they're added to the output, so they take up their real space straight
// away instead of starting at 0x0 and pushing everything below them (a
// Continue link, say) down once they arrive, even if the browser fetches the
// image again rather than reusing the preload.
var knownImageSizes = new Map();

function rememberImageSize(url, width, height) {
    knownImageSizes.set(url, { width: width, height: height });
}

// Only images with no sizing of their own — an author's width, height or
// style must keep meaning exactly what it did. .qv-sized supplies the
// height: auto that keeps the aspect ratio when max-width shrinks it.
function applyKnownImageSizes($scope) {
    $scope.find("img:not([width]):not([height]):not([style])").each(function () {
        var size = knownImageSizes.get(this.getAttribute("src"));
        if (!size) return;
        this.setAttribute("width", size.width);
        this.setAttribute("height", size.height);
        this.classList.add("qv-sized");
    });
}

function SetAnimateScroll(value) {
    _animateScroll = value;
}

var _backgroundOpacity = 1;

function SetBackgroundOpacity(opacity) {
    _backgroundOpacity = opacity;
}

function setBackground(col) {
    /* If '#rgb', convert to '#rrggbb'*/
    /* https://github.com/textadventures/quest/issues/1052 */
    if (col.charAt(0) === "#" && col.length == 4) {
        var colBak = "" + col + "";
        newCol = col.replace(/#([0-9a-fA-F])([0-9a-fA-F])([0-9a-fA-F])/, '#$1$1$2$2$3$3');
        col = newCol || col;
    }
    colNameToHex = colourNameToHex(col);
    if (colNameToHex) col = colNameToHex;
    rgbCol = hexToRgb(col);
    /* Anything else CSS understands (rgb(...), a name missing from the table) can't take the
       opacity, but should still apply rather than throw */
    var cssBackground = rgbCol
        ? "rgba(" + rgbCol.r + "," + rgbCol.g + "," + rgbCol.b + "," + _backgroundOpacity + ")"
        : col;
    $("#gameBorder").css("background-color", cssBackground);
    $("#gamePanel").css("background-color", col);
    $("#gridPanel").css("background-color", col);
}

function setPanelContents(html) {
    if (html.length > 0) {
        $("#gamePanel").show()
    } else {
        $("#gamePanel").hide()
    }
    $("#gamePanel").html(html);
    // Belt-and-braces alongside SetFramePicture's own <img onload="setPanelHeight()">
    // markup: guarantees a retry once any image here finishes loading (success
    // or failure) even for panel HTML set directly via JS.setPanelContents that
    // doesn't happen to include that onload itself — scrollToTurnStart() below
    // relies on one of these eventually firing to know it's safe to scroll.
    $("#gamePanel img").one("load error", setPanelHeight);
    setPanelHeight();
}

function setGamePadding(top, bottom, left, right) {
    $("#gameContent").css("padding-top", top);
    $("#gameContent").css("padding-bottom", bottom);
    $("#gameContent").css("padding-left", left);
    $("#gameContent").css("padding-right", right);
}

function hideBorder() {
    $("#gameBorder").css("border", "none");
}

var _compassDirs = ["northwest", "north", "northeast", "west", "east", "southwest", "south", "southeast", "up", "down", "in", "out"];

function updateCompass(listData) {
    var directions = listData.split("/");
    _exitStripDirections = directions;
    updateExitStrip();
    updateDir(directions, "NW", _compassDirs[0]);
    updateDir(directions, "N", _compassDirs[1]);
    updateDir(directions, "NE", _compassDirs[2]);
    updateDir(directions, "W", _compassDirs[3]);
    updateDir(directions, "E", _compassDirs[4]);
    updateDir(directions, "SW", _compassDirs[5]);
    updateDir(directions, "S", _compassDirs[6]);
    updateDir(directions, "SE", _compassDirs[7]);
    updateDir(directions, "U", _compassDirs[8]);
    updateDir(directions, "D", _compassDirs[9]);
    updateDir(directions, "In", _compassDirs[10]);
    updateDir(directions, "Out", _compassDirs[11]);
}

function updateDir(directions, label, dir) {
    if ($.inArray(dir, directions) == -1) {
        $("#cmdCompass" + label).button("disable");
    } else {
        $("#cmdCompass" + label).button("enable");
    }
}

// On a narrow window the compass is tucked away in the hamburger overlay, so
// every move meant opening it, scrolling down to the compass and closing it
// again to read what happened. #qv-exits repeats just the available exits as a
// row of buttons under the transcript instead (issue #2183).
//
// It's a separate element rather than the compass itself moved into place:
// published games carry their own copy of Core.aslx, which hides the compass,
// reorders it and recolours its buttons by these exact ids, so the compass DOM
// has to stay where it is. The strip follows it instead - shown only while the
// compass would be (not turned off, panes showing, game not over), and only
// between turns, so a tap can't be swallowed as the answer to a get input or
// menu. playercore.css only shows it on the narrow layout.
var _exitStripDirections = [];
var _exitStripArrows = ["\u2196", "\u2191", "\u2197", "\u2190", "\u2192", "\u2199", "\u2193", "\u2198", "\u21A5", "\u21A7", "", ""];
var _exitStripButtonIds = ["NW", "N", "NE", "W", "E", "SW", "S", "SE", "U", "D", "In", "Out"];

function updateExitStrip() {
    var strip = document.getElementById("qv-exits");
    if (!strip) return;
    strip.replaceChildren();
    var compassShowing = isElementVisible("#gamePanes") && isElementVisible("#gamePanesRunning")
        && isElementVisible("#compassLabel");
    var betweenTurns = !_turnPending && !_waitMode && !_pauseMode && !_gameFinished;
    if (compassShowing && betweenTurns) {
        _compassDirs.forEach(function (dir, i) {
            if ($.inArray(dir, _exitStripDirections) == -1) return;
            var button = document.createElement("button");
            button.type = "button";
            button.className = "qv-exit";
            // "in"/"out" have their own interface strings for the label, which
            // can differ from the command (setInterfaceString's In/OutButtonLabel).
            var label = (i >= 10 && $("#cmdCompass" + _exitStripButtonIds[i]).text().trim()) || dir;
            if (_exitStripArrows[i]) {
                var arrow = document.createElement("span");
                arrow.className = "qv-exit-arrow";
                arrow.setAttribute("aria-hidden", "true");
                arrow.textContent = _exitStripArrows[i];
                button.appendChild(arrow);
            }
            button.appendChild(document.createTextNode(label));
            button.addEventListener("click", function () {
                compassClick(_compassDirs[i]);
            });
            strip.appendChild(button);
        });
    }
    strip.classList.toggle("qv-exits-active", strip.childElementCount > 0);
}

function paneButtonClick(target, button) {
    var selectedListItem = $(target + " .ui-selected");
    var selectedObject = selectedListItem.text();
    var selectedElementId = selectedListItem.data("elementid");
    var selectedElementName = selectedListItem.data("elementname");
    var verb = button.data("verb");
    var metadata = {};
    metadata[selectedElementName] = selectedElementId;

    if (selectedObject.length > 0) {
        var cmd = verb.toLowerCase() + " " + selectedElementName;
        sendCommand(cmd, metadata);
    }
}

function compassClick(direction) {
    sendCommand(direction);
}

function updateStatus(text) {
    if (text.length > 0) {
        showStatusVisible(true);
        $("#statusVars").html(text.replace(/\n/g, "<br/>"));
    } else {
        showStatusVisible(false);
    }
}

function setForeground(col) {
}

function setCompassDirections(directions) {
    if (typeof directions === "string") {
        _compassDirs = directions.split(";")
    } else {
        _compassDirs = directions;
    }
    $("#cmdCompassNW").attr("title", _compassDirs[0]).attr("aria-label", _compassDirs[0]);
    $("#cmdCompassN").attr("title", _compassDirs[1]).attr("aria-label", _compassDirs[1]);
    $("#cmdCompassNE").attr("title", _compassDirs[2]).attr("aria-label", _compassDirs[2]);
    $("#cmdCompassW").attr("title", _compassDirs[3]).attr("aria-label", _compassDirs[3]);
    $("#cmdCompassE").attr("title", _compassDirs[4]).attr("aria-label", _compassDirs[4]);
    $("#cmdCompassSW").attr("title", _compassDirs[5]).attr("aria-label", _compassDirs[5]);
    $("#cmdCompassS").attr("title", _compassDirs[6]).attr("aria-label", _compassDirs[6]);
    $("#cmdCompassSE").attr("title", _compassDirs[7]).attr("aria-label", _compassDirs[7]);
    $("#cmdCompassU").attr("title", _compassDirs[8]).attr("aria-label", _compassDirs[8]);
    $("#cmdCompassD").attr("title", _compassDirs[9]).attr("aria-label", _compassDirs[9]);
    $("#cmdCompassIn").attr("title", _compassDirs[10]).attr("aria-label", _compassDirs[10]);
    $("#cmdCompassOut").attr("title", _compassDirs[11]).attr("aria-label", _compassDirs[11]);
}

function updateLocation(text) {
    $("#location").html(text);
}


// Used in grid.js, but defined here so it can be set during startup
_respondToGridClicks = false;

function respondToGridClicks(flag) {
    _respondToGridClicks = flag;
}

// The Inventory and Places and Objects lists, as listboxes the keyboard can reach (#2358). The
// list is one Tab stop; the arrow keys, Home and End move through it and select as they go, which
// shows that item's verb buttons. Enter or Space selects the item and moves on to its first verb
// button. The mouse still selects with jQuery UI's selectable.
function initElementList(listSelector, labelId, getVerbs, buttonPrefix) {
    var $list = $(listSelector);
    $list.attr({ role: "listbox", "aria-labelledby": labelId });

    $list.selectable({
        selected: function (event, ui) {
            selectListItem($(ui.selected), getVerbs(), buttonPrefix);
        }
    });

    $list.on("keydown", "li", function (e) {
        var $items = $list.children("li");
        var index = $items.index(this);
        var next = -1;
        switch (e.key) {
            case "ArrowDown": next = Math.min(index + 1, $items.length - 1); break;
            case "ArrowUp": next = Math.max(index - 1, 0); break;
            case "Home": next = 0; break;
            case "End": next = $items.length - 1; break;
            case "Enter":
            case " ":
                e.preventDefault();
                selectListItem($(this), getVerbs(), buttonPrefix);
                $("[id^=" + buttonPrefix + "]:visible").first().trigger("focus");
                return;
            default:
                return;
        }
        e.preventDefault();
        var $next = $items.eq(next);
        selectListItem($next, getVerbs(), buttonPrefix);
        $next.trigger("focus");
    });
}

function selectListItem($item, verbsArray, buttonPrefix) {
    $item.siblings().removeClass("ui-selected").attr({ "aria-selected": "false", tabindex: "-1" });
    $item.addClass("ui-selected").attr({ "aria-selected": "true", tabindex: "0" });
    updateVerbButtons($item, verbsArray, buttonPrefix);
}

function updateList(listName, listData) {
    var listElement = "";
    var buttonPrefix = "";

    if (listName == "inventory") {
        listElement = "#lstInventory";
        inventoryVerbs = new Array();
        buttonPrefix = "cmdInventory";
    }

    if (listName == "placesobjects") {
        listElement = "#lstPlacesObjects";
        placesObjectsVerbs = new Array();
        buttonPrefix = "cmdPlacesObjects";
    }

    var previousSelectionText = "";
    var previousSelectionKey = "";
    var foundPreviousSelection = false;

    var $selected = $(listElement + " .ui-selected");
    if ($selected.length > 0) {
        previousSelectionText = $selected.first().text();
        previousSelectionKey = $selected.first().data("key");
    }

    var listHadFocus = $.contains($(listElement)[0], document.activeElement);
    $(listElement).empty();
    var count = 0;
    $.each(listData, function (key, value) {
        var data = JSON.parse(value);
        var objectDisplayName = data["Text"];
        var verbsArray, idPrefix;

        if (listName == "inventory") {
            verbsArray = inventoryVerbs;
            idPrefix = "cmdInventory";
        } else {
            verbsArray = placesObjectsVerbs;
            idPrefix = "cmdPlacesObjects";
        }

        verbsArray.push(data);

        if (listName == "inventory" || $.inArray(objectDisplayName, _compassDirs) == -1) {
            var $newItem = $("<li/>").data("key", key).data("elementid", data["ElementId"]).data("elementname", data["ElementName"]).data("index", count).html(objectDisplayName)
                .attr({ role: "option", tabindex: "-1", "aria-selected": "false" });
            if (objectDisplayName == previousSelectionText && key == previousSelectionKey) {
                $newItem.addClass("ui-selected").attr("aria-selected", "true");
                foundPreviousSelection = true;
                updateVerbButtons($newItem, verbsArray, idPrefix);
            }
            $(listElement).append($newItem);
            count++;
        }
    });

    // The list is one Tab stop: the selected item, or the first. If the list had focus, it stays
    // in the list rather than dropping to the page when the old items go.
    var $items = $(listElement).children("li");
    var $current = $items.filter(".ui-selected").first();
    if (!$current.length) $current = $items.first();
    $current.attr("tabindex", "0");
    if (listHadFocus && $current.length) $current.trigger("focus");

    var selectSize = count;
    if (selectSize < 3) selectSize = 3;
    if (selectSize > 12) selectSize = 12;
    $(listElement).attr("size", selectSize);

    if (!foundPreviousSelection) {
        for (var i = 1; i <= verbButtonCount; i++) {
            var target = $("#" + buttonPrefix + i);
            target.hide();
        }
    }
}

function updateVerbButtons(selectedItem, verbsArray, idprefix) {
    var selectedIndex = selectedItem.data("index");
    var verbs = verbsArray[selectedIndex]["Verbs"];
    var count = 1;
    $.each(verbs, function (index, value) {
        $("#" + idprefix + count + " span").html(value);
        var target = $("#" + idprefix + count);
        target.data("verb", value);
        target.show();
        count++;
    });
    for (var i = count; i <= verbButtonCount; i++) {
        var target = $("#" + idprefix + i);
        target.hide();
    }
}

function beginWait() {
    _waitMode = true;
    $("#txtCommand").hide();
    $("#txtCommandPrompt").hide();
    $("#endWaitLink").show();
    updateExitStrip();
    markScrollPosition();
}

function endWait() {
    if (!_waitMode) return;
    // Leave wait mode and hide the Continue link straight away: that's the
    // click's immediate feedback, and it also stops a second click/keypress
    // firing a second FinishWait while the engine is resuming. The command
    // input deliberately stays hidden until waitEnded() - see below.
    _waitMode = false;
    $("#endWaitLink").hide();
    sendEndWait();
}

// Called by the platform's sendEndWait() once the engine has resumed the
// suspended turn and run on to its next stopping point. If that turn started
// another wait(), beginWait() has already re-hidden the command input and
// re-shown the Continue link, so leave both alone: restoring the input
// unconditionally (as this used to, synchronously at click time) is what made
// it flash into view for the length of the round trip between chained waits.
function waitEnded() {
    updateExitStrip();
    if (_waitMode) return;
    $("#txtCommand").show();
    $("#txtCommandPrompt").show();
    focusCommandInput();
}

function gameFinished() {
    _gameFinished = true;
    updateSaveButtonEnabled();
    disableInterface();
    updateExitStrip();
}

function disableInterface() {
    $("#txtCommandDiv").hide();
    $("#gamePanesRunning").hide();
    $("#gamePanesFinished").show();
}

function setCommandBarStyle(style) {
    var hidden = $("#txtCommand").is(":hidden") && $("#txtCommand").parent().is(":visible");
    $("#txtCommand").attr("style", style);
    // Core's command bar format carries the game's background. As an inline style it would beat
    // the borderless command box's "#txtCommand { background-color:transparent }" rule, which
    // Core adds after it, so "Use a cursor instead of a box" showed a box in the page colour over
    // a colour blend or background image (#2359). As a :where() rule it loses to any #txtCommand
    // rule, from Core or the game's own CSS, and still beats the browser's white.
    var command = document.getElementById("txtCommand");
    if (command) {
        var background = command.style.backgroundColor;
        command.style.removeProperty("background");
        command.style.removeProperty("background-color");
        setCommandBarBackground(background);
    }
    if (hidden) {
        $("#txtCommand").hide();
    } else {
        $("#txtCommand").show();
    }
}

function setCommandBarBackground(colour) {
    var rule = document.getElementById("qv-command-bar-background");
    if (!rule) {
        rule = document.createElement("style");
        rule.id = "qv-command-bar-background";
        // First in <head>, not last: it's created lazily, after the host has put the game's own
        // stylesheet (#qv-game-stylesheet) last, and must not land after it. It's only meant to
        // beat the browser's defaults, which any author style does wherever it is.
        document.head.insertBefore(rule, document.head.firstChild);
    }
    rule.textContent = colour ? ":where(#txtCommand) { background-color: " + colour + "; }" : "";
}

function addTextAndScroll(text) {
    addText(text);
    scrollToEnd();
}

// Added by KV for the transcript
var savingTranscript = false;
var noTranscript = false;
// The transcript's name, once it has one. Core before 6.1 sets it through JS.eval; 610 Core can turn
// the transcript on without naming it, so it has to be declared here (#3502).
var transcriptName;
var transcriptString = ""; /* Added in Quest 5.8, but never worked properly */


// This function altered for the transcript
function addText(text) {
    if (getCurrentDiv() == null) {
        createNewDiv("left");
    }
    if (savingTranscript && !noTranscript) {
        writeToTranscript(text);
    }
    var $div = getCurrentDiv();
    $div.append(text);
    outputAddedSinceScroll = true;
    makeCmdlinksFocusable($div);
    applyKnownImageSizes($div);
    $("#divOutput").css("min-height", $("#divOutput").height());
}

// .cmdlink links (.elementmenu/.exitlink/.commandlink/bare ShowMenu ones - see the
// keydown handler above) come from Engine/Core/*.aslx, which is inlined into each
// game at save/publish time - a game published before tabindex="0" was added there
// (see CLAUDE.md's Core library semantics) still emits links with no tabindex, so
// they'd never be reachable by keyboard no matter how new a *player* build runs
// them. Unlike that markup, this file is shared player-chrome JS with no per-game
// snapshot, so patching tabindex on here at the point each link enters the DOM
// closes the gap for every already-published game too, not just newly-saved ones.
function makeCmdlinksFocusable($scope) {
    $scope.find("a.cmdlink:not([tabindex])").attr("tabindex", "0");
}

function createNewDiv(alignment) {
    var classes = _outputSections.join(" ");
    setDivCount(getDivCount() + 1);
    $("<div/>", {
        id: "divOutputAlign" + getDivCount(),
        style: "text-align: " + alignment,
        "class": classes
    }).appendTo("#divOutput");
    setCurrentDiv("#divOutputAlign" + getDivCount());
}

var _currentDiv = null;

function getCurrentDiv() {
    if (_currentDiv) return _currentDiv;

    var divId = $("#outputData").attr("data-currentdiv");
    if (divId) {
        _currentDiv = $(divId);
        return _currentDiv;
    }

    return null;
}

function setCurrentDiv(div) {
    _currentDiv = $(div);
    $("#outputData").attr("data-currentdiv", div);
}

var _divCount = -1;

function getDivCount() {
    if (_divCount < 1) {
        _divCount = parseInt($("#outputData").attr("data-divcount")) || 0;
    }
    return _divCount;
}

function setDivCount(count) {
    _divCount = count;
    $("#outputData").attr("data-divcount", _divCount);
}

function bindMenu(linkid, verbs, text, elementId) {
    var options = buildMenuOptions(verbs, text, elementId);
    $("#" + linkid).jjmenu(options);
}

function buildMenuOptions(verbs, text, elementId) {
    var verbsList = verbs ? verbs.split("/") : [];
    var options = [];
    var metadata = {};
    metadata[text] = elementId;

    $.each(verbsList, function (key, value) {
        options = options.concat({
            title: value,
            action: {
                callback: function (selectedValue) {
                    sendCommand(selectedValue.toLowerCase() + " " + text, metadata);
                }
            }
        });
    });

    return options;
}

function updateObjectLinks(data) {
    // An object pane's links (questui.js's updatePaneList) carry their own verbs, sent with the pane.
    $(".elementmenu").not(".qv-pane-objects .elementmenu").each(function (index, e) {
        var $e = $(e);
        var verbs = data[$e.data("elementid")];
        if (verbs) {
            $e.removeClass("disabled");
            $e.data("verbs", verbs);
            // also set attribute so verbs are persisted to savegame
            $e.attr("data-verbs", verbs);
        } else {
            $e.addClass("disabled");
        }
    });
}

function updateExitLinks(data) {
    $(".exitlink").each(function (index, e) {
        var $e = $(e);
        var exitid = $e.data("elementid");
        var available = $.inArray(exitid, data) > -1;
        if (available) {
            $e.removeClass("disabled");
        } else {
            $e.addClass("disabled");
        }
    });
}

function updateCommandLinks(data) {
    $(".commandlink").each(function (index, e) {
        var $e = $(e);
        if (!$(e).data("deactivated")) {
            var elementid = $e.data("elementid");
            var available = $.inArray(elementid, data) > -1 || elementid.length == 0;
            if (available) {
                $e.removeClass("disabled");
            } else {
                $e.addClass("disabled");
            }
        }
    });
}

function disableAllCommandLinks() {
    $(".commandlink").each(function (index, e) {
        $(e).addClass("disabled");
        $(e).data("deactivated", true);
    });
}

var saveClearedText = false;
var clearedOnce = false;

function clearScreen() {
    $("#outputData").appendTo($("body"));
    if (!saveClearedText) {
        $("#divOutput").css("min-height", 0);
        $("#divOutput").html("");
        createNewDiv("left");
        beginningOfCurrentTurnScrollPosition = 0;
        outputAddedSinceScroll = true;
        outputHeightAtLastScroll = 0;
        // scrollToTurnStart(0), not a bare scrollTop(0) — the new page's
        // content starts at #gameContent height 0, but #gameContent itself
        // isn't necessarily at the very top of the *page*: a static picture
        // frame (#gamePanel/#gridPanel, e.g. "The Shack") reserves real flow
        // space above it, and jumping to page-scrollTop 0 only clears that
        // frame if the frame is shorter than the viewport — on a small/mobile
        // screen it very often isn't, leaving the new page's opening line
        // rendered behind the frame. This fires on every gamebook page
        // transition (DoPage → ClearScreen when game.clearlastpage), which
        // includes game start (the player's first changedparent).
        setTimeout(function () {
            scrollToTurnStart(0, true);
        }, 100);
    } else {
        $("#divOutput").append("<hr class='clearedAbove' />");
        if (!clearedOnce) {
            addText('<style>#divOutput > .clearedScreen { display: none; }</style>');
        }
        clearedOnce = true;
        $('#divOutput').children().addClass('clearedScreen');
        $('.clearedScreen').attr('id', null);
        $('#divOutput').css('min-height', 0);
        createNewDiv('left');
        beginningOfCurrentTurnScrollPosition = 0;
        outputAddedSinceScroll = true;
        outputHeightAtLastScroll = 0;
        setTimeout(function () {
            scrollToTurnStart(0, true);
        }, 100);
    }
    $("#outputData").appendTo($("#divOutput"));
}

// Hard-resets output/transcript state so a different game/save can start
// clean without a full page reload (used by WasmPlayer's in-game Load,
// where _currentDiv/_divCount would otherwise still point at divs from the
// game that just got torn down).
function resetGameOutput() {
    _outputSections = [];
    _currentDiv = null;
    _divCount = -1;
    saveClearedText = false;
    clearedOnce = false;
    beginningOfCurrentTurnScrollPosition = 0;
    outputAddedSinceScroll = true;
    outputHeightAtLastScroll = 0;
    $("#divOutput").css("min-height", 0).html("");
    createNewDiv("left");
    clearUnsavedProgress();

    // What the last game left in this file's and player.js's globals, which outlive the markup a
    // restart or a loaded save replaces (#3504). InitInterface and the engine set up the new game's
    // own afterwards. Not a function of its own: a game's script could have one of the same name.
    _waitMode = false;
    window.clearTimeout(_pauseTimer);
    _pauseMode = false;
    _pauseRestorePending = false;
    _turnPending = true;
    _gameFinished = false;
    _waitingForSoundToFinish = false;
    // The dialogs themselves went with the old markup, so there's no answer to come.
    _dialogCount++;
    _dialogPending = false;

    savingTranscript = false;
    noTranscript = false;
    transcriptName = undefined;

    _backgroundOpacity = 1;
    _sidebarBackground = "";
    _showGrid = false;
    _exitStripDirections = [];
}

// Scrollback functions added by KV

function showScrollback() {
    var scrollbackDivString = '<div id="scrollback-dialog" style="display:none;"><div id="scrollbackdata"></div></div>';
    addText(scrollbackDivString);
    var scrollbackDialog = $("#scrollback-dialog").dialog({
        autoOpen: false,
        width: (window.innerWidth || document.documentElement.clientWidth ||
            document.body.clientWidth) - 100,
        height: (window.innerHeight || document.documentElement.clientHeight ||
            document.body.clientHeight) - 100,
        title: "Scrollback",
        buttons: {
            Ok: function () {
                $(this).dialog("close");
                $(this).remove();
                $("#scrollback-dialog,#scrollbackdata").remove();
            },
            Print: function () {
                printScrollbackDiv();
            },
        },
        show: {effect: "fadeIn", duration: 500},
        modal: true,
    });
    $('#scrollbackdata').html($('#divOutput').html());
    $("#scrollbackdata a").addClass("disabled");
    scrollbackDialog.dialog("open");
    setTimeout(function () {
        $("#scrollbackdata a").addClass("disabled");
    }, 1);
}

function printScrollbackDiv() {
    var iframe = document.createElement('iframe');
    document.body.appendChild(iframe);
    iframe.contentWindow.document.write($("#scrollbackdata").html());
    iframe.contentWindow.print();
    document.body.removeChild(iframe);
    $("#scrollback-dialog").dialog("close");
    $("#scrollback-dialog").remove();
}

function keyPressCode(e) {
    var keynum
    if (window.event) {
        keynum = e.keyCode
    } else if (e.which) {
        keynum = e.which
    }
    return keynum;
}

function setInterfaceString(name, text) {
    switch (name) {
        case "InventoryLabel":
            $("#inventoryLabel button.accordion-header-text").html(text);
            break;
        case "StatusLabel":
            $("#statusVarsLabel button.accordion-header-text").html(text);
            break;
        case "PlacesObjectsLabel":
            $("#placesObjectsLabel button.accordion-header-text").html(text);
            break;
        case "CompassLabel":
            $("#compassLabel button.accordion-header-text").html(text);
            $("#qv-exits").attr("aria-label", $("<div>").html(text).text());
            break;
        case "InButtonLabel":
            $("#cmdCompassIn span").html(text);
            updateExitStrip();
            break;
        case "OutButtonLabel":
            $("#cmdCompassOut span").html(text);
            updateExitStrip();
            break;
        case "EmptyListLabel":
            break;
        case "NothingSelectedLabel":
            break;
        case "TypeHereLabel":
            $("#txtCommand").prop("placeholder", text);
            break;
        case "ContinueLabel":
            $("#endWaitLink").html(text);
            break;
    }
}

function AddYouTube(id) {
    var url = "https://www.youtube.com/embed/" + id + "?autoplay=1&rel=0";
    // Sized by aspect ratio rather than fixed pixels, so it fits a phone screen
    var embedHTML = "<iframe style=\"width:100%; max-width:560px; aspect-ratio:16/9; border:0;\" src=\"" + url + "\" allow=\"autoplay; fullscreen\" allowfullscreen></iframe>";
    addText(embedHTML);
}

// ShowVimeo itself was removed from Core.aslx (no longer offered to newly-authored/saved
// games), but this is the shared runtime, not something frozen per-game - an already-published
// game's own inlined ShowVimeo function still calls JS.AddVimeo directly, so this has to keep
// working regardless of what Core.aslx currently offers. See Core Library Semantics in CLAUDE.md.
function AddVimeo(id) {
    var url = "https://player.vimeo.com/video/" + id + "?autoplay=1";
    var embedHTML = "<iframe sandbox=\"allow-same-origin allow-scripts allow-popups\" src=\"" + url + "\" style=\"width:100%; max-width:500px; aspect-ratio:16/9; border:0;\" webkitallowfullscreen mozallowfullscreen allowfullscreen></iframe>";
    addText(embedHTML);
}

function SetMenuBackground(color) {
    var css = addCSSRule("div.jj_menu_item");
    css.style.backgroundColor = color;
}

function SetMenuForeground(color) {
    var css = addCSSRule("div.jj_menu_item");
    css.style.color = color;
}

function SetMenuHoverBackground(color) {
    var css = addCSSRule("div.jj_menu_item_hover");
    css.style.backgroundColor = color;
}

function SetMenuHoverForeground(color) {
    var css = addCSSRule("div.jj_menu_item_hover");
    css.style.color = color;
}

function SetMenuFontName(font) {
    var css = addCSSRule("div.jjmenu");
    css.style.fontFamily = font;
}

// game.menufontsize defaults to 9pt (12px), and - like every other Core
// library value - is inlined into each game at publish time, so an already
// published game calls SetMenuFontSize("9pt") on startup no matter what this
// stylesheet's own default says. Rather than ignoring the game outright, treat
// its value as a request with a floor under it on a narrow window: an author
// who asked for something larger (theme_retro asks for 14pt) still gets
// exactly what they asked for. max() does the comparison in CSS, so "9pt"
// doesn't have to be converted to px here; in a browser without support the
// assignment is simply dropped and the stylesheet's own div.jjmenu size
// stands, exactly as it did before. See issue #2181.
function menuFontSizeWithFloor(size) {
    return isNarrowLayout() ? "max(" + size + ", 16px)" : size;
}

// The size the game last asked for, before any narrow-window floor, so the
// floor can be re-evaluated when the window crosses the threshold.
var _requestedMenuFontSize = null;

function SetMenuFontSize(size) {
    if (_allowMenuFontSizeChange) {
        var css = addCSSRule("div.jjmenu");
        css.style.fontSize = menuFontSizeWithFloor(size);
        _requestedMenuFontSize = size;
    }
}

function refreshMenuFontSize() {
    if (_requestedMenuFontSize == null) return;
    addCSSRule("div.jjmenu").style.fontSize = menuFontSizeWithFloor(_requestedMenuFontSize);
}

function TurnOffHyperlinksUnderline() {
    var css = addCSSRule("a.cmdlink");
    css.style.textDecoration = "none";
}

function SetBackgroundImage(url) {
    $("body").css("background-image", "url(" + url + ")");
}

function StartOutputSection(name) {
    if ($.inArray(name, _outputSections) == -1) {
        _outputSections.push(name);
        createNewDiv("left");
    }
}

function EndOutputSection(name) {
    var index = $.inArray(name, _outputSections);
    if (index != -1) {
        _outputSections.splice(index, 1);
        createNewDiv("left");
    }
}

function HideOutputSection(name) {
    EndOutputSection(name);
    // A section above where the coming turn's output starts (a ShowMenu's options, hidden once
    // it's answered) is gone by the time that turn has scrolled, so the start moves up by its
    // height: otherwise the scroll overshoots the response by as much.
    var contentOffset = $("#gameContent").offset();
    var contentTop = contentOffset ? contentOffset.top : 0;
    $("." + name).each(function () {
        var height = $(this).outerHeight(true);
        if ($(this).offset().top - contentTop + height <= beginningOfCurrentTurnScrollPosition + 1) {
            beginningOfCurrentTurnScrollPosition = Math.max(0, beginningOfCurrentTurnScrollPosition - height);
        }
    });
    $("." + name + " a").attr("onclick", "");
    setTimeout(function () {
        $("." + name).hide(250, function () {
            $(this).remove();
        });
        // Added by The Pixie, 04/Oct/17
        // This should close the gap when the menu is hidden
        $("#divOutput").animate({'min-height': 0}, 250);
    }, 250);
}

var TextFX = new function () {
    var fxCount = 0;

    function addFx(text, font, color, size) {
        fxCount++;
        var style = "font-family:" + font + ";color:" + color + ";font-size:" + size + "pt";
        var html = "<span id=\"fx" + fxCount + "\" style=\"" + style + "\">" + text + " </span><br />";
        addText(html);
        return $("#fx" + fxCount);
    }

    this.Typewriter = function (text, speed, font, color, size) {
        var el = addFx(text, font, color, size);
        el.typewriter(speed);
    }

    this.Unscramble = function (text, speed, reveal, font, color, size) {
        var el = addFx(text, font, color, size);
        el.unscramble(speed, reveal);
    }
}

function colourNameToHex(colour) {
    var colours = {
        "aliceblue": "#f0f8ff",
        "antiquewhite": "#faebd7",
        "aqua": "#00ffff",
        "aquamarine": "#7fffd4",
        "azure": "#f0ffff",
        "beige": "#f5f5dc",
        "bisque": "#ffe4c4",
        "black": "#000000",
        "blanchedalmond": "#ffebcd",
        "blue": "#0000ff",
        "blueviolet": "#8a2be2",
        "brown": "#a52a2a",
        "burlywood": "#deb887",
        "cadetblue": "#5f9ea0",
        "chartreuse": "#7fff00",
        "chocolate": "#d2691e",
        "coral": "#ff7f50",
        "cornflowerblue": "#6495ed",
        "cornsilk": "#fff8dc",
        "crimson": "#dc143c",
        "cyan": "#00ffff",
        "darkblue": "#00008b",
        "darkcyan": "#008b8b",
        "darkgoldenrod": "#b8860b",
        "darkgray": "#a9a9a9",
        "darkgrey": "#a9a9a9",
        "darkgreen": "#006400",
        "darkkhaki": "#bdb76b",
        "darkmagenta": "#8b008b",
        "darkolivegreen": "#556b2f",
        "darkorange": "#ff8c00",
        "darkorchid": "#9932cc",
        "darkred": "#8b0000",
        "darksalmon": "#e9967a",
        "darkseagreen": "#8fbc8f",
        "darkslateblue": "#483d8b",
        "darkslategray": "#2f4f4f",
        "darkslategrey": "#2f4f4f",
        "darkturquoise": "#00ced1",
        "darkviolet": "#9400d3",
        "deeppink": "#ff1493",
        "deepskyblue": "#00bfff",
        "dimgray": "#696969",
        "dimgrey": "#696969",
        "dodgerblue": "#1e90ff",
        "firebrick": "#b22222",
        "floralwhite": "#fffaf0",
        "forestgreen": "#228b22",
        "fuchsia": "#ff00ff",
        "gainsboro": "#dcdcdc",
        "ghostwhite": "#f8f8ff",
        "gold": "#ffd700",
        "goldenrod": "#daa520",
        "gray": "#808080",
        "grey": "#808080",
        "green": "#008000",
        "greenyellow": "#adff2f",
        "honeydew": "#f0fff0",
        "hotpink": "#ff69b4",
        "indianred ": "#cd5c5c",
        "indigo ": "#4b0082",
        "ivory": "#fffff0",
        "khaki": "#f0e68c",
        "lavender": "#e6e6fa",
        "lavenderblush": "#fff0f5",
        "lawngreen": "#7cfc00",
        "lemonchiffon": "#fffacd",
        "lightblue": "#add8e6",
        "lightcoral": "#f08080",
        "lightcyan": "#e0ffff",
        "lightgoldenrodyellow": "#fafad2",
        "lightgray": "#d3d3d3",
        "lightgrey": "#d3d3d3",
        "lightgreen": "#90ee90",
        "lightpink": "#ffb6c1",
        "lightsalmon": "#ffa07a",
        "lightseagreen": "#20b2aa",
        "lightskyblue": "#87cefa",
        "lightslategray": "#778899",
        "lightslategrey": "#778899",
        "lightsteelblue": "#b0c4de",
        "lightyellow": "#ffffe0",
        "lime": "#00ff00",
        "limegreen": "#32cd32",
        "linen": "#faf0e6",
        "magenta": "#ff00ff",
        "maroon": "#800000",
        "mediumaquamarine": "#66cdaa",
        "mediumblue": "#0000cd",
        "mediumorchid": "#ba55d3",
        "mediumpurple": "#9370d8",
        "mediumseagreen": "#3cb371",
        "mediumslateblue": "#7b68ee",
        "mediumspringgreen": "#00fa9a",
        "mediumturquoise": "#48d1cc",
        "mediumvioletred": "#c71585",
        "midnightblue": "#191970",
        "mintcream": "#f5fffa",
        "mistyrose": "#ffe4e1",
        "moccasin": "#ffe4b5",
        "navajowhite": "#ffdead",
        "navy": "#000080",
        "oldlace": "#fdf5e6",
        "olive": "#808000",
        "olivedrab": "#6b8e23",
        "orange": "#ffa500",
        "orangered": "#ff4500",
        "orchid": "#da70d6",
        "palegoldenrod": "#eee8aa",
        "palegreen": "#98fb98",
        "paleturquoise": "#afeeee",
        "palevioletred": "#d87093",
        "papayawhip": "#ffefd5",
        "peachpuff": "#ffdab9",
        "peru": "#cd853f",
        "pink": "#ffc0cb",
        "plum": "#dda0dd",
        "powderblue": "#b0e0e6",
        "purple": "#800080",
        "red": "#ff0000",
        "rosybrown": "#bc8f8f",
        "royalblue": "#4169e1",
        "saddlebrown": "#8b4513",
        "salmon": "#fa8072",
        "sandybrown": "#f4a460",
        "seagreen": "#2e8b57",
        "seashell": "#fff5ee",
        "sienna": "#a0522d",
        "silver": "#c0c0c0",
        "skyblue": "#87ceeb",
        "slateblue": "#6a5acd",
        "slategray": "#708090",
        "slategrey": "#708090",
        "snow": "#fffafa",
        "springgreen": "#00ff7f",
        "steelblue": "#4682b4",
        "tan": "#d2b48c",
        "teal": "#008080",
        "thistle": "#d8bfd8",
        "tomato": "#ff6347",
        "turquoise": "#40e0d0",
        "violet": "#ee82ee",
        "wheat": "#f5deb3",
        "white": "#ffffff",
        "whitesmoke": "#f5f5f5",
        "yellow": "#ffff00",
        "yellowgreen": "#9acd32"
    };

    if (typeof colours[colour.toLowerCase()] != 'undefined')
        return colours[colour.toLowerCase()];

    return false;
}

function hexToRgb(hex) {
    var result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
    return result ? {
        r: parseInt(result[1], 16),
        g: parseInt(result[2], 16),
        b: parseInt(result[3], 16)
    } : null;
}

function getCSSRule(ruleName, deleteFlag) {
    ruleName = ruleName.toLowerCase();
    if (document.styleSheets) {
        for (var i = 0; i < document.styleSheets.length; i++) {
            var styleSheet = document.styleSheets[i];
            var ii = 0;
            var cssRule = false;
            try {
                do {
                    if (styleSheet.cssRules) {
                        cssRule = styleSheet.cssRules[ii];
                    } else if (styleSheet.rules) {
                        cssRule = styleSheet.rules[ii];
                    }
                    if (cssRule) {
                        if (typeof cssRule.selectorText != "undefined") {
                            if (cssRule.selectorText.toLowerCase() == ruleName) {
                                if (deleteFlag == 'delete') {
                                    if (styleSheet.cssRules) {
                                        styleSheet.deleteRule(ii);
                                    } else {
                                        styleSheet.removeRule(ii);
                                    }
                                    return true;
                                } else {
                                    return cssRule;
                                }
                            }
                        }
                    }
                    ii++;
                } while (cssRule)
            } catch (e) {
                // Firefox throws a SecurityError if you try reading
                // a cross-domain stylesheet
                if (e.name !== "SecurityError") {
                    throw e;
                }
            }
        }
    }
    return false;
}

function killCSSRule(ruleName) {
    return getCSSRule(ruleName, 'delete');
}

function addCSSRule(ruleName) {
    if (document.styleSheets) {
        if (!getCSSRule(ruleName)) {
            if (document.styleSheets[0].addRule) {
                document.styleSheets[0].addRule(ruleName, null, 0);
            } else {
                document.styleSheets[0].insertRule(ruleName + ' { }', 0);
            }
        }
    }
    return getCSSRule(ruleName);
}

function ShowGrid(height) {
    _showGrid = (height > 0);
    $("#gridPanel").show();
    $("#gridPanel").height(height);
    $("#gridCanvas").prop("height", height);
    paper.view.viewSize.height = height;
}


// ----------------------------------        
// Section added by The Pixie

function endsWith(str, suffix) {
    return str.indexOf(suffix, str.length - suffix.length) !== -1;
}

// TODO: Stop calling this function from Core.aslx, I don't think the core libraries should depend on or manipulate
// interface details like this - at least not while playercore.htm is part of the runtime instead of being supplied
// by the library.
function setCss(element, cssString) {
    el = $(element);
    ary = cssString.split(";");
    var setsWidth = false;
    for (i = 0; i < ary.length; i++) {
        ary2 = ary[i].split(':');
        el.css(ary2[0], ary2[1]);
        if (ary2[0].trim().toLowerCase() === "width") setsWidth = true;
    }
    if (setsWidth) noteGameLayoutWidths(el);
}

// Quest 5 laid the page out at fixed widths, and a game could set its own with
// setCss("#gameBorder", "width:1150px") and fit #gameContent and the panes to
// it. Quest Viva's responsive layout caps those with max-width and resets
// #gameContent's width in doLayout(), which squeezed such a game back to 950px
// and ran its text under its own panes. A width the game sets itself wins, and
// the status bar keeps to the border as it does at the default width.
function noteGameLayoutWidths(el) {
    el.each(function () {
        if (!this.style || !this.style.width) return;
        if (this.id === "gameBorder") {
            // setGameWidth() leaves the cap off from now on, too.
            this.dataset.qvGameWidth = "true";
            this.style.maxWidth = "none";
            if (/^\d+(\.\d+)?px$/.test(this.style.width.trim())) {
                document.getElementById("qv-status").style.maxWidth = this.style.width;
            }
        } else if (this.id === "gameContent") {
            this.dataset.qvGameWidth = "true";
        }
    });
}

function addScript(text) {
    $('body').prepend(text);
}

function colourBlend(colour1, colour2) {
    $('#gamePanes').css('background-color', 'transparent');
    $('#gameBorder').css('background-color', 'transparent');
    body = $('body');
    body.css('background-color', colour1);
    body.css('background-image', 'linear-gradient(to bottom,  ' + colour1 + ', ' + colour2 + ')');
    body.css('background-image', '-webkit-linear-gradient(top,  ' + colour1 + ', ' + colour2 + ')');
    body.css('background-attachment', 'fixed');
    body.css('background-position', 'left bottom');
}


elements = [
    '#statusVarsLabel', '#statusVarsAccordion',// '#statusVars',
    '#inventoryLabel', '#inventoryAccordion', '#inventoryAccordion.ui-widget-content',
    '#placesObjectsLabel', '#placesObjectsAccordion', '#placesObjectsAccordion.ui-widget-content',
    '#compassLabel', '#compassAccordion', '.ui-button', //'.ui-button-text',
    '#commandPane', '#customStatusPane'
];

dirs = ['N', 'E', 'S', 'W', 'NW', 'NE', 'SW', 'SE', 'U', 'In', 'D', 'Out'];

commandColour = 'orange'

function setElement(name, fore, back) {
    el = $(name);
    el.css('background', back);
    el.css('color', fore);
    el.css('border', 'solid 1px ' + fore);
    if (endsWith(name, "Accordion")) {
        el.css('border-top', 'none');
    }
}

function setCompass(name, fore, back) {
    el = $('#cmdCompass' + name);
    el.css('background', back);
    el.css('border', '2px solid ' + fore);
}

var _sidebarBackground = "";

function setPanes(fore, back, secFore, secBack, highlight) {
    if (arguments.length == 2) {
        secFore = back;
        secBack = fore;
    }
    if (arguments.length < 5) {
        highlight = 'orange'
    }
    commandColour = fore;
    _sidebarBackground = back;
    if (document.body.classList.contains("qv-narrow")) {
        document.getElementById("sidebar").style.background = back;
    }
    for (i = 0; i < elements.length; i++) {
        setElement(elements[i], fore, back);
    }
    for (i = 0; i < dirs.length; i++) {
        setElement(dirs[i], fore, back);
    }

    var head = $('head');
    head.append('<style>.ui-button-text { color: ' + fore + ';}</style>');
    head.append('<style>.ui-state-active { color: ' + fore + ';}</style>');
    head.append('<style>.ui-widget-content { color: ' + fore + ';}</style>');
    head.append('<style>.ui-widget-header .ui-state-default { background-color: ' + secBack + ';}</style>');
    head.append('<style>.ui-selecting { color: ' + secFore + '; background-color: ' + highlight + ';}</style>');
    head.append('<style>.ui-selected { color: ' + secFore + '; background-color: ' + secBack + ';}</style>');

    //$('.ui-button-text').css('color', fore);
    //$('.ui-state-active').css('color', fore);
    //$('.ui-widget-content').css('color', fore);

}

function setCommands(s, colour) {
    if (arguments.length == 2) commandColour = colour;
    ary = s.split(";");
    el = $('#commandPaneHeading');
    el.empty();
    for (i = 0; i < ary.length; i++) {
        ary2 = ary[i].split(":");
        comm = ary2[0];
        commLower = ary2[0].toLowerCase().replace(/ /g, "_");
        commComm = (ary2.length == 2 ? ary2[1] : ary2[0]).toLowerCase();
        //alert("ary[i]=" + ary[i] + ", Comm=" + comm + ", commComm=" + commComm + ", ary2[0].length=" + ary2.length);
        el.append(' <span id="' + commLower + '_command_button"  class="accordion-header-text" style="padding:5px;"><a id="verblink' + commLower + '" class="cmdlink commandlink" style="text-decoration:none;color:' + commandColour + ';font-size:12pt;" data-elementid="" data-command="' + commComm + '">' + comm + '</a></span> ');
    }
}

function setCustomStatus(s) {
    el = $('#customStatusPane');
    el.html(s);
}


// ----------------------------------        


$(function () {
    $("#gridPanel").mousewheel(function (e, delta) {
        gridApi.zoomIn(delta);
        return false;
    });
});

// ***********
// Section added by KV


function isMobilePlayer() {
    if (typeof (currentTab) === 'string') {
        return true;
    }
    return false;
}

function showPopup(title, text) {
    $('#msgboxCaption').html(text);

    var msgboxOptions = {
        modal: true,
        autoOpen: false,
        title: title,
        buttons: [
            {
                text: 'OK',
                click: function () {
                    $(this).dialog('close');
                }
            },
        ],
        closeOnEscape: false,
    };

    openMsgbox(msgboxOptions);
}

function showPopupCustomSize(title, text, width, height) {
    $('#msgboxCaption').html(text);

    var msgboxOptions = {
        modal: true,
        autoOpen: false,
        title: title,
        width: width,
        height: height,
        buttons: [
            {
                text: 'OK',
                click: function () {
                    $(this).dialog('close');
                }
            },
        ],
        closeOnEscape: false,
    };

    openMsgbox(msgboxOptions);
}

function showPopupFullscreen(title, text) {
    $('#msgboxCaption').html(text);

    var msgboxOptions = {
        modal: true,
        autoOpen: false,
        title: title,
        width: $(window).width(),
        height: $(window).height(),
        buttons: [
            {
                text: 'OK',
                click: function () {
                    $(this).dialog('close');
                }
            },
        ],
        closeOnEscape: false,
    };

    openMsgbox(msgboxOptions);
}

// Log functions
// In-game HTML log introduced in 5.8. Deprecated in 5.9
// Its functions and variables are only here to avoid errors

var logVar = "";

function addLogEntry(data) {
    // Do nothing.
}

var displayedInGameLogWarning = false;

function showLog() {
    // In-game HTML log introduced in 5.8. Removed in 5.9
    if (!displayedInGameLogWarning) {
        console.warning("The in-game HTML log feature has been removed.")
        displayedInGameLogWarning = true;
    }
    // Do nothing.
}

function setupLogDiv() {
    // Do nothing.
}

function showLogDiv() {
    // Do nothing.
}

function hideLogDiv() {
    // Do nothing.
}

function printLogDiv() {
    // Do nothing.
}

function saveLog() {
    // Do nothing.
}

// The transcript uses this function.
function getTimeAndDateForLog() {
    var date = new Date();
    var currentDateTime = date.toLocaleString('en-US', {timeZoneName: 'short'}).replace(/,/g, "").replace(/[A-Z][A-Z][A-Z].*/g, "");
    return currentDateTime;
}

// **********************************
// TRANSCRIPT FUNCTIONS

// The host's text conversion (wasm-player.js's transcriptText), the same as v2's: it parses in a
// <template>, so an <img onerror> in the output doesn't run a second time (#3371), and swaps each
// picture for its alt text in the parsed output, not in the HTML as a string.
function writeToTranscript(text) {
    if (!noTranscript && savingTranscript) {
        WriteToTranscript(transcriptName + "___SCRIPTDATA___" + WebPlayer.transcriptText(text));
    }
}

function enableTranscript(name) {
    if (noTranscript) return;
    transcriptName = name || transcriptName || gameName;
    savingTranscript = true;
}

function disableTranscript() {
    savingTranscript = false;
}

function killTranscript() {
    noTranscript = true;
    disableTranscript();
}

function setTranscriptStatus(status) {
    switch (status) {
        case "enabled":
            var name = transcriptName || gameName;
            enableTranscript(name);
            break;
        case "disabled":
            disableTranscript();
            break;
        case "prohibited":
        case "none":
        case "killed":
            killTranscript();
            break;
        case "allowed":
            noTranscript = false;
    }
}

var showedSaveTranscriptWarning = false;

/*
 * This function was missing from the webplayer in Quest 5.8.0
 * Leaving this here as a fallback
*/
function SaveTranscript(text) {
    if (!showedSaveTranscriptWarning) {
        console.log("[QUEST]: SaveTranscript has been deprecated. Using writeToTranscript instead.");
        showedSaveTranscriptWarning = true;
    }
    writeToTranscript(text);
}

var transcriptUrl = 'TranscriptViewer/index.html';

// Another fallback to avoid errors
// message/linkText are passed in by CoreCommands.aslx via translated templates
// (Core/Languages/*.aslx). Games published before this was added have the old
// zero-arg "JS.showTranscript ()" call baked into their package (Core library
// scripts are inlined at publish time, but this JS file isn't), so fall back
// to the original hardcoded English text when called without arguments.
function showTranscript(message, linkText) {
    if (message == null) message = 'Your transcripts are saved to the localStorage in your browser. You can view, download, or delete them here:';
    if (linkText == null) linkText = 'Your Transcripts';
    addTextAndScroll(message + ' <a href="' + transcriptUrl + '" target="_blank">' + linkText + '</a><br/>');
}

function replaceTranscriptString(data) {
    // Added in 5.8, and never worked properly.
    // Do nothing.
}

function printTranscriptDiv() {
    // Added in 5.8, and never worked properly.
    // Do nothing.
}

function reviveTranscript() {
    noTranscript = false;
}

function getDateAndTimeForTranscript() {
    return new Date().toLocaleString(navigator.language, {timeZoneName: 'short'});
}

function printTranscriptDateAndTime() {
    addTextAndScroll('<b>DATE AND TIME:</b> ' + getDateAndTimeForTranscript());
}

function loadTranscriptNameInputVal() {
    $('input#txtCommand').val(transcriptName);
}

// ***********************************

// Marked deactivated, as disableAllCommandLinks does, so updateCommandLinks doesn't turn a command
// link back on: a kept ShowMenu() or Ask() menu's options are {command:} links naming no command.
function disableMenuOutputSection(el) {
    $('.' + el + ' .cmdlink').addClass('disabled').attr('onclick', null).data('deactivated', true);
}


// GRID FUNCTIONS ***********************************************************************************************************************

// gridApi is global for interop between PaperScript and JavaScript - a workaround until
// this tutorial exists: http://paperjs.org/tutorials/getting-started/paperscript-interoperability/

window.gridApi = {};
window.gridApi.onLoad = function () {
};

_canvasSupported = (window.HTMLCanvasElement);

function Grid_DrawGridLines(minX, minY, maxX, maxY, border) {
    if (!_canvasSupported) return;
    gridApi.drawGrid(parseInt(minX), parseInt(minY), parseInt(maxX), parseInt(maxY), border);
}

function Grid_SetScale(scale) {
    if (!_canvasSupported) return;
    gridApi.setScale(parseInt(scale));
}

function Grid_SetZoom(zoom) {
    if (!_canvasSupported) return;
    // Kept in the range v2's zoom buttons have (0.1 to 10), as on v2
    zoom = parseFloat(zoom);
    if (zoom > 0) gridApi.setZoom(Math.min(10, Math.max(0.1, zoom)));
}

function Grid_DrawBox(x, y, z, width, height, border, borderWidth, fill, sides) {
    if (!_canvasSupported) return;
    gridApi.drawBox(parseFloat(x), parseFloat(y), parseFloat(z), parseInt(width), parseInt(height), border, parseInt(borderWidth), fill, parseInt(sides));
}

function Grid_DrawLine(x1, y1, x2, y2, border, borderWidth) {
    if (!_canvasSupported) return;
    gridApi.drawLine(parseFloat(x1), parseFloat(y1), parseFloat(x2), parseFloat(y2), border, parseInt(borderWidth));
}

function Grid_DrawArrow(id, x1, y1, x2, y2, border, borderWidth) {
    if (!_canvasSupported) return;
    gridApi.drawArrow(id, parseFloat(x1), parseFloat(y1), parseFloat(x2), parseFloat(y2), border, parseInt(borderWidth));
}

function Grid_DrawPlayer(x, y, z, radius, border, borderWidth, fill) {
    if (!_canvasSupported) return;
    gridApi.drawPlayer(parseFloat(x), parseFloat(y), parseFloat(z), parseInt(radius), border, parseInt(borderWidth), fill);
}

function Grid_DrawLabel(x, y, z, text, col) {
    if (col === undefined) col = "black";
    if (!_canvasSupported) return;
    gridApi.drawLabel(parseFloat(x), parseFloat(y), parseFloat(z), text, col);
}

function Grid_SetLevel(z) {
    if (!_canvasSupported) return;
    gridApi.setLevel(parseFloat(z));
}

function Grid_ShowCustomLayer(visible) {
    if (!_canvasSupported) return;
    gridApi.showCustomLayer(visible == "true");
}

function Grid_ClearCustomLayer() {
    if (!_canvasSupported) return;
    gridApi.clearCustomLayer();
}

function Grid_ClearAllLayers() {
    if (!_canvasSupported) return;
    gridApi.clearAllLayers();
}

function Grid_SetCentre(x, y) {
    if (!_canvasSupported) return;
    gridApi.setCentre(parseFloat(x), parseFloat(y));
}

function Grid_DrawSquare(id, x, y, width, height, text, fill) {
    if (!_canvasSupported) return;
    gridApi.drawCustomLayerSquare(id, parseInt(x), parseInt(y), parseInt(width), parseInt(height), text, fill);
}

function Grid_LoadSvg(data, id) {
    if (!_canvasSupported) return;
    gridApi.loadSvg(data, id);
}

function Grid_DrawSvg(id, symbolId, x, y, width, height) {
    if (!_canvasSupported) return;
    gridApi.drawCustomLayerSvg(id, symbolId, parseInt(x), parseInt(y), parseInt(width), parseInt(height));
}

function Grid_DrawImage(id, url, x, y, width, height) {
    if (!_canvasSupported) return;
    gridApi.drawCustomLayerImage(id, url, parseInt(x), parseInt(y), parseInt(width), parseInt(height));
}

function Grid_AddNewShapePoint(x, y) {
    if (!_canvasSupported) return;
    gridApi.addNewShapePoint(x, y);
}

function Grid_DrawShape(id, border, fill, opacity) {
    if (!_canvasSupported) return;
    gridApi.drawShape(id, border, fill, opacity);
}

// JQUERY.MOUSEWEHEEL.JS ****************************************************************************************************************
// https://github.com/brandonaaron/jquery-mousewheel

/*! Copyright (c) 2011 Brandon Aaron (http://brandonaaron.net)
* Licensed under the MIT License (LICENSE.txt).
*
* Thanks to: http://adomas.org/javascript-mouse-wheel/ for some pointers.
* Thanks to: Mathias Bank(http://www.mathias-bank.de) for a scope bug fix.
* Thanks to: Seamus Leahy for adding deltaX and deltaY
*
* Version: 3.0.6
* 
* Requires: 1.2.2+
*/

(function ($) {

    var types = ['DOMMouseScroll', 'mousewheel'];

    if ($.event.fixHooks) {
        for (var i = types.length; i;) {
            $.event.fixHooks[types[--i]] = $.event.mouseHooks;
        }
    }

    $.event.special.mousewheel = {
        setup: function () {
            if (this.addEventListener) {
                for (var i = types.length; i;) {
                    this.addEventListener(types[--i], handler, false);
                }
            } else {
                this.onmousewheel = handler;
            }
        },

        teardown: function () {
            if (this.removeEventListener) {
                for (var i = types.length; i;) {
                    this.removeEventListener(types[--i], handler, false);
                }
            } else {
                this.onmousewheel = null;
            }
        }
    };

    $.fn.extend({
        mousewheel: function (fn) {
            return fn ? this.bind("mousewheel", fn) : this.trigger("mousewheel");
        },

        unmousewheel: function (fn) {
            return this.unbind("mousewheel", fn);
        }
    });


    function handler(event) {
        var orgEvent = event || window.event, args = [].slice.call(arguments, 1), delta = 0, returnValue = true,
            deltaX = 0, deltaY = 0;
        event = $.event.fix(orgEvent);
        event.type = "mousewheel";

        // Old school scrollwheel delta
        if (orgEvent.wheelDelta) {
            delta = orgEvent.wheelDelta / 120;
        }
        if (orgEvent.detail) {
            delta = -orgEvent.detail / 3;
        }

        // New school multidimensional scroll (touchpads) deltas
        deltaY = delta;

        // Gecko
        if (orgEvent.axis !== undefined && orgEvent.axis === orgEvent.HORIZONTAL_AXIS) {
            deltaY = 0;
            deltaX = -1 * delta;
        }

        // Webkit
        if (orgEvent.wheelDeltaY !== undefined) {
            deltaY = orgEvent.wheelDeltaY / 120;
        }
        if (orgEvent.wheelDeltaX !== undefined) {
            deltaX = -1 * orgEvent.wheelDeltaX / 120;
        }

        // Add event and delta to the front of the arguments
        args.unshift(event, delta, deltaX, deltaY);

        return ($.event.dispatch || $.event.handle).apply(this, args);
    }

})(jQuery);

// JQUERY.TEXT-EFFECTS.JS ***************************************************************************************************************
// https://github.com/jaz303/jquery-grab-bag/blob/master/javascripts/jquery.text-effects.js

// (c) 2008 Jason Frame (jason@onehackoranother.com)
// Released under The MIT License.

(function ($) {

    function shuffle(a) {
        var i = a.length, j;
        while (i) {
            var j = Math.floor((i--) * Math.random());
            var t = a[i];
            a[i] = a[j];
            a[j] = t;
        }
    }

    function randomAlphaNum() {
        var rnd = Math.floor(Math.random() * 62);
        if (rnd >= 52) return String.fromCharCode(rnd - 4);
        else if (rnd >= 26) return String.fromCharCode(rnd + 71);
        else return String.fromCharCode(rnd + 65);
    }

    $.fn.rot13 = function () {
        this.each(function () {
            $(this).text($(this).text().replace(/[a-z0-9]/ig, function (chr) {
                var cc = chr.charCodeAt(0);
                if (cc >= 65 && cc <= 90) cc = 65 + ((cc - 52) % 26);
                else if (cc >= 97 && cc <= 122) cc = 97 + ((cc - 84) % 26);
                else if (cc >= 48 && cc <= 57) cc = 48 + ((cc - 43) % 10);
                return String.fromCharCode(cc);
            }));
        });
        return this;
    };

    $.fn.scrambledWriter = function () {
        this.each(function () {
            var $ele = $(this), str = $ele.text(), progress = 0, replace = /[^\s]/g,
                random = randomAlphaNum, inc = 3;
            $ele.text('');
            var timer = setInterval(function () {
                $ele.text(str.substring(0, progress) + str.substring(progress, str.length).replace(replace, random));
                progress += inc
                if (progress >= str.length + inc) clearInterval(timer);
            }, 100);
        });
        return this;
    };

    $.fn.typewriter = function (speed) {
        this.each(function () {
            var $ele = $(this), str = $ele.text(), progress = 0;
            $ele.text('');
            var timer = setInterval(function () {
                $ele.text(str.substring(0, progress++) + ((progress & 1) && progress < str.length ? '_' : ''));
                if (progress >= str.length) clearInterval(timer);
            }, speed);
        });
        return this;
    };

    $.fn.unscramble = function (speed, reveal) {
        this.each(function () {
            var $ele = $(this), str = $ele.text(), replace = /[^\s]/,
                state = [], choose = [], random = randomAlphaNum;

            for (var i = 0; i < str.length; i++) {
                if (str.charAt(i).match(replace)) {
                    state.push(random());
                    choose.push(i);
                } else {
                    state.push(str.charAt(i));
                }
            }

            shuffle(choose);
            $ele.text(state.join(''));

            var timer = setInterval(function () {
                var i, r = reveal;
                while (r-- && choose.length) {
                    i = choose.pop();
                    state[i] = str.charAt(i);
                }
                for (i = 0; i < choose.length; i++) state[choose[i]] = random();
                $ele.text(state.join(''));
                if (choose.length == 0) clearInterval(timer);
            }, speed);
        });
        return this;
    };

})(jQuery);

// JQUERY.INVIEW.JS *********************************************************************************************************************

/**
 * author Christopher Blum
 *    - based on the idea of Remy Sharp, http://remysharp.com/2009/01/26/element-in-view-event-plugin/
 *    - forked from http://github.com/zuk/jquery.inview/
 */
(function ($) {
    var inviewObjects = {}, viewportSize, viewportOffset,
        d = document, w = window, documentElement = d.documentElement, expando = $.expando, timer;

    $.event.special.inview = {
        add: function (data) {
            inviewObjects[data.guid + "-" + this[expando]] = {data: data, $element: $(this)};

            // Use setInterval in order to also make sure this captures elements within
            // "overflow:scroll" elements or elements that appeared in the dom tree due to
            // dom manipulation and reflow
            // old: $(window).scroll(checkInView);
            //
            // By the way, iOS (iPad, iPhone, ...) seems to not execute, or at least delays
            // intervals while the user scrolls. Therefore the inview event might fire a bit late there
            // 
            // Don't waste cycles with an interval until we get at least one element that
            // has bound to the inview event.  
            if (!timer && !$.isEmptyObject(inviewObjects)) {
                timer = setInterval(checkInView, 250);
            }
        },

        remove: function (data) {
            try {
                delete inviewObjects[data.guid + "-" + this[expando]];
            } catch (e) {
            }

            // Clear interval when we no longer have any elements listening
            if ($.isEmptyObject(inviewObjects)) {
                clearInterval(timer);
                timer = null;
            }
        }
    };

    function getViewportSize() {
        var mode, domObject, size = {height: w.innerHeight, width: w.innerWidth};

        // if this is correct then return it. iPad has compat Mode, so will
        // go into check clientHeight/clientWidth (which has the wrong value).
        if (!size.height) {
            mode = d.compatMode;
            if (mode || !$.support.boxModel) { // IE, Gecko
                domObject = mode === 'CSS1Compat' ?
                    documentElement : // Standards
                    d.body; // Quirks
                size = {
                    height: domObject.clientHeight,
                    width: domObject.clientWidth
                };
            }
        }

        return size;
    }

    function getViewportOffset() {
        return {
            top: w.pageYOffset || documentElement.scrollTop || d.body.scrollTop,
            left: w.pageXOffset || documentElement.scrollLeft || d.body.scrollLeft
        };
    }

    function checkInView() {
        var $elements = $(), elementsLength, i = 0;

        $.each(inviewObjects, function (i, inviewObject) {
            var selector = inviewObject.data.selector,
                $element = inviewObject.$element;
            $elements = $elements.add(selector ? $element.find(selector) : $element);
        });

        elementsLength = $elements.length;
        if (elementsLength) {
            viewportSize = viewportSize || getViewportSize();
            viewportOffset = viewportOffset || getViewportOffset();

            for (; i < elementsLength; i++) {
                // Ignore elements that are not in the DOM tree
                if (!$.contains(documentElement, $elements[i])) {
                    continue;
                }

                var $element = $($elements[i]),
                    elementSize = {height: $element.height(), width: $element.width()},
                    elementOffset = $element.offset(),
                    inView = $element.data('inview'),
                    visiblePartX,
                    visiblePartY,
                    visiblePartsMerged;

                // Don't ask me why because I haven't figured out yet:
                // viewportOffset and viewportSize are sometimes suddenly null in Firefox 5.
                // Even though it sounds weird:
                // It seems that the execution of this function is interferred by the onresize/onscroll event
                // where viewportOffset and viewportSize are unset
                if (!viewportOffset || !viewportSize) {
                    return;
                }

                if (elementOffset.top + elementSize.height > viewportOffset.top &&
                    elementOffset.top < viewportOffset.top + viewportSize.height &&
                    elementOffset.left + elementSize.width > viewportOffset.left &&
                    elementOffset.left < viewportOffset.left + viewportSize.width) {
                    visiblePartX = (viewportOffset.left > elementOffset.left ?
                        'right' : (viewportOffset.left + viewportSize.width) < (elementOffset.left + elementSize.width) ?
                            'left' : 'both');
                    visiblePartY = (viewportOffset.top > elementOffset.top ?
                        'bottom' : (viewportOffset.top + viewportSize.height) < (elementOffset.top + elementSize.height) ?
                            'top' : 'both');
                    visiblePartsMerged = visiblePartX + "-" + visiblePartY;
                    if (!inView || inView !== visiblePartsMerged) {
                        $element.data('inview', visiblePartsMerged).trigger('inview', [true, visiblePartX, visiblePartY]);
                    }
                } else if (inView) {
                    $element.data('inview', false).trigger('inview', [false]);
                }
            }
        }
    }

    $(w).bind("scroll resize scrollstop", function () {
        viewportSize = viewportOffset = null;
    });

    // IE < 9 scrolls to focused elements without firing the "scroll" event
    if (!documentElement.addEventListener && documentElement.attachEvent) {
        documentElement.attachEvent("onfocusin", function () {
            viewportOffset = null;
        });
    }
})(jQuery);

// JJMENU.JS ****************************************************************************************************************************

/* Heavily modified, based on jjmenu 1.1.2 by Jacek Jursza (okhan.pl@gmail.com)
 * http://jursza.net/dev/jjmenu/
 *  
 * copyright (c) 2009 Jacek Jursza (http://jursza.net/)
 * licence MIT [http://www.opensource.org/licenses/mit-license.php]    
 */

(function ($) {

    // The element that opened the currently-shown menu, so keyboard close paths
    // (Escape/Tab) and the click-outside handler below can return focus to it -
    // otherwise focus is dropped to <body> and a keyboard user loses their place.
    var _jjmenuInvoker = null;

    function closeMenu(restoreFocus) {
        $("div[id^=jjmenu]").remove();
        if (restoreFocus && _jjmenuInvoker) _jjmenuInvoker.focus();
        _jjmenuInvoker = null;
    }

    $(document).click(function (event) {
        if (event.button != 2) closeMenu(false);
    });

    $.fn.jjmenu = function (param) {
        this.click(function (event) {
            event.preventDefault();
            event.stopPropagation();
            $(this).jjmenu_popup(param);
            return false;
        });
    };

    $.fn.jjmenu_popup = function (param) {
        var el = this;
        _jjmenuInvoker = el.get(0);

        if (typeof param === "undefined") {
            var verbs = el.data("verbs");
            if (!verbs) {
                // No live verb data for this element yet (or it was never made
                // available server-side) - nothing to show, so bail out rather
                // than crashing on an undefined verb list.
                return;
            }
            // An object pane's link gives the name its commands use, which its text might not be
            var text = el.attr("data-elementname") || el.html();
            var elementId = el.data("elementid");
            param = buildMenuOptions(verbs, text, elementId);
        }

        $("div[id^=jjmenu_main]").remove();

        var m = document.createElement('div');
        var ms = document.createElement('span');
        $(m).append(ms);

        m.className = "jjmenu";
        m.id = "jjmenu_main";
        m.setAttribute("role", "menu");
        $(m).css({display: 'none'});
        $(document.body).append(m);

        positionMenu();

        for (var i in param) {
            putItem(param[i]);
        }

        checkPosition();
        showMenu();
        $(ms).children().first().trigger("focus");

        function positionMenu() {
            var pos = $(el).offset();
            var t = pos.top;
            var l = pos.left;
            $(m).css({position: "absolute", top: t + "px", left: l + "px"});
        }

        function checkPosition() {

            var isHidden = $(m).css("display") == "none";
            if (isHidden) $(m).show();

            var positionTop = $(m).offset().top;
            var positionLeft = $(m).offset().left;
            if (isHidden) $(m).hide();

            var xPos = positionTop - $(window).scrollTop();

            $(m).css({left: "0px"});
            var menuHeight = $(m).outerHeight();
            var menuWidth = $(m).outerWidth();
            $(m).css({left: positionLeft + "px"});

            var nleft = positionLeft;
            if (positionLeft + menuWidth > $(window).width()) {
                nleft = $(window).width() - menuWidth;
            }

            var spaceBottom = true;

            if (xPos + menuHeight + $(el).outerHeight() > $(window).height()) {
                spaceBottom = false;
            }

            var spaceTop = true;

            if (positionTop - menuHeight < 0) {
                spaceTop = false;
            }

            var ntop;

            if (!spaceBottom && spaceTop) {
                // top orientation
                ntop = parseInt(positionTop, 10) - parseInt(menuHeight, 10);
                $(m).addClass("topOriented");

            } else {
                // bottom orientation
                $(m).addClass("bottomOriented");
                positionTop = positionTop + $(el).outerHeight();
                ntop = parseInt(positionTop, 10);
            }

            $(m).css({"top": ntop + "px", "left": nleft + "px"});
        }

        function showMenu() {
            var speed = 100;
            $(m).fadeIn(speed);
        }

        function activateItem(item, n) {
            closeMenu(false);
            n.action.callback(n.title);
        }

        function moveFocus(fromItem, delta) {
            var items = $(ms).children().get();
            var index = items.indexOf(fromItem);
            var next = items[(index + delta + items.length) % items.length];
            $(next).trigger("focus");
        }

        function putItem(n) {
            var item = document.createElement('div');
            item.className = "jj_menu_item";
            item.setAttribute("role", "menuitem");
            item.tabIndex = -1;

            $(item).hover(function () {
                    $(this).addClass("jj_menu_item_hover");
                },
                function () {
                    $(this).removeClass("jj_menu_item_hover");
                });

            $(item).on("focus", function () {
                $(this).addClass("jj_menu_item_hover");
            }).on("blur", function () {
                $(this).removeClass("jj_menu_item_hover");
            });

            $(item).click(function (event) {
                event.stopPropagation();
                activateItem(item, n);
            });

            $(item).on("keydown", function (event) {
                switch (event.key) {
                    case "ArrowDown":
                        event.preventDefault();
                        moveFocus(item, 1);
                        break;
                    case "ArrowUp":
                        event.preventDefault();
                        moveFocus(item, -1);
                        break;
                    case "Enter":
                    case " ":
                        event.preventDefault();
                        activateItem(item, n);
                        break;
                    case "Escape":
                        event.preventDefault();
                        event.stopPropagation();
                        closeMenu(true);
                        break;
                    case "Tab":
                        closeMenu(true);
                        break;
                }
            });

            var span = document.createElement('span');
            $(item).append(span);

            $(span).html(n.title);
            $(ms).append(item);
        }
    }

})(jQuery);

function whereAmI() {
    ASLEvent("WhereAmI", platform);
}

var platform = "desktop";

// Runs axe-core on a page once its animations and transitions have finished, and returns the
// violations as plain objects ({ id, impact, help, nodes: [{ target, failureSummary, message }] }),
// where message is the first of axe's messages on why the node fails.
//
// axe measures colours as they are when it runs, so an element part-way through a fade-in (the
// player's More below button, #3446) has its text part-transparent and fails color-contrast.
// So this waits for every finite animation to finish first. Something can also start animating
// while axe runs (the output overflowing once the map has drawn, say), so if any animation or
// transition starts during the run, it waits again and runs axe again.
//
// The page must already have axe loaded (page.addScriptTag({ path: axePath })).
// `context` is what axe audits: a CSS selector, an axe context object, or null for the whole page.

export const WCAG_AA = { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } };

export function runAxe(page, context = null, options = WCAG_AA) {
    return page.evaluate(async ({ context, options }) => {
        const settle = () => Promise.allSettled(document.getAnimations()
            .filter((a) => a.effect?.getTiming().iterations !== Infinity)
            .map((a) => a.finished));
        const events = ['animationstart', 'transitionstart'];
        for (let attempt = 0; attempt < 5; attempt++) {
            await settle();
            let moved = false;
            const mark = () => { moved = true; };
            for (const e of events) document.addEventListener(e, mark, true);
            let result;
            try {
                result = await window.axe.run(context ?? document, options);
            } finally {
                for (const e of events) document.removeEventListener(e, mark, true);
            }
            if (!moved) {
                return result.violations.map((v) => ({
                    id: v.id,
                    impact: v.impact,
                    help: v.help,
                    nodes: v.nodes.map((n) => ({ target: n.target, failureSummary: n.failureSummary ?? '', message: n.any[0]?.message ?? '' })),
                }));
            }
        }
        throw new Error('axe: animations kept starting while it ran, 5 times in a row');
    }, { context, options });
}

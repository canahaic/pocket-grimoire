/**
 * App shell: shows one "view" (Setup, Grimoire, Night, Info, More) at a time
 * and drives the bottom navigation.
 *
 * Each view is made of one or more `.app-section[data-view]` elements. Most of
 * them are the original `<details>` sections, so the rest of the code keeps
 * working exactly as before: a section in the visible view is always open, and
 * hidden views stay laid out (just clipped), so the grimoire can still measure
 * itself while another view is on screen.
 */
import Observer from "../classes/Observer.js";
import {
    lookup,
    lookupOne
} from "../utils/elements.js";

const STORAGE_KEY = "pg-app-view";
const DEFAULT_VIEW = "setup";

const app = lookupOne("#app");
const sections = lookup(".app-section[data-view]");
const navButtons = lookup("[data-view-target]");
const views = new Set(sections.map(({ dataset }) => dataset.view));
const scrollPositions = Object.create(null);

let activeView = null;

function readStoredView() {

    try {
        return window.localStorage.getItem(STORAGE_KEY);
    } catch (ignore) {
        return null;
    }

}

function storeView(view) {

    try {
        window.localStorage.setItem(STORAGE_KEY, view);
    } catch (ignore) {
        // Private mode or storage full - the view simply won't be remembered.
    }

}

function isDetails(element) {
    return element.tagName === "DETAILS";
}

function updatePad() {

    const pad = lookupOne(".js--pad")?.pad;

    if (pad && typeof pad.updateDimensions === "function") {
        pad.updateDimensions();
    }

}

/**
 * Shows the given view and hides the others.
 *
 * @param {String} view
 *        ID of the view to show.
 * @param {Object} [options]
 * @param {Boolean} [options.restoreScroll=true]
 *        Whether to return to where the user had scrolled in that view.
 */
export function showView(view, { restoreScroll = true } = {}) {

    if (!views.has(view)) {
        view = DEFAULT_VIEW;
    }

    if (activeView) {
        scrollPositions[activeView] = window.scrollY;
    }

    const previous = activeView;
    activeView = view;
    app.dataset.view = view;

    sections.forEach((section) => {

        const isActive = section.dataset.view === view;

        section.classList.toggle("is-active", isActive);

        if (isActive && isDetails(section) && !section.open) {
            section.open = true;
        }

    });

    navButtons.forEach((button) => {

        const isActive = button.dataset.viewTarget === view;

        button.setAttribute("aria-pressed", String(isActive));
        button.classList.toggle("is-active", isActive);

        if (isActive) {
            button.setAttribute("aria-current", "page");
        } else {
            button.removeAttribute("aria-current");
        }

    });

    window.scrollTo(0, restoreScroll ? (scrollPositions[view] || 0) : 0);

    if (view === "grimoire") {
        window.requestAnimationFrame(updatePad);
    }

    if (previous !== view) {
        storeView(view);
        app.dispatchEvent(new CustomEvent("app-view-change", {
            bubbles: true,
            detail: { view, previous }
        }));
    }

}

// The section headings are titles in the app shell, not toggles.
sections.forEach((section) => {

    if (!isDetails(section)) {
        return;
    }

    const summary = section.querySelector(":scope > summary");

    if (summary) {
        summary.tabIndex = -1;
        summary.addEventListener("click", (event) => event.preventDefault());
    }

});

// Something else may close a section (restoring the saved state, clearing the
// cache etc.). Keep the sections of the visible view open.
document.addEventListener("toggle", ({ target }) => {

    if (
        target instanceof HTMLDetailsElement
        && target.classList.contains("app-section")
        && target.dataset.view === activeView
        && !target.open
    ) {
        target.open = true;
    }

}, true);

navButtons.forEach((button) => {

    button.addEventListener("click", () => {

        const view = button.dataset.viewTarget;

        if (view === activeView) {
            // Tapping the current tab again goes back to the top.
            window.scrollTo({ top: 0, behavior: "smooth" });
            return;
        }

        showView(view);

    });

});

// Go to the grimoire after "Add all" puts every token on the pad.
const gameObserver = Observer.create("game");

gameObserver.on("character-draw", ({ detail }) => {

    if (detail.isShowAll) {
        showView("grimoire", { restoreScroll: false });
    }

});

// Show the name of the loaded script in the top bar.
const scriptName = lookupOne("#app-script-name");

gameObserver.on("characters-selected", ({ detail }) => {

    const name = String(detail?.meta?.name || "").trim();

    scriptName.textContent = name;
    scriptName.hidden = !name;
    scriptName.title = name;

});

// Night order: "First night" / "Other nights" tabs on top of the swipeable
// carousel. The carousel and its hidden checkbox remain the source of truth.
const nightTabs = lookup("[data-night-tab]");
const nightCarousel = lookupOne(".js--night-order--carousel");
const nightCheckbox = lookupOne("#night-order-swiped");

function syncNightTabs() {

    const width = nightCarousel.clientWidth || 1;
    const index = Math.round(Math.abs(nightCarousel.scrollLeft) / width);

    nightTabs.forEach((tab) => {
        const isActive = Number(tab.dataset.nightTab) === index;
        tab.setAttribute("aria-selected", String(isActive));
        tab.classList.toggle("is-active", isActive);
    });

}

if (nightCarousel && nightCheckbox) {

    nightTabs.forEach((tab) => {

        tab.addEventListener("click", () => {

            nightCheckbox.checked = tab.dataset.nightTab === "1";
            nightCheckbox.dispatchEvent(new Event("input", { bubbles: true }));
            nightCheckbox.dispatchEvent(new Event("change", { bubbles: true }));
            syncNightTabs();

        });

    });

    nightCarousel.addEventListener("scroll", () => {
        window.requestAnimationFrame(syncNightTabs);
    }, { passive: true });

    nightCheckbox.addEventListener("input", () => {
        window.requestAnimationFrame(syncNightTabs);
    });

    app.addEventListener("app-view-change", ({ detail }) => {

        if (detail.view === "night") {
            // The carousel had no width while hidden.
            nightCarousel.scrollLeft = (
                nightCheckbox.checked
                ? nightCarousel.parentElement.offsetWidth
                : 0
            ) * (document.dir === "rtl" ? -1 : 1);
            syncNightTabs();
        }

    });

}

showView(readStoredView() || DEFAULT_VIEW, { restoreScroll: false });
syncNightTabs();

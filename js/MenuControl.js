function Display(target, source, callback, currentElement) {
    const section = document.getElementById(source);
    if (!section) {
        return;
    }

    document.querySelectorAll(".page-section").forEach((item) => {
        item.hidden = item !== section;
    });
    if (callback && currentElement) {
        callback(currentElement);
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
}

function SwitchHeader(currentElement) {
    document.querySelectorAll("#navbar a").forEach((item) => item.classList.remove("active"));
    currentElement.classList.add("active");
}

window.addEventListener("DOMContentLoaded", () => {
    const sectionName = window.location.hash.slice(1) || "home";
    const navigationLink = document.querySelector(`#navbar a[href="#${sectionName}"]`);
    Display("DisplayArea", sectionName, SwitchHeader, navigationLink);
    loadCredits();
    document.getElementById("credits-sort")?.addEventListener("change", () => loadCredits());
});

async function loadCredits() {
    try {
        const response = await fetch("data/credits.json");
        if (!response.ok) {
            throw new Error("Credits data could not be loaded.");
        }

        const data = await response.json();
        if (!Array.isArray(data.credits)) {
            throw new Error("Credits data is invalid.");
        }

        if (data.credits.length === 0) {
            throw new Error("Credits data is empty.");
        }

        renderCredits("credits-list", data.credits);
    } catch (error) {
        console.error("Credits data could not be loaded.", error);
        const container = document.getElementById("credits-grid");
        if (container) {
            const card = document.createElement("article");
            card.className = "card";
            const heading = document.createElement("h3");
            const message = document.createElement("p");
            heading.textContent = "Credits data unavailable";
            message.textContent = "Open the site through a web server or GitHub Pages to load data/credits.json.";
            card.append(heading, message);
            container.replaceChildren(card);
        }
    }
}

function renderCredits(listId, credits) {
    const list = document.getElementById(listId);
    if (!list) {
        return;
    }

    const orderedCredits = [...credits].sort((left, right) => {
        const yearDifference = Number(right.year) - Number(left.year);
        if (yearDifference !== 0) {
            return yearDifference;
        }

        return String(left.title ?? "").localeCompare(String(right.title ?? ""));
    });

    list.replaceChildren();
    const sortMode = document.getElementById("credits-sort")?.value ?? "release";
    if (sortMode === "work") {
        renderCreditsByWorkPeriod(list, orderedCredits);
        return;
    }

    orderedCredits.forEach((credit) => appendCredit(list, credit));
}

function renderCreditsByWorkPeriod(list, credits) {
    const studios = new Map();
    credits.forEach((credit) => {
        const studio = typeof credit.studio === "string" && credit.studio.trim()
            ? credit.studio.trim()
            : "Studio not yet specified";
        const group = studios.get(studio) ?? [];
        group.push(credit);
        studios.set(studio, group);
    });

    [...studios.entries()]
        .sort((left, right) => getLatestWorkPeriod(right[1]).localeCompare(getLatestWorkPeriod(left[1])) || left[0].localeCompare(right[0]))
        .forEach(([studio, studioCredits]) => {
            const heading = document.createElement("li");
            heading.className = "credit-studio-heading";
            heading.textContent = studio;
            list.append(heading);

            studioCredits
                .sort(compareWorkPeriods)
                .forEach((credit) => appendCredit(list, credit, true));
        });
}

function compareWorkPeriods(left, right) {
    const leftDate = getWorkPeriodSortValue(left);
    const rightDate = getWorkPeriodSortValue(right);
    return rightDate.localeCompare(leftDate) || Number(right.year) - Number(left.year);
}

function getWorkPeriodSortValue(credit) {
    const period = credit.workPeriod;
    if (!period || typeof period !== "object") {
        return "";
    }

    return String(period.end || period.start || "");
}

function getLatestWorkPeriod(credits) {
    return credits.reduce((latest, credit) => {
        const workPeriod = getWorkPeriodSortValue(credit);
        return workPeriod > latest ? workPeriod : latest;
    }, "");
}

function appendCredit(list, credit, includeWorkPeriod = false) {
    const item = document.createElement("li");
    const title = document.createElement("strong");
    const details = document.createElement("span");
    title.textContent = typeof credit.title === "string" ? credit.title : "Untitled credit";
    details.textContent = [credit.role, credit.year, credit.platform].filter(Boolean).join(" · ");
    item.append(title, details);

    if (includeWorkPeriod) {
        const workPeriod = getWorkPeriodLabel(credit);
        if (workPeriod) {
            const workPeriodText = document.createElement("span");
            workPeriodText.textContent = `Worked: ${workPeriod}`;
            item.append(workPeriodText);
        }
    }

    if (credit.category) {
        const category = document.createElement("span");
        category.className = "credit-category";
        category.textContent = credit.category;
        item.append(category);
    }

    if (credit.description) {
        const description = document.createElement("span");
        description.className = "credit-description";
        description.textContent = String(credit.description).replace(/<br\s*\/?>/gi, "\n");
        item.append(description);
    }

    list.append(item);
}

function getWorkPeriodLabel(credit) {
    const period = credit.workPeriod;
    if (!period || typeof period !== "object") {
        return "";
    }

    return [period.start, period.end].filter(Boolean).join(" – ");
}

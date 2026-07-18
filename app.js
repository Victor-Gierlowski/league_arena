const STORAGE_KEY = "league-arena-done-champions";

const todoList = document.getElementById("todo-list");
const doneList = document.getElementById("done-list");
const todoCount = document.getElementById("todo-count");
const doneCount = document.getElementById("done-count");
const searchInput = document.getElementById("champion-search");

function loadDoneIds() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return new Set(raw ? JSON.parse(raw) : []);
  } catch {
    return new Set();
  }
}

function saveDoneIds(doneIds) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify([...doneIds]));
}

function normalizeChampions(payload) {
  if (!payload) return [];

  if (Array.isArray(payload)) {
    return payload;
  }

  if (Array.isArray(payload.champions)) {
    return payload.champions;
  }

  if (payload.data && typeof payload.data === "object") {
    const version = payload.version || "";
    return Object.values(payload.data)
      .map((champion) => {
        const image = champion.image || {};
        const imageName = image.full || "";
        const icon = version && imageName
          ? `https://ddragon.leagueoflegends.com/cdn/${version}/img/champion/${imageName}`
          : champion.icon || "";

        return {
          id: champion.id || champion.name || "",
          key: champion.key || "",
          name: champion.name || champion.id || "",
          title: champion.title || "",
          icon,
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  return [];
}

let doneIds = loadDoneIds();
let champions = [];

function createCard(champion, isDone) {
  const button = document.createElement("button");
  button.className = `champion-card ${isDone ? "done" : ""}`;
  button.type = "button";

  button.innerHTML = `
    <img src="${champion.icon}" alt="${champion.name}" loading="lazy" />
    <span class="meta">
      <strong>${champion.name}</strong>
      <span>${champion.title || "Champion"}</span>
    </span>
  `;

  button.addEventListener("click", () => {
    const next = new Set(doneIds);

    if (next.has(champion.id)) {
      next.delete(champion.id);
    } else {
      next.add(champion.id);
    }

    doneIds = next;
    saveDoneIds(doneIds);
    render(champions);
  });

  return button;
}

function getFilteredChampions(championsList) {
  const query = (searchInput?.value || "").trim().toLowerCase();

  if (!query) {
    return championsList;
  }

  return championsList.filter((champion) => {
    const haystack = `${champion.name} ${champion.title || ""}`.toLowerCase();
    return haystack.includes(query);
  });
}

async function loadChampions() {
  const response = await fetch("./data/champions.json");
  if (!response.ok) throw new Error("champions.json not found");

  const data = await response.json();
  return normalizeChampions(data);
}

function render(championsList) {
  const filtered = getFilteredChampions(championsList);
  const todo = filtered.filter((champion) => !doneIds.has(champion.id));
  const done = filtered.filter((champion) => doneIds.has(champion.id));

  todoList.innerHTML = "";
  doneList.innerHTML = "";

  if (todo.length === 0) {
    todoList.innerHTML = filtered.length === 0
      ? '<div class="empty">Aucun résultat pour cette recherche.</div>'
      : '<div class="empty">Aucun champion à faire.</div>';
  } else {
    todo.forEach((champion) => todoList.appendChild(createCard(champion, false)));
  }

  if (done.length === 0) {
    doneList.innerHTML = filtered.length === 0
      ? '<div class="empty">Aucun résultat pour cette recherche.</div>'
      : '<div class="empty">Aucun champion fait.</div>';
  } else {
    done.forEach((champion) => doneList.appendChild(createCard(champion, true)));
  }

  todoCount.textContent = `${todo.length} champion(s)`;
  doneCount.textContent = `${done.length} champion(s)`;
}

searchInput?.addEventListener("input", () => {
  render(champions);
});

(async function init() {
  try {
    champions = await loadChampions();

    if (!champions.length) {
      todoList.innerHTML = '<div class="empty">Aucun champion chargé. Vérifiez data/champions.json.</div>';
      doneList.innerHTML = '<div class="empty">Aucun champion chargé. Vérifiez data/champions.json.</div>';
      return;
    }

    render(champions);
  } catch (error) {
    console.error(error);
    todoList.innerHTML = '<div class="empty">Impossible de charger data/champions.json.</div>';
    doneList.innerHTML = '<div class="empty">Vérifiez que le fichier existe.</div>';
  }
})();
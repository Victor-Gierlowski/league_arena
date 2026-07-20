const STORAGE_KEY = "league-arena-done-champions";
const SETTINGS_KEY = "league-arena-settings";

const todoList = document.getElementById("todo-list");
const doneList = document.getElementById("done-list");
const todoCount = document.getElementById("todo-count");
const doneCount = document.getElementById("done-count");
const searchInput = document.getElementById("champion-search");

const settingsToggle = document.getElementById("settings-toggle");
const settingsPanel = document.getElementById("settings-panel");
const zoomSlider = document.getElementById("zoom-slider");
const zoomValue = document.getElementById("zoom-value");
const themeToggle = document.getElementById("theme-toggle");
const titleToggle = document.getElementById("title-toggle");
const anvilsToggle = document.getElementById("anvils-toggle"); // NOUVEAU
const importExportArea = document.getElementById("import-export-area");
const exportListBtn = document.getElementById("export-list-btn");
const importListBtn = document.getElementById("import-list-btn");
const pinnedAnvilsContainer = document.getElementById("pinned-anvils-container"); // NOUVEAU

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

function loadSettings() {
  try {
    return {
      zoom: 1,
      showTitle: true,
      theme: "dark",
      pinAnvils: true, // NOUVEAU
      ...(JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}"))
    };
  } catch {
    return {
      zoom: 1,
      showTitle: true,
      theme: "dark",
      pinAnvils: true
    };
  }
}

function saveSettings(settings) {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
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

function getLayout(zoomValue, showTitle) {
  const zoom = Math.min(1.5, Math.max(0.6, Number(zoomValue) || 1));

  if (zoom >= 1.3) {
    return {
      columns: 1,
      showTitle: showTitle !== false
    };
  }

  const baseCardWidth = 180;
  const cardWidth = baseCardWidth * zoom;
  const columns = Math.max(1, Math.min(4, Math.floor(900 / cardWidth)));

  return {
    columns,
    showTitle: showTitle !== false
  };
}

function applySettingsUI(settingsValue) {
  const layout = getLayout(settingsValue.zoom || 1, settingsValue.showTitle);

  document.documentElement.dataset.theme = settingsValue.theme || "dark";
  document.documentElement.style.setProperty("--card-scale", String(settingsValue.zoom || 1));
  document.documentElement.style.setProperty("--card-gap", `${8 + (settingsValue.zoom - 1) * 4}px`);
  document.documentElement.style.setProperty("--panel-padding", `${16 + (settingsValue.zoom - 1) * 4}px`);
  document.documentElement.style.setProperty("--list-columns", String(layout.columns));

  const baseWidth = settingsValue.showTitle === false ? 110 : 210;
  document.documentElement.style.setProperty("--card-base-width", `${baseWidth}px`);

  zoomSlider.value = settingsValue.zoom || 1;
  zoomValue.textContent = `${Math.round((settingsValue.zoom || 1) * 100)}%`;

  if (titleToggle) {
    titleToggle.textContent = settingsValue.showTitle === false ? "Titre: OFF" : "Titre: ON";
    titleToggle.classList.toggle("active", settingsValue.showTitle !== false);
  }

  if (anvilsToggle) {
    anvilsToggle.textContent = settingsValue.pinAnvils === false ? "En haut: OFF" : "En haut: ON";
    anvilsToggle.classList.toggle("active", settingsValue.pinAnvils !== false);
  }

  themeToggle.textContent = settingsValue.theme === "light" ? "Mode nuit" : "Jour / Nuit";
}

let doneIds = loadDoneIds();
let champions = [];
let settings = loadSettings();

// Variables globales pour le LCU
const liveBadge = document.getElementById("live-badge");
let liveAvailableIds = null;
let liveAnvilIds = new Set();
let lcuState = "offline"; // "offline" | "waiting" | "live"

function createCard(champion, isDone) {
  const layout = getLayout(settings.zoom || 1, settings.showTitle);
  const button = document.createElement("button");
  
  const hasAnvil = liveAnvilIds.has(String(champion.key));
  
  button.className = `champion-card ${isDone ? "done" : ""} ${layout.showTitle ? "" : "compact"} ${hasAnvil ? "has-anvil" : ""}`;
  button.type = "button";

  if (layout.showTitle) {
    button.innerHTML = `
      <img src="${champion.icon}" alt="${champion.name}" loading="lazy" />
      <span class="meta">
        <strong>${champion.name}</strong>
        <span>${champion.title || "Champion"}</span>
      </span>
    `;
  } else {
    button.innerHTML = `
      <img src="${champion.icon}" alt="${champion.name}" loading="lazy" />
      <span class="meta">
        <strong>${champion.name}</strong>
      </span>
    `;
  }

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
  let filtered = getFilteredChampions(championsList);

  if (lcuState === "live" && liveAvailableIds) {
    filtered = filtered.filter((champion) => liveAvailableIds.has(champion.key));
  }

  const todo = [];
  const done = [];
  const pinnedTodo = [];
  const pinnedDone = [];

  // Séparation dynamique : grilles classiques VS zone épinglée
  filtered.forEach((champion) => {
    const isDone = doneIds.has(champion.id);
    const isAnvil = liveAnvilIds.has(String(champion.key));
    const pinEnabled = settings.pinAnvils !== false;

    if (pinEnabled && lcuState === "live" && isAnvil) {
      if (isDone) {
        pinnedDone.push(champion);
      } else {
        pinnedTodo.push(champion);
      }
    } else {
      if (isDone) {
        done.push(champion);
      } else {
        todo.push(champion);
      }
    }
  });

  // --- RENDU DES ENCLUMES ÉPINGLÉES ---
  if (pinnedAnvilsContainer) {
    pinnedAnvilsContainer.innerHTML = "";
    if (pinnedTodo.length > 0 || pinnedDone.length > 0) {
      pinnedAnvilsContainer.hidden = false;
      // On affiche les 'à faire' en premier
      pinnedTodo.forEach(champion => pinnedAnvilsContainer.appendChild(createCard(champion, false)));
      // Puis les 'faits' à la fin avec le style spécifique
      pinnedDone.forEach(champion => {
        const card = createCard(champion, true);
        card.classList.add("pinned-done");
        pinnedAnvilsContainer.appendChild(card);
      });
    } else {
      pinnedAnvilsContainer.hidden = true;
    }
  }

  // --- RENDU DES LISTES CLASSIQUES ---
  todoList.innerHTML = "";
  doneList.innerHTML = "";
  
  const totalTodo = todo.length + pinnedTodo.length;

  if (todo.length === 0) {
    if (lcuState === "live" && filtered.length > 0 && totalTodo === 0) {
      todoList.innerHTML = '<div class="empty" style="color: #fbbf24; border-color: #fbbf24; background: rgba(251, 191, 36, 0.1);">Tous vos champions "À faire" sont bannis ou pris !<br><br>Choisissez-en un "Fait" ou prenez l\'aléatoire.</div>';
    } else if (todo.length === 0 && totalTodo > 0) {
      todoList.innerHTML = '<div class="empty">Tous vos champions à faire sont dans les enclumes en haut !</div>';
    } else {
      todoList.innerHTML = filtered.length === 0
        ? '<div class="empty">Aucun résultat pour cette recherche.</div>'
        : '<div class="empty">Aucun champion à faire.</div>';
    }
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

  // Mise à jour des compteurs (ils incluent les épinglés)
  todoCount.textContent = `${totalTodo} champion(s)`;
  doneCount.textContent = `${done.length + pinnedDone.length} champion(s)`;
}

function normalizeName(value) {
  return (value || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function exportCheckedChampions() {
  const names = champions
    .filter((champion) => doneIds.has(champion.id))
    .map((champion) => champion.name)
    .join("\n");

  importExportArea.value = names;

  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(names).then(() => {
      exportListBtn.textContent = "Copié !";
      setTimeout(() => { exportListBtn.textContent = "Exporter"; }, 1200);
    });
  } else {
    importExportArea.select();
    document.execCommand("copy");
    exportListBtn.textContent = "Copié !";
    setTimeout(() => { exportListBtn.textContent = "Exporter"; }, 1200);
  }
}

function importCheckedChampions() {
  const lines = importExportArea.value.split(/\n+/).map((line) => line.trim()).filter(Boolean);
  const names = new Map(champions.map((champion) => [normalizeName(champion.name), champion.id]));
  const next = new Set(doneIds);

  lines.forEach((line) => {
    const match = names.get(normalizeName(line));
    if (match) next.add(match);
  });

  doneIds = next;
  saveDoneIds(doneIds);
  render(champions);
  importListBtn.textContent = "Importé";
  setTimeout(() => { importListBtn.textContent = "Importer"; }, 1200);
}

searchInput?.addEventListener("input", () => { render(champions); });

settingsToggle?.addEventListener("click", () => {
  const isOpen = settingsPanel.hidden;
  settingsPanel.hidden = !isOpen;
  settingsToggle.setAttribute("aria-expanded", String(isOpen));
});

zoomSlider?.addEventListener("input", () => {
  settings.zoom = Number(zoomSlider.value);
  saveSettings(settings);
  applySettingsUI(settings);
  render(champions);
});

titleToggle?.addEventListener("click", () => {
  settings.showTitle = settings.showTitle === false ? true : false;
  saveSettings(settings);
  applySettingsUI(settings);
  render(champions);
});

anvilsToggle?.addEventListener("click", () => {
  settings.pinAnvils = settings.pinAnvils === false ? true : false;
  saveSettings(settings);
  applySettingsUI(settings);
  render(champions);
});

themeToggle?.addEventListener("click", () => {
  settings.theme = settings.theme === "light" ? "dark" : "light";
  saveSettings(settings);
  applySettingsUI(settings);
});

exportListBtn?.addEventListener("click", exportCheckedChampions);
importListBtn?.addEventListener("click", importCheckedChampions);

(async function init() {
  applySettingsUI(settings);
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

// ==========================================
// --- LOGIQUE LIVE (LCU API POLL) ---
// ==========================================

async function pollLcu() {
  try {
    const [champsRes, anvilsRes] = await Promise.all([
        fetch("http://127.0.0.1:5000/api/available-champions").catch(() => null),
        fetch("http://127.0.0.1:5000/api/anvils").catch(() => null)
    ]);
    
    if (champsRes && champsRes.ok) {
      const data = await champsRes.json();
      liveAvailableIds = new Set(data.map(String));
      
      if (anvilsRes && anvilsRes.ok) {
          const anvilData = await anvilsRes.json();
          liveAnvilIds = new Set(anvilData.map(String));
      } else {
          liveAnvilIds.clear();
      }

      if (lcuState !== "live") {
        lcuState = "live";
        liveBadge.textContent = "🟢 En Champ Select";
        liveBadge.className = "badge live";
      }
      render(champions);
    } else {
      if (lcuState !== "waiting") {
        lcuState = "waiting";
        liveBadge.textContent = "🟡 Serveur ON (Attente CS)";
        liveBadge.className = "badge waiting";
        liveAvailableIds = null;
        liveAnvilIds.clear();
        render(champions);
      }
    }
  } catch (e) {
    if (lcuState !== "offline") {
      lcuState = "offline";
      liveBadge.textContent = "🔴 Serveur OFF";
      liveBadge.className = "badge offline";
      liveAvailableIds = null;
      liveAnvilIds.clear();
      render(champions);
    }
  }
}

setInterval(pollLcu, 2000);
setTimeout(pollLcu, 500);
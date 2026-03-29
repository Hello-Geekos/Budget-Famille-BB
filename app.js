import { initializeApp } from "https://www.gstatic.com/firebasejs/10.11.0/firebase-app.js";
import {
  getAuth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.11.0/firebase-auth.js";
import {
  getFirestore,
  collection,
  addDoc,
  onSnapshot,
  doc,
  setDoc,
  deleteDoc,
  updateDoc
} from "https://www.gstatic.com/firebasejs/10.11.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyABEyHse5_vYpR-ba2X7VOqKjttYJE9URE",
  authDomain: "budget-famille-8e08d.firebaseapp.com",
  projectId: "budget-famille-8e08d",
  storageBucket: "budget-famille-8e08d.firebasestorage.app",
  messagingSenderId: "1028291709717",
  appId: "1:1028291709717:web:cdb053a9c20675b0a3f71c"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

const els = {
  month: document.getElementById("month"),
  period: document.getElementById("period"),
  balanceKpi: document.getElementById("balanceKpi"),
  balanceHint: document.getElementById("balanceHint"),
  weeklyKpi: document.getElementById("weeklyKpi"),
  savingKpi: document.getElementById("savingKpi"),
  upcomingKpi: document.getElementById("upcomingKpi"),
  incomeA: document.getElementById("incomeA"),
  incomeM: document.getElementById("incomeM"),
  incomeO: document.getElementById("incomeO"),
  savingGoal: document.getElementById("savingGoal"),
  email: document.getElementById("email"),
  password: document.getElementById("password"),
  signupBtn: document.getElementById("signupBtn"),
  loginBtn: document.getElementById("loginBtn"),
  authStatus: document.getElementById("authStatus"),
  quickAmount: document.getElementById("quickAmount"),
  quickLabel: document.getElementById("quickLabel"),
  quickCategory: document.getElementById("quickCategory"),
  quickDate: document.getElementById("quickDate"),
  quickRecurrence: document.getElementById("quickRecurrence"),
  quickEndMonth: document.getElementById("quickEndMonth"),
  quickAddBtn: document.getElementById("quickAddBtn"),
  simName: document.getElementById("simName"),
  simAmount: document.getElementById("simAmount"),
  simMonth: document.getElementById("simMonth"),
  simulateBtn: document.getElementById("simulateBtn"),
  simResult: document.getElementById("simResult"),
  timeline: document.getElementById("timeline"),
  timelineTitle: document.getElementById("timelineTitle"),
  monthlyExpensesEditor: document.getElementById("monthlyExpensesEditor"),
  monthlyExpensesList: document.getElementById("monthlyExpensesList"),
  addProjectBtn: document.getElementById("addProjectBtn"),
  projectName: document.getElementById("projectName"),
  projectAmount: document.getElementById("projectAmount"),
  projectMonth: document.getElementById("projectMonth"),
  projects: document.getElementById("projects"),
  splitBox: document.getElementById("splitBox"),
  alertsBox: document.getElementById("alertsBox"),
  categoryChart: document.getElementById("categoryChart"),
  projectionChart: document.getElementById("projectionChart")
};

let currentUser = null;
let expenses = [];
let projects = [];
let activeView = "today";
let categoryChart = null;
let projectionChart = null;
let unsubExpenses = null;
let unsubProjects = null;
let unsubMonth = null;

function nowMonth() { return new Date().toISOString().slice(0, 7); }
function todayDate() { return new Date().toISOString().slice(0, 10); }
function selectedMonth() { return els.month.value || nowMonth(); }
function euro(v) { return `${Math.round(v || 0)} €`; }
function expensesCol(uid) { return collection(db, "users", uid, "expenses"); }
function projectsCol(uid) { return collection(db, "users", uid, "projects"); }
function monthDoc(uid, month) { return doc(db, "users", uid, "months", month); }

function setDefaults() {
  const m = nowMonth();
  els.month.value = m;
  els.quickDate.value = todayDate();
  els.simMonth.value = m;
  els.projectMonth.value = m;
  els.quickEndMonth.value = "";
}
setDefaults();

function monthRange(endMonth, count) {
  const [year, month] = endMonth.split("-").map(Number);
  const months = [];
  for (let i = count - 1; i >= 0; i--) {
    const d = new Date(year, month - 1 - i, 1);
    months.push(d.toISOString().slice(0, 7));
  }
  return months;
}

function getIncome() {
  return {
    a: Number(els.incomeA.value) || 0,
    m: Number(els.incomeM.value) || 0,
    o: Number(els.incomeO.value) || 0,
    goal: Number(els.savingGoal.value) || 0
  };
}

async function saveIncome() {
  if (!currentUser) return;
  await setDoc(monthDoc(currentUser.uid, selectedMonth()), getIncome(), { merge: true });
}

["input", "change"].forEach((evt) => {
  els.incomeA.addEventListener(evt, () => { saveIncome(); recompute(); });
  els.incomeM.addEventListener(evt, () => { saveIncome(); recompute(); });
  els.incomeO.addEventListener(evt, () => { saveIncome(); recompute(); });
  els.savingGoal.addEventListener(evt, () => { saveIncome(); recompute(); });
});

function subscribeMonthData(uid) {
  if (unsubMonth) unsubMonth();
  unsubMonth = onSnapshot(monthDoc(uid, selectedMonth()), (snap) => {
    const d = snap.exists() ? snap.data() : {};
    els.incomeA.value = d.a ?? "";
    els.incomeM.value = d.m ?? "";
    els.incomeO.value = d.o ?? "";
    els.savingGoal.value = d.goal ?? "";
    recompute();
  });
}

function isRecurringActiveForMonth(expense, month) {
  const recurrence = expense.recurrence || "none";
  const startMonth = expense.startMonth || expense.month;
  const endMonth = expense.endMonth || null;

  if (!startMonth) return false;
  if (month < startMonth) return false;
  if (endMonth && month > endMonth) return false;

  if (recurrence === "none") return month === startMonth;
  if (recurrence === "monthly") return true;
  if (recurrence === "quarterly") {
    const startYear = Number(startMonth.slice(0, 4));
    const startM = Number(startMonth.slice(5, 7));
    const currentYear = Number(month.slice(0, 4));
    const currentM = Number(month.slice(5, 7));
    const diff = (currentYear - startYear) * 12 + (currentM - startM);
    return diff >= 0 && diff % 3 === 0;
  }
  if (recurrence === "yearly") return month.slice(5, 7) === startMonth.slice(5, 7);
  return false;
}

async function addQuickExpense() {
  if (!currentUser) {
    alert("Connecte-toi d'abord");
    return;
  }

  const amount = Number(els.quickAmount.value);
  const label = (els.quickLabel.value || "").trim();
  const category = els.quickCategory.value;
  const exactDate = els.quickDate.value || todayDate();
  const startMonth = exactDate.slice(0, 7);
  const recurrence = els.quickRecurrence.value || "none";
  const endMonth = els.quickEndMonth.value || null;

  if (!amount || amount <= 0) {
    alert("Montant invalide");
    return;
  }
  if (!label) {
    alert("Nom de la dépense obligatoire");
    return;
  }
  if (!category) {
    alert("Catégorie obligatoire");
    return;
  }
  if (endMonth && endMonth < startMonth) {
    alert("Fin de récurrence invalide");
    return;
  }

  await addDoc(expensesCol(currentUser.uid), {
    amount,
    label,
    category,
    exactDate,
    startMonth,
    recurrence,
    endMonth,
    createdAt: new Date().toISOString()
  });

  els.quickAmount.value = "";
  els.quickLabel.value = "";
  els.quickCategory.value = "autres";
  els.quickDate.value = todayDate();
  els.quickRecurrence.value = "none";
  els.quickEndMonth.value = "";
}

async function addProject() {
  if (!currentUser) {
    alert("Connecte-toi d'abord");
    return;
  }

  const name = els.projectName.value.trim();
  const amount = Number(els.projectAmount.value);
  const month = els.projectMonth.value || selectedMonth();

  if (!name || !amount || amount <= 0) {
    alert("Projet invalide");
    return;
  }

  await addDoc(projectsCol(currentUser.uid), {
    name,
    amount,
    month,
    createdAt: new Date().toISOString()
  });

  els.projectName.value = "";
  els.projectAmount.value = "";
  els.projectMonth.value = selectedMonth();
}

window.deleteExpense = async (id) => {
  if (!currentUser) return;
  await deleteDoc(doc(db, "users", currentUser.uid, "expenses", id));
};

window.saveExpenseRow = async (id) => {
  if (!currentUser) return;

  const label = (document.getElementById(`exp-label-${id}`).value || "").trim();
  const category = document.getElementById(`exp-category-${id}`).value;
  const amount = Number(document.getElementById(`exp-amount-${id}`).value);
  const exactDate = document.getElementById(`exp-date-${id}`).value;
  const recurrence = document.getElementById(`exp-recurrence-${id}`).value;
  const endMonth = document.getElementById(`exp-end-${id}`).value || null;
  const startMonth = exactDate ? exactDate.slice(0, 7) : selectedMonth();

  if (!label) {
    alert("Nom obligatoire");
    return;
  }
  if (!amount || amount <= 0) {
    alert("Montant invalide");
    return;
  }
  if (!category) {
    alert("Catégorie obligatoire");
    return;
  }
  if (endMonth && endMonth < startMonth) {
    alert("Fin de récurrence invalide");
    return;
  }

  await updateDoc(doc(db, "users", currentUser.uid, "expenses", id), {
    label,
    category,
    amount,
    exactDate,
    startMonth,
    recurrence,
    endMonth
  });
};

window.editExpense = async (id) => {
  if (!currentUser) return;
  const newAmount = prompt("Nouveau montant ?");
  if (newAmount === null) return;
  const amount = Number(newAmount);
  if (!amount || amount <= 0) return alert("Montant invalide");
  await updateDoc(doc(db, "users", currentUser.uid, "expenses", id), { amount });
};

window.deleteProject = async (id) => {
  if (!currentUser) return;
  await deleteDoc(doc(db, "users", currentUser.uid, "projects", id));
};

function currentItems() {
  const month = selectedMonth();
  const today = todayDate();

  if (activeView === "today") {
    return expenses
      .filter(e => e.exactDate === today)
      .map(e => ({ kind: "expense", ...e }));
  }

  if (activeView === "month") {
    return [
      ...expenses.filter(e => isRecurringActiveForMonth(e, month)).map(e => ({ kind: "expense", ...e })),
      ...projects.filter(p => p.month === month).map(p => ({ kind: "project", ...p }))
    ];
  }

  const futureMonths = monthRange(selectedMonth(), 12).slice(1);

  return [
    ...expenses.filter(e => futureMonths.some(m => isRecurringActiveForMonth(e, m))).map(e => ({ kind: "expense", ...e })),
    ...projects.filter(p => p.month >= selectedMonth()).map(p => ({ kind: "project", ...p }))
  ];
}

function recurrenceLabel(value) {
  return value === "monthly" ? "Mensuelle"
    : value === "quarterly" ? "Trimestrielle"
    : value === "yearly" ? "Annuelle"
    : "Unique";
}

function renderTimeline() {
  const titles = { today: "Aujourd’hui", month: "Ce mois", future: "À venir" };
  els.timelineTitle.textContent = titles[activeView] || "Timeline";
  const items = currentItems();

  if (!items.length) {
    els.timeline.innerHTML = "<p class='muted'>Aucun élément sur cette vue.</p>";
    return;
  }

  els.timeline.innerHTML = items.map(item => {
    if (item.kind === "expense") {
      return `
        <div class="item">
          <div class="item-main">
            <strong>${item.label || item.category}</strong> · ${euro(item.amount)}
            <div>
              <span class="badge">${item.category}</span>
              <span class="badge">${item.exactDate || item.startMonth}</span>
              <span class="badge">${recurrenceLabel(item.recurrence)}</span>
              ${item.endMonth ? `<span class="badge">fin ${item.endMonth}</span>` : ""}
            </div>
          </div>
          <div class="item-actions">
            <button class="tiny-btn" onclick="editExpense('${item.id}')">Edit</button>
            <button class="danger" onclick="deleteExpense('${item.id}')">X</button>
          </div>
        </div>
      `;
    }

    return `
      <div class="item">
        <div class="item-main">
          <strong>${item.name}</strong> · ${euro(item.amount)}
          <div><span class="badge">${item.month}</span></div>
        </div>
        <div class="item-actions">
          <button class="danger" onclick="deleteProject('${item.id}')">X</button>
        </div>
      </div>
    `;
  }).join("");
}

function renderMonthlyExpensesEditor(monthExpenses) {
  if (!monthExpenses.length) {
    els.monthlyExpensesEditor.innerHTML = "<p class='muted'>Aucune dépense à modifier sur ce mois.</p>";
    return;
  }

  els.monthlyExpensesEditor.innerHTML = monthExpenses.map(item => `
    <div class="item">
      <div class="item-main">
        <div class="edit-grid">
          <input class="small-input" id="exp-label-${item.id}" value="${item.label || ""}" />
          <select class="small-input" id="exp-category-${item.id}">
            <option value="logement" ${item.category === "logement" ? "selected" : ""}>Logement</option>
            <option value="courses" ${item.category === "courses" ? "selected" : ""}>Courses</option>
            <option value="transport" ${item.category === "transport" ? "selected" : ""}>Transport</option>
            <option value="loisirs" ${item.category === "loisirs" ? "selected" : ""}>Loisirs</option>
            <option value="santé" ${item.category === "santé" ? "selected" : ""}>Santé</option>
            <option value="enfant" ${item.category === "enfant" ? "selected" : ""}>Enfant</option>
            <option value="autres" ${item.category === "autres" ? "selected" : ""}>Autres</option>
          </select>
          <input class="small-input" id="exp-amount-${item.id}" type="number" value="${item.amount || 0}" />
          <input class="small-input" id="exp-date-${item.id}" type="date" value="${item.exactDate || ""}" />
          <select class="small-input" id="exp-recurrence-${item.id}">
            <option value="none" ${item.recurrence === "none" ? "selected" : ""}>Aucune</option>
            <option value="monthly" ${item.recurrence === "monthly" ? "selected" : ""}>Mensuelle</option>
            <option value="quarterly" ${item.recurrence === "quarterly" ? "selected" : ""}>Trimestrielle</option>
            <option value="yearly" ${item.recurrence === "yearly" ? "selected" : ""}>Annuelle</option>
          </select>
          <input class="small-input" id="exp-end-${item.id}" type="month" value="${item.endMonth || ""}" />
        </div>
      </div>
      <div class="item-actions">
        <button class="tiny-btn" onclick="saveExpenseRow('${item.id}')">Sauver</button>
        <button class="danger" onclick="deleteExpense('${item.id}')">X</button>
      </div>
    </div>
  `).join("");
}

function renderMonthlyExpensesList(monthExpenses) {
  if (!monthExpenses.length) {
    els.monthlyExpensesList.innerHTML = "<p class='muted'>Aucune dépense sur ce mois.</p>";
    return;
  }

  const total = monthExpenses.reduce((s, e) => s + (Number(e.amount) || 0), 0);

  els.monthlyExpensesList.innerHTML = `
    <div class="item">
      <div class="item-main">
        <strong>Total du mois : ${euro(total)}</strong>
      </div>
    </div>
    ${monthExpenses.map(item => `
      <div class="item">
        <div class="item-main">
          <strong>${item.label || item.category}</strong> · ${euro(item.amount)}
          <div>
            <span class="badge">${item.category}</span>
            <span class="badge">${item.exactDate || item.startMonth || selectedMonth()}</span>
            <span class="badge">${recurrenceLabel(item.recurrence)}</span>
            ${item.endMonth ? `<span class="badge">fin ${item.endMonth}</span>` : ""}
          </div>
        </div>
      </div>
    `).join("")}
  `;
}

function renderProjectsForMonth() {
  const month = selectedMonth();
  const monthProjects = projects.filter(p => p.month === month);

  if (!monthProjects.length) {
    els.projects.innerHTML = "<p class='muted'>Aucun projet ce mois.</p>";
    return;
  }

  els.projects.innerHTML = monthProjects.map(p => `
    <div class="item">
      <div class="item-main">
        <strong>${p.name}</strong> · ${euro(p.amount)}
        <div><span class="badge">${p.month}</span></div>
      </div>
      <div class="item-actions">
        <button class="danger" onclick="deleteProject('${p.id}')">X</button>
      </div>
    </div>
  `).join("");
}

function drawCategoryChart(monthExpenses) {
  const byCat = {};
  monthExpenses.forEach(e => {
    byCat[e.category] = (byCat[e.category] || 0) + e.amount;
  });

  const labels = Object.keys(byCat);
  const data = Object.values(byCat);

  if (categoryChart) categoryChart.destroy();

  categoryChart = new Chart(els.categoryChart, {
    type: "doughnut",
    data: {
      labels: labels.length ? labels : ["Aucune dépense"],
      datasets: [{ data: data.length ? data : [1] }]
    },
    options: {
      plugins: { legend: { position: "bottom" } }
    }
  });
}

function drawProjection(totalIncome) {
  const months = monthRange(selectedMonth(), Number(els.period.value || 1));
  const balances = months.map(month => {
    const exp = expenses.filter(e => isRecurringActiveForMonth(e, month)).reduce((s, e) => s + e.amount, 0);
    const proj = projects.filter(p => p.month === month).reduce((s, p) => s + p.amount, 0);
    return totalIncome - exp - proj;
  });

  if (projectionChart) projectionChart.destroy();

  projectionChart = new Chart(els.projectionChart, {
    type: "line",
    data: {
      labels: months,
      datasets: [{ data: balances, tension: 0.3 }]
    },
    options: {
      plugins: { legend: { display: false } }
    }
  });
}

function recompute() {
  const income = getIncome();
  const totalIncome = income.a + income.m + income.o;
  const month = selectedMonth();

  const monthExpenses = expenses.filter(e => isRecurringActiveForMonth(e, month));
  const monthProjects = projects.filter(p => p.month === month);

  const expensesTotal = monthExpenses.reduce((s, e) => s + e.amount, 0);
  const projectsTotal = monthProjects.reduce((s, p) => s + p.amount, 0);
  const balance = totalIncome - expensesTotal - projectsTotal;

  const today = new Date();
  const daysLeft = Math.max(30 - today.getDate(), 1);
  const weeksLeft = Math.max(daysLeft / 7, 1);
  const weekly = balance / weeksLeft;
  const saving = balance > 0 ? balance * 0.2 : 0;
  const upcoming = currentItems().reduce((s, i) => s + (Number(i.amount) || 0), 0);

  els.balanceKpi.textContent = euro(balance);
  els.balanceKpi.style.color = balance < 0 ? "#b3261e" : "#0f8a4b";
  els.balanceHint.textContent = projectsTotal > 0 ? `Ce mois inclut ${euro(projectsTotal)} de projets.` : "Aucun projet sur ce mois.";
  els.weeklyKpi.textContent = euro(weekly);
  els.savingKpi.textContent = euro(saving);
  els.upcomingKpi.textContent = euro(upcoming);

  const totalToCover = expensesTotal + projectsTotal;
  if (totalIncome > 0) {
    const aShare = (income.a / totalIncome) * totalToCover;
    const mShare = (income.m / totalIncome) * totalToCover;
    const oShare = (income.o / totalIncome) * totalToCover;
    els.splitBox.innerHTML = `
      <p>Antoine : ${euro(aShare)}</p>
      <p>Mathilde : ${euro(mShare)}</p>
      <p>Autres : ${euro(oShare)}</p>
    `;
  } else {
    els.splitBox.innerHTML = "<p>Entre les revenus pour calculer la répartition.</p>";
  }

  const alerts = [];
  if (balance < 0) alerts.push("⚠️ Mois en déficit");
  if (weekly < 100 && balance > 0) alerts.push("⚠️ Reste hebdo faible");
  if (saving > 0) alerts.push(`💰 Épargne possible : ${euro(saving)}`);
  if (projectsTotal > totalIncome * 0.3 && totalIncome > 0) alerts.push("⚠️ Les projets pèsent lourd ce mois");
  els.alertsBox.innerHTML = alerts.length ? alerts.map(a => `<p>${a}</p>`).join("") : "<p>Alerte majeure : aucune.</p>";

  renderTimeline();
  renderMonthlyExpensesEditor(monthExpenses);
  renderMonthlyExpensesList(monthExpenses);
  renderProjectsForMonth();
  drawCategoryChart(monthExpenses);
  drawProjection(totalIncome);
}

function simulate() {
  const amount = Number(els.simAmount.value) || 0;
  const month = els.simMonth.value || selectedMonth();
  const name = els.simName.value || "Projet";

  const income = getIncome();
  const totalIncome = income.a + income.m + income.o;

  const exp = expenses.filter(e => isRecurringActiveForMonth(e, month)).reduce((s, e) => s + e.amount, 0);
  const proj = projects.filter(p => p.month === month).reduce((s, p) => s + p.amount, 0);

  const after = totalIncome - exp - proj - amount;
  const savingAfter = after > 0 ? after * 0.2 : 0;

  els.simResult.innerHTML = `
    <p><strong>${name}</strong> sur ${month}</p>
    <p>Solde après projet : ${euro(after)}</p>
    <p>Épargne possible après projet : ${euro(savingAfter)}</p>
  `;
}

function subscribeUserData(uid) {
  if (unsubExpenses) unsubExpenses();
  if (unsubProjects) unsubProjects();

  unsubExpenses = onSnapshot(expensesCol(uid), (snap) => {
    expenses = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    recompute();
  });

  unsubProjects = onSnapshot(projectsCol(uid), (snap) => {
    projects = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    recompute();
  });

  subscribeMonthData(uid);
}

els.signupBtn.addEventListener("click", async () => {
  const e = els.email.value.trim();
  const p = els.password.value;
  if (!e || !p) { els.authStatus.textContent = "Remplis email + mot de passe"; return; }
  if (p.length < 6) { els.authStatus.textContent = "Mot de passe min 6 caractères"; return; }
  try {
    await createUserWithEmailAndPassword(auth, e, p);
    els.authStatus.textContent = "Compte créé";
  } catch (err) {
    console.error(err);
    els.authStatus.textContent = err.code || err.message;
  }
});

els.loginBtn.addEventListener("click", async () => {
  const e = els.email.value.trim();
  const p = els.password.value;
  if (!e || !p) { els.authStatus.textContent = "Remplis email + mot de passe"; return; }
  try {
    await signInWithEmailAndPassword(auth, e, p);
    els.authStatus.textContent = "Connecté";
  } catch (err) {
    console.error(err);
    els.authStatus.textContent = err.code || err.message;
  }
});

els.quickAddBtn.addEventListener("click", addQuickExpense);
els.addProjectBtn.addEventListener("click", addProject);
els.simulateBtn.addEventListener("click", simulate);
els.month.addEventListener("change", () => {
  if (currentUser) subscribeMonthData(currentUser.uid);
  recompute();
});
els.period.addEventListener("change", recompute);

document.querySelectorAll(".tab").forEach(btn => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
    activeView = btn.dataset.view;
    recompute();
  });
});

onAuthStateChanged(auth, (user) => {
  currentUser = user;
  if (user) {
    els.authStatus.textContent = "Connecté";
    subscribeUserData(user.uid);
  } else {
    els.authStatus.textContent = "Pas connecté";
  }
});


if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch((err) => {
      console.error('SW registration failed', err);
    });
  });
}

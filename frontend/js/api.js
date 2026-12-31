// The website talks to its own server ("/api"); the Android / iOS / desktop apps talk to the configured server (see js/lq-platform.js).
const API_BASE = ((typeof window !== "undefined" && window.LQ_CONFIG && window.LQ_CONFIG.apiBase) || "") + "/api";

async function apiRequest(path, { method = "GET", body, auth = true } = {}) {
  const headers = { "Content-Type": "application/json" };
  if (auth) {
    const token = localStorage.getItem("lq_token");
    if (token) headers["Authorization"] = `Bearer ${token}`;
  }
  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && auth) {
      const role = localStorage.getItem("lq_role");
      clearSession();
      const destination = role === "child" ? "child-login.html" : "parent.html";
      const err = new Error(data.error || "Your session expired. Please sign in again.");
      err.code = data.code || "SESSION_INVALID";
      setTimeout(() => { window.location.href = destination; }, 900);
      throw err;
    }
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.code = data.code || null;
    throw err;
  }
  return data;
}

const api = {
  parentSignup: (payload) => apiRequest("/auth/parent/signup", { method: "POST", body: payload, auth: false }),
  parentLogin: (payload) => apiRequest("/auth/parent/login", { method: "POST", body: payload, auth: false }),
  authOptions: () => apiRequest("/auth/options", { auth: false }),
  forgotPassword: (email) => apiRequest("/auth/parent/forgot", { method: "POST", body: { email, language: localStorage.getItem("lq_lang") || "en" }, auth: false }),
  resetPassword: (token, newPassword) => apiRequest("/auth/parent/reset", { method: "POST", body: { token, newPassword, language: localStorage.getItem("lq_lang") || "en" }, auth: false }),
  childCreate: (payload) => apiRequest("/auth/child/create", { method: "POST", body: payload }),
  childList: () => apiRequest("/auth/child/list"),
  // data deletion (parent only; the wrong-password answer is 403, so it does not sign the parent out)
  deleteChild: (childId) => apiRequest(`/parent/child/${encodeURIComponent(childId)}`, { method: "DELETE" }),
  deleteAccount: (password) => apiRequest("/parent/account", { method: "DELETE", body: { password } }),
  // account security (parent)
  changePassword: (currentPassword, newPassword) => apiRequest("/parent/password", { method: "POST", body: { currentPassword, newPassword, language: localStorage.getItem("lq_lang") || "en" } }),
  logoutAll: () => apiRequest("/auth/parent/logout-all", { method: "POST" }),
  newChildPin: (childId, pin) => apiRequest(`/parent/child/${encodeURIComponent(childId)}/pin`, { method: "POST", body: { pin } }),
  exportData: () => apiRequest("/parent/export"),
  childLogin: (payload) => apiRequest("/auth/child/login", { method: "POST", body: payload, auth: false }),

  childMe: () => apiRequest("/child/me"),
  childUpdate: (payload) => apiRequest("/child/me", { method: "PUT", body: payload }),

  questions: (subject, count = 3) => apiRequest(`/questions?subject=${encodeURIComponent(subject)}&count=${count}`),
  // Runner gates use adaptive selection: weak/unseen topics are prioritised
  // while recently answered questions are de-prioritised.
  runnerQuestions: (subject, count = 3) => apiRequest(`/questions?subject=${encodeURIComponent(subject)}&count=${count}&runner=1&adaptive=1`),

  gateAttempt: (payload) => apiRequest("/game/gate/attempt", { method: "POST", body: payload }),
  runnerStart: (payload) => apiRequest("/game/runner/start", { method: "POST", body: payload }),
  runnerAnswer: (payload) => apiRequest("/game/runner/answer", { method: "POST", body: payload }),
  runnerFocusStart: (payload) => apiRequest("/game/runner/focus/start", { method: "POST", body: payload }),
  runnerFocusCharge: (payload) => apiRequest("/game/runner/focus/charge", { method: "POST", body: payload }),
  runnerFocusEnd: (payload) => apiRequest("/game/runner/focus/end", { method: "POST", body: payload }),
  runnerEvent: (payload) => apiRequest("/game/runner/event", { method: "POST", body: payload }),
  runnerCrash: (payload) => apiRequest("/game/runner/crash", { method: "POST", body: payload }),
  runnerComplete: (payload) => apiRequest("/game/runner/complete", { method: "POST", body: payload }),
  missions: () => apiRequest("/missions"),
  missionStart: (id) => apiRequest(`/missions/${encodeURIComponent(id)}/start`, { method: "POST" }),
  missionAnswer: (id, payload) => apiRequest(`/missions/${encodeURIComponent(id)}/answer`, { method: "POST", body: payload }),
  missionProgress: () => apiRequest("/missions/progress/me"),

  rewards: () => apiRequest("/rewards"),
  rewardUnlock: (id) => apiRequest(`/rewards/${encodeURIComponent(id)}/unlock`, { method: "POST" }),
  rewardEquip: (id) => apiRequest(`/rewards/${encodeURIComponent(id)}/equip`, { method: "POST" }),

  parentDashboard: (childId) => apiRequest(`/parent/dashboard/${encodeURIComponent(childId)}`),
  parentAssignTask: (payload) => apiRequest("/parent/tasks", { method: "POST", body: payload }),
  parentTaskList: (childId) => apiRequest(`/parent/tasks/${encodeURIComponent(childId)}`),
  parentReviewTask: (id, decision) => apiRequest(`/parent/tasks/${encodeURIComponent(id)}/review`, { method: "POST", body: { decision } }),

  myTasks: () => apiRequest("/tasks/mine"),
  completeTask: (id) => apiRequest(`/tasks/${encodeURIComponent(id)}/complete`, { method: "POST" }),
};

function requireChildAuth() {
  if (!localStorage.getItem("lq_token") || localStorage.getItem("lq_role") !== "child") {
    window.location.href = "child-login.html";
  }
}

function requireParentAuth() {
  if (!localStorage.getItem("lq_token") || localStorage.getItem("lq_role") !== "parent") {
    window.location.href = "parent.html";
  }
}

function saveSession(token, role) {
  localStorage.setItem("lq_token", token);
  localStorage.setItem("lq_role", role);
}

function clearSession() {
  localStorage.removeItem("lq_token");
  localStorage.removeItem("lq_role");
}

/** Text from people (names, task titles) must never be read as HTML. */
function esc(text) {
  return String(text ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

/**
 * The child profiles used on THIS device, so that a small child taps a picture instead of typing an ID (child-login.html).
 * Only id, name and avatar, only in this browser; the PIN is always asked. A deleted profile or account is removed here too.
 */
const LQKids = {
  KEY: "lq_kids",
  list() { try { const l = JSON.parse(localStorage.getItem(this.KEY) || "[]"); return Array.isArray(l) ? l.filter((k) => k && k.id && k.name) : []; } catch { return []; } },
  save(list) { try { localStorage.setItem(this.KEY, JSON.stringify(list.slice(0, 12).map(({ id, name, avatar }) => ({ id, name, avatar })))); } catch { /* storage blocked */ } },
  add(kids) { const now = this.list(); for (const k of [].concat(kids)) { const i = now.findIndex((x) => x.id === k.id); if (i >= 0) now[i] = k; else now.push(k); } this.save(now); },
  remove(ids) { const gone = [].concat(ids); this.save(this.list().filter((k) => !gone.includes(k.id))); },
};

function showToast(msg) {
  const el = document.createElement("div");
  el.className = "toast";
  el.textContent = msg;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 2600);
}

import { createClient } from '@supabase/supabase-js';

const supabaseUrl = "https://gqmrupoighrxqrmhexgc.supabase.co";
const supabaseKey = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImdxbXJ1cG9pZ2hyeHFybWhleGdjIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc1NjQ0ODM3OSwiZXhwIjoyMDcyMDI0Mzc5fQ.7ZxAkg8gTF3J3mdKHYn6kyP8erd4UDAJoLtfyJWvWeY";
const client = createClient(supabaseUrl, supabaseKey);

const backendBaseUrl = "http://localhost:5000";

let lastQuizSubmissionIds = new Set();
let lastNewQuizIds = new Set();

// ---------------- DOMContentLoaded ----------------
document.addEventListener("DOMContentLoaded", () => {
  initSidebar();
  showSection("dashboardSection");
  showGreeting();
  loadStats();
  loadUsers();
  loadFeedback();
  updateQuizzesTakenDashboard();

  // Optional: polling quiz submissions/notifications if needed
  setInterval(pollQuizSubmissions, 5000);
  setInterval(pollNewQuizzes, 10000);
});

// ---------------- Sidebar ----------------
function initSidebar() {
  document.querySelectorAll(".sidebar-link").forEach(link => {
    link.addEventListener("click", e => {
      e.preventDefault();
      const title = link.title;
      ["dashboardSection", "usersSection", "feedbackSection"].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.style.display = "none";
      });
      if (title === "Dashboard") showSection("dashboardSection");
      if (title === "Users") { showSection("usersSection"); loadUsers(); }
      if (title === "Feedback") { showSection("feedbackSection"); loadFeedback(); }
    });
  });
}

function showSection(id) {
  const el = document.getElementById(id);
  if (!el) return;
  el.style.display = id === "dashboardSection" ? "flex" : "block";
}

// ---------------- Greeting ----------------
function showGreeting() {
  const welcomeMessage = document.getElementById("welcomeMessage");
  if (!welcomeMessage) return;
  const hr = new Date().getHours();
  const greet = hr < 12 ? "Good Morning" : hr < 18 ? "Good Afternoon" : "Good Evening";
  welcomeMessage.textContent = `${greet} – Welcome to NutriConnect`;
}

// ---------------- Stats ----------------
async function loadStats() {
  try {
    const res = await fetch(`${backendBaseUrl}/admin/get_stats`);
    if (!res.ok) throw new Error("Failed to fetch stats");
    const data = await res.json();
    const dash = document.getElementById("dashboardSection");
    if (!dash) return;
    dash.innerHTML = `
      <div class="card"><h3>Total Users</h3><p>${data.total_users}</p></div>
      <div class="card"><h3>Active Users</h3><p>${data.active_users}</p></div>
      <div class="card"><h3>Nutrition Plans</h3><p>${data.nutrition_plans}</p></div>
      <div class="card"><h3>Quizzes Taken</h3><p id="quizzesTaken">${localStorage.getItem("quizzesTaken") || 0}</p></div>
      <div id="quizNotifications" class="card"><h3>Quiz Notifications</h3></div>
    `;
  } catch (err) {
    console.error("Error loading stats:", err);
  }
}

// ---------------- Users ----------------
async function loadUsers() {
  try {
    const res = await fetch(`${backendBaseUrl}/admin/get_users`);
    if (!res.ok) throw new Error("Failed to fetch users");
    const users = await res.json();
    const tbody = document.getElementById("usersTableBody");
    if (!tbody) return;
    tbody.innerHTML = "";

    users.forEach((u, i) => {
      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td>${i + 1}</td>
        <td>${u.username}</td>
        <td>${u.email}</td>
        <td>${u.role}</td>
        <td style="color:${u.status==='Active' ? 'green' : 'red'}">${u.status}</td>
        <td>
          <button onclick="editUser(${u.id}, '${u.username}', '${u.email}', '${u.role}', '${u.status}')">Edit</button>
          <button onclick="toggleStatus(${u.id}, '${u.status}')">${u.status==='Active' ? 'Block' : 'Unblock'}</button>
        </td>
      `;
      tbody.appendChild(tr);
    });
  } catch (err) {
    console.error("Error loading users:", err);
  }
}

async function toggleStatus(id, status) {
  try {
    const action = status === 'Active' ? 'block' : 'unblock';
    await fetch(`${backendBaseUrl}/admin/${action}_user/${id}`, { method: 'PUT' });
    loadUsers();
  } catch (err) {
    console.error("Error toggling status:", err);
  }
}

function editUser(id, username, email, role, status) {
  const modal = document.getElementById("editModal");
  if(!modal) return;
  document.getElementById("editUserId").value = id;
  document.getElementById("editUsername").value = username;
  document.getElementById("editEmail").value = email;
  document.getElementById("editRole").value = role;
  document.getElementById("editStatus").value = status;
  modal.style.display = "block";
}

function closeModal() {
  const modal = document.getElementById("editModal");
  if(modal) modal.style.display = "none";
}

async function saveEdit() {
  const id = document.getElementById("editUserId").value;
  const data = {
    username: document.getElementById("editUsername").value,
    email: document.getElementById("editEmail").value,
    role: document.getElementById("editRole").value
  };
  try {
    await fetch(`${backendBaseUrl}/admin/edit_user/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    closeModal();
    loadUsers();
  } catch (err) {
    console.error("Error saving edit:", err);
  }
}

// ---------------- Feedback ----------------
async function loadFeedback(){
  try{
    const {data,error} = await client.from("feedback").select("*").order("created_at",{ascending:false});
    if(error) throw error;
    localStorage.setItem("cachedFeedback", JSON.stringify(data));
    renderFeedback(data);
    document.getElementById("offlineMessage").style.display="none";
  } catch(err){
    const cached = localStorage.getItem("cachedFeedback");
    if(cached){
      renderFeedback(JSON.parse(cached));
      document.getElementById("offlineMessage").style.display="block";
    }
  }
}

function renderFeedback(feedbacks){
  const tbody = document.getElementById("feedbackTableBody");
  tbody.innerHTML="";
  feedbacks.forEach((f,i)=>{
    const row = document.createElement("tr");
    row.innerHTML = `
      <td>${i+1}</td>
      <td>${f.user_email || "Anonymous"}</td>
      <td>${f.message}</td>
      <td>${new Date(f.created_at).toLocaleString()}</td>
    `;
    tbody.appendChild(row);
  });
}

// ---------------- Quizzes Taken (Frontend-Only) ----------------
if (!localStorage.getItem("quizzesTaken")) localStorage.setItem("quizzesTaken", "0");

function updateQuizzesTakenDashboard() {
  const el = document.getElementById("quizzesTaken");
  if (el) el.textContent = localStorage.getItem("quizzesTaken");
}

// Optional: Call this function in quiz.html on submission
function incrementQuizzesTaken() {
  let count = parseInt(localStorage.getItem("quizzesTaken")) || 0;
  count++;
  localStorage.setItem("quizzesTaken", count);
  updateQuizzesTakenDashboard();
  window.dispatchEvent(new Event('storage')); // update other tabs
}
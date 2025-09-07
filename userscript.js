// ---------- Supabase Client ----------
const supabaseUrl = "https://gqmrupoighrxqrmhexgc.supabase.co";
const supabaseKey = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImdxbXJ1cG9pZ2hyeHFybWhleGdjIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTY0NDgzNzksImV4cCI6MjA3MjAyNDM3OX0.lDhgZAMNakznnTpNYGKunwi3n7FiwbIic7mxeja5VTs";
const client = supabase.createClient(supabaseUrl, supabaseKey);

const backendBaseUrl = "http://localhost:5000";

window.currentUserId = localStorage.getItem("user_id") || 1; // Update on login with real user id

let quizzes = [];
let currentLanguage = 'ta';

// ---------- DOM Loaded ----------
document.addEventListener("DOMContentLoaded", () => {
  const userId = window.currentUserId;

  loadAndDisplayUserDetails(userId);
  setupFeedbackModal();
  setupEditDetails(userId); // Setup edit button and form handlers

  // Language Toggle Buttons - ensure these elements exist before assigning
  const tamilBtn = document.getElementById('tamilBtn');
  const englishBtn = document.getElementById('englishBtn');
  if (tamilBtn) {
    tamilBtn.onclick = () => {
      currentLanguage = 'ta';
      loadQuizzes(currentLanguage);
      setActiveButton('tamilBtn');
    };
  }
  if (englishBtn) {
    englishBtn.onclick = () => {
      currentLanguage = 'en';
      loadQuizzes(currentLanguage);
      setActiveButton('englishBtn');
    };
  }

  // Submit Quiz button handler
  const submitQuizBtn = document.getElementById("submitQuiz");
  if (submitQuizBtn) {
    submitQuizBtn.onclick = async () => {
      const score = calculateScore();
      if (quizzes.length === 0) return alert("No quizzes loaded!");
      await finishQuiz(userId, score, quizzes.length);
    };
  }

  loadQuizzes(currentLanguage);
  loadQuizzesCompleted(userId);
});

// ---------- Personal Details ----------
async function loadAndDisplayUserDetails(userId) {
  try {
    const resBasic = await fetch(`${backendBaseUrl}/get_user/${userId}`);
    const basicData = resBasic.ok ? await resBasic.json() : {};
    if (document.getElementById('displayEmail')) document.getElementById('displayEmail').textContent = basicData.email || 'N/A';
    if (document.getElementById('displayUsername')) document.getElementById('displayUsername').textContent = basicData.username || 'N/A';

    const resAdd = await fetch(`${backendBaseUrl}/get_user_additional/${userId}`);
    const addData = resAdd.ok ? await resAdd.json() : {};
    updatePersonalDetailsDisplay(addData);
  } catch (err) {
    console.error('Error loading personal details:', err);
  }
}

function updatePersonalDetailsDisplay(details = {}) {
  if (document.getElementById('displayFatherName')) document.getElementById('displayFatherName').textContent = details.father_name || '-';
  if (document.getElementById('displayMotherName')) document.getElementById('displayMotherName').textContent = details.mother_name || '-';
  if (document.getElementById('displayPhoneNumber')) document.getElementById('displayPhoneNumber').textContent = details.phone_number || '-';
  if (document.getElementById('displayPlace')) document.getElementById('displayPlace').textContent = details.place || '-';
}

// ---------- Setup Edit Details ----------
function setupEditDetails(userId) {
  const editBtn = document.getElementById('editDetailsBtn');
  const displayDiv = document.getElementById('personalDetailsDisplay');
  const form = document.getElementById('personalDetailsForm');
  if (!editBtn || !displayDiv || !form) return;

  // Show form and fill with current details
  editBtn.onclick = async () => {
    form.style.display = 'block';
    displayDiv.style.display = 'none';

    // Load additional details and populate form fields
    try {
      const resAdd = await fetch(`${backendBaseUrl}/get_user_additional/${userId}`);
      const details = resAdd.ok ? await resAdd.json() : {};
      document.getElementById('fatherName').value = details.father_name || '';
      document.getElementById('motherName').value = details.mother_name || '';
      document.getElementById('phoneNumber').value = details.phone_number || '';
      document.getElementById('place').value = details.place || '';
    } catch (err) {
      console.error('Failed to load details for editing:', err);
    }
  };

  // Cancel button hides form, show display
  const cancelBtn = document.getElementById('cancelEditBtn');
  if (cancelBtn) {
    cancelBtn.onclick = () => {
      form.style.display = 'none';
      displayDiv.style.display = 'block';
    };
  }

  // Submit form and save changes
  form.onsubmit = async (e) => {
    e.preventDefault();
    const father_name = document.getElementById('fatherName').value.trim();
    const mother_name = document.getElementById('motherName').value.trim();
    const phone_number = document.getElementById('phoneNumber').value.trim();
    const place = document.getElementById('place').value.trim();

    // Basic validation
    if (!father_name || !mother_name || !place) {
      alert('Please fill in all required fields.');
      return;
    }
    if (phone_number && !/^\d{10}$/.test(phone_number)) {
      alert('Phone number must be 10 digits.');
      return;
    }

    try {
      const res = await fetch(`${backendBaseUrl}/user/profile`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          user_id: window.currentUserId,
          father_name, mother_name, phone_number, place 
        }),
      });
      const data = await res.json();
      if (res.ok) {
        alert('Details updated successfully.');
        updatePersonalDetailsDisplay({ father_name, mother_name, phone_number, place });
        form.style.display = 'none';
        displayDiv.style.display = 'block';
      } else {
        alert(data.error || 'Failed to update details');
      }
    } catch (err) {
      console.error('Error updating details:', err);
      alert('Network or server error.');
    }
  };
}

// ---------- Feedback ----------
function setupFeedbackModal() {
  const feedbackIcon = document.getElementById('feedbackIcon');
  const feedbackModal = document.getElementById('feedbackModal');
  const closeModalBtn = document.getElementById('closeModal');
  if (!feedbackIcon || !feedbackModal || !closeModalBtn) return;

  feedbackIcon.onclick = () => feedbackModal.style.display = 'flex';
  closeModalBtn.onclick = () => feedbackModal.style.display = 'none';
  window.onclick = e => { if (e.target === feedbackModal) feedbackModal.style.display = 'none'; };

  const submitFeedbackBtn = document.getElementById('submitFeedback');
  if (!submitFeedbackBtn) return;

  submitFeedbackBtn.onclick = async () => {
    const user_email = document.getElementById('userEmail').value.trim();
    const message = document.getElementById('message').value.trim();
    if (!user_email || !message) return showToast('Please fill all fields', 'error');

    try {
      const res = await fetch(`${backendBaseUrl}/feedback`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_email, message })
      });
      const data = await res.json();
      showToast(data.message || data.error, res.ok ? 'success' : 'error');
      if (res.ok) {
        document.getElementById('userEmail').value = '';
        document.getElementById('message').value = '';
        feedbackModal.style.display = 'none';
      }
    } catch (err) {
      console.error(err);
      showToast('Something went wrong', 'error');
    }
  };
}

// ---------- Toast ----------
function showToast(msg, type = 'success') {
  const toast = document.getElementById('toast');
  if (!toast) return;
  toast.textContent = msg;
  toast.style.backgroundColor = type === 'success' ? '#2e7d32' : '#c62828';
  toast.style.display = 'block';
  setTimeout(() => { toast.style.display = 'none'; }, 2000);
}

// ---------- Quizzes ----------
async function loadQuizzes(language) {
  const quizContainer = document.getElementById('quizContainer');
  if (!quizContainer) return; // Defensive check
  quizContainer.innerHTML = "";
  const scoreEl = document.getElementById('score');
  if (scoreEl) scoreEl.innerText = "";

  const questionCol = language === 'ta' ? 'question_ta' : 'question_en';
  const optionsCol = language === 'ta' ? 'options_ta' : 'options_en';

  try {
    const { data, error } = await client
      .from('quizzes')
      .select(`id, week_number, ${questionCol}, ${optionsCol}, correct_answer`)
      .eq('is_published', true)
      .order('id', { ascending: true });

    if (error) throw error;

    quizzes = data;

    quizzes.forEach((q, i) => {
      const div = document.createElement('div');
      div.className = 'quiz-question';
      div.innerHTML = `<h3>${q[questionCol]}</h3>` +
        q[optionsCol].map((opt, j) =>
          `<label><input type="radio" name="q${i}" value="${j}"> ${opt}</label>`
        ).join('');
      quizContainer.appendChild(div);
    });

  } catch (err) {
    console.error("Error loading quizzes:", err);
    if (quizContainer) quizContainer.innerHTML = "<p>Failed to load quizzes.</p>";
  }
}

function calculateScore() {
  let score = 0;
  quizzes.forEach((q, i) => {
    const sel = document.querySelector(`input[name="q${i}"]:checked`);
    if (sel && parseInt(sel.value) === parseInt(q.correct_answer)) score++;
  });
  const scoreEl = document.getElementById('score');
  if (scoreEl) scoreEl.innerText = `Your Score: ${score} / ${quizzes.length}`;
  return score;
}

async function finishQuiz(userId, score, totalQuestions) {
  try {
    const res = await fetch(`${backendBaseUrl}/submit_quiz`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ user_id: userId, score, total_questions: totalQuestions })
    });
    const data = await res.json();
    if (!res.ok) return alert("Error: " + (data.error || data.message));

    await loadQuizzesCompleted(userId);
    alert("Quiz submitted successfully!");
    window.location.href = "userdashboard.html";
  } catch (error) {
    console.error("Error finishing quiz:", error);
    alert("Network or server error submitting quiz.");
  }
}

async function loadQuizzesCompleted(userId) {
  try {
    const res = await fetch(`${backendBaseUrl}/user/completed_quizzes_count?user_id=${userId}`);
    const data = await res.json();
    if (res.ok && !data.error) {
      const completedEl = document.getElementById('quizzesCompleted');
      if (completedEl) completedEl.innerText = data.count;
    }
  } catch (err) {
    console.error("Error loading completed quizzes:", err);
  }
}

function setActiveButton(btnId) {
  document.querySelectorAll('#languageToggle button').forEach(btn => btn.classList.remove('active'));
  const btn = document.getElementById(btnId);
  if (btn) btn.classList.add('active');
}

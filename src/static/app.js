// ── Auth state ────────────────────────────────────────────────────────────────
let currentUser = null;

function getToken() {
  return sessionStorage.getItem("access_token");
}

function setToken(token, username) {
  sessionStorage.setItem("access_token", token);
  currentUser = username;
}

function clearToken() {
  sessionStorage.removeItem("access_token");
  currentUser = null;
}

function updateAuthUI() {
  const loginBtn = document.getElementById("login-btn");
  const logoutBtn = document.getElementById("logout-btn");
  const authStatus = document.getElementById("auth-status");

  if (currentUser) {
    loginBtn.classList.add("hidden");
    logoutBtn.classList.remove("hidden");
    authStatus.textContent = `Signed in as ${currentUser}`;
    authStatus.className = "auth-status authenticated";
  } else {
    loginBtn.classList.remove("hidden");
    logoutBtn.classList.add("hidden");
    authStatus.textContent = "";
    authStatus.className = "auth-status";
  }

  // Re-render delete buttons based on auth status
  document.querySelectorAll(".delete-btn").forEach((btn) => {
    btn.style.display = currentUser ? "inline-flex" : "none";
  });
}

// ── Modal controls ────────────────────────────────────────────────────────────
function openLoginModal() {
  document.getElementById("login-modal").classList.remove("hidden");
  document.getElementById("login-username").focus();
}

function closeLoginModal() {
  document.getElementById("login-modal").classList.add("hidden");
  document.getElementById("login-form").reset();
  const err = document.getElementById("login-error");
  err.textContent = "";
  err.classList.add("hidden");
}

// Close modal on overlay click
document.addEventListener("DOMContentLoaded", () => {
  document.getElementById("login-modal").addEventListener("click", (e) => {
    if (e.target === e.currentTarget) closeLoginModal();
  });
});

// ── Login / Logout ────────────────────────────────────────────────────────────
async function handleLogin(event) {
  event.preventDefault();
  const username = document.getElementById("login-username").value.trim();
  const password = document.getElementById("login-password").value;
  const errorDiv = document.getElementById("login-error");

  try {
    const response = await fetch("/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
    });

    const data = await response.json();

    if (response.ok) {
      setToken(data.access_token, data.username);
      closeLoginModal();
      updateAuthUI();
      fetchCapabilities();
    } else {
      errorDiv.textContent = data.detail || "Login failed. Please try again.";
      errorDiv.classList.remove("hidden");
    }
  } catch {
    errorDiv.textContent = "Network error. Please try again.";
    errorDiv.classList.remove("hidden");
  }
}

function logout() {
  clearToken();
  updateAuthUI();
  fetchCapabilities();
}

// ── Capabilities ──────────────────────────────────────────────────────────────
document.addEventListener("DOMContentLoaded", () => {
  const capabilitiesList = document.getElementById("capabilities-list");
  const capabilitySelect = document.getElementById("capability");
  const registerForm = document.getElementById("register-form");
  const messageDiv = document.getElementById("message");

  async function fetchCapabilities() {
    try {
      const response = await fetch("/capabilities");
      const capabilities = await response.json();

      capabilitiesList.innerHTML = "";
      capabilitySelect.innerHTML = '<option value="">-- Select a capability --</option>';

      Object.entries(capabilities).forEach(([name, details]) => {
        const capabilityCard = document.createElement("div");
        capabilityCard.className = "capability-card";

        const availableCapacity = details.capacity || 0;
        const currentConsultants = details.consultants ? details.consultants.length : 0;

        const consultantsHTML =
          details.consultants && details.consultants.length > 0
            ? `<div class="consultants-section">
                <h5>Registered Consultants:</h5>
                <ul class="consultants-list">
                  ${details.consultants
                    .map(
                      (email) =>
                        `<li>
                          <span class="consultant-email">${email}</span>
                          <button class="delete-btn" data-capability="${name}" data-email="${email}" style="display:${currentUser ? 'inline-flex' : 'none'}">❌</button>
                        </li>`
                    )
                    .join("")}
                </ul>
              </div>`
            : `<p><em>No consultants registered yet</em></p>`;

        capabilityCard.innerHTML = `
          <h4>${name}</h4>
          <p>${details.description}</p>
          <p><strong>Practice Area:</strong> ${details.practice_area}</p>
          <p><strong>Industry Verticals:</strong> ${details.industry_verticals ? details.industry_verticals.join(", ") : "Not specified"}</p>
          <p><strong>Capacity:</strong> ${availableCapacity} hours/week available</p>
          <p><strong>Current Team:</strong> ${currentConsultants} consultants</p>
          <div class="consultants-container">
            ${consultantsHTML}
          </div>
        `;

        capabilitiesList.appendChild(capabilityCard);

        const option = document.createElement("option");
        option.value = name;
        option.textContent = name;
        capabilitySelect.appendChild(option);
      });

      document.querySelectorAll(".delete-btn").forEach((button) => {
        button.addEventListener("click", handleUnregister);
      });
    } catch (error) {
      capabilitiesList.innerHTML = "<p>Failed to load capabilities. Please try again later.</p>";
      console.error("Error fetching capabilities:", error);
    }
  }

  // Expose fetchCapabilities globally so auth functions can call it
  window.fetchCapabilities = fetchCapabilities;

  async function handleUnregister(event) {
    const button = event.target;
    const capability = button.getAttribute("data-capability");
    const email = button.getAttribute("data-email");

    try {
      const response = await fetch(
        `/capabilities/${encodeURIComponent(capability)}/unregister?email=${encodeURIComponent(email)}`,
        {
          method: "DELETE",
          headers: getToken() ? { Authorization: `Bearer ${getToken()}` } : {},
        }
      );

      const result = await response.json();

      if (response.ok) {
        messageDiv.textContent = result.message;
        messageDiv.className = "success";
        fetchCapabilities();
      } else if (response.status === 401) {
        messageDiv.textContent = "Access denied. Please sign in as a Practice Lead.";
        messageDiv.className = "error";
      } else {
        messageDiv.textContent = result.detail || "An error occurred";
        messageDiv.className = "error";
      }

      messageDiv.classList.remove("hidden");
      setTimeout(() => messageDiv.classList.add("hidden"), 5000);
    } catch (error) {
      messageDiv.textContent = "Failed to unregister. Please try again.";
      messageDiv.className = "error";
      messageDiv.classList.remove("hidden");
      console.error("Error unregistering:", error);
    }
  }

  registerForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const email = document.getElementById("email").value;
    const capability = document.getElementById("capability").value;

    try {
      const response = await fetch(
        `/capabilities/${encodeURIComponent(capability)}/register?email=${encodeURIComponent(email)}`,
        { method: "POST" }
      );

      const result = await response.json();

      if (response.ok) {
        messageDiv.textContent = result.message;
        messageDiv.className = "success";
        registerForm.reset();
        fetchCapabilities();
      } else {
        messageDiv.textContent = result.detail || "An error occurred";
        messageDiv.className = "error";
      }

      messageDiv.classList.remove("hidden");
      setTimeout(() => messageDiv.classList.add("hidden"), 5000);
    } catch (error) {
      messageDiv.textContent = "Failed to register. Please try again.";
      messageDiv.className = "error";
      messageDiv.classList.remove("hidden");
      console.error("Error registering:", error);
    }
  });

  // Restore session on page load
  const savedToken = getToken();
  if (savedToken) {
    fetch("/auth/me", { headers: { Authorization: `Bearer ${savedToken}` } })
      .then((r) => r.json())
      .then((data) => {
        if (data.authenticated) {
          currentUser = data.username;
        } else {
          clearToken();
        }
        updateAuthUI();
        fetchCapabilities();
      })
      .catch(() => {
        clearToken();
        updateAuthUI();
        fetchCapabilities();
      });
  } else {
    updateAuthUI();
    fetchCapabilities();
  }
});

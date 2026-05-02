/**
 * Student Authentication JavaScript Enhancements
 * Add this to login.js or include as a separate script after the existing login code
 */

// ─────────────────────────────────────────────────────────
// STUDENT AUTH TOGGLE
// ─────────────────────────────────────────────────────────

function switchStudentAuth(method) {
  // Update toggle buttons
  document.querySelectorAll('.auth-toggle-btn').forEach(btn => {
    btn.classList.remove('active');
  });
  event.target.classList.add('active');
  
  // Show/hide sections
  const googleSection = document.getElementById('student-google-section');
  const emailSection = document.getElementById('student-email-section');
  
  if (method === 'google') {
    googleSection.style.display = 'block';
    emailSection.style.display = 'none';
  } else {
    googleSection.style.display = 'none';
    emailSection.style.display = 'block';
  }
}

// ============================================
// API CONFIGURATION
// ============================================
const API_BASE_URL = `http://${window.location.hostname}:3000/api`;

// ─────────────────────────────────────────────────────────
// STUDENT EMAIL/PASSWORD LOGIN
// ─────────────────────────────────────────────────────────

document.getElementById('studentLoginForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  
  const email = document.getElementById('student-auth-email').value.trim();
  const password = document.getElementById('student-auth-password').value;
  const submitBtn = e.target.querySelector('.login-btn');
  const originalText = submitBtn.innerHTML;
  
  hideError('student');
  submitBtn.innerHTML = '<i class="fa fa-spinner fa-spin"></i> Signing in...';
  submitBtn.disabled = true;
  
  try {
    const response = await fetch(`${API_BASE_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ 
        email, 
        password,
        role: 'student' // Explicitly indicate student login
      })
    });
    
    const data = await response.json();
    
    if (data.success) {
      // Store auth data
      sessionStorage.setItem('currentUser', JSON.stringify(data.user));
      sessionStorage.setItem('token', data.token);
      localStorage.setItem('user', JSON.stringify(data.user));
      localStorage.setItem('authToken', data.token);
      
      showToast('Login successful! Welcome back.', 'success');
      
      setTimeout(() => {
        window.location.href = '/student';
      }, 1000);
    } else {
      if (data.requiresGoogleLink) {
        // Show link account modal
        showLinkAccountModal(email, data.googleUid);
      } else {
        showError('student', data.message || 'Invalid email or password');
      }
    }
  } catch (error) {
    console.error('Student login error:', error);
    showError('student', 'Connection error. Please try again.');
  } finally {
    submitBtn.innerHTML = originalText;
    submitBtn.disabled = false;
  }
});

// ─────────────────────────────────────────────────────────
// ENHANCED GOOGLE SIGN-IN WITH ACCOUNT LINKING
// ─────────────────────────────────────────────────────────

async function signInWithGoogle() {
  showToast('Google sign-in is disabled. Use email/password login.', 'info');
}

// ─────────────────────────────────────────────────────────
// LINK ACCOUNT MODAL FUNCTIONS
// ─────────────────────────────────────────────────────────

let pendingLinkData = null;

function showLinkAccountModal(email, googleUid, name = '', photoURL = '') {
  pendingLinkData = { email, googleUid, name, photoURL };
  document.getElementById('link-modal-email').textContent = email;
  document.getElementById('linkAccountModal').classList.add('active');
}

function closeLinkModal() {
  document.getElementById('linkAccountModal').classList.remove('active');
  pendingLinkData = null;
  
  // Reset form
  document.getElementById('link-account-password').value = '';
  document.getElementById('link-account-form').style.display = 'block';
  document.getElementById('link-success').style.display = 'none';
}

async function confirmLinkAccount() {
  if (!pendingLinkData) return;
  
  const password = document.getElementById('link-account-password').value;
  if (!password) {
    showToast('Please enter your password', 'warning');
    return;
  }
  
  try {
    const response = await fetch(`${API_BASE_URL}/auth/link-account`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: pendingLinkData.email,
        googleUid: pendingLinkData.googleUid,
        password: password
      })
    });
    
    const data = await response.json();
    
    if (data.success) {
      // Show success state
      document.getElementById('link-account-form').style.display = 'none';
      document.getElementById('link-success').style.display = 'block';
      
      // Auto login after short delay
      setTimeout(() => {
        sessionStorage.setItem('currentUser', JSON.stringify(data.user));
        sessionStorage.setItem('token', data.token);
        localStorage.setItem('user', JSON.stringify(data.user));
        localStorage.setItem('authToken', data.token);
        
        window.location.href = '/student';
      }, 2000);
    } else {
      showToast(data.message || 'Failed to link accounts', 'error');
    }
  } catch (error) {
    console.error('Link account error:', error);
    showToast('Connection error. Please try again.', 'error');
  }
}

async function sendVerificationEmail() {
  if (!pendingLinkData) return;
  
  try {
    const response = await fetch('https://evaltrack-system.onrender.com/api/auth/send-link-verification', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: pendingLinkData.email,
        googleUid: pendingLinkData.googleUid
      })
    });
    
    const data = await response.json();
    
    if (data.success) {
      document.getElementById('link-account-form').style.display = 'none';
      document.getElementById('link-success').style.display = 'block';
      document.querySelector('#link-success h4').textContent = 'Verification Email Sent!';
      document.querySelector('#link-success p').textContent = 
        'Please check your email and click the verification link to complete the account linking.';
    } else {
      showToast(data.message || 'Failed to send verification email', 'error');
    }
  } catch (error) {
    console.error('Send verification error:', error);
    showToast('Connection error. Please try again.', 'error');
  }
}

// ─────────────────────────────────────────────────────────
// FORGOT PASSWORD FUNCTIONS
// ─────────────────────────────────────────────────────────

function showForgotPasswordModal() {
  document.getElementById('forgotPasswordModal').classList.add('active');
}

function closeForgotModal() {
  document.getElementById('forgotPasswordModal').classList.remove('active');
  
  // Reset form
  document.getElementById('forgotPasswordForm').reset();
  document.getElementById('forgotPasswordForm').style.display = 'block';
  document.getElementById('forgot-success').style.display = 'none';
}

document.getElementById('forgotPasswordForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  
  const email = document.getElementById('forgot-email').value.trim();
  const submitBtn = e.target.querySelector('button[type="submit"]');
  const originalText = submitBtn.innerHTML;
  
  submitBtn.innerHTML = '<i class="fa fa-spinner fa-spin"></i> Sending...';
  submitBtn.disabled = true;
  
  try {
    const response = await fetch('https://evaltrack-system.onrender.com/api/auth/forgot-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, role: 'student' })
    });
    
    const data = await response.json();
    
    if (data.success) {
      document.getElementById('forgotPasswordForm').style.display = 'none';
      document.getElementById('forgot-success').style.display = 'block';
    } else {
      showToast(data.message || 'Failed to send reset email', 'error');
    }
  } catch (error) {
    console.error('Forgot password error:', error);
    showToast('Connection error. Please try again.', 'error');
  } finally {
    submitBtn.innerHTML = originalText;
    submitBtn.disabled = false;
  }
});

// Close modals on overlay click
document.querySelectorAll('.modal-overlay').forEach(modal => {
  modal.addEventListener('click', (e) => {
    if (e.target === modal) {
      modal.classList.remove('active');
    }
  });
});

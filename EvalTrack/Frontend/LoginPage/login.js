/**
 * EvalTrack Login JavaScript
 * Handles authentication, role switching, and UI interactions
 */

// Firebase auth removed by project request.
const APP_CONFIG = window.__APP_CONFIG__ || {};
const API_BASE_URL = APP_CONFIG.API_BASE_URL || `http://${window.location.hostname}:3000/api`;
const SUPABASE_URL = APP_CONFIG.SUPABASE_URL || '';
const SUPABASE_PUBLISHABLE_KEY = APP_CONFIG.SUPABASE_PUBLISHABLE_KEY || '';
let supabaseClient = null;

async function ensureSupabaseLibraryLoaded() {
  if (window.supabase && window.supabase.createClient) return true;

  const sources = [
    'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2',
    'https://unpkg.com/@supabase/supabase-js@2'
  ];

  for (const src of sources) {
    try {
      await new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = src;
        script.async = true;
        script.onload = resolve;
        script.onerror = () => reject(new Error(`Failed to load ${src}`));
        document.head.appendChild(script);
      });

      if (window.supabase && window.supabase.createClient) return true;
    } catch (err) {
      console.warn(err.message);
    }
  }

  return !!(window.supabase && window.supabase.createClient);
}

// ============================================
// ROLE SWITCHING
// ============================================
function switchRole(role) {
  document.querySelectorAll('.role-btn').forEach(btn => btn.classList.remove('active'));
  document.querySelectorAll('.login-section').forEach(sec => sec.classList.remove('active'));

  event.target.classList.add('active');
  document.getElementById(role + '-section').classList.add('active');
}

// Role button event listeners
document.querySelectorAll('.role-btn').forEach(btn => {
  btn.addEventListener('click', function() {
    const role = this.getAttribute('data-role');

    document.querySelectorAll('.role-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.login-section').forEach(s => s.classList.remove('active'));

    this.classList.add('active');
    document.getElementById(role + '-section').classList.add('active');
  });
});

// ============================================
// PASSWORD TOGGLE
// ============================================
function togglePassword(inputId, iconId) {
  const passwordInput = document.getElementById(inputId);
  const toggleIcon = document.getElementById(iconId);

  if (passwordInput.type === 'password') {
    passwordInput.type = 'text';
    toggleIcon.className = 'fa fa-eye-slash';
  } else {
    passwordInput.type = 'password';
    toggleIcon.className = 'fa fa-eye';
  }
}

// Password toggle event listeners
document.querySelectorAll('.password-toggle').forEach(btn => {
  btn.addEventListener('click', function() {
    const targetId = this.getAttribute('data-target');
    const iconId = this.getAttribute('data-icon');
    togglePassword(targetId, iconId);
  });
});

// ============================================
// CAPS LOCK DETECTION
// ============================================
const passwordInput = document.getElementById('faculty-password');
if (passwordInput) {
  passwordInput.addEventListener('keyup', function(e) {
    const warning = document.getElementById('faculty-caps-warning');
    if (e.getModifierState('CapsLock')) {
      warning.classList.add('show');
    } else {
      warning.classList.remove('show');
    }
  });

  passwordInput.addEventListener('blur', function() {
    document.getElementById('faculty-caps-warning').classList.remove('show');
  });
}

// ============================================
// FACULTY LOGIN HANDLER
// ============================================
document.getElementById('facultyLoginForm').addEventListener('submit', async (e) => {
  e.preventDefault();

  const email = document.getElementById('faculty-email').value;
  const password = document.getElementById('faculty-password').value;
  const submitBtn = e.target.querySelector('.login-btn');
  const originalText = submitBtn.innerHTML;

  hideError('faculty');
  submitBtn.innerHTML = '<i class="fa fa-spinner fa-spin"></i> Logging in...';
  submitBtn.disabled = true;

  try {
    const response = await fetch(`${API_BASE_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    });

    const data = await response.json();

    if (data.success) {
      // Store in ALL storage variants so all pages can find it
      const userJSON = JSON.stringify(data.user);
      const token = data.token || '';
      
      // Standardize on currentUser and authToken
      localStorage.setItem('currentUser', userJSON);
      localStorage.setItem('user', userJSON);
      sessionStorage.setItem('currentUser', userJSON);
      sessionStorage.setItem('user', userJSON);
      
      localStorage.setItem('authToken', token);
      localStorage.setItem('token', token);
      sessionStorage.setItem('authToken', token);
      sessionStorage.setItem('token', token);
      
      // DEBUG: Verify storage worked
      console.log('DEBUG Login: Stored user and token in all storage locations');

      showToast('Login successful! Redirecting...', 'success');

      setTimeout(() => {
        const role = (data.user.role || '').toLowerCase().replace(/[\s\-_]/g, '');
        if (role === 'admin' || role === 'dean') {
          window.location.href = '../AdminPage/admin.html';
        } else if (role === 'programhead' || role === 'instructor' || role === 'faculty') {
          window.location.href = '../ProgramHeadPage/ProgramHead.html';
        } else if (role === 'student') {
          window.location.href = '../StudentPage/student.html';
        } else {
          window.location.href = '../LoginPage/login.html';
        }
      }, 1000);
    } else {
      showError('faculty', data.message || 'Invalid credentials');
    }
  } catch (error) {
    console.error('Login error:', error);
    showError('faculty', 'Connection error. Please try again.');
  } finally {
    submitBtn.innerHTML = originalText;
    submitBtn.disabled = false;
  }
});

// ============================================
// STUDENT LOGIN HANDLER
// ============================================
document.getElementById('studentLoginForm').addEventListener('submit', async (e) => {
  e.preventDefault();

  const email = document.getElementById('student-email').value;
  const password = document.getElementById('student-password').value;
  const submitBtn = e.target.querySelector('.login-btn');
  const originalText = submitBtn.innerHTML;

  hideError('student');
  submitBtn.innerHTML = '<i class="fa fa-spinner fa-spin"></i> Authenticating...';
  submitBtn.disabled = true;

  try {
    const response = await fetch(`${API_BASE_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, role: 'student' })
    });

    const data = await response.json();

    if (data.success) {
      const userJSON = JSON.stringify(data.user);
      const token = data.token || '';
      
      // Update ALL storage locations to prevent stale data
      localStorage.setItem('currentUser', userJSON);
      localStorage.setItem('user', userJSON);
      sessionStorage.setItem('currentUser', userJSON);
      sessionStorage.setItem('user', userJSON);
      
      localStorage.setItem('authToken', token);
      localStorage.setItem('token', token);
      sessionStorage.setItem('authToken', token);
      sessionStorage.setItem('token', token);
      
      showToast('Welcome back, Student!', 'success');

      setTimeout(() => {
        window.location.href = '../StudentPage/student.html';
      }, 1000);
    } else {
      showError('student', data.message || 'Invalid student credentials');
    }
  } catch (error) {
    console.error('Student login error:', error);
    showError('student', 'Connection error. Please try again.');
  } finally {
    submitBtn.innerHTML = originalText;
    submitBtn.disabled = false;
  }
});

// ============================================
// GOOGLE SIGN IN FOR STUDENTS
// ============================================
document.getElementById('google-signin-btn')?.addEventListener('click', signInWithGoogle);

async function signInWithGoogle() {
  const btn = document.getElementById('google-signin-btn');
  const originalContent = btn.innerHTML;
  
  btn.disabled = true;
  btn.innerHTML = '<i class="fa fa-spinner fa-spin"></i> Connecting to Google...';
  
  try {
    if (!supabaseClient) {
      throw new Error('Supabase client not initialized.');
    }

    const redirectTo = `${window.location.origin}${window.location.pathname}`;
    const { error } = await supabaseClient.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo,
        queryParams: {
          prompt: 'select_account'
        }
      }
    });

    if (error) {
      throw error;
    }
    // Browser will redirect to Google
  } catch (error) {
    console.error('Google OAuth start error:', error);
    showError('student', error.message || 'Google sign-in failed. Please try again.');
    btn.disabled = false;
    btn.innerHTML = originalContent;
  }
}

async function completeGoogleLoginIfReturned() {
  try {
    if (!supabaseClient) return;

    // Exchange OAuth code if present (PKCE flow)
    const currentUrl = new URL(window.location.href);
    const authCode = currentUrl.searchParams.get('code');
    if (authCode) {
      const { error: exchangeError } = await supabaseClient.auth.exchangeCodeForSession(window.location.href);
      if (exchangeError) {
        throw exchangeError;
      }
      // Remove auth code from URL after successful exchange
      currentUrl.searchParams.delete('code');
      window.history.replaceState({}, document.title, currentUrl.toString());
    }

    const { data, error } = await supabaseClient.auth.getUser();
    if (error || !data?.user) return;

    const googleUser = data.user;
    const email = googleUser.email;
    const name = (googleUser.user_metadata && (googleUser.user_metadata.full_name || googleUser.user_metadata.name)) || email;
    if (!email) {
      throw new Error('Google account has no email.');
    }

    // Ensure app user exists (or create default student) via backend
    const roleCheckRes = await fetch(`${API_BASE_URL}/check-role`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, name })
    });
    const roleCheck = await roleCheckRes.json();
    if (!roleCheck.success) {
      throw new Error(roleCheck.message || 'Unable to verify account role.');
    }

    // Request JWT + unified user object using backend login flow
    const loginRes = await fetch(`${API_BASE_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, isGoogleLogin: true })
    });
    const loginData = await loginRes.json();
    if (!loginData.success) {
      throw new Error(loginData.message || 'Backend login failed after Google authentication.');
    }

    const userJSON = JSON.stringify(loginData.user);
    const token = loginData.token || '';

    localStorage.setItem('currentUser', userJSON);
    localStorage.setItem('user', userJSON);
    sessionStorage.setItem('currentUser', userJSON);
    sessionStorage.setItem('user', userJSON);
    localStorage.setItem('authToken', token);
    localStorage.setItem('token', token);
    sessionStorage.setItem('authToken', token);
    sessionStorage.setItem('token', token);

    showToast('Google login successful! Redirecting...', 'success');

    setTimeout(() => {
      const role = (loginData.user.role || '').toLowerCase().replace(/[\s\-_]/g, '');
      if (role === 'admin' || role === 'dean') {
        window.location.href = '../AdminPage/admin.html';
      } else if (role === 'programhead' || role === 'instructor' || role === 'faculty') {
        window.location.href = '../ProgramHeadPage/ProgramHead.html';
      } else {
        window.location.href = '../StudentPage/student.html';
      }
    }, 800);
  } catch (err) {
    console.error('Google login completion error:', err);
    showError('student', err.message || 'Google sign-in callback failed.');
  } finally {
    const btn = document.getElementById('google-signin-btn');
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = `
        <img src="https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/google.svg" alt="Google" class="google-icon">
        <span>Sign in with Google</span>
      `;
    }
  }
}

// ============================================
// FORGOT PASSWORD
// ============================================
document.getElementById('forgot-password-link').addEventListener('click', function(e) {
  e.preventDefault();
  const email = document.getElementById('faculty-email').value;
  if (!email) {
    showToast('Please enter your email or ID first', 'error');
    document.getElementById('faculty-email').focus();
    return;
  }
  showToast('Password reset link would be sent to: ' + email, 'info');
});

// ============================================
// ERROR HANDLING
// ============================================
function showError(section, message) {
  document.getElementById(section + '-error-text').textContent = message;
  document.getElementById(section + '-error').style.display = 'flex';
}

function hideError(section) {
  document.getElementById(section + '-error').style.display = 'none';
}

// ============================================
// TOAST NOTIFICATIONS
// ============================================
function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  const toast = document.createElement('div');
  toast.className = `toast-item ${type}`;
  toast.innerHTML = `<i class="fa fa-${type === 'success' ? 'check-circle' : type === 'error' ? 'exclamation-circle' : 'info-circle'}"></i> <span>${message}</span>`;
  container.appendChild(toast);

  setTimeout(() => {
    toast.style.opacity = '0';
    setTimeout(() => toast.remove(), 300);
  }, 3000);
}

// ============================================
// PARTICLE BACKGROUND ANIMATION
// ============================================
const canvas = document.getElementById('particles');
if (canvas) {
  const ctx = canvas.getContext('2d');
  let particles = [];

  function resizeCanvas() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
  }

  function createParticles() {
    particles = [];
    const particleCount = Math.min(50, Math.floor((canvas.width * canvas.height) / 15000));
    for (let i = 0; i < particleCount; i++) {
      particles.push({
        x: Math.random() * canvas.width,
        y: Math.random() * canvas.height,
        radius: Math.random() * 2 + 1,
        speedX: (Math.random() - 0.5) * 0.5,
        speedY: (Math.random() - 0.5) * 0.5,
        opacity: Math.random() * 0.5 + 0.2
      });
    }
  }

  function drawParticles() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    particles.forEach(p => {
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255, 255, 255, ${p.opacity})`;
      ctx.fill();

      p.x += p.speedX;
      p.y += p.speedY;

      if (p.x < 0) p.x = canvas.width;
      if (p.x > canvas.width) p.x = 0;
      if (p.y < 0) p.y = canvas.height;
      if (p.y > canvas.height) p.y = 0;
    });

    requestAnimationFrame(drawParticles);
  }

  resizeCanvas();
  createParticles();
  drawParticles();

  window.addEventListener('resize', () => {
    resizeCanvas();
    createParticles();
  });
}

// ============================================
// REMEMBER ME FUNCTIONALITY
// ============================================
const rememberCheckbox = document.getElementById('faculty-remember');
if (rememberCheckbox) {
  const savedEmail = localStorage.getItem('rememberedEmail');
  if (savedEmail) {
    document.getElementById('faculty-email').value = savedEmail;
    rememberCheckbox.checked = true;
  }

  document.getElementById('facultyLoginForm').addEventListener('submit', function() {
    if (rememberCheckbox.checked) {
      localStorage.setItem('rememberedEmail', document.getElementById('faculty-email').value);
    } else {
      localStorage.removeItem('rememberedEmail');
    }
  });
}

// ============================================
// SUPABASE INIT + GOOGLE CALLBACK HANDLER
// ============================================
document.addEventListener('DOMContentLoaded', async () => {
  const supabaseLoaded = await ensureSupabaseLibraryLoaded();
  if (!supabaseLoaded) {
    console.error('Supabase CDN failed to load.');
    return;
  }

  if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) {
    console.warn('Supabase config missing. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.');
    return;
  }

  supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true
    }
  });

  // Complete Google OAuth flow if user is returning from provider redirect
  await completeGoogleLoginIfReturned();
});

// ============================================
// GLASS CARD INTERACTIVE EFFECTS
// ============================================
const card = document.getElementById('glassCard');
const shine = document.getElementById('shine');

if (card && shine) {
  // UI Professional Hover Logic (3D Tilt & Light Reflection)
  card.addEventListener('mousemove', (e) => {
    const rect = card.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    // Move the reflection spotlight
    card.style.setProperty('--x', `${(x / rect.width) * 100}%`);
    card.style.setProperty('--y', `${(y / rect.height) * 100}%`);

    // Calculate Tilt Angles
    const rotateX = ((y / rect.height) - 0.5) * -10; // Max 10 deg
    const rotateY = ((x / rect.width) - 0.5) * 10;
    
    card.style.transform = `rotateX(${rotateX}deg) rotateY(${rotateY}deg)`;
  });

  // Reset Tilt when mouse leaves
  card.addEventListener('mouseleave', () => {
    card.style.transform = `rotateX(0deg) rotateY(0deg)`;
  });

  // The "Break" Interactivity
  card.addEventListener('mousedown', (e) => {
    // Trigger Shake
    card.classList.add('impact');
    setTimeout(() => card.classList.remove('impact'), 200);

    // Create Shatter
    const crack = document.createElement('div');
    crack.className = 'crack';
    const rect = card.getBoundingClientRect();
    crack.style.left = (e.clientX - rect.left - 175) + 'px';
    crack.style.top = (e.clientY - rect.top - 175) + 'px';
    crack.style.transform = `rotate(${Math.random() * 360}deg)`;
    card.appendChild(crack);
  });
}

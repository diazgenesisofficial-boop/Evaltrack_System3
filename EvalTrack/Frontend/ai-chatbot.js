/**
 * EvalTrack AI Chatbot (shared)
 * Used by: AdminPage, StudentPage (static frontend)
 *
 * Depends on:
 * - window.API_BASE_URL (default: http://localhost:3000/api)
 * - optional global authFetch(url, options) function (preferred)
 * - optional window.showToast(msg,type)
 * - storage: localStorage/sessionStorage token + currentUser
 */
(() => {
  const OVERLAY_ID = 'ai-chatbot-overlay';
  const TITLE_ID = 'chatbot-title';
  const MESSAGES_ID = 'chatbot-messages';
  const INPUT_ID = 'chatbot-input';
  const SEND_ID = 'chatbot-send-btn';

  const STORAGE_KEY = 'evaltrack_ai_chat_history_v1';

  function resolveApiBaseUrl() {
    if (typeof window.API_BASE_URL !== 'undefined' && window.API_BASE_URL) return window.API_BASE_URL;
    const isLocal =
      window.location.hostname === 'localhost' ||
      window.location.hostname === '127.0.0.1' ||
      window.location.hostname === '::1';
    return isLocal ? 'http://localhost:3000/api' : 'https://evaltrack-system.onrender.com/api';
  }

  function getAuthToken() {
    return (
      sessionStorage.getItem('authToken') ||
      sessionStorage.getItem('token') ||
      localStorage.getItem('authToken') ||
      localStorage.getItem('token') ||
      null
    );
  }

  function getCurrentUser() {
    // Prefer pages that set a global currentUser
    if (window.currentUser && window.currentUser.id) return window.currentUser;
    const userStr =
      sessionStorage.getItem('currentUser') ||
      sessionStorage.getItem('user') ||
      localStorage.getItem('currentUser') ||
      localStorage.getItem('user');
    if (!userStr) return null;
    try {
      return JSON.parse(userStr);
    } catch {
      return null;
    }
  }

  function toast(msg, type = 'info') {
    if (typeof window.showToast === 'function') return window.showToast(msg, type);
    console.log(`[${type}] ${msg}`);
  }

  function getOverlayEl() {
    return document.getElementById(OVERLAY_ID);
  }
  function getMessagesEl() {
    return document.getElementById(MESSAGES_ID);
  }
  function getInputEl() {
    return document.getElementById(INPUT_ID);
  }

  function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = String(text ?? '');
    return div.innerHTML;
  }

  function historyRead() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  }

  function historyWrite(obj) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(obj));
    } catch (e) {
      console.warn('Failed to write chat history', e);
    }
  }

  function historyKeyFor(topic) {
    const u = getCurrentUser();
    const uid = u?.id ? String(u.id) : 'anon';
    return `${uid}::${String(topic || 'General')}`;
  }

  function clearChatHistory(topic = window._aiChatbotTopic || 'General') {
    const all = historyRead();
    delete all[historyKeyFor(topic)];
    historyWrite(all);
    const area = getMessagesEl();
    if (area) area.innerHTML = '';
    toast('Chat history cleared', 'success');
  }

  function addBubble(text, sender, opts = {}) {
    const area = getMessagesEl();
    if (!area) return;

    const wrap = document.createElement('div');
    wrap.className = `chat-bubble ${sender}`;
    if (opts.id) wrap.id = opts.id;

    const avatar = document.createElement('div');
    avatar.className = 'chat-avatar';
    avatar.innerHTML = sender === 'user' ? '<i class="fa fa-user"></i>' : '<i class="fa fa-robot"></i>';

    const content = document.createElement('div');
    content.className = 'chat-content';
    content.innerHTML = sender === 'bot' ? String(text || '...').replace(/\n/g, '<br>') : escapeHtml(text).replace(/\n/g, '<br>');

    wrap.appendChild(avatar);
    wrap.appendChild(content);
    area.appendChild(wrap);
    area.scrollTop = area.scrollHeight;
  }

  function saveHistory(topic, sender, message) {
    const key = historyKeyFor(topic);
    const all = historyRead();
    const session = all[key] || { topic, messages: [], updatedAt: Date.now() };
    session.messages = Array.isArray(session.messages) ? session.messages : [];
    session.messages.push({ sender, message: String(message || ''), at: Date.now() });
    // cap to avoid uncontrolled growth
    if (session.messages.length > 50) session.messages = session.messages.slice(-50);
    session.updatedAt = Date.now();
    all[key] = session;
    historyWrite(all);
  }

  function loadHistory(topic) {
    const key = historyKeyFor(topic);
    const all = historyRead();
    const session = all[key];
    const area = getMessagesEl();
    if (!area) return false;
    area.innerHTML = '';

    if (!session || !Array.isArray(session.messages) || session.messages.length === 0) return false;

    session.messages.slice(-30).forEach((m) => {
      addBubble(m.message, m.sender === 'user' ? 'user' : 'bot');
    });
    return true;
  }

  async function authFetchFallback(url, options = {}) {
    const token = getAuthToken();
    const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
    if (token) headers['Authorization'] = `Bearer ${token}`;
    return fetch(url, { ...options, headers });
  }

  async function callAiChat({ topic, query, context, userRole }) {
    const API_BASE_URL = resolveApiBaseUrl();
    const url = `${API_BASE_URL}/ai/chat`;
    const payload = { topic, query, context, userRole };

    const fetcher = typeof window.authFetch === 'function' ? window.authFetch : authFetchFallback;
    const res = await fetcher(url, { method: 'POST', body: JSON.stringify(payload) });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(`AI server error ${res.status}: ${text}`);
    }
    return await res.json();
  }

  function openAIChatbot(title, intro) {
    const overlay = getOverlayEl();
    if (!overlay) {
      console.error(`Missing #${OVERLAY_ID} element`);
      return;
    }

    const t = String(title || 'AI Assistant');
    const titleEl = document.getElementById(TITLE_ID);
    if (titleEl) titleEl.textContent = t;

    overlay.style.display = 'flex';
    window._aiChatbotTopic = t;

    const hadHistory = loadHistory(t);
    if (!hadHistory) {
      const area = getMessagesEl();
      if (area) area.innerHTML = '';
      addBubble(intro || 'Hello! How can I help you today?', 'bot');
      saveHistory(t, 'bot', intro || 'Hello! How can I help you today?');
    }

    const input = getInputEl();
    if (input) input.focus();
  }

  async function sendChatbotMsg() {
    const topic = window._aiChatbotTopic || 'AI Assistant';
    const input = getInputEl();
    if (!input) return;
    const txt = String(input.value || '').trim();
    if (!txt) return;

    addBubble(txt, 'user');
    saveHistory(topic, 'user', txt);
    input.value = '';

    const tid = `ai-bot-${Date.now()}`;
    addBubble('Typing...', 'bot', { id: tid });

    try {
      const user = getCurrentUser();
      const role = userRoleFromUser(user);
      const d = await callAiChat({ topic, query: txt, context: topic, userRole: role });
      const reply = d?.reply || d?.content || d?.message || 'No reply';

      // replace typing bubble content
      const bubble = document.getElementById(tid);
      if (bubble) {
        const contentEl = bubble.querySelector('.chat-content');
        if (contentEl) contentEl.innerHTML = String(reply).replace(/\n/g, '<br>');
      } else {
        addBubble(reply, 'bot');
      }
      saveHistory(topic, 'bot', reply);
    } catch (err) {
      console.error('AI chat error:', err);
      const bubble = document.getElementById(tid);
      const msg = `Connection error. ${err.message || ''}`.trim();
      if (bubble) {
        const contentEl = bubble.querySelector('.chat-content');
        if (contentEl) contentEl.innerHTML = escapeHtml(msg);
      } else {
        addBubble(msg, 'bot');
      }
      toast('AI is unreachable. Check backend is running.', 'error');
    }
  }

  function userRoleFromUser(user) {
    const role = (user?.role || '').toString().toLowerCase();
    if (!role) return 'user';
    if (role.includes('admin')) return 'Admin';
    if (role.includes('dean')) return 'Dean';
    if (role.includes('program')) return 'Program Head';
    if (role.includes('instructor') || role.includes('faculty')) return 'Instructor';
    if (role.includes('student')) return 'Student';
    return role;
  }

  function bindOnce() {
    const sendBtn = document.getElementById(SEND_ID);
    const input = getInputEl();
    const overlay = getOverlayEl();
    if (!sendBtn || !input || !overlay) return;
    if (overlay.dataset.aiChatbotBound === '1') return;
    overlay.dataset.aiChatbotBound = '1';

    sendBtn.addEventListener('click', sendChatbotMsg);
    input.addEventListener('keypress', (e) => {
      if (e.key === 'Enter') sendChatbotMsg();
    });
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) overlay.style.display = 'none';
    });
  }

  // Expose API
  window.openAIChatbot = openAIChatbot;
  window.sendChatbotMsg = sendChatbotMsg;
  window.clearChatHistory = clearChatHistory;

  // Bind when DOM ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bindOnce);
  } else {
    bindOnce();
  }
})();


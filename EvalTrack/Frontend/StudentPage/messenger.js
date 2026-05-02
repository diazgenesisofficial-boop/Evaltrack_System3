/**
 * Professional Messenger System
 * WhatsApp/Messenger-style Chat
 * 
 * Features:
 * - Real-time messaging (polling every 3s)
 * - Typing indicators
 * - Online/offline status
 * - Read receipts (✓, ✓✓, blue ✓✓)
 * - Message search
 * - Auto-scroll to latest
 * - Enter to send, Shift+Enter for new line
 * - File uploads
 * - Message edit/delete
 */

// API Configuration - use existing if available
if (typeof window.API_BASE_URL === 'undefined') {
    window.API_BASE_URL = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
        ? 'http://localhost:3000/api'
        : 'https://evaltrack-system.onrender.com/api';
}

// Use the global API_BASE_URL or fallback
var MESSAGING_API_URL = window.API_BASE_URL || 'http://localhost:3000/api';
console.log('🔌 Messaging API Base URL:', MESSAGING_API_URL);

class ProfessionalMessenger {
    constructor() {
        this.currentContact = null;
        this.currentUser = null;
        this.contacts = [];
        this.pollingInterval = null;
        this.typingTimeout = null;
        this.isTyping = false;
        this.hasAuthError = false;
        this.socket = null;

        // Don't call init here, let the controller handle it
    }

    init() {
        if (this.isInitialized) return;
        console.log('🚀 Initializing Professional Messenger...');

        // Get current user
        this.currentUser = this.getCurrentUser();
        if (!this.currentUser) {
            console.error('❌ No user found');
            return;
        }

        this.isInitialized = true;
        console.log('✅ User loaded:', this.currentUser.name);

        // Initialize WebSocket
        this.initializeWebSocket();

        // Initialize UI
        this.setupEventListeners();
        this.loadContacts();
        this.startPolling();

        console.log('✅ Messenger initialized successfully');
    }

    // ========================================
    // WEBSOCKET INITIALIZATION
    // ========================================

    initializeWebSocket() {
        try {
            // Check if Socket.IO is available
            if (typeof io === 'undefined') {
                console.warn('⚠️ Socket.IO not available, using polling mode');
                return;
            }

            // Connect to backend server on port 3000
            const backendURL = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
                ? 'http://localhost:3000'
                : window.location.origin;

            // Initialize socket connection
            this.socket = io(backendURL, {
                auth: { token: this.getAuthToken() },
                reconnection: true,
                reconnectionDelay: 1000,
                reconnectionDelayMax: 5000,
                reconnectionAttempts: 5
            });

            // Connection events
            this.socket.on('connect', () => {
                console.log('✅ WebSocket connected:', this.socket.id);
                // Notify server of user connection
                this.socket.emit('user:connect', {
                    userId: this.currentUser.id,
                    userName: this.currentUser.name,
                    userRole: this.currentUser.role
                });
            });

            this.socket.on('disconnect', (reason) => {
                console.log('⚠️ WebSocket disconnected:', reason);
            });

            this.socket.on('connect_error', (error) => {
                console.error('❌ WebSocket connection error:', error);
            });

            // Message events
            this.socket.on('message:received', (data) => {
                console.log('📨 Message received via WebSocket:', data);
                // If this message is from current contact, append it
                if (this.currentContact && data.sender_id == this.currentContact.id) {
                    this.appendMessage(data);
                }
            });

            this.socket.on('message:edited', (data) => {
                console.log('📝 Message edited:', data);
                const messageEl = document.querySelector(`[data-message-id="${data.messageId}"]`);
                if (messageEl) {
                    const contentEl = messageEl.querySelector('.message-content');
                    if (contentEl) contentEl.textContent = data.content;
                    // Add edited tag if not present
                    if (!messageEl.querySelector('.edited-tag')) {
                        const metaEl = messageEl.querySelector('.message-meta');
                        if (metaEl) {
                            const editedSpan = document.createElement('span');
                            editedSpan.className = 'edited-tag';
                            editedSpan.textContent = '(edited)';
                            metaEl.insertBefore(editedSpan, metaEl.firstChild);
                        }
                    }
                }
            });

            this.socket.on('message:deleted', (data) => {
                console.log('🗑️ Message deleted:', data);
                const messageEl = document.querySelector(`[data-message-id="${data.messageId}"]`);
                if (messageEl) {
                    messageEl.style.opacity = '0.5';
                    const contentEl = messageEl.querySelector('.message-content');
                    if (contentEl) contentEl.textContent = '🗑️ This message was deleted';
                    messageEl.querySelector('.message-actions')?.remove();
                }
            });

            this.socket.on('typing:started', (data) => {
                console.log('⌨️ User typing:', data);
                if (this.currentContact && data.userId == this.currentContact.id) {
                    this.showTypingIndicator();
                }
            });

            this.socket.on('typing:stopped', (data) => {
                console.log('⌨️ User stopped typing:', data);
                this.hideTypingIndicator();
            });

            this.socket.on('user:online', (data) => {
                console.log('🟢 User online:', data);
                // Update contact status
                const contact = this.contacts.find(c => c.id == data.userId);
                if (contact) {
                    contact.is_online = true;
                    if (this.currentContact && this.currentContact.id == contact.id) {
                        this.renderChatHeader();
                    }
                }
            });

            this.socket.on('user:offline', (data) => {
                console.log('🔴 User offline:', data);
                // Update contact status
                const contact = this.contacts.find(c => c.id == data.userId);
                if (contact) {
                    contact.is_online = false;
                    if (this.currentContact && this.currentContact.id == contact.id) {
                        this.renderChatHeader();
                    }
                }
            });

            console.log('✅ WebSocket event handlers registered');

        } catch (error) {
            console.warn('⚠️ WebSocket initialization failed, using polling mode:', error);
        }
    }

    // ========================================
    // WEBSOCKET EVENT EMITTERS
    // ========================================

    emitTyping(recipientId) {
        if (this.socket && this.socket.connected) {
            this.socket.emit('typing:start', { recipientId });
        }
    }

    emitStopTyping(recipientId) {
        if (this.socket && this.socket.connected) {
            this.socket.emit('typing:stop', { recipientId });
        }
    }

    // ========================================
    // AUTHENTICATION HELPERS
    // ========================================

    getAuthToken() {
        // Use auth manager if available
        if (window.auth) {
            return window.auth.getToken();
        }

        // Fallback to manual check
        return localStorage.getItem('authToken') ||
            localStorage.getItem('token') ||
            sessionStorage.getItem('authToken') ||
            sessionStorage.getItem('token');
    }

    getCurrentUser() {
        // Use auth manager if available
        if (window.auth) {
            return window.auth.getCurrentUser();
        }

        // Fallback to manual check
        const userStr = localStorage.getItem('currentUser') ||
            localStorage.getItem('user') ||
            sessionStorage.getItem('currentUser') ||
            sessionStorage.getItem('user');
        if (!userStr) return null;
        try { return JSON.parse(userStr); }
        catch (e) { return null; }
    }

    async authFetch(url, options = {}) {
        // Use auth manager if available
        if (window.auth && window.auth.authFetch) {
            return window.auth.authFetch(url, options);
        }

        // Fallback to manual implementation
        const token = this.getAuthToken();

        if (!token) {
            console.error('❌ No authentication token found');
            if (!this.hasAuthError) {
                this.hasAuthError = true;
                localStorage.clear();
                sessionStorage.clear();
                window.location.href = '../LoginPage/login.html';
            }
            throw new Error('No authentication token');
        }

        const headers = { 'Content-Type': 'application/json', ...options.headers };
        headers['Authorization'] = `Bearer ${token}`;

        const response = await fetch(url, { ...options, headers });

        if (response.status === 401) {
            console.error('❌ 401 Unauthorized:', url);
            if (!this.hasAuthError) {
                this.hasAuthError = true;
                localStorage.clear();
                sessionStorage.clear();
                window.location.href = '../LoginPage/login.html';
            }
            throw new Error('Authentication expired');
        }

        if (response.status === 403) {
            console.error('❌ 403 Forbidden:', url);
            throw new Error('Access denied');
        }

        return response;
    }

    // ========================================
    // CONTACTS & CONVERSATIONS
    // ========================================

    async loadContacts() {
        try {
            console.log('📥 Loading contacts...');
            const response = await this.authFetch(`${MESSAGING_API_URL}/messages/contacts`);
            const data = await response.json();

            if (data.success && data.contacts) {
                // Backend returns grouped contacts: { program_head: [...], instructor: [...] }
                // Flatten the object into a single array
                let contactsArray = [];
                if (Array.isArray(data.contacts)) {
                    contactsArray = data.contacts;
                } else if (typeof data.contacts === 'object') {
                    contactsArray = Object.values(data.contacts).flat();
                } else {
                    contactsArray = [];
                }

                // FILTER OUT SELF - Important so you don't message yourself
                if (this.currentUser) {
                    const myId = String(this.currentUser.id);
                    this.contacts = contactsArray.filter(contact => String(contact.id) !== myId);
                } else {
                    this.contacts = contactsArray;
                }

                console.log(`✅ Loaded ${this.contacts.length} contacts (filtered)`);
                this.renderContacts(this.contacts);
            } else {
                console.warn('⚠️ No contacts found');
                this.renderContacts([]);
            }
        } catch (error) {
            console.error('❌ Error loading contacts:', error);
            this.showError('Failed to load contacts');
        }
    }

    renderContacts(contacts) {
        const container = document.getElementById('conversations-list');
        if (!container) return;

        if (contacts.length === 0) {
            container.innerHTML = `
                <div style="padding: 40px; text-align: center; color: #9ca3af;">
                    <i class="fa fa-user-slash" style="font-size: 48px; margin-bottom: 16px; display: block;"></i>
                    <p style="font-size: 15px;">No contacts available</p>
                    <p style="font-size: 13px; margin-top: 8px;">You can message your Program Head and Instructors</p>
                </div>
            `;
            return;
        }

        container.innerHTML = contacts.map(contact => this.renderContactItem(contact)).join('');
    }

    // ========================================
    // CHAT FUNCTIONALITY
    // ========================================

    async selectContact(contactId, contactName, contactRole) {
        console.log(`💬 Selected contact: ${contactName} (${contactRole})`);

        this.currentContact = { id: contactId, name: contactName, role: contactRole };

        // Show chat UI
        const emptyState = document.getElementById('chat-empty-state');
        const chatActive = document.getElementById('chat-active');
        if (emptyState) emptyState.style.display = 'none';
        if (chatActive) chatActive.style.display = 'flex';

        // Render header
        this.renderChatHeader();

        // Highlight selected conversation
        document.querySelectorAll('.conversation-item').forEach(item => {
            item.classList.remove('active');
        });

        // Find and highlight the clicked item
        const items = document.querySelectorAll('.conversation-item');
        for (const item of items) {
            if (item.getAttribute('onclick')?.includes(contactId)) {
                item.classList.add('active');
                break;
            }
        }

        // Load messages
        await this.loadMessages(contactId);

        // Mark messages as read
        await this.markAsRead(contactId);

        // Focus input
        const input = document.getElementById('message-input');
        if (input) input.focus();
    }

    async loadMessages(contactId) {
        try {
            console.log(`📥 Loading messages with ${contactId}...`);
            const response = await this.authFetch(`${MESSAGING_API_URL}/messages/${contactId}`);
            const data = await response.json();

            const messages = data.success ? data.messages : [];
            console.log(`✅ Loaded ${messages.length} messages`);

            this.renderMessages(messages);
            this.scrollToBottom();
        } catch (error) {
            console.error('❌ Error loading messages:', error);
        }
    }

    renderMessages(messages) {
        const container = document.getElementById('messages-container');
        if (!container) return;

        if (messages.length === 0) {
            container.innerHTML = `
                <div style="text-align: center; padding: 60px 20px; color: #9ca3af;">
                    <i class="fa fa-comments" style="font-size: 64px; margin-bottom: 16px; display: block;"></i>
                    <p style="font-size: 16px; font-weight: 600;">No messages yet</p>
                    <p style="font-size: 14px; margin-top: 8px;">Send your first message!</p>
                </div>
            `;
            return;
        }

        let lastDate = null;
        let html = '';

        messages.forEach((msg, index) => {
            const msgDate = new Date(msg.created_at).toDateString();

            // Add date separator
            if (msgDate !== lastDate) {
                html += `
                    <div class="date-separator">
                        <span>${this.formatDate(msg.created_at)}</span>
                    </div>
                `;
                lastDate = msgDate;
            }

            const isSent = msg.sender_id == this.currentUser.id;
            const time = new Date(msg.created_at).toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit'
            });

            html += `
                <div class="message-wrapper ${isSent ? 'sent' : 'received'}" data-message-id="${msg.id}">
                    <div class="message-bubble">
                        ${msg.file_url ? this.renderFileAttachment(msg) : ''}
                        <div class="message-content">${this.escapeHtml(msg.content)}</div>
                        <div class="message-meta">
                            <span class="message-time">${time}</span>
                            ${msg.is_edited ? '<span class="edited-tag">(edited)</span>' : ''}
                            ${isSent ? `<span class="message-status ${msg.is_read ? 'read-icon' : 'delivered-icon'}">
                                ${msg.is_read ? '✓✓' : '✓✓'}
                            </span>` : ''}
                        </div>
                        ${isSent && this.canModifyMessage(msg.created_at) ? `
                            <div class="message-actions">
                                <button onclick="messenger.editMessage('${msg.id}')" title="Edit message">
                                    <i class="fa fa-edit"></i>
                                </button>
                                <button onclick="messenger.deleteMessage('${msg.id}')" title="Delete message">
                                    <i class="fa fa-trash"></i>
                                </button>
                            </div>
                        ` : ''}
                    </div>
                </div>
            `;
        });

        container.innerHTML = html;
    }

    /**
     * Upload file to server
     */
    async uploadFile(file) {
        try {
            console.log('📤 Uploading file:', file.name);
            const formData = new FormData();
            formData.append('file', file);

            // Use authFetch with specialized options for FormData
            const token = this.getAuthToken();
            const response = await fetch(`${MESSAGING_API_URL}/messages/upload`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`
                },
                body: formData
            });

            const data = await response.json();

            if (data.success) {
                console.log('✅ File uploaded successfully:', data.file.url);
                return {
                    url: data.file.url,
                    originalName: data.file.originalName,
                    fileType: this.getFileType(file.type)
                };
            } else {
                throw new Error(data.message || 'Upload failed');
            }
        } catch (error) {
            console.error('❌ Error uploading file:', error);
            this.showError('Failed to upload file: ' + error.message);
            return null;
        }
    }

    getFileType(mimeType) {
        if (mimeType.startsWith('image/')) return 'image';
        if (mimeType === 'application/pdf') return 'pdf';
        return 'file';
    }

    async sendMessage() {
        await this.sendMessageWithFile(null);
    }

    appendMessage(msg) {
        const container = document.getElementById('messages-container');
        const isSent = msg.sender_id == this.currentUser.id;
        const time = new Date(msg.created_at).toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit'
        });

        // Check if message can be edited/deleted (within 5 minutes for students)
        const messageTime = new Date(msg.created_at).getTime();
        const canModify = isSent && this.canModifyMessage(msg.created_at);

        const html = `
            <div class="message-wrapper ${isSent ? 'sent' : 'received'}" style="animation: slideIn 0.3s ease-out;" data-message-id="${msg.id}">
                <div class="message-bubble">
                    ${msg.file_url ? this.renderFileAttachment(msg) : ''}
                    <div class="message-content">${this.escapeHtml(msg.content)}</div>
                    <div class="message-meta">
                        <span class="message-time">${time}</span>
                        ${msg.is_edited ? '<span class="edited-tag">(edited)</span>' : ''}
                        ${isSent ? `<span class="message-status ${msg.is_read ? 'read-icon' : 'delivered-icon'}">
                            ${msg.is_read ? '✓✓' : '✓✓'}
                        </span>` : ''}
                    </div>
                    ${canModify ? `
                        <div class="message-actions">
                            <button onclick="messenger.editMessage('${msg.id}')" title="Edit message">
                                <i class="fa fa-edit"></i>
                            </button>
                            <button onclick="messenger.deleteMessage('${msg.id}')" title="Delete message">
                                <i class="fa fa-trash"></i>
                            </button>
                        </div>
                    ` : ''}
                </div>
            </div>
        `;

        container.insertAdjacentHTML('beforeend', html);
        this.scrollToBottom();
    }

    /**
     * Check if message can be edited/deleted
     * Students: 5 minutes limit
     * Others: No limit
     */
    canModifyMessage(createdAt) {
        if (!this.currentUser) return false;

        const messageTime = new Date(createdAt).getTime();
        const currentTime = Date.now();
        const minutesDiff = (currentTime - messageTime) / (1000 * 60);

        // Admins and Program Heads have no time limit (like messenger.com)
        if (this.currentUser.role === 'admin' || this.currentUser.role === 'dean' || this.currentUser.role === 'program_head') {
            return true;
        }

        // Instructors have 1 hour limit
        if (this.currentUser.role === 'instructor') {
            return minutesDiff <= 60;
        }

        // Students have 5 minutes limit
        return minutesDiff <= 5;
    }

    /**
     * Render file attachment in message
     */
    renderFileAttachment(msg) {
        if (!msg.file_url) return '';

        const fileType = msg.file_type || 'file';
        const fileName = msg.file_name || 'File';

        if (fileType === 'image') {
            return `
                <div class="message-image">
                    <img src="${msg.file_url}" alt="${fileName}" onclick="messenger.previewImage('${msg.file_url}')">
                </div>
            `;
        } else if (fileType === 'pdf') {
            return `
                <div class="message-file">
                    <i class="fa fa-file-pdf"></i>
                    <div class="file-info">
                        <div class="file-name">${fileName}</div>
                        <div class="file-size">PDF Document</div>
                    </div>
                    <a href="${msg.file_url}" target="_blank" class="file-download">
                        <i class="fa fa-download"></i>
                    </a>
                </div>
            `;
        } else {
            return `
                <div class="message-file">
                    <i class="fa fa-file"></i>
                    <div class="file-info">
                        <div class="file-name">${fileName}</div>
                        <div class="file-size">Document</div>
                    </div>
                    <a href="${msg.file_url}" target="_blank" class="file-download">
                        <i class="fa fa-download"></i>
                    </a>
                </div>
            `;
        }
    }

    /**
     * Preview image in modal
     */
    previewImage(url) {
        const modal = document.createElement('div');
        modal.className = 'image-preview-modal';
        modal.innerHTML = `
            <div class="image-preview-content">
                <button class="close-preview" onclick="this.parentElement.parentElement.remove()">
                    <i class="fa fa-times"></i>
                </button>
                <img src="${url}" alt="Preview">
            </div>
        `;
        document.body.appendChild(modal);

        modal.onclick = (e) => {
            if (e.target === modal) modal.remove();
        };
    }

    /**
     * Render a single contact item
     */
    renderContactItem(contact) {
        const initials = (contact.name || 'U').charAt(0).toUpperCase();
        const lastMsg = contact.last_message || 'No messages yet';
        const time = contact.last_message_time ? this.formatTime(contact.last_message_time) : '';
        const unreadCount = contact.unread_count || 0;
        const isActive = this.currentContact && this.currentContact.id == contact.id;

        // Status indicator logic
        const isOnline = contact.is_online || false;
        const statusClass = isOnline ? '' : 'offline';

        return `
            <div class="conversation-item ${isActive ? 'active' : ''} ${unreadCount > 0 ? 'unread' : ''}" 
                 onclick="messenger.selectContact('${contact.id}', '${this.escapeHtml(contact.name)}', '${contact.role}')">
                <div class="conv-avatar">
                    ${initials}
                    <div class="online-indicator ${statusClass}"></div>
                </div>
                <div class="conv-info">
                    <div class="conv-header">
                        <span class="conv-name">${this.escapeHtml(contact.name)}</span>
                        <span class="conv-time">${time}</span>
                    </div>
                    <div class="conv-preview">
                        <span class="conv-last-message">${this.escapeHtml(lastMsg)}</span>
                        ${unreadCount > 0 ? `<span class="conv-unread-count">${unreadCount}</span>` : ''}
                    </div>
                </div>
            </div>
        `;
    }

    /**
     * Render chat header
     */
    renderChatHeader() {
        if (!this.currentContact) return;

        const initials = (this.currentContact.name || 'U').charAt(0).toUpperCase();
        const isOnline = this.currentContact.is_online || false;

        const headerHtml = `
            <div class="chat-header-left">
                <div class="conv-avatar" style="width: 40px; height: 40px; font-size: 16px; margin-right: 0;">
                    ${initials}
                    <div class="online-indicator ${isOnline ? '' : 'offline'}" style="width: 10px; height: 10px; border-width: 2px;"></div>
                </div>
                <div class="chat-header-info">
                    <h4>${this.escapeHtml(this.currentContact.name)}</h4>
                    <div class="chat-header-status ${isOnline ? '' : 'offline'}">
                        <div class="dot"></div>
                        <span>${isOnline ? 'Online' : 'Offline'}</span>
                    </div>
                </div>
            </div>
            <div class="chat-header-actions">
                <button onclick="messenger.startAudioCall()" title="Audio call"><i class="fa fa-phone"></i></button>
                <button onclick="messenger.startVideoCall()" title="Video call"><i class="fa fa-video"></i></button>
                <button onclick="messenger.closeChat()" title="Close"><i class="fa fa-times"></i></button>
            </div>
        `;

        const headerEl = document.getElementById('chat-header');
        if (headerEl) headerEl.innerHTML = headerHtml;
    }

    /**
     * Edit message
     */
    async editMessage(messageId) {
        const messageEl = document.querySelector(`[data-message-id="${messageId}"]`);
        if (!messageEl) return;

        const contentEl = messageEl.querySelector('.message-content');
        const oldContent = contentEl.textContent;

        const newContent = prompt('Edit your message:', oldContent);
        if (newContent === null || newContent === oldContent) return;

        try {
            console.log('📝 Editing message:', messageId);
            const response = await this.authFetch(`${MESSAGING_API_URL}/messages/${messageId}/edit`, {
                method: 'PUT',
                body: JSON.stringify({ content: newContent })
            });

            const data = await response.json();

            if (data.success) {
                contentEl.textContent = newContent;
                if (!messageEl.querySelector('.edited-tag')) {
                    const metaEl = messageEl.querySelector('.message-meta');
                    const editedSpan = document.createElement('span');
                    editedSpan.className = 'edited-tag';
                    editedSpan.textContent = '(edited)';
                    metaEl.insertBefore(editedSpan, metaEl.firstChild);
                }
                if (window.showToast) window.showToast('Message updated', 'success');
            } else {
                alert(data.message || 'Failed to update message');
            }
        } catch (error) {
            console.error('❌ Error editing message:', error);
            alert('Failed to update message');
        }
    }

    /**
     * Delete message
     */
    async deleteMessage(messageId) {
        if (!confirm('Are you sure you want to delete this message?')) return;

        try {
            console.log('🗑️ Deleting message:', messageId);
            const response = await this.authFetch(`${MESSAGING_API_URL}/messages/${messageId}`, {
                method: 'DELETE'
            });

            const data = await response.json();

            if (data.success) {
                console.log('✅ Message deleted');
                const messageEl = document.querySelector(`[data-message-id="${messageId}"]`);
                if (messageEl) {
                    messageEl.style.opacity = '0.5';
                    const contentEl = messageEl.querySelector('.message-content');
                    if (contentEl) contentEl.textContent = '🗑️ This message was deleted';
                    messageEl.querySelector('.message-actions')?.remove();
                }

                // Show success toast
                if (window.showToast) window.showToast('Message deleted', 'success');
            } else {
                alert(data.message || 'Failed to delete message');
            }
        } catch (error) {
            console.error('❌ Error deleting message:', error);
            alert('Failed to delete message');
        }
    }

    /**
     * Upload file
     */
    async uploadFile(file) {
        // Storage management: limit file size (e.g., 5MB)
        const MAX_SIZE = 5 * 1024 * 1024; // 5MB
        if (file.size > MAX_SIZE) {
            alert('File is too large. Maximum size allowed is 5MB.');
            return null;
        }

        try {
            console.log('📤 Uploading file:', file.name);

            const formData = new FormData();
            formData.append('file', file);

            const token = this.getAuthToken();
            const response = await fetch(`${MESSAGING_API_URL}/messages/upload`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`
                },
                body: formData
            });

            const data = await response.json();

            if (data.success) {
                console.log('✅ File uploaded:', data.file.url);
                return data.file;
            } else {
                alert(data.message || 'Failed to upload file');
                return null;
            }
        } catch (error) {
            console.error('❌ Error uploading file:', error);
            alert('Failed to upload file');
            return null;
        }
    }

    // Search contacts
    handleSearch(query) {
        if (!query) {
            this.renderContacts(this.contacts);
            return;
        }

        const filtered = this.contacts.filter(contact =>
            contact.name.toLowerCase().includes(query.toLowerCase()) ||
            contact.role.toLowerCase().includes(query.toLowerCase())
        );
        this.renderContacts(filtered);
    }

    // Filter contacts by role
    filterByRole(role) {
        console.log(`🔍 Filtering by role: ${role}`);

        // Update tab UI
        document.querySelectorAll('.role-tab').forEach(tab => {
            tab.classList.remove('active');
            tab.style.background = 'transparent';
            tab.style.color = '#6b7280';
            tab.style.fontWeight = '400';

            if (tab.getAttribute('onclick')?.includes(role)) {
                tab.classList.add('active');
                tab.style.background = 'white';
                tab.style.color = 'var(--p600)';
                tab.style.fontWeight = '600';
            }
        });

        if (role === 'all') {
            this.renderContacts(this.contacts);
            return;
        }

        const filtered = this.contacts.filter(contact => contact.role.toLowerCase() === role.toLowerCase());
        this.renderContacts(filtered);
    }

    // ========================================
    // MESSAGE ACTIONS
    // ========================================

    /**
     * Send message with file or text
     */
    async sendMessageWithFile(file) {
        if (!this.currentContact) {
            alert('Please select a contact first');
            return;
        }

        const messageInput = document.getElementById('message-input');
        const content = (messageInput?.value || '').trim();

        // If no file and no content, don't send
        if (!file && !content) {
            console.warn('⚠️ Empty message - skipping');
            return;
        }

        // If there's a file, upload it first
        let fileData = null;
        if (file) {
            const MAX_SIZE = 5 * 1024 * 1024; // 5MB
            if (file.size > MAX_SIZE) {
                alert('File is too large. Maximum size allowed is 5MB.');
                return;
            }
            fileData = await this.uploadFile(file);
            if (!fileData) return;
        }

        const recipientId = this.currentContact.id;
        const messageData = {
            recipient_id: recipientId,
            content: content,
            file_url: fileData?.url || null,
            file_name: fileData?.originalName || null,
            file_type: fileData?.fileType || null
        };

        try {
            console.log('📤 Sending message...', messageData);
            const response = await this.authFetch(`${MESSAGING_API_URL}/messages/send`, {
                method: 'POST',
                body: JSON.stringify(messageData)
            });

            console.log('📨 Response status:', response.status);
            const data = await response.json();
            console.log('📨 Response data:', data);

            if (data.success) {
                console.log('✅ Message sent successfully');

                // Clear input
                if (messageInput) {
                    messageInput.value = '';
                    messageInput.style.height = 'auto';
                }

                // Reload messages
                await this.loadMessages(recipientId);
                this.scrollToBottom();

                // Show success notification
                if (window.showToast) {
                    window.showToast('Message sent', 'success');
                }
            } else {
                const errorMsg = data.message || data.error || 'Failed to send message';
                console.error('❌ Send message failed:', data);
                alert(`Error: ${errorMsg}`);
            }
        } catch (error) {
            console.error('❌ Error sending message:', error);
            alert(`Error sending message: ${error.message}`);
        }
    }

    // ========================================
    // TYPING INDICATOR
    // ========================================

    startTyping() {
        if (!this.currentContact || this.isTyping) return;

        this.isTyping = true;

        // Show typing indicator
        this.showTypingIndicator();

        // Send typing event to server (for future WebSocket implementation)
        console.log('⌨️ Typing started');
    }

    stopTyping() {
        if (!this.isTyping) return;

        this.isTyping = false;
        this.hideTypingIndicator();
        console.log('⌨️ Typing stopped');
    }

    showTypingIndicator() {
        let indicator = document.getElementById('typing-indicator');
        if (!indicator) {
            indicator = document.createElement('div');
            indicator.id = 'typing-indicator';
            indicator.className = 'message-wrapper received';
            indicator.innerHTML = `
                <div class="typing-indicator">
                    <div class="typing-dot"></div>
                    <div class="typing-dot"></div>
                    <div class="typing-dot"></div>
                </div>
            `;
            document.getElementById('messages-container').appendChild(indicator);
            this.scrollToBottom();
        }
    }

    hideTypingIndicator() {
        const indicator = document.getElementById('typing-indicator');
        if (indicator) indicator.remove();
    }

    // ========================================
    // REAL-TIME POLLING
    // ========================================

    startPolling() {
        console.log('🔄 Starting message polling (every 3 seconds)');

        this.pollingInterval = setInterval(async () => {
            if (this.currentContact) {
                await this.loadMessages(this.currentContact.id);
            }
            await this.loadContacts(); // Update unread counts
        }, 5000); // Polling every 5s for better performance
    }

    stopPolling() {
        if (this.pollingInterval) {
            clearInterval(this.pollingInterval);
            this.pollingInterval = null;
        }
    }

    // ========================================
    // MARK AS READ
    // ========================================

    async markAsRead(contactId) {
        try {
            await this.authFetch(`${MESSAGING_API_URL}/messages/${contactId}/read`, {
                method: 'PUT'
            });
        } catch (error) {
            console.error('❌ Error marking as read:', error);
        }
    }

    // ========================================
    // SEARCH & FILTER
    // ========================================

    searchContacts(query) {
        if (!query) {
            this.renderContacts(this.contacts);
            return;
        }
        const filtered = this.contacts.filter(contact =>
            (contact.name || '').toLowerCase().includes(query.toLowerCase()) ||
            (contact.role || '').toLowerCase().includes(query.toLowerCase())
        );
        this.renderContacts(filtered);
    }

    // ========================================
    // UI HELPERS
    // ========================================

    scrollToBottom() {
        const container = document.getElementById('messages-container');
        if (container) {
            setTimeout(() => {
                container.scrollTop = container.scrollHeight;
            }, 100);
        }
    }

    formatTime(dateString) {
        if (!dateString) return '';
        const date = new Date(dateString);
        const now = new Date();
        const diff = now - date;

        if (diff < 60000) return 'Now';
        if (diff < 3600000) return `${Math.floor(diff / 60000)}m`;
        if (diff < 86400000) return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        return date.toLocaleDateString();
    }

    formatDate(dateString) {
        const date = new Date(dateString);
        const now = new Date();
        const diff = now - date;

        if (diff < 86400000 && date.getDate() === now.getDate()) return 'Today';
        if (diff < 172800000) return 'Yesterday';
        return date.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
    }

    escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }

    showError(message) {
        // You can integrate with your existing toast system
        console.error('❌', message);
        alert(message); // Fallback
    }

    // ========================================
    // EVENT LISTENERS
    // ========================================

    setupEventListeners() {
        // Search input
        const searchInput = document.getElementById('messenger-search');
        if (searchInput) {
            searchInput.addEventListener('input', (e) => {
                this.searchContacts(e.target.value);
            });
        }

        // Message input - typing indicator
        const messageInput = document.getElementById('message-input');
        if (messageInput) {
            messageInput.addEventListener('input', () => {
                this.startTyping();

                clearTimeout(this.typingTimeout);
                this.typingTimeout = setTimeout(() => {
                    this.stopTyping();
                }, 2000);
            });

            // Enter to send
            messageInput.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    this.sendMessage();
                }
            });

            // Auto-resize textarea
            messageInput.addEventListener('input', function () {
                this.style.height = 'auto';
                this.style.height = Math.min(this.scrollHeight, 120) + 'px';
            });
        }

        // File upload button
        const fileInput = document.createElement('input');
        fileInput.type = 'file';
        fileInput.id = 'file-upload';
        fileInput.style.display = 'none';
        fileInput.accept = 'image/*,.pdf,.doc,.docx,.txt,.csv';
        document.body.appendChild(fileInput);

        fileInput.addEventListener('change', async (e) => {
            const file = e.target.files[0];
            if (file) {
                await this.sendMessageWithFile(file);
                fileInput.value = ''; // Reset
            }
        });

        // Attach file button
        const attachButton = document.querySelector('button[title="Attach file"]');
        if (attachButton) {
            attachButton.onclick = () => {
                fileInput.click();
            };
        }
    }

    // ========================================
    // CLEANUP
    // ========================================

    destroy() {
        if (this.pollingInterval) clearInterval(this.pollingInterval);
        this.isInitialized = false;
        console.log('Messenger destroyed');
    }

    startPolling() {
        if (this.pollingInterval) clearInterval(this.pollingInterval);
        this.pollingInterval = setInterval(() => {
            if (this.currentContact) this.loadMessages(this.currentContact.id);
            this.loadContacts();
            this.updateUnreadBadge();
        }, 5000);
    }

    async markAsRead(id) {
        try {
            await this.authFetch(`${MESSAGING_API_URL}/messages/${id}/read`, { method: 'PUT' });
        } catch (e) { }
    }

    async updateUnreadBadge() {
        try {
            // Backend route: GET /api/messages/unread/count  -> { success: true, unread: number }
            const res = await this.authFetch(`${MESSAGING_API_URL}/messages/unread/count`);
            const data = await res.json();
            const badge = document.getElementById('msg-badge');
            const unread = Number(data?.unread || 0);
            if (badge) {
                if (data?.success && unread > 0) {
                    badge.textContent = unread > 99 ? '99+' : String(unread);
                    badge.style.display = 'flex';
                } else {
                    badge.style.display = 'none';
                }
            }
        } catch (e) { }
    }

    scrollToBottom() {
        const c = document.getElementById('messages-container');
        if (c) setTimeout(() => c.scrollTop = c.scrollHeight, 50);
    }

    escapeHtml(t) {
        const d = document.createElement('div'); d.textContent = t; return d.innerHTML;
    }

    formatTime(s) {
        if (!s) return '';
        const d = new Date(s);
        return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }

    closeChat() {
        this.currentContact = null;
        const chatActive = document.getElementById('chat-active');
        const emptyState = document.getElementById('chat-empty-state');
        if (chatActive) chatActive.style.display = 'none';
        if (emptyState) emptyState.style.display = 'flex';
        this.renderContacts(this.contacts);
    }

    setupEventListeners() {
        document.getElementById('messenger-search')?.addEventListener('input', e => this.searchContacts(e.target.value));
        document.getElementById('message-input')?.addEventListener('keydown', e => {
            if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); this.sendMessage(); }
        });
    }
}

// Cleanup on page unload
window.addEventListener('beforeunload', () => {
    if (typeof messenger !== 'undefined' && messenger) messenger.destroy();
});

// Export class to window
window.ProfessionalMessenger = ProfessionalMessenger;

// Auto-initialize a global instance
if (!window.messenger) {
    window.messenger = new ProfessionalMessenger();

    // Auto-init on load if possible
    window.addEventListener('load', () => {
        if (typeof checkAuth === 'function' && !window.messenger.isInitialized) {
            window.messenger.init();
        }
    });
}

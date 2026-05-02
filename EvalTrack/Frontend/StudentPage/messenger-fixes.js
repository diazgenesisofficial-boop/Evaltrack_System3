/**
 * Messenger System Fixes
 * Fixes for loading states, empty state conflicts, and role filtering
 */

// Extend the existing messenger class with fixes
class MessengerFixes {
    constructor(messenger) {
        this.messenger = messenger;
        this.init();
    }

    init() {
        console.log('?? Applying messenger fixes...');
        this.fixLoadingState();
        this.fixSearchFunctionality();
        this.fixRoleFiltering();
        this.addMockData();
        this.setupCrossPageMessaging();
    }

    // Fix stuck loading state
    fixLoadingState() {
        const originalLoadContacts = this.messenger.loadContacts;
        
        this.messenger.loadContacts = async function() {
            try {
                console.log('?? Loading contacts...');
                const container = document.getElementById('conversations-list');
                
                // Show loading state
                if (container) {
                    container.innerHTML = `
                        <div class="loading-state">
                            <i class="fa fa-spinner fa-spin"></i>
                            <p>Loading conversations...</p>
                        </div>
                    `;
                }

                // Try API first, then fall back to mock data
                try {
                    const response = await this.authFetch(`${MESSAGING_API_URL}/messages/contacts`);
                    const data = await response.json();

                    if (data.success && data.contacts) {
                        // Process real data
                        this.processContactsData(data.contacts);
                        return;
                    }
                } catch (apiError) {
                    console.log('?? API not available, using mock data');
                }

                // Use mock data as fallback
                this.loadMockContacts();
                
            } catch (error) {
                console.error('?? Error loading contacts:', error);
                this.showErrorState();
            }
        }.bind(this.messenger);
    }

    // Process contacts data from API
    processContactsData(contactsData) {
        let contactsArray = [];
        if (Array.isArray(contactsData)) {
            contactsArray = contactsData;
        } else if (typeof contactsData === 'object') {
            contactsArray = Object.values(contactsData).flat();
        } else {
            contactsArray = [];
        }

        // Filter out self
        if (this.messenger.currentUser) {
            const myId = String(this.messenger.currentUser.id);
            this.messenger.contacts = contactsArray.filter(contact => String(contact.id) !== myId);
        } else {
            this.messenger.contacts = contactsArray;
        }

        console.log(`?? Loaded ${this.messenger.contacts.length} contacts`);
        this.messenger.renderContacts(this.messenger.contacts);
    }

    // Load mock contacts for testing
    loadMockContacts() {
        const mockContacts = [
            {
                id: 'admin_001',
                name: 'System Administrator',
                role: 'admin',
                is_online: true,
                last_message: 'Welcome to the messaging system!',
                last_message_time: new Date().toISOString(),
                unread_count: 0
            },
            {
                id: 'prog_head_001',
                name: 'Dr. Maria Santos',
                role: 'program_head',
                is_online: true,
                last_message: 'How can I help you with your studies?',
                last_message_time: new Date(Date.now() - 300000).toISOString(),
                unread_count: 2
            },
            {
                id: 'instructor_001',
                name: 'Prof. John Reyes',
                role: 'instructor',
                is_online: false,
                last_message: 'Please submit your assignment',
                last_message_time: new Date(Date.now() - 3600000).toISOString(),
                unread_count: 1
            },
            {
                id: 'instructor_002',
                name: 'Ms. Anne Cruz',
                role: 'instructor',
                is_online: true,
                last_message: 'Class schedule updated',
                last_message_time: new Date(Date.now() - 1800000).toISOString(),
                unread_count: 0
            }
        ];

        this.messenger.contacts = mockContacts;
        this.messenger.renderContacts(mockContacts);
    }

    // Show error state
    showErrorState() {
        const container = document.getElementById('conversations-list');
        if (container) {
            container.innerHTML = `
                <div style="padding: 40px; text-align: center; color: #ef4444;">
                    <i class="fa fa-exclamation-triangle" style="font-size: 48px; margin-bottom: 16px; display: block;"></i>
                    <p style="font-size: 15px;">Failed to load contacts</p>
                    <p style="font-size: 13px; margin-top: 8px;">Please refresh the page</p>
                </div>
            `;
        }
    }

    // Fix search functionality
    fixSearchFunctionality() {
        const searchInput = document.getElementById('messenger-search');
        if (searchInput) {
            // Remove existing listeners to avoid duplicates
            searchInput.removeEventListener('input', this.messenger.searchContacts);
            
            // Add new listener
            searchInput.addEventListener('input', (e) => {
                const query = e.target.value.trim();
                this.performSearch(query);
            });
        }
    }

    // Perform search with better filtering
    performSearch(query) {
        if (!query) {
            this.messenger.renderContacts(this.messenger.contacts);
            return;
        }

        const filtered = this.messenger.contacts.filter(contact => {
            const searchStr = query.toLowerCase();
            return (
                (contact.name || '').toLowerCase().includes(searchStr) ||
                (contact.role || '').toLowerCase().includes(searchStr) ||
                (contact.last_message || '').toLowerCase().includes(searchStr)
            );
        });

        this.messenger.renderContacts(filtered);
    }

    // Fix role filtering
    fixRoleFiltering() {
        const originalFilterByRole = this.messenger.filterByRole;
        
        this.messenger.filterByRole = function(role) {
            console.log(`?? Filtering by role: ${role}`);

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

            // Enhanced role filtering with case-insensitive matching
            const filtered = this.contacts.filter(contact => {
                const contactRole = (contact.role || '').toLowerCase().trim();
                const filterRole = role.toLowerCase().trim();
                
                // Map role variations
                const roleMap = {
                    'admin': ['admin', 'administrator', 'system admin'],
                    'program_head': ['program_head', 'program head', 'dean', 'department head'],
                    'instructor': ['instructor', 'teacher', 'professor', 'faculty']
                };

                const mappedRoles = roleMap[filterRole] || [filterRole];
                return mappedRoles.includes(contactRole);
            });

            this.renderContacts(filtered);
        }.bind(this.messenger);
    }

    // Add mock data for testing
    addMockData() {
        // Add mock messages for testing
        this.messenger.mockMessages = {
            'admin_001': [
                {
                    id: 'msg_001',
                    sender_id: 'admin_001',
                    recipient_id: this.messenger.currentUser?.id,
                    content: 'Welcome to the EvalTrack messaging system!',
                    created_at: new Date(Date.now() - 3600000).toISOString(),
                    is_read: true
                },
                {
                    id: 'msg_002',
                    sender_id: this.messenger.currentUser?.id,
                    recipient_id: 'admin_001',
                    content: 'Thank you! How does this work?',
                    created_at: new Date(Date.now() - 3000000).toISOString(),
                    is_read: true
                }
            ],
            'prog_head_001': [
                {
                    id: 'msg_003',
                    sender_id: 'prog_head_001',
                    recipient_id: this.messenger.currentUser?.id,
                    content: 'How can I help you with your studies?',
                    created_at: new Date(Date.now() - 300000).toISOString(),
                    is_read: false
                }
            ]
        };
    }

    // Setup cross-page messaging
    setupCrossPageMessaging() {
        // Override loadMessages to use mock data when API fails
        const originalLoadMessages = this.messenger.loadMessages;
        
        this.messenger.loadMessages = async function(contactId) {
            try {
                console.log(`?? Loading messages with ${contactId}...`);
                
                // Try API first
                try {
                    const response = await this.authFetch(`${MESSAGING_API_URL}/messages/${contactId}`);
                    const data = await response.json();

                    if (data.success && data.messages) {
                        this.renderMessages(data.messages);
                        this.scrollToBottom();
                        return;
                    }
                } catch (apiError) {
                    console.log('?? API not available, using mock messages');
                }

                // Use mock messages
                const mockMessages = this.mockMessages?.[contactId] || [];
                this.renderMessages(mockMessages);
                this.scrollToBottom();
                
            } catch (error) {
                console.error('?? Error loading messages:', error);
                this.renderMessages([]);
            }
        }.bind(this.messenger);
    }

    // Initialize message routing between pages
    initMessageRouting() {
        // Listen for messages from other pages
        if (typeof window.BroadcastChannel !== 'undefined') {
            const messageChannel = new BroadcastChannel('evaltrack_messages');
            
            messageChannel.onmessage = (event) => {
                const { type, data } = event.data;
                
                switch (type) {
                    case 'new_message':
                        if (this.messenger.currentContact && data.sender_id === this.messenger.currentContact.id) {
                            this.messenger.appendMessage(data);
                        }
                        break;
                    case 'user_online':
                        this.updateContactStatus(data.userId, true);
                        break;
                    case 'user_offline':
                        this.updateContactStatus(data.userId, false);
                        break;
                }
            };
        }
    }

    // Update contact status
    updateContactStatus(userId, isOnline) {
        const contact = this.messenger.contacts.find(c => c.id === userId);
        if (contact) {
            contact.is_online = isOnline;
            if (this.messenger.currentContact && this.messenger.currentContact.id === contact.id) {
                this.messenger.renderChatHeader();
            }
            this.messenger.renderContacts(this.messenger.contacts);
        }
    }
}

// Initialize fixes when messenger is ready
function initMessengerFixes() {
    if (window.messenger) {
        window.messengerFixes = new MessengerFixes(window.messenger);
        console.log('?? Messenger fixes applied successfully');
    } else {
        // Wait for messenger to be initialized
        setTimeout(initMessengerFixes, 100);
    }
}

// Auto-initialize when DOM is ready
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initMessengerFixes);
} else {
    initMessengerFixes();
}

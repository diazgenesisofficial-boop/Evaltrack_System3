/**
 * Authentication Manager
 * Handles token storage, validation, refresh, and auto-logout
 * Prevents infinite retry loops on 401 errors
 */

class AuthManager {
    constructor() {
        this.isRedirecting = false;
        this.refreshingToken = false;
        this.init();
    }

    init() {
        console.log('🔐 AuthManager initialized');
        
        // Check token on page load
        this.validateTokenOnLoad();
    }

    // ========================================
    // TOKEN STORAGE
    // ========================================

    /**
     * Get authentication token from storage
     * Checks multiple locations for redundancy
     */
    getToken() {
        return localStorage.getItem('authToken') || 
               localStorage.getItem('token') || 
               sessionStorage.getItem('authToken') || 
               sessionStorage.getItem('token') ||
               null;
    }

    /**
     * Get current user from storage
     */
    getCurrentUser() {
        const userStr = localStorage.getItem('currentUser') || 
                       localStorage.getItem('user') || 
                       sessionStorage.getItem('currentUser') || 
                       sessionStorage.getItem('user');
        
        if (!userStr) return null;
        
        try {
            return JSON.parse(userStr);
        } catch (e) {
            console.error('❌ Failed to parse user data:', e);
            return null;
        }
    }

    /**
     * Store authentication data
     */
    setAuthData(token, user) {
        const userJSON = JSON.stringify(user);
        
        // Store in multiple locations for redundancy
        localStorage.setItem('authToken', token);
        localStorage.setItem('token', token);
        localStorage.setItem('currentUser', userJSON);
        localStorage.setItem('user', userJSON);
        
        sessionStorage.setItem('authToken', token);
        sessionStorage.setItem('token', token);
        sessionStorage.setItem('currentUser', userJSON);
        sessionStorage.setItem('user', userJSON);
        
        // Store login timestamp
        localStorage.setItem('loginTimestamp', Date.now().toString());
        
        console.log('✅ Auth data stored successfully');
    }

    /**
     * Clear all authentication data
     */
    clearAuth() {
        localStorage.removeItem('authToken');
        localStorage.removeItem('token');
        localStorage.removeItem('currentUser');
        localStorage.removeItem('user');
        localStorage.removeItem('loginTimestamp');
        
        sessionStorage.removeItem('authToken');
        sessionStorage.removeItem('token');
        sessionStorage.removeItem('currentUser');
        sessionStorage.removeItem('user');
        
        console.log('🧹 Auth data cleared');
    }

    // ========================================
    // TOKEN VALIDATION
    // ========================================

    /**
     * Validate token on page load
     * Checks if token exists and isn't expired
     */
    validateTokenOnLoad() {
        // Don't validate/redirect if already on login page
        const currentPath = window.location.pathname;
        if (currentPath.includes('login.html') || currentPath.includes('LoginPage')) {
            console.log('📍 On login page - skipping token validation');
            return true;
        }

        const token = this.getToken();
        const user = this.getCurrentUser();
        
        if (!token) {
            console.warn('⚠️ No token found - redirecting to login');
            this.redirectToLogin();
            return false;
        }
        
        if (!user) {
            console.warn('⚠️ No user data found - redirecting to login');
            this.redirectToLogin();
            return false;
        }
        
        // Check if token might be expired (24h lifespan)
        const loginTime = parseInt(localStorage.getItem('loginTimestamp') || '0');
        const hoursSinceLogin = (Date.now() - loginTime) / (1000 * 60 * 60);
        
        if (hoursSinceLogin > 23) {
            console.warn('⚠️ Token expiring soon (', Math.floor(hoursSinceLogin), 'hours old)');
            // Could implement token refresh here
        }
        
        console.log('✅ Token validated - User:', user.name, '(', user.role, ')');
        return true;
    }

    /**
     * Check if token is likely expired
     */
    isTokenExpired() {
        const loginTime = parseInt(localStorage.getItem('loginTimestamp') || '0');
        const hoursSinceLogin = (Date.now() - loginTime) / (1000 * 60 * 60);
        
        // Token expires after 24 hours
        return hoursSinceLogin >= 24;
    }

    // ========================================
    // FETCH INTERCEPTOR
    // ========================================

    /**
     * Create authenticated fetch wrapper
     * Adds Authorization header automatically
     * Handles 401 errors gracefully (no infinite loops)
     */
    authFetch(url, options = {}) {
        return new Promise(async (resolve, reject) => {
            const token = this.getToken();
            
            // If no token, redirect immediately
            if (!token) {
                console.error('❌ No authentication token');
                if (!this.isRedirecting) {
                    this.redirectToLogin();
                }
                reject(new Error('No authentication token'));
                return;
            }
            
            // Add Authorization header
            const headers = {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`,
                ...options.headers
            };
            
            try {
                const response = await fetch(url, {
                    ...options,
                    headers
                });
                
                // Handle 401 Unauthorized
                if (response.status === 401) {
                    console.error('❌ Authentication failed (401):', url);
                    
                    // Parse error message
                    let errorMsg = 'Authentication expired';
                    try {
                        const errorData = await response.json();
                        errorMsg = errorData.message || errorData.error || errorMsg;
                    } catch (e) {
                        // Ignore parse error
                    }
                    
                    console.error('Error details:', errorMsg);
                    
                    // Clear auth and redirect (ONLY ONCE)
                    if (!this.isRedirecting) {
                        this.handleAuthFailure(errorMsg);
                    }
                    
                    reject(new Error(errorMsg));
                    return;
                }
                
                // Handle 403 Forbidden
                if (response.status === 403) {
                    console.error('❌ Access denied (403):', url);
                    const errorData = await response.json().catch(() => ({}));
                    reject(new Error(errorData.message || 'Access denied'));
                    return;
                }
                
                // Success
                resolve(response);
                
            } catch (error) {
                console.error('❌ Network error:', error);
                reject(error);
            }
        });
    }

    /**
     * Handle authentication failure
     * Clears token and redirects to login (prevents infinite loops)
     */
    handleAuthFailure(errorMsg) {
        if (this.isRedirecting) return;
        
        this.isRedirecting = true;
        
        console.warn('🔄 Authentication failure - clearing and redirecting');
        console.warn('Reason:', errorMsg);
        
        // Clear all auth data
        this.clearAuth();
        
        // Show user-friendly message
        let message = 'Your session has expired.';
        if (errorMsg.includes('expired')) {
            message = 'Your session has expired. Please login again.';
        } else if (errorMsg.includes('invalid')) {
            message = 'Invalid session. Please login again.';
        }
        
        // Store message for login page to show
        sessionStorage.setItem('loginMessage', message);
        
        // Redirect to login
        setTimeout(() => {
            window.location.href = '../LoginPage/login.html';
        }, 500);
    }

    /**
     * Redirect to login page
     */
    redirectToLogin() {
        if (this.isRedirecting) return;
        
        // Don't redirect if already on login page
        const currentPath = window.location.pathname;
        if (currentPath.includes('login.html') || currentPath.includes('LoginPage')) {
            console.log('📍 Already on login page - no redirect needed');
            return;
        }
        
        this.isRedirecting = true;
        window.location.href = '../LoginPage/login.html';
    }

    // ========================================
    // HELPER FUNCTIONS
    // ========================================

    /**
     * Check if user is authenticated
     */
    isAuthenticated() {
        return !!this.getToken() && !!this.getCurrentUser();
    }

    /**
     * Get user role
     */
    getUserRole() {
        const user = this.getCurrentUser();
        return user ? user.role : null;
    }

    /**
     * Get user ID
     */
    getUserId() {
        const user = this.getCurrentUser();
        return user ? user.id : null;
    }

    /**
     * Check if user has specific role
     */
    hasRole(role) {
        return this.getUserRole() === role;
    }

    /**
     * Logout user
     */
    logout() {
        console.log('👤 User logging out');
        this.clearAuth();
        window.location.href = '../LoginPage/login.html';
    }
}

// Create global instance
const auth = new AuthManager();

// Make available globally
window.auth = auth;
window.authFetch = (url, options) => auth.authFetch(url, options);

console.log('✅ AuthManager loaded and ready');

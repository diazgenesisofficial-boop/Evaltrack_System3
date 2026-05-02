/**
 * ProgramHead Messages Module
 * Initializes the Professional Messenger on the ProgramHead page
 */

var messenger = null;

function initializeMessenger() {
    console.log('🚀 Initializing Messenger on ProgramHead page...');
    
    // Create messenger instance
    messenger = new ProfessionalMessenger();
    
    // Initialize when DOM is ready
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => messenger.init());
    } else {
        messenger.init();
    }
}

// Auto-initialize when this script loads
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initializeMessenger);
} else {
    initializeMessenger();
}

/**
 * File Upload Controller for Messaging System
 * Handles file uploads, storage, and retrieval
 * Supports: Images (JPG, PNG, GIF), Documents (PDF, DOCX), Videos
 */

const multer = require('multer');
const path = require('path');
const fs = require('fs');

// Configure storage
const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        // Create uploads directory if it doesn't exist
        const uploadDir = path.join(__dirname, '../uploads/messages');
        
        if (!fs.existsSync(uploadDir)) {
            fs.mkdirSync(uploadDir, { recursive: true });
            console.log('📁 Created uploads directory');
        }
        
        cb(null, uploadDir);
    },
    filename: function (req, file, cb) {
        // Generate unique filename: timestamp-random-originalname
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        const ext = path.extname(file.originalname).toLowerCase();
        const name = path.basename(file.originalname, ext);
        
        // Sanitize filename
        const sanitizedName = name.replace(/[^a-zA-Z0-9]/g, '_');
        cb(null, `${sanitizedName}-${uniqueSuffix}${ext}`);
    }
});

// File filter - only allow specific file types
const fileFilter = (req, file, cb) => {
    const allowedTypes = {
        // Images
        'image/jpeg': true,
        'image/png': true,
        'image/gif': true,
        'image/webp': true,
        // Documents
        'application/pdf': true,
        'application/msword': true,
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document': true,
        'application/vnd.ms-excel': true,
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': true,
        // Text
        'text/plain': true,
        'text/csv': true
    };

    if (allowedTypes[file.mimetype]) {
        cb(null, true);
    } else {
        cb(new Error('Invalid file type. Only images, PDFs, and documents are allowed.'), false);
    }
};

// Configure multer
const upload = multer({
    storage: storage,
    fileFilter: fileFilter,
    limits: {
        fileSize: 10 * 1024 * 1024 // 10MB max file size
    }
});

/**
 * Upload file handler
 * POST /api/messages/upload
 */
async function uploadFile(req, res) {
    try {
        upload.single('file')(req, res, async function (err) {
            if (err instanceof multer.MulterError) {
                // Multer error (file too large, etc.)
                if (err.code === 'LIMIT_FILE_SIZE') {
                    return res.status(400).json({
                        success: false,
                        message: 'File too large. Maximum size is 10MB.'
                    });
                }
                return res.status(400).json({
                    success: false,
                    message: err.message
                });
            } else if (err) {
                // Other errors
                return res.status(400).json({
                    success: false,
                    message: err.message
                });
            }

            // No file uploaded
            if (!req.file) {
                return res.status(400).json({
                    success: false,
                    message: 'No file uploaded'
                });
            }

            // File uploaded successfully
            const fileUrl = `/uploads/messages/${req.file.filename}`;
            const fileType = getFileType(req.file.mimetype);
            
            console.log('✅ File uploaded:', req.file.originalname);

            res.json({
                success: true,
                file: {
                    filename: req.file.filename,
                    originalName: req.file.originalname,
                    url: fileUrl,
                    mimeType: req.file.mimetype,
                    fileType: fileType,
                    size: req.file.size,
                    uploadedAt: new Date().toISOString()
                }
            });
        });
    } catch (error) {
        console.error('❌ File upload error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to upload file'
        });
    }
}

/**
 * Get file type category
 */
function getFileType(mimeType) {
    if (mimeType.startsWith('image/')) return 'image';
    if (mimeType === 'application/pdf') return 'pdf';
    if (mimeType.includes('word')) return 'document';
    if (mimeType.includes('excel') || mimeType.includes('spreadsheet')) return 'spreadsheet';
    if (mimeType.startsWith('text/')) return 'text';
    return 'file';
}

/**
 * Delete file handler
 * DELETE /api/messages/upload/:filename
 */
async function deleteFile(req, res) {
    try {
        const { filename } = req.params;
        const filePath = path.join(__dirname, '../uploads/messages', filename);

        // Check if file exists
        if (!fs.existsSync(filePath)) {
            return res.status(404).json({
                success: false,
                message: 'File not found'
            });
        }

        // Delete file
        fs.unlinkSync(filePath);
        
        console.log('🗑️ File deleted:', filename);

        res.json({
            success: true,
            message: 'File deleted successfully'
        });
    } catch (error) {
        console.error('❌ File deletion error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to delete file'
        });
    }
}

/**
 * Serve uploaded files (static files)
 * GET /uploads/messages/:filename
 */
function serveFiles() {
    const uploadDir = path.join(__dirname, '../uploads/messages');
    
    // Create directory if it doesn't exist
    if (!fs.existsSync(uploadDir)) {
        fs.mkdirSync(uploadDir, { recursive: true });
    }
    
    return express.static(uploadDir);
}

module.exports = {
    uploadFile,
    deleteFile,
    uploadMiddleware: upload,
    getFileType
};

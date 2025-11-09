const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const Statement = require('../models/Statement');
const PDFParser = require('../services/pdfParser');

const router = express.Router();

// Configure multer for file uploads
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    const uploadDir = path.join(__dirname, '../uploads');
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir);
    }
    cb(null, uploadDir);
  },
  filename: function (req, file, cb) {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, file.fieldname + '-' + uniqueSuffix + path.extname(file.originalname));
  }
});

const fileFilter = (req, file, cb) => {
  // Accept only PDF files
  if (file.mimetype === 'application/pdf' || file.originalname.toLowerCase().endsWith('.pdf')) {
    cb(null, true);
  } else {
    cb(new Error('Only PDF files are allowed'), false);
  }
};

const upload = multer({ 
  storage: storage,
  fileFilter: fileFilter,
  limits: {
    fileSize: 10 * 1024 * 1024 // 10MB limit
  }
});

// Upload endpoint
router.post('/', upload.single('statement'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: 'No file uploaded' });
    }

    const filePath = req.file.path;
    const parser = new PDFParser();

    // Create initial statement record
    const statement = new Statement({
      originalFilename: req.file.originalname,
      filePath: filePath,
      fileSize: req.file.size,
      processingStatus: 'processing'
    });

    await statement.save();

    // Parse the PDF
    try {
      const dataBuffer = fs.readFileSync(filePath);
      const parsedData = await parser.parse(dataBuffer);
      
      // Update statement with parsed data
      statement.issuer = parsedData.issuer;
      statement.cardLastFourDigits = parsedData.cardLastFourDigits;
      statement.statementDate = parsedData.statementDate;
      statement.paymentDueDate = parsedData.paymentDueDate;
      statement.totalBalance = parsedData.totalBalance;
      statement.minimumPayment = parsedData.minimumPayment;
      statement.creditLimit = parsedData.creditLimit;
      statement.transactions = parsedData.transactions || [];
      statement.rawText = parsedData.rawText;
      statement.processingStatus = 'completed';
      
      await statement.save();

      res.json({
        message: 'PDF uploaded and parsed successfully',
        statementId: statement._id,
        data: {
          issuer: statement.issuer,
          cardLastFourDigits: statement.cardLastFourDigits,
          statementDate: statement.statementDate,
          paymentDueDate: statement.paymentDueDate,
          totalBalance: statement.totalBalance,
          minimumPayment: statement.minimumPayment,
          creditLimit: statement.creditLimit,
          transactions: statement.transactions.length
        }
      });
    } catch (parseError) {
      statement.processingStatus = 'failed';
      statement.errorMessage = parseError.message;
      await statement.save();
      
      throw parseError;
    }
  } catch (error) {
    console.error('Upload error:', error);
    
    // Clean up uploaded file on error
    if (req.file && fs.existsSync(req.file.path)) {
      fs.unlinkSync(req.file.path);
    }
    
    res.status(500).json({ 
      message: 'Error processing PDF file',
      error: error.message 
    });
  }
});

// Get upload status
router.get('/status/:statementId', async (req, res) => {
  try {
    const statement = await Statement.findById(req.params.statementId);
    
    if (!statement) {
      return res.status(404).json({ message: 'Statement not found' });
    }

    res.json({
      statementId: statement._id,
      processingStatus: statement.processingStatus,
      errorMessage: statement.errorMessage,
      data: statement.processingStatus === 'completed' ? {
        issuer: statement.issuer,
        cardLastFourDigits: statement.cardLastFourDigits,
        statementDate: statement.statementDate,
        paymentDueDate: statement.paymentDueDate,
        totalBalance: statement.totalBalance,
        minimumPayment: statement.minimumPayment,
        creditLimit: statement.creditLimit,
        transactions: statement.transactions.length
      } : null
    });
  } catch (error) {
    console.error('Status check error:', error);
    res.status(500).json({ 
      message: 'Error checking statement status',
      error: error.message 
    });
  }
});

module.exports = router;
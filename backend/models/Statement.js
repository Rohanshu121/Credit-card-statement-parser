const mongoose = require('mongoose');

const transactionSchema = new mongoose.Schema({
  date: Date,
  description: String,
  amount: Number,
  category: String,
  merchant: String
});

const statementSchema = new mongoose.Schema({
  // File information
  originalFilename: String,
  filePath: String,
  fileSize: Number,
  uploadDate: { type: Date, default: Date.now },
  
  // Credit card issuer information
  issuer: {
    type: String,
    enum: ['Chase', 'American Express', 'Citi', 'Discover', 'Capital One', 'Unknown'],
    default: 'Unknown'
  },
  
  // Card information
  cardLastFourDigits: String,
  cardVariant: String,
  cardholderName: String,
  
  // Statement period
  statementDate: Date,
  billingCycleStart: Date,
  billingCycleEnd: Date,
  paymentDueDate: Date,
  
  // Financial information
  totalBalance: Number,
  minimumPayment: Number,
  creditLimit: Number,
  availableCredit: Number,
  
  // Transactions
  transactions: [transactionSchema],
  
  // Summary
  totalDebits: Number,
  totalCredits: Number,
  interestCharged: Number,
  feesCharged: Number,
  
  // Processing status
  processingStatus: {
    type: String,
    enum: ['pending', 'processing', 'completed', 'failed'],
    default: 'pending'
  },
  
  // Error information
  errorMessage: String,
  
  // Raw extracted text (for debugging)
  rawText: String
}, {
  timestamps: true
});

// Indexes for better query performance
statementSchema.index({ issuer: 1, statementDate: -1 });
statementSchema.index({ cardLastFourDigits: 1 });
statementSchema.index({ uploadDate: -1 });

module.exports = mongoose.model('Statement', statementSchema);
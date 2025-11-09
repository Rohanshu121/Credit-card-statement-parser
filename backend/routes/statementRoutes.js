const express = require('express');
const Statement = require('../models/Statement');

const router = express.Router();

// Get all statements
router.get('/', async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const skip = (page - 1) * limit;

    const statements = await Statement.find()
      .select('-rawText') // Exclude raw text for performance
      .sort({ uploadDate: -1 })
      .skip(skip)
      .limit(limit);

    const total = await Statement.countDocuments();

    res.json({
      statements,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    console.error('Get statements error:', error);
    res.status(500).json({ 
      message: 'Error retrieving statements',
      error: error.message 
    });
  }
});

// Get statement by ID
router.get('/:id', async (req, res) => {
  try {
    const statement = await Statement.findById(req.params.id);
    
    if (!statement) {
      return res.status(404).json({ message: 'Statement not found' });
    }

    res.json(statement);
  } catch (error) {
    console.error('Get statement error:', error);
    res.status(500).json({ 
      message: 'Error retrieving statement',
      error: error.message 
    });
  }
});

// Get statements by issuer
router.get('/issuer/:issuer', async (req, res) => {
  try {
    const { issuer } = req.params;
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const skip = (page - 1) * limit;

    const statements = await Statement.find({ issuer: issuer })
      .select('-rawText')
      .sort({ uploadDate: -1 })
      .skip(skip)
      .limit(limit);

    const total = await Statement.countDocuments({ issuer: issuer });

    res.json({
      statements,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    console.error('Get statements by issuer error:', error);
    res.status(500).json({ 
      message: 'Error retrieving statements by issuer',
      error: error.message 
    });
  }
});

// Get statement summary statistics
router.get('/stats/summary', async (req, res) => {
  try {
    const totalStatements = await Statement.countDocuments();
    const completedStatements = await Statement.countDocuments({ processingStatus: 'completed' });
    const failedStatements = await Statement.countDocuments({ processingStatus: 'failed' });

    const issuerStats = await Statement.aggregate([
      {
        $group: {
          _id: '$issuer',
          count: { $sum: 1 },
          avgBalance: { $avg: '$totalBalance' },
          totalTransactions: { $sum: { $size: '$transactions' } }
        }
      }
    ]);

    res.json({
      totalStatements,
      completedStatements,
      failedStatements,
      issuerStats
    });
  } catch (error) {
    console.error('Get stats error:', error);
    res.status(500).json({ 
      message: 'Error retrieving statistics',
      error: error.message 
    });
  }
});

// Delete statement
router.delete('/:id', async (req, res) => {
  try {
    const statement = await Statement.findById(req.params.id);
    
    if (!statement) {
      return res.status(404).json({ message: 'Statement not found' });
    }

    // Delete the uploaded file
    const fs = require('fs');
    if (fs.existsSync(statement.filePath)) {
      fs.unlinkSync(statement.filePath);
    }

    await Statement.findByIdAndDelete(req.params.id);

    res.json({ message: 'Statement deleted successfully' });
  } catch (error) {
    console.error('Delete statement error:', error);
    res.status(500).json({ 
      message: 'Error deleting statement',
      error: error.message 
    });
  }
});

// Update statement
router.put('/:id', async (req, res) => {
  try {
    const allowedUpdates = [
      'cardLastFourDigits', 'cardVariant', 'cardholderName',
      'statementDate', 'billingCycleStart', 'billingCycleEnd',
      'paymentDueDate', 'totalBalance', 'minimumPayment',
      'creditLimit', 'availableCredit'
    ];

    const updates = {};
    Object.keys(req.body).forEach(key => {
      if (allowedUpdates.includes(key)) {
        updates[key] = req.body[key];
      }
    });

    const statement = await Statement.findByIdAndUpdate(
      req.params.id,
      updates,
      { new: true, runValidators: true }
    );

    if (!statement) {
      return res.status(404).json({ message: 'Statement not found' });
    }

    res.json(statement);
  } catch (error) {
    console.error('Update statement error:', error);
    res.status(500).json({ 
      message: 'Error updating statement',
      error: error.message 
    });
  }
});

module.exports = router;
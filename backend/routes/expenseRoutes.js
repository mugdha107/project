const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/auth');
const Expense = require('../models/Expense');
const Group = require('../models/Group');

// @route   GET /api/expenses/group/:groupId
// @desc    Get all expenses for a group
// @access  Private
router.get('/group/:groupId', protect, async (req, res) => {
  try {
    const expenses = await Expense.find({ group: req.params.groupId })
      .sort({ date: -1 });
    
    res.json(expenses);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// @route   POST /api/expenses
// @desc    Create a new expense
// @access  Private
router.post('/', protect, async (req, res) => {
  try {
    const { description, amount, paidBy, group, splitBetween, category, date } = req.body;

    if (!description || !amount || !paidBy || !group || !splitBetween) {
      return res.status(400).json({ message: 'Please provide all required fields' });
    }

    // Verify group exists
    const groupExists = await Group.findById(group);
    if (!groupExists) {
      return res.status(404).json({ message: 'Group not found' });
    }

    const expense = await Expense.create({
      description,
      amount,
      paidBy,
      group,
      splitBetween,
      category: category || 'Other',
      date: date || Date.now(),
      createdBy: req.user._id
    });

    res.status(201).json(expense);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// @route   GET /api/expenses/:id
// @desc    Get single expense
// @access  Private
router.get('/:id', protect, async (req, res) => {
  try {
    const expense = await Expense.findById(req.params.id);

    if (!expense) {
      return res.status(404).json({ message: 'Expense not found' });
    }

    res.json(expense);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// @route   PUT /api/expenses/:id
// @desc    Update expense
// @access  Private
router.put('/:id', protect, async (req, res) => {
  try {
    const expense = await Expense.findById(req.params.id);

    if (!expense) {
      return res.status(404).json({ message: 'Expense not found' });
    }

    // Check if user is creator
    if (expense.createdBy.toString() !== req.user._id.toString()) {
      return res.status(401).json({ message: 'Not authorized' });
    }

    const updatedExpense = await Expense.findByIdAndUpdate(
      req.params.id,
      req.body,
      { new: true, runValidators: true }
    );

    res.json(updatedExpense);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// @route   DELETE /api/expenses/:id
// @desc    Delete expense
// @access  Private
router.delete('/:id', protect, async (req, res) => {
  try {
    const expense = await Expense.findById(req.params.id);

    if (!expense) {
      return res.status(404).json({ message: 'Expense not found' });
    }

    // Check if user is creator
    if (expense.createdBy.toString() !== req.user._id.toString()) {
      return res.status(401).json({ message: 'Not authorized' });
    }

    await expense.deleteOne();
    res.json({ message: 'Expense removed' });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// @route   GET /api/expenses/balances/:groupId
// @desc    Calculate balances for a group
// @access  Private
router.get('/balances/:groupId', protect, async (req, res) => {
  try {
    const expenses = await Expense.find({ group: req.params.groupId });
    
    // Calculate balances
    const balances = {};
    
    expenses.forEach(expense => {
      // Person who paid gets credited
      const paidByName = expense.paidBy.name;
      if (!balances[paidByName]) {
        balances[paidByName] = 0;
      }
      balances[paidByName] += expense.amount;
      
      // People who owe get debited
      expense.splitBetween.forEach(person => {
        if (!balances[person.name]) {
          balances[person.name] = 0;
        }
        balances[person.name] -= person.amount;
      });
    });
    
    // Calculate settlements (who owes whom)
    const settlements = calculateSettlements(balances);
    
    res.json({ balances, settlements });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// Helper function to calculate optimal settlements
function calculateSettlements(balances) {
  const settlements = [];
  const creditors = [];
  const debtors = [];
  
  // Separate creditors and debtors
  for (const [person, balance] of Object.entries(balances)) {
    if (balance > 0.01) {
      creditors.push({ person, amount: balance });
    } else if (balance < -0.01) {
      debtors.push({ person, amount: Math.abs(balance) });
    }
  }
  
  // Sort by amount
  creditors.sort((a, b) => b.amount - a.amount);
  debtors.sort((a, b) => b.amount - a.amount);
  
  let i = 0, j = 0;
  
  while (i < creditors.length && j < debtors.length) {
    const creditor = creditors[i];
    const debtor = debtors[j];
    
    const amount = Math.min(creditor.amount, debtor.amount);
    
    settlements.push({
      from: debtor.person,
      to: creditor.person,
      amount: parseFloat(amount.toFixed(2))
    });
    
    creditor.amount -= amount;
    debtor.amount -= amount;
    
    if (creditor.amount < 0.01) i++;
    if (debtor.amount < 0.01) j++;
  }
  
  return settlements;
}

module.exports = router;

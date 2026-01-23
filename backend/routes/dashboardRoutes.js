const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/auth');
const Expense = require('../models/Expense');
const Group = require('../models/Group');
const User = require('../models/User');
const Settlement = require('../models/Settlement');

// @route   GET /api/dashboard/my-expenses
// @desc    Get all expenses where user is involved (by email or user ID)
// @access  Private
router.get('/my-expenses', protect, async (req, res) => {
  try {
    const user = await User.findById(req.user._id);
    
    // Find all expenses where user is either:
    // 1. The payer
    // 2. In the splitBetween array (by email or user ID)
    const expenses = await Expense.find({
      $or: [
        { 'paidBy.user': req.user._id },
        { 'paidBy.email': user.email },
        { 'splitBetween.user': req.user._id },
        { 'splitBetween.email': user.email }
      ]
    }).populate('group').sort({ date: -1 });

    res.json(expenses);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// @route   GET /api/dashboard/alerts
// @desc    Get due-soon and overdue alerts for the user
// @access  Private
router.get('/alerts', protect, async (req, res) => {
  try {
    const user = await User.findById(req.user._id);
    const now = new Date();

    // Fetch expenses that have a dueDate in groups the user belongs to
    const groups = await Group.find({
      $or: [
        { createdBy: req.user._id },
        { 'members.user': req.user._id },
        { 'members.email': user.email }
      ]
    }).select('_id');
    const groupIds = groups.map(g => g._id);

    const expenses = await Expense.find({
      group: { $in: groupIds },
      dueDate: { $exists: true }
    }).populate('group');

    // Settlements to compute net outstanding between me and a counterparty
    const settlements = await Settlement.find({
      $or: [
        { 'from.user': req.user._id },
        { 'from.email': user.email },
        { 'to.user': req.user._id },
        { 'to.email': user.email }
      ]
    });

    // Helper to get net paid from me to a person (reduces what I owe them)
    const paidTo = {};
    const receivedFrom = {};
    settlements.forEach(s => {
      const toKey = (s.to?.email || s.to?.name || '').toLowerCase();
      const fromKey = (s.from?.email || s.from?.name || '').toLowerCase();
      const meFrom = s.from?.user?.toString() === req.user._id.toString() || s.from?.email === user.email;
      const meTo = s.to?.user?.toString() === req.user._id.toString() || s.to?.email === user.email;
      if (meFrom && toKey) paidTo[toKey] = (paidTo[toKey] || 0) + s.amount;
      if (meTo && fromKey) receivedFrom[fromKey] = (receivedFrom[fromKey] || 0) + s.amount;
    });

    const dueSoon = [];
    const overdue = [];

    expenses.forEach(expense => {
      const payerKey = (expense.paidBy.email || expense.paidBy.name || '').toLowerCase();
      const myPart = expense.splitBetween.find(p => (p.user && p.user.toString() === req.user._id.toString()) || p.email === user.email);
      if (!myPart) return; // I am not owing on this expense

      const remaining = Math.max(0, myPart.amount - (paidTo[payerKey] || 0));
      if (remaining <= 0) return;

      const due = expense.dueDate ? new Date(expense.dueDate) : null;
      if (!due) return;
      const daysBefore = expense.reminderDays || 0;
      const reminderStart = new Date(due);
      reminderStart.setDate(reminderStart.getDate() - daysBefore);

      const alertItem = {
        expenseId: expense._id,
        groupId: expense.group?._id || expense.group,
        groupName: expense.group?.name,
        description: expense.description,
        amountDue: remaining,
        dueDate: expense.dueDate,
        payer: expense.paidBy,
      };

      if (due < now) {
        overdue.push(alertItem);
      } else if (daysBefore > 0 && reminderStart <= now && due >= now) {
        dueSoon.push(alertItem);
      }
    });

    res.json({ dueSoon, overdue });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// @route   GET /api/dashboard/my-balances
// @desc    Get personal balance summary (who I owe and who owes me)
// @access  Private
router.get('/my-balances', protect, async (req, res) => {
  try {
    const user = await User.findById(req.user._id);
    
    // Find all groups where user is a member (by email or user ID)
    const groups = await Group.find({
      $or: [
        { createdBy: req.user._id },
        { 'members.user': req.user._id },
        { 'members.email': user.email }
      ]
    });

    const groupIds = groups.map(g => g._id);

    // Find all expenses in these groups
    const expenses = await Expense.find({
      group: { $in: groupIds }
    });

    // Calculate balances
    const balances = {};
    const myBalance = { owes: {}, owedBy: {} }; // What I owe and what others owe me

    expenses.forEach(expense => {
      const paidByEmail = expense.paidBy.email || '';
      const paidByUserId = expense.paidBy.user?.toString();
      const isPaidByMe = paidByUserId === req.user._id.toString() || paidByEmail === user.email;

      expense.splitBetween.forEach(person => {
        const personEmail = person.email || '';
        const personUserId = person.user?.toString();
        const isMe = personUserId === req.user._id.toString() || personEmail === user.email;

        if (isMe && !isPaidByMe) {
          // I owe money to the payer
          const payerKey = expense.paidBy.name;
          if (!myBalance.owes[payerKey]) {
            myBalance.owes[payerKey] = {
              name: expense.paidBy.name,
              email: expense.paidBy.email,
              amount: 0,
              expenses: []
            };
          }
          myBalance.owes[payerKey].amount += person.amount;
          myBalance.owes[payerKey].expenses.push({
            description: expense.description,
            amount: person.amount,
            date: expense.date,
            group: expense.group
          });
        } else if (isPaidByMe && !isMe) {
          // Someone owes me money
          const personKey = person.name;
          if (!myBalance.owedBy[personKey]) {
            myBalance.owedBy[personKey] = {
              name: person.name,
              email: person.email,
              amount: 0,
              expenses: []
            };
          }
          myBalance.owedBy[personKey].amount += person.amount;
          myBalance.owedBy[personKey].expenses.push({
            description: expense.description,
            amount: person.amount,
            date: expense.date,
            group: expense.group
          });
        }
      });
    });

    // Apply settlements to adjust balances
    const settlements = await Settlement.find({
      $or: [
        { 'from.user': req.user._id },
        { 'from.email': user.email },
        { 'to.user': req.user._id },
        { 'to.email': user.email }
      ]
    });

    settlements.forEach((s) => {
      const fromMe = s.from?.user?.toString() === req.user._id.toString() || s.from?.email === user.email;
      const toMe = s.to?.user?.toString() === req.user._id.toString() || s.to?.email === user.email;

      if (fromMe) {
        // I paid someone: reduce what I owe to them
        const key = s.to?.name || s.to?.email || 'Unknown';
        if (!myBalance.owes[key]) {
          myBalance.owes[key] = { name: s.to?.name || key, email: s.to?.email, amount: 0, expenses: [] };
        }
        myBalance.owes[key].amount = Math.max(0, (myBalance.owes[key].amount || 0) - s.amount);
      } else if (toMe) {
        // They paid me: reduce what they owe to me
        const key = s.from?.name || s.from?.email || 'Unknown';
        if (!myBalance.owedBy[key]) {
          myBalance.owedBy[key] = { name: s.from?.name || key, email: s.from?.email, amount: 0, expenses: [] };
        }
        myBalance.owedBy[key].amount = Math.max(0, (myBalance.owedBy[key].amount || 0) - s.amount);
      }
    });

    // Remove zero-ish entries (<= 0.01)
    const owesList = Object.values(myBalance.owes).filter(p => (p.amount || 0) > 0.01);
    const owedByList = Object.values(myBalance.owedBy).filter(p => (p.amount || 0) > 0.01);

    // Calculate net balance
    let totalOwed = 0;
    let totalOwing = 0;

    owesList.forEach(person => { totalOwing += person.amount; });
    owedByList.forEach(person => { totalOwed += person.amount; });

    const netBalance = totalOwed - totalOwing;

    res.json({
      owes: owesList,
      owedBy: owedByList,
      summary: {
        totalOwing,
        totalOwed,
        netBalance
      }
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// @route   GET /api/dashboard/my-groups
// @desc    Get all groups where user is a member (including by email)
// @access  Private
router.get('/my-groups', protect, async (req, res) => {
  try {
    const user = await User.findById(req.user._id);
    
    const groups = await Group.find({
      $or: [
        { createdBy: req.user._id },
        { 'members.user': req.user._id },
        { 'members.email': user.email }
      ]
    }).sort({ createdAt: -1 });

    // Update groups to link user ID if they were added by email
    for (let group of groups) {
      let updated = false;
      group.members = group.members.map(member => {
        if (member.email === user.email && !member.user) {
          member.user = req.user._id;
          updated = true;
        }
        return member;
      });
      
      if (updated) {
        await group.save();
      }
    }

    res.json(groups);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

module.exports = router;

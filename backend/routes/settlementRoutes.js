const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/auth');
const Settlement = require('../models/Settlement');

// Create a settlement (mark due as paid)
// POST /api/settlements
router.post('/', protect, async (req, res) => {
  try {
    const { to, amount, note, group } = req.body; // to: { user, name, email }
    if (!to || !amount) {
      return res.status(400).json({ message: 'Missing required fields' });
    }

    const settlement = await Settlement.create({
      group: group || undefined,
      from: {
        user: req.user._id,
        name: req.user.name,
        email: req.user.email
      },
      to,
      amount: Number(amount),
      note,
      createdBy: req.user._id
    });

    res.status(201).json(settlement);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// Get settlements created by or involving me
// GET /api/settlements/my
router.get('/my', protect, async (req, res) => {
  try {
    const email = req.user.email;
    const settlements = await Settlement.find({
      $or: [
        { 'from.user': req.user._id },
        { 'from.email': email },
        { 'to.user': req.user._id },
        { 'to.email': email }
      ]
    }).sort({ createdAt: -1 });

    res.json(settlements);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// Record a settlement received (someone paid me)
// POST /api/settlements/receive
router.post('/receive', protect, async (req, res) => {
  try {
    const { from, amount, note, group } = req.body; // from: { user, name, email }
    if (!from || !amount) {
      return res.status(400).json({ message: 'Missing required fields' });
    }

    const settlement = await Settlement.create({
      group: group || undefined,
      from,
      to: {
        user: req.user._id,
        name: req.user.name,
        email: req.user.email
      },
      amount: Number(amount),
      note,
      createdBy: req.user._id
    });

    res.status(201).json(settlement);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

module.exports = router;

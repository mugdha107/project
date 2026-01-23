const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/auth');
const Group = require('../models/Group');

// @route   GET /api/groups
// @desc    Get all groups for logged in user
// @access  Private
router.get('/', protect, async (req, res) => {
  try {
    const userEmail = req.user.email;
    let groups = await Group.find({
      $or: [
        { createdBy: req.user._id },
        { 'members.user': req.user._id },
        { 'members.email': userEmail }
      ]
    }).sort({ createdAt: -1 });

    // Link user id to member entry if added by email
    for (let g of groups) {
      let updated = false;
      g.members = g.members.map(m => {
        if (!m.user && m.email && m.email.toLowerCase() === (userEmail || '').toLowerCase()) {
          m.user = req.user._id;
          updated = true;
        }
        return m;
      });
      if (updated) await g.save();
    }
    res.json(groups);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// @route   POST /api/groups
// @desc    Create a new group
// @access  Private
router.post('/', protect, async (req, res) => {
  try {
    const { name, description, members } = req.body;

    if (!name) {
      return res.status(400).json({ message: 'Please provide a group name' });
    }

    // Ensure creator is part of the group members
    const initialMembers = Array.isArray(members) ? members : [];
    const creatorMember = {
      user: req.user._id,
      name: req.user.name,
      email: req.user.email
    };

    const exists = initialMembers.some(m =>
      (m.user && m.user.toString() === req.user._id.toString()) ||
      (m.email && m.email.toLowerCase() === (req.user.email || '').toLowerCase())
    );

    const finalMembers = exists ? initialMembers : [creatorMember, ...initialMembers];

    const group = await Group.create({
      name,
      description,
      members: finalMembers,
      createdBy: req.user._id
    });

    res.status(201).json(group);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// @route   GET /api/groups/:id
// @desc    Get single group
// @access  Private
router.get('/:id', protect, async (req, res) => {
  try {
    const group = await Group.findById(req.params.id);

    if (!group) {
      return res.status(404).json({ message: 'Group not found' });
    }

    res.json(group);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// @route   PUT /api/groups/:id
// @desc    Update group
// @access  Private
router.put('/:id', protect, async (req, res) => {
  try {
    const group = await Group.findById(req.params.id);

    if (!group) {
      return res.status(404).json({ message: 'Group not found' });
    }

    // Check if user is creator
    if (group.createdBy.toString() !== req.user._id.toString()) {
      return res.status(401).json({ message: 'Not authorized' });
    }

    const updatedGroup = await Group.findByIdAndUpdate(
      req.params.id,
      req.body,
      { new: true, runValidators: true }
    );

    res.json(updatedGroup);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// @route   DELETE /api/groups/:id
// @desc    Delete group
// @access  Private
router.delete('/:id', protect, async (req, res) => {
  try {
    const group = await Group.findById(req.params.id);

    if (!group) {
      return res.status(404).json({ message: 'Group not found' });
    }

    // Check if user is creator
    if (group.createdBy.toString() !== req.user._id.toString()) {
      return res.status(401).json({ message: 'Not authorized' });
    }

    await group.deleteOne();
    res.json({ message: 'Group removed' });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

module.exports = router;

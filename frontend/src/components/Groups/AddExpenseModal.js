import React, { useMemo, useState } from 'react';
import { expensesAPI } from '../../utils/api';
import { toast } from 'react-toastify';
import './Modal.css';

const AddExpenseModal = ({ group, onClose, onExpenseAdded }) => {
  const user = JSON.parse(localStorage.getItem('user') || '{}');
  
  const [formData, setFormData] = useState({
    description: '',
    amount: '',
    paidBy: { name: user.name, user: user._id, email: user.email },
    category: 'Other',
    dueDate: '',
    reminderDays: 0,
    splitType: 'equal'
  });

  // Unified members list that always includes the current user (creator)
  const membersWithSelf = useMemo(() => {
    const list = Array.isArray(group.members) ? [...group.members] : [];
    const exists = list.some(m => (m.user && m.user === user._id) || (m.email && m.email === user.email) || m.name === user.name);
    if (!exists && user?.name) {
      list.unshift({ name: user.name, user: user._id, email: user.email });
    }
    return list;
  }, [group.members, user]);

  const [selectedMembers, setSelectedMembers] = useState(
    membersWithSelf.map(m => m.name)
  );
  
  const [percentages, setPercentages] = useState({});
  const [customAmounts, setCustomAmounts] = useState({});

  const { description, amount, category, splitType, dueDate, reminderDays } = formData;

  const onChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const toggleMember = (memberName) => {
    if (selectedMembers.includes(memberName)) {
      setSelectedMembers(selectedMembers.filter(m => m !== memberName));
      // Remove from percentages/custom amounts
      const newPercentages = { ...percentages };
      delete newPercentages[memberName];
      setPercentages(newPercentages);
      
      const newCustom = { ...customAmounts };
      delete newCustom[memberName];
      setCustomAmounts(newCustom);
    } else {
      setSelectedMembers([...selectedMembers, memberName]);
    }
  };
  
  const handlePercentageChange = (memberName, value) => {
    setPercentages({ ...percentages, [memberName]: parseFloat(value) || 0 });
  };
  
  const handleCustomAmountChange = (memberName, value) => {
    setCustomAmounts({ ...customAmounts, [memberName]: parseFloat(value) || 0 });
  };
  
  const getTotalPercentage = () => {
    return Object.values(percentages).reduce((sum, val) => sum + val, 0);
  };
  
  const getTotalCustomAmount = () => {
    return Object.values(customAmounts).reduce((sum, val) => sum + val, 0);
  };

  const onSubmit = async (e) => {
    e.preventDefault();

    if (!description.trim() || !amount || selectedMembers.length === 0) {
      toast.error('Please fill all required fields');
      return;
    }

    const amountNum = parseFloat(amount);
    let splitBetween = [];

    // Validate based on split type
    if (splitType === 'percentage') {
      const totalPercentage = getTotalPercentage();
      if (Math.abs(totalPercentage - 100) > 0.01) {
        toast.error(`Total percentage must be 100%. Current: ${totalPercentage.toFixed(2)}%`);
        return;
      }
      
      splitBetween = selectedMembers.map(memberName => {
        const member = membersWithSelf.find(m => m.name === memberName);
        const percentage = percentages[memberName] || 0;
        const memberAmount = (amountNum * percentage) / 100;
        return {
          name: memberName,
          user: member?.user,
          email: member?.email,
          amount: parseFloat(memberAmount.toFixed(2)),
          percentage
        };
      });
    } else if (splitType === 'custom') {
      const totalCustom = getTotalCustomAmount();
      if (Math.abs(totalCustom - amountNum) > 0.01) {
        toast.error(`Total custom amounts (₹${totalCustom.toFixed(2)}) must equal expense amount (₹${amountNum.toFixed(2)})`);
        return;
      }
      
      splitBetween = selectedMembers.map(memberName => {
        const member = membersWithSelf.find(m => m.name === memberName);
        return {
          name: memberName,
          user: member?.user,
          email: member?.email,
          amount: parseFloat((customAmounts[memberName] || 0).toFixed(2)),
          percentage: 0
        };
      });
    } else {
      // Equal split
      const splitAmount = amountNum / selectedMembers.length;
      splitBetween = selectedMembers.map(memberName => {
        const member = membersWithSelf.find(m => m.name === memberName);
        return {
          name: memberName,
          user: member?.user,
          email: member?.email,
          amount: parseFloat(splitAmount.toFixed(2)),
          percentage: 0
        };
      });
    }

    const expenseData = {
      description,
      amount: amountNum,
      paidBy: formData.paidBy,
      group: group._id,
      splitBetween,
      splitType,
      category,
      dueDate: dueDate || undefined,
      reminderDays: Number(reminderDays) || 0
    };

    try {
      const response = await expensesAPI.create(expenseData);
      onExpenseAdded(response.data);
      // Notify other parts of the app (e.g., Dashboard) to refresh balances/alerts
      window.dispatchEvent(new Event('balances:refresh'));
    } catch (error) {
      toast.error('Failed to add expense');
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>Add New Expense</h2>
          <button className="modal-close" onClick={onClose}>&times;</button>
        </div>
        <form onSubmit={onSubmit}>
          <div className="form-group">
            <label>Description *</label>
            <input
              type="text"
              name="description"
              value={description}
              onChange={onChange}
              required
              placeholder="e.g., Dinner at restaurant"
            />
          </div>

          <div className="form-group">
            <label>Amount *</label>
            <input
              type="number"
              name="amount"
              value={amount}
              onChange={onChange}
              required
              step="0.01"
              min="0"
              placeholder="0.00"
            />
          </div>

          <div className="form-group">
            <label>Paid By *</label>
            <select 
              name="paidBy" 
              value={formData.paidBy.name}
              onChange={(e) => {
                const selectedMember = group.members.find(m => m.name === e.target.value);
                if (selectedMember) {
                  setFormData({
                    ...formData,
                    paidBy: {
                      name: selectedMember.name,
                      user: selectedMember.user,
                      email: selectedMember.email
                    }
                  });
                } else if (e.target.value === user.name) {
                  setFormData({
                    ...formData,
                    paidBy: {
                      name: user.name,
                      user: user._id,
                      email: user.email
                    }
                  });
                }
              }}
            >
              <option value={user.name}>You ({user.name})</option>
              {membersWithSelf.filter(m => m.name !== user.name).map((member, index) => (
                <option key={index} value={member.name}>{member.name}</option>
              ))}
            </select>
          </div>

          <div className="form-group">
            <label>Category</label>
            <select name="category" value={category} onChange={onChange}>
              <option value="Food">Food</option>
              <option value="Transport">Transport</option>
              <option value="Entertainment">Entertainment</option>
              <option value="Shopping">Shopping</option>
              <option value="Bills">Bills</option>
              <option value="Other">Other</option>
            </select>
          </div>

          <div className="form-group">
            <label>Due Date (optional)</label>
            <input
              type="date"
              name="dueDate"
              value={dueDate}
              onChange={onChange}
            />
          </div>

          <div className="form-group">
            <label>Reminder before due (days)</label>
            <input
              type="number"
              name="reminderDays"
              min="0"
              step="1"
              value={reminderDays}
              onChange={onChange}
            />
          </div>

          <div className="form-group">
            <label>Split Type *</label>
            <div className="split-options">
              <div 
                className={`split-option ${splitType === 'equal' ? 'active' : ''}`}
                onClick={() => setFormData({ ...formData, splitType: 'equal' })}
              >
                <strong>Equal Split</strong>
                <p>Split equally among members</p>
              </div>
              <div 
                className={`split-option ${splitType === 'percentage' ? 'active' : ''}`}
                onClick={() => setFormData({ ...formData, splitType: 'percentage' })}
              >
                <strong>Percentage</strong>
                <p>Split by percentage</p>
              </div>
              <div 
                className={`split-option ${splitType === 'custom' ? 'active' : ''}`}
                onClick={() => setFormData({ ...formData, splitType: 'custom' })}
              >
                <strong>Custom</strong>
                <p>Enter custom amounts</p>
              </div>
            </div>
          </div>

          <div className="form-group">
            <label>Split Between</label>
            <div className="split-members">
              {membersWithSelf.map((member, index) => (
                <div key={index} className="split-member-item">
                  <label>
                    <input
                      type="checkbox"
                      checked={selectedMembers.includes(member.name)}
                      onChange={() => toggleMember(member.name)}
                    />
                    {member.name}
                  </label>
                  
                  {selectedMembers.includes(member.name) && splitType === 'percentage' && (
                    <input
                      type="number"
                      placeholder="%"
                      min="0"
                      max="100"
                      step="0.01"
                      value={percentages[member.name] || ''}
                      onChange={(e) => handlePercentageChange(member.name, e.target.value)}
                      style={{ width: '80px', marginLeft: '10px' }}
                    />
                  )}
                  
                  {selectedMembers.includes(member.name) && splitType === 'custom' && (
                    <input
                      type="number"
                      placeholder="₹"
                      min="0"
                      step="0.01"
                      value={customAmounts[member.name] || ''}
                      onChange={(e) => handleCustomAmountChange(member.name, e.target.value)}
                      style={{ width: '100px', marginLeft: '10px' }}
                    />
                  )}
                  
                  {selectedMembers.includes(member.name) && splitType === 'equal' && amount && (
                    <span style={{ marginLeft: '10px', color: '#667eea' }}>
                      ₹{(parseFloat(amount) / selectedMembers.length).toFixed(2)}
                    </span>
                  )}
                </div>
              ))}
            </div>
            
            {splitType === 'percentage' && selectedMembers.length > 0 && (
              <div style={{ marginTop: '10px', padding: '10px', background: '#f0f3ff', borderRadius: '5px' }}>
                <strong>Total: {getTotalPercentage().toFixed(2)}%</strong>
                {Math.abs(getTotalPercentage() - 100) > 0.01 && (
                  <span style={{ color: '#dc3545', marginLeft: '10px' }}>Must equal 100%</span>
                )}
              </div>
            )}
            
            {splitType === 'custom' && selectedMembers.length > 0 && amount && (
              <div style={{ marginTop: '10px', padding: '10px', background: '#f0f3ff', borderRadius: '5px' }}>
                <strong>Total: ₹{getTotalCustomAmount().toFixed(2)}</strong> / ₹{parseFloat(amount).toFixed(2)}
                {Math.abs(getTotalCustomAmount() - parseFloat(amount)) > 0.01 && (
                  <span style={{ color: '#dc3545', marginLeft: '10px' }}>Must equal expense amount</span>
                )}
              </div>
            )}
          </div>

          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary">
              Add Expense
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default AddExpenseModal;

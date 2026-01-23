import React, { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { toast } from 'react-toastify';
import { groupsAPI, expensesAPI } from '../../utils/api';
import AddExpenseModal from './AddExpenseModal';
import './GroupDetail.css';

const GroupDetail = () => {
  const { id } = useParams();
  const [group, setGroup] = useState(null);
  const [expenses, setExpenses] = useState([]);
  const [balances, setBalances] = useState({});
  const [settlements, setSettlements] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [activeTab, setActiveTab] = useState('expenses');

  useEffect(() => {
    fetchGroupData();
  }, [id]);

  const fetchGroupData = async () => {
    try {
      const [groupRes, expensesRes, balancesRes] = await Promise.all([
        groupsAPI.getById(id),
        expensesAPI.getByGroup(id),
        expensesAPI.getBalances(id)
      ]);

      setGroup(groupRes.data);
      setExpenses(expensesRes.data);
      setBalances(balancesRes.data.balances);
      setSettlements(balancesRes.data.settlements);
    } catch (error) {
      toast.error('Failed to fetch group data');
    } finally {
      setLoading(false);
    }
  };

  const handleExpenseAdded = (newExpense) => {
    setExpenses([newExpense, ...expenses]);
    setShowModal(false);
    fetchGroupData(); // Refresh balances
    toast.success('Expense added successfully!');
  };

  const handleDeleteExpense = async (expenseId) => {
    if (window.confirm('Are you sure you want to delete this expense?')) {
      try {
        await expensesAPI.delete(expenseId);
        setExpenses(expenses.filter(exp => exp._id !== expenseId));
        fetchGroupData(); // Refresh balances
        toast.success('Expense deleted successfully');
      } catch (error) {
        toast.error('Failed to delete expense');
      }
    }
  };

  if (loading) {
    return <div className="loading">Loading...</div>;
  }

  if (!group) {
    return <div className="container">Group not found</div>;
  }

  const totalExpenses = expenses.reduce((sum, exp) => sum + exp.amount, 0);

  return (
    <div className="container">
      <div className="group-detail">
        <div className="group-header">
          <div>
            <h1>{group.name}</h1>
            {group.description && <p>{group.description}</p>}
            <div className="group-stats">
              <span>👥 {group.members.length} members</span>
              <span>💰 Total: ₹{totalExpenses.toFixed(2)}</span>
              <span>📝 {expenses.length} expenses</span>
            </div>
          </div>
          <button className="btn btn-primary" onClick={() => setShowModal(true)}>
            + Add Expense
          </button>
        </div>

        <div className="tabs">
          <button 
            className={`tab ${activeTab === 'expenses' ? 'active' : ''}`}
            onClick={() => setActiveTab('expenses')}
          >
            Expenses
          </button>
          <button 
            className={`tab ${activeTab === 'balances' ? 'active' : ''}`}
            onClick={() => setActiveTab('balances')}
          >
            Balances
          </button>
          <button 
            className={`tab ${activeTab === 'settlements' ? 'active' : ''}`}
            onClick={() => setActiveTab('settlements')}
          >
            Settlements
          </button>
        </div>

        {activeTab === 'expenses' && (
          <div className="expenses-list">
            {expenses.length === 0 ? (
              <div className="empty-state">
                <p>No expenses yet. Add your first expense!</p>
              </div>
            ) : (
              expenses.map((expense) => (
                <div key={expense._id} className="expense-item">
                  <div className="expense-info">
                    <div className="expense-header">
                      <h3>{expense.description}</h3>
                      <span className="expense-category">{expense.category}</span>
                    </div>
                    <p className="expense-details">
                      Paid by <strong>{expense.paidBy.name}</strong> • 
                      Split between {expense.splitBetween.length} people
                    </p>
                    <p className="expense-date">
                      {new Date(expense.date).toLocaleDateString()}
                    </p>
                  </div>
                  <div className="expense-actions">
                    <span className="expense-amount">₹{expense.amount.toFixed(2)}</span>
                    <button 
                      className="btn btn-danger btn-sm"
                      onClick={() => handleDeleteExpense(expense._id)}
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {activeTab === 'balances' && (
          <div className="balances-list">
            {Object.entries(balances).map(([person, balance]) => (
              <div key={person} className="balance-item">
                <span className="person-name">{person}</span>
                <span className={`balance-amount ${balance >= 0 ? 'positive' : 'negative'}`}>
                  {balance >= 0 ? '+' : ''}₹{balance.toFixed(2)}
                </span>
              </div>
            ))}
          </div>
        )}

        {activeTab === 'settlements' && (
          <div className="settlements-list">
            {settlements.length === 0 ? (
              <div className="empty-state">
                <p>All settled up! 🎉</p>
              </div>
            ) : (
              settlements.map((settlement, index) => (
                <div key={index} className="settlement-item">
                  <span className="settlement-text">
                    <strong>{settlement.from}</strong> owes <strong>{settlement.to}</strong>
                  </span>
                  <span className="settlement-amount">₹{settlement.amount.toFixed(2)}</span>
                </div>
              ))
            )}
          </div>
        )}
      </div>

      {showModal && (
        <AddExpenseModal
          group={group}
          onClose={() => setShowModal(false)}
          onExpenseAdded={handleExpenseAdded}
        />
      )}
    </div>
  );
};

export default GroupDetail;

import React, { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'react-toastify';
import { dashboardAPI, groupsAPI, settlementsAPI } from '../../utils/api';
import CreateGroupModal from '../Groups/CreateGroupModal';
import './Dashboard.css';

const Dashboard = () => {
  const currentUser = useMemo(() => {
    try { return JSON.parse(localStorage.getItem('user') || '{}'); } catch { return {}; }
  }, []);
  const [groups, setGroups] = useState([]);
  const [balances, setBalances] = useState(null);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [activeTab, setActiveTab] = useState('groups');
  const [alerts, setAlerts] = useState({ dueSoon: [], overdue: [] });
  const [theme, setTheme] = useState(() => localStorage.getItem('theme') || 'light');
  const [justCleared, setJustCleared] = useState(new Set());

  useEffect(() => {
    fetchGroups();
    fetchBalances();
    fetchAlerts();
  }, []);

  // Listen for global refresh events triggered from other screens (e.g., after adding an expense)
  useEffect(() => {
    const onRefresh = () => {
      fetchBalances();
      fetchAlerts();
    };
    window.addEventListener('balances:refresh', onRefresh);
    return () => window.removeEventListener('balances:refresh', onRefresh);
  }, []);

  useEffect(() => {
    document.body.classList.toggle('theme-dark', theme === 'dark');
    localStorage.setItem('theme', theme);
  }, [theme]);

  const fetchGroups = async () => {
    try {
      const response = await dashboardAPI.getMyGroups();
      setGroups(response.data);
    } catch (error) {
      toast.error('Failed to fetch groups');
    } finally {
      setLoading(false);
    }
  };
  
  const fetchBalances = async () => {
    try {
      const response = await dashboardAPI.getMyBalances();
      setBalances(response.data);
    } catch (error) {
      console.error('Failed to fetch balances', error);
    }
  };

  const fetchAlerts = async () => {
    try {
      const res = await dashboardAPI.getAlerts();
      setAlerts(res.data || { dueSoon: [], overdue: [] });
    } catch (e) {
      console.error('Failed to fetch alerts', e);
    }
  };

  // Optimistically update balances locally so the card disappears immediately
  const updateBalancesLocal = (person, mode, delta) => {
    setBalances((prev) => {
      if (!prev) return prev;
      const next = JSON.parse(JSON.stringify(prev));
      const key = (person.email || person.name || '').toLowerCase();
      if (mode === 'owes') {
        const idx = next.owes.findIndex(p => ((p.email || p.name || '').toLowerCase()) === key);
        if (idx !== -1) {
          next.owes[idx].amount = Math.max(0, (next.owes[idx].amount || 0) - delta);
          if (next.owes[idx].amount <= 0.01) next.owes.splice(idx, 1);
        }
      } else {
        const idx = next.owedBy.findIndex(p => ((p.email || p.name || '').toLowerCase()) === key);
        if (idx !== -1) {
          next.owedBy[idx].amount = Math.max(0, (next.owedBy[idx].amount || 0) - delta);
          if (next.owedBy[idx].amount <= 0.01) next.owedBy.splice(idx, 1);
        }
      }
      let totalOwed = 0, totalOwing = 0;
      next.owedBy.forEach(p => { totalOwed += p.amount || 0; });
      next.owes.forEach(p => { totalOwing += p.amount || 0; });
      next.summary = { totalOwed, totalOwing, netBalance: totalOwed - totalOwing };
      return next;
    });
  };

  const handleClearDue = async (person, mode) => {
    try {
      // mode: 'owes' => I owe them; 'owed' => they owe me
      const defaultAmount = (person.amount || 0).toFixed(2);
      const input = window.prompt(`Enter amount to ${mode === 'owes' ? 'pay to' : 'mark received from'} ${person.name}`, defaultAmount);
      if (input === null) return; // cancelled
      const amount = parseFloat(input);
      if (!amount || amount <= 0) {
        toast.error('Enter a valid amount');
        return;
      }

      if (mode === 'owes') {
        await settlementsAPI.pay({
          to: { name: person.name, email: person.email },
          amount
        });
        toast.success(`Marked ₹${amount.toFixed(2)} paid to ${person.name}`);
      } else {
        await settlementsAPI.receive({
          from: { name: person.name, email: person.email },
          amount
        });
        toast.success(`Marked ₹${amount.toFixed(2)} received from ${person.name}`);
      }

      // Optimistically remove/reduce the card immediately
      updateBalancesLocal(person, mode, amount);

      // Mark this button as cleared for a short duration
      const key = (person.email || person.name || '').toLowerCase() + '|' + mode;
      setJustCleared(prev => new Set(prev).add(key));
      setTimeout(() => {
        setJustCleared(prev => {
          const next = new Set(prev);
          next.delete(key);
          return next;
        });
      }, 3000);

      // Refresh data in background to reconcile
      fetchBalances();
      fetchAlerts();
    } catch (e) {
      console.error(e);
      toast.error('Failed to record settlement');
    }
  };

  const handleGroupCreated = (newGroup) => {
    setGroups([newGroup, ...groups]);
    setShowModal(false);
    toast.success('Group created successfully!');
  };

  const handleDeleteGroup = async (groupId) => {
    if (window.confirm('Are you sure you want to delete this group?')) {
      try {
        await groupsAPI.delete(groupId);
        setGroups(groups.filter(group => group._id !== groupId));
        toast.success('Group deleted successfully');
      } catch (error) {
        toast.error('Failed to delete group');
      }
    }
  };

  if (loading) {
    return <div className="loading">Loading...</div>;
  }

  return (
    <div className="container">
      <div className="dashboard">
        {balances && (
          <div className="balance-summary-card">
            <h2>Your Balance Summary</h2>
            <div className="balance-summary-grid">
              <div className="balance-box positive">
                <span className="balance-label">You are owed</span>
                <span className="balance-amount">₹{balances.summary.totalOwed.toFixed(2)}</span>
                {balances.owedBy.length > 0 && (
                  <span className="balance-count">{balances.owedBy.length} people owe you</span>
                )}
              </div>
              <div className="balance-box negative">
                <span className="balance-label">You owe</span>
                <span className="balance-amount">₹{balances.summary.totalOwing.toFixed(2)}</span>
                {balances.owes.length > 0 && (
                  <span className="balance-count">You owe {balances.owes.length} people</span>
                )}
              </div>
              <div className={`balance-box ${balances.summary.netBalance >= 0 ? 'positive' : 'negative'}`}>
                <span className="balance-label">Net Balance</span>
                <span className="balance-amount">
                  {balances.summary.netBalance >= 0 ? '+' : ''}₹{balances.summary.netBalance.toFixed(2)}
                </span>
                <span className="balance-count">
                  {balances.summary.netBalance > 0 ? 'You get back' : balances.summary.netBalance < 0 ? 'You need to pay' : 'All settled up!'}
                </span>
              </div>
            </div>
          </div>
        )}
        
        <div className="dashboard-header">
          <h1>My Dashboard</h1>
          <div style={{ display: 'flex', gap: 10 }}>
            <button className="btn" onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}>
              {theme === 'light' ? '🌙 Dark Mode' : '☀️ Light Mode'}
            </button>
            <button className="btn btn-primary" onClick={() => setShowModal(true)}>
              + Create New Group
            </button>
          </div>
        </div>

        {(alerts.overdue.length > 0 || alerts.dueSoon.length > 0) && (
          <div className="card" style={{ borderLeft: '4px solid #ff9800' }}>
            <h3 style={{ marginBottom: 10 }}>Alerts</h3>
            {alerts.overdue.length > 0 && (
              <div style={{ marginBottom: 12 }}>
                <strong style={{ color: '#dc3545' }}>Overdue</strong>
                {alerts.overdue.map((a) => (
                  <div key={a.expenseId} className="balance-expense-item" style={{ marginTop: 8 }}>
                    <span>{a.description} {a.groupName ? `· ${a.groupName}` : ''}</span>
                    <span>Due: {new Date(a.dueDate).toLocaleDateString()} · ₹{a.amountDue.toFixed(2)}
                      {(() => { const key = (a.payer?.email || a.payer?.name || '').toLowerCase() + '|owes'; const cleared = justCleared.has(key); return (
                        <button className="btn btn-primary" style={{ marginLeft: 8 }} disabled={cleared} onClick={() => handleClearDue({ name: a.payer?.name, email: a.payer?.email, amount: a.amountDue }, 'owes')}>
                          {cleared ? 'Cleared' : 'Pay'}
                        </button>
                      ); })()}
                    </span>
                  </div>
                ))}
              </div>
            )}
            {alerts.dueSoon.length > 0 && (
              <div>
                <strong style={{ color: '#856404' }}>Due Soon</strong>
                {alerts.dueSoon.map((a) => (
                  <div key={a.expenseId} className="balance-expense-item" style={{ marginTop: 8 }}>
                    <span>{a.description} {a.groupName ? `· ${a.groupName}` : ''}</span>
                    <span>Due: {new Date(a.dueDate).toLocaleDateString()} · ₹{a.amountDue.toFixed(2)}
                      <button className="btn btn-primary" style={{ marginLeft: 8 }} onClick={() => handleClearDue({ name: a.payer?.name, email: a.payer?.email, amount: a.amountDue }, 'owes')}>Pay</button>
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
        
        <div className="dashboard-tabs">
          <button 
            className={`tab-btn ${activeTab === 'groups' ? 'active' : ''}`}
            onClick={() => setActiveTab('groups')}
          >
            Groups ({groups.length})
          </button>
          <button 
            className={`tab-btn ${activeTab === 'owes' ? 'active' : ''}`}
            onClick={() => setActiveTab('owes')}
          >
            I Owe ({balances?.owes.length || 0})
          </button>
          <button 
            className={`tab-btn ${activeTab === 'owed' ? 'active' : ''}`}
            onClick={() => setActiveTab('owed')}
          >
            Owes Me ({balances?.owedBy.length || 0})
          </button>
        </div>

        {activeTab === 'groups' && (
          groups.length === 0 ? (
            <div className="empty-state">
              <h2>No groups yet</h2>
              <p>Create your first group to start splitting expenses!</p>
              <button className="btn btn-primary" onClick={() => setShowModal(true)}>
                Create Group
              </button>
            </div>
          ) : (
            <div className="groups-grid">
              {groups.map((group) => (
                <div key={group._id} className="group-card">
                  <div className="group-card-header">
                    <h3>{group.name}</h3>
                    <span className="member-count">
                      👥 {group.members.length} members
                    </span>
                  </div>
                  {group.description && (
                    <p className="group-description">{group.description}</p>
                  )}
                  <div className="group-card-footer">
                    <Link to={`/group/${group._id}`} className="btn btn-primary">
                      View Details
                    </Link>
                    {(group.createdBy?.toString?.() === currentUser._id || group.createdBy === currentUser._id) && (
                      <button 
                        className="btn btn-danger"
                        onClick={() => handleDeleteGroup(group._id)}
                      >
                        Delete
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )
        )}
        
        {activeTab === 'owes' && balances && (
          <div className="balance-details-list">
            {balances.owes.length === 0 ? (
              <div className="empty-state">
                <h2>You don't owe anyone! 🎉</h2>
                <p>All your expenses are settled.</p>
              </div>
            ) : (
              balances.owes.map((person, index) => (
                <div key={index} className="balance-detail-card">
                  <div className="balance-detail-header">
                    <h3>{person.name}</h3>
                    <span className="balance-detail-amount negative">You owe ₹{person.amount.toFixed(2)}</span>
                  </div>
                  {person.email && <p className="balance-detail-email">{person.email}</p>}
                  <div className="balance-detail-expenses">
                    <h4>Expenses:</h4>
                    {person.expenses.map((expense, idx) => (
                      <div key={idx} className="balance-expense-item">
                        <span>{expense.description}</span>
                        <span>₹{expense.amount.toFixed(2)}</span>
                      </div>
                    ))}
                  </div>
                  <div style={{ marginTop: '10px', display: 'flex', justifyContent: 'flex-end' }}>
                    {(() => { const key = (person.email || person.name || '').toLowerCase() + '|owes'; const cleared = justCleared.has(key); return (
                      <button className="btn btn-primary" disabled={cleared} onClick={() => handleClearDue(person, 'owes')}>
                        {cleared ? 'Cleared' : 'Mark as Paid'}
                      </button>
                    ); })()}
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {activeTab === 'owed' && balances && (
          <div className="balance-details-list">
            {balances.owedBy.length === 0 ? (
              <div className="empty-state">
                <h2>No one owes you money</h2>
                <p>Start adding expenses to track who owes you.</p>
              </div>
            ) : (
              balances.owedBy.map((person, index) => (
                <div key={index} className="balance-detail-card">
                  <div className="balance-detail-header">
                    <h3>{person.name}</h3>
                    <span className="balance-detail-amount positive">{person.name} owes you ₹{person.amount.toFixed(2)}</span>
                  </div>
                  {person.email && <p className="balance-detail-email">{person.email}</p>}
                  <div className="balance-detail-expenses">
                    <h4>Expenses:</h4>
                    {person.expenses.map((expense, idx) => (
                      <div key={idx} className="balance-expense-item">
                        <span>{expense.description}</span>
                        <span>₹{expense.amount.toFixed(2)}</span>
                      </div>
                    ))}
                  </div>
                  <div style={{ marginTop: '10px', display: 'flex', justifyContent: 'flex-end' }}>
                    {(() => { const key = (person.email || person.name || '').toLowerCase() + '|owed'; const cleared = justCleared.has(key); return (
                      <button className="btn btn-secondary" disabled={cleared} onClick={() => handleClearDue(person, 'owed')}>
                        {cleared ? 'Cleared' : 'Mark as Received'}
                      </button>
                    ); })()}
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>

      {showModal && (
        <CreateGroupModal
          onClose={() => setShowModal(false)}
          onGroupCreated={handleGroupCreated}
        />
      )}
    </div>
  );
};

export default Dashboard;

import axios from 'axios';

const API_URL = 'http://localhost:5000/api';

// Create axios instance
const api = axios.create({
  baseURL: API_URL,
  headers: {
    'Content-Type': 'application/json'
  }
});

// Add token to requests
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Auth API
export const authAPI = {
  register: (userData) => api.post('/auth/register', userData),
  login: (userData) => api.post('/auth/login', userData)
};

// Groups API
export const groupsAPI = {
  getAll: () => api.get('/groups'),
  getById: (id) => api.get(`/groups/${id}`),
  create: (groupData) => api.post('/groups', groupData),
  update: (id, groupData) => api.put(`/groups/${id}`, groupData),
  delete: (id) => api.delete(`/groups/${id}`)
};

// Expenses API
export const expensesAPI = {
  getByGroup: (groupId) => api.get(`/expenses/group/${groupId}`),
  getById: (id) => api.get(`/expenses/${id}`),
  create: (expenseData) => api.post('/expenses', expenseData),
  update: (id, expenseData) => api.put(`/expenses/${id}`, expenseData),
  delete: (id) => api.delete(`/expenses/${id}`),
  getBalances: (groupId) => api.get(`/expenses/balances/${groupId}`)
};

// Dashboard API
export const dashboardAPI = {
  getMyExpenses: () => api.get('/dashboard/my-expenses'),
  getMyBalances: () => api.get('/dashboard/my-balances'),
  getMyGroups: () => api.get('/dashboard/my-groups'),
  getAlerts: () => api.get('/dashboard/alerts')
};

// Settlements API
export const settlementsAPI = {
  // I pay someone (clear my due to them)
  pay: ({ to, amount, note, group }) => api.post('/settlements', { to, amount, note, group }),
  // I received from someone
  receive: ({ from, amount, note, group }) => api.post('/settlements/receive', { from, amount, note, group }),
  my: () => api.get('/settlements/my')
};

export default api;

// admin_Dashboard.jsx
import React, { useState, useEffect } from 'react';
import api from '../api/axios';
import '../styles/admin_dashboard.css';

const AdminDashboard = () => {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [tasks, setTasks] = useState([]);
  const [requests, setRequests] = useState([]);
  const [users, setUsers] = useState([]);
  const [adminName, setAdminName] = useState('');
  const [loading, setLoading] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [formData, setFormData] = useState({
    title: '',
    description: '',
    assignedTo: ''
  });

  const token = localStorage.getItem('token');
  const [orgId, setOrgId] = useState(localStorage.getItem('orgId') || 'org_default');

  // use shared api instance which attaches Authorization header

  // fetch current user profile to display real name and org
  useEffect(() => {
    const fetchProfile = async () => {
      if (!token) {
        const stored = localStorage.getItem('userName');
        if (stored) setAdminName(stored);
        return;
      }
      try {
        const res = await api.get('/auth/me');
        const user = res.data?.user || res.data;
        if (user) {
          setAdminName(user.name || localStorage.getItem('userName') || 'Admin');
          if (user.organization_id) {
            setOrgId(user.organization_id);
            localStorage.setItem('orgId', user.organization_id);
          }
          if (user.name) localStorage.setItem('userName', user.name);
        }
      } catch (err) {
        // fallback to stored name
        const stored = localStorage.getItem('userName');
        if (stored) setAdminName(stored);
        console.warn('Failed to fetch profile', err?.message || err);
      }
    };
    fetchProfile();
  }, [token]);

  useEffect(() => {
    if (activeTab === 'dashboard') {
      fetchTasks();
      fetchRequests();
      fetchUsers();
    }
  }, [activeTab, orgId]);

  // redirect to login if no token
  useEffect(() => {
    if (!token) {
      window.location.href = '/login';
    }
  }, [token]);

  const fetchTasks = async () => {
    setLoading(true);
    try {
      const response = await api.get('/task');
      let payload = [];
      if (Array.isArray(response.data)) payload = response.data;
      else if (Array.isArray(response.data.tasks)) payload = response.data.tasks;
      else if (Array.isArray(response.data.tasks?.rows)) payload = response.data.tasks.rows;
      else payload = [];
      setTasks(payload);
    } catch (error) {
      console.error('Error fetching tasks:', error);
    } finally {
      setLoading(false);
    }
  };

  const fetchRequests = async () => {
    try {
      const response = await api.get(`/org/requests/${orgId}`);
      console.debug('fetchRequests response', response.data);
      if (Array.isArray(response.data.requests) && response.data.requests.length > 0) {
        console.debug('first request item', response.data.requests[0]);
      } else if (Array.isArray(response.data) && response.data.length > 0) {
        console.debug('first request item', response.data[0]);
      }
      let payload = [];
      if (Array.isArray(response.data)) payload = response.data;
      else if (Array.isArray(response.data.requests)) payload = response.data.requests;
      else if (Array.isArray(response.data.requests?.rows)) payload = response.data.requests.rows;
      setRequests(payload);
    } catch (error) {
      console.error('Error fetching requests:', error);
    }
  };

  const fetchUsers = async () => {
    try {
      const response = await api.get('/users');
      let payload = [];
      if (Array.isArray(response.data)) payload = response.data;
      else if (Array.isArray(response.data.users)) payload = response.data.users;
      else if (Array.isArray(response.data.rows)) payload = response.data.rows;
      setUsers(payload);
    } catch (error) {
      console.error('Error fetching users:', error);
    }
  };

  const handleCreateTask = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await api.post('/task/create', formData);
      await fetchTasks();
      setShowCreateModal(false);
      setFormData({ title: '', description: '', assignedTo: '' });
    } catch (error) {
      console.error('Error creating task:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleApproveRequest = async (requestOrId) => {
    try {
      let inviteId;
      let email;
      if (typeof requestOrId === 'number' || typeof requestOrId === 'string') {
        inviteId = Number(requestOrId);
      } else {
        const request = requestOrId || {};
        inviteId = request.id || request.invite_id || request.inviteId || request.request_id;
        email = request.email;
      }

      if (!inviteId) {
        alert('Missing invite id');
        return;
      }
      if (!orgId || orgId === 'org_default') {
        alert('Organization ID not set');
        return;
      }

      const payload = { email, organizationId: Number(orgId), inviteId, action: 'approve' };
      console.debug('approve payload', payload);
      await api.post('/org/approve', payload);
      await fetchRequests();
    } catch (error) {
      console.error('Error approving request:', error, error.response?.data);
      alert(error.response?.data?.msg || 'Approve failed');
    }
  };

  const handleRejectRequest = async (requestOrId) => {
    try {
      let inviteId;
      if (typeof requestOrId === 'number' || typeof requestOrId === 'string') {
        inviteId = Number(requestOrId);
      } else {
        const request = requestOrId || {};
        inviteId = request.id || request.invite_id || request.inviteId || request.request_id;
      }

      if (!inviteId) {
        alert('Missing invite id');
        return;
      }
      if (!orgId || orgId === 'org_default') {
        alert('Organization ID not set');
        return;
      }
      const payload = { organizationId: Number(orgId), inviteId, action: 'reject' };
      console.debug('reject payload', payload);
      await api.post('/org/approve', payload);
      await fetchRequests();
    } catch (error) {
      console.error('Error rejecting request:', error, error.response?.data);
      alert(error.response?.data?.msg || 'Reject failed');
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('orgId');
    window.location.href = '/';
  };

  const getStatusBadge = (status) => {
    const statusMap = {
      'TODO': 'badge todo',
      'IN_PROGRESS': 'badge progress',
      'DONE': 'badge done'
    };
    return <span className={statusMap[status] || 'badge todo'}>{status}</span>;
  };

  const formatDate = (dateString) => {
    if (!dateString) return '—';
    const d = new Date(dateString);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric'
    });
  };

  const stats = {
    total: tasks.length,
    completed: tasks.filter(t => t.status === 'DONE').length,
    pending: tasks.filter(t => t.status !== 'DONE').length
  };

  const recentTasks = tasks.slice(0, 5);

  return (
    <div className="admin-dashboard">
      <aside className="sidebar">
        <div className="logo">
          <div className="logo-icon" aria-hidden>
            <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
              <rect x="3" y="6" width="18" height="12" rx="2" stroke="#7C3AED" strokeWidth="1.5" fill="#F8F6FF"/>
              <rect x="7" y="10" width="3" height="3" fill="#7C3AED"/>
              <rect x="12" y="10" width="3" height="3" fill="#A78BFA"/>
            </svg>
          </div>
          <div className="logo-text">WorkHive</div>
        </div>
        
        <nav className="nav-menu">
          <button 
            className={`nav-item ${activeTab === 'dashboard' ? 'active' : ''}`}
            onClick={() => setActiveTab('dashboard')}
          >
            <span className="nav-icon" aria-hidden>
              <svg viewBox="0 0 24 24" fill="none"><rect x="3" y="10" width="3" height="8" rx="1" fill="#7C3AED"/><rect x="9" y="6" width="3" height="12" rx="1" fill="#A78BFA"/><rect x="15" y="2" width="3" height="16" rx="1" fill="#C4B5FD"/></svg>
            </span>
            <span>Dashboard</span>
          </button>
          <button 
            className={`nav-item ${activeTab === 'tasks' ? 'active' : ''}`}
            onClick={() => setActiveTab('tasks')}
          >
            <span className="nav-icon" aria-hidden>
              <svg viewBox="0 0 24 24" fill="none"><path d="M20 6L9 17l-5-5" stroke="#10B981" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>
            </span>
            <span>Tasks</span>
          </button>
          <button 
            className={`nav-item ${activeTab === 'team' ? 'active' : ''}`}
            onClick={() => setActiveTab('team')}
          >
            <span className="nav-icon" aria-hidden>
              <svg viewBox="0 0 24 24" fill="none"><circle cx="9" cy="8" r="2.2" fill="#7C3AED"/><circle cx="16" cy="8" r="2.2" fill="#A78BFA"/><path d="M4 20c1.5-3 6-4 8-4s6.5 1 8 4" stroke="#C4B5FD" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round"/></svg>
            </span>
            <span>Team</span>
          </button>
          <button 
            className={`nav-item ${activeTab === 'requests' ? 'active' : ''}`}
            onClick={() => setActiveTab('requests')}
          >
            <span className="nav-icon" aria-hidden>
              <svg viewBox="0 0 24 24" fill="none"><rect x="3" y="6" width="18" height="12" rx="2" stroke="#7C3AED" strokeWidth="1.2"/><path d="M3 8l9 6 9-6" stroke="#A78BFA" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round"/></svg>
            </span>
            <span>Requests</span>
            {requests.length > 0 && <span className="nav-badge">{requests.length}</span>}
          </button>
          <button 
            className="nav-item"
            onClick={handleLogout}
          >
            <span className="nav-icon" aria-hidden>
              <svg viewBox="0 0 24 24" fill="none"><path d="M3 12h14" stroke="#EF4444" strokeWidth="1.6" strokeLinecap="round"/><path d="M14 6v12" stroke="#EF4444" strokeWidth="1.6" strokeLinecap="round"/></svg>
            </span>
            <span>Logout</span>
          </button>
        </nav>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div className="topbar-left">
            <h1 className="page-title">
              {activeTab === 'dashboard' && 'Dashboard'}
              {activeTab === 'tasks' && 'All Tasks'}
              {activeTab === 'team' && 'Team Members'}
              {activeTab === 'requests' && 'Join Requests'}
            </h1>
          </div>
          <div className="topbar-right">
            <div className="admin-info">
              <span className="admin-name">{adminName || 'Admin User'}</span>
              <div className="avatar">
                <span className="avatar-initials">{(adminName || 'AU').split(' ').map(n=>n[0]).join('').slice(0,2)}</span>
              </div>
            </div>
          </div>
        </header>

        {activeTab === 'dashboard' && (
          <div className="dashboard-view">
            <div className="welcome-section">
              <h2>Welcome back, {adminName || 'Admin'}</h2>
              <p>Here's what's happening with your workspace today.</p>
            </div>

            <div className="stats-grid">
              <div className="stat-card">
                <div className="stat-icon total">📋</div>
                <div className="stat-info">
                  <h3>{stats.total}</h3>
                  <p>Total Tasks</p>
                </div>
              </div>
              <div className="stat-card">
                <div className="stat-icon completed">✅</div>
                <div className="stat-info">
                  <h3>{stats.completed}</h3>
                  <p>Completed Tasks</p>
                </div>
              </div>
              <div className="stat-card">
                <div className="stat-icon pending">⏳</div>
                <div className="stat-info">
                  <h3>{stats.pending}</h3>
                  <p>Pending Tasks</p>
                </div>
              </div>
            </div>

            <div className="section-card">
              <div className="section-header">
                <h3>Recent Tasks</h3>
                <button className="btn-primary" onClick={() => setShowCreateModal(true)}>
                  + New Task
                </button>
              </div>
              {loading ? (
                <div className="loading-state">Loading tasks...</div>
              ) : recentTasks.length === 0 ? (
                <div className="empty-state">
                  <div className="empty-icon">📭</div>
                  <p>No tasks yet. Create your first task!</p>
                </div>
              ) : (
                <div className="table-container">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Title</th>
                        <th>Assigned To</th>
                        <th>Status</th>
                        <th>Created At</th>
                      </tr>
                    </thead>
                    <tbody>
                      {recentTasks.map(task => (
                            <tr key={task.id}>
                              <td className="task-title">{task.title}</td>
                              <td>{task.assignedTo}</td>
                              <td>{getStatusBadge(task.status)}</td>
                              <td>{formatDate(task.created_at || task.createdAt)}</td>
                            </tr>
                          ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="section-card">
              <div className="section-header">
                <h3>Pending Join Requests</h3>
              </div>
              {requests.length === 0 ? (
                <div className="empty-state">
                  <div className="empty-icon">✅</div>
                  <p>No pending requests</p>
                </div>
              ) : (
                <div className="requests-list">
                  {requests.map(request => (
                    <div key={request.id} className="request-item">
                      <div className="request-email">
                        <span className="email-icon">📧</span>
                        <span>{request.email}</span>
                      </div>
                      <div className="request-actions">
                        <button 
                          className="btn-approve"
                          onClick={() => handleApproveRequest(request)}
                        >
                          Approve
                        </button>
                        <button 
                          className="btn-reject"
                          onClick={() => handleRejectRequest(request)}
                        >
                          Reject
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'tasks' && (
          <div className="tasks-view">
            <div className="section-header">
              <h3>All Tasks</h3>
              <button className="btn-primary" onClick={() => setShowCreateModal(true)}>
                + New Task
              </button>
            </div>
            {loading ? (
              <div className="loading-state">Loading tasks...</div>
            ) : tasks.length === 0 ? (
              <div className="empty-state">
                <div className="empty-icon">📭</div>
                <p>No tasks yet. Create your first task!</p>
              </div>
            ) : (
              <div className="table-container">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Title</th>
                      <th>Description</th>
                      <th>Assigned To</th>
                      <th>Status</th>
                      <th>Created At</th>
                    </tr>
                  </thead>
                  <tbody>
                    {tasks.map(task => (
                      <tr key={task.id}>
                        <td className="task-title">{task.title}</td>
                        <td>{task.description}</td>
                        <td>{task.assignedTo}</td>
                        <td>{getStatusBadge(task.status)}</td>
                        <td>{formatDate(task.createdAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {activeTab === 'team' && (
          <div className="team-view">
            <div className="section-card">
              <h3>Team Members</h3>
              {users.length === 0 ? (
                <div className="empty-state">
                  <div className="empty-icon">👥</div>
                  <p>No team members yet</p>
                </div>
              ) : (
                <div className="team-grid">
                  {users.map(user => (
                    <div key={user.id} className="team-card">
                      <div className="team-avatar">
                        <span>{user.name.charAt(0)}</span>
                      </div>
                      <div className="team-info">
                        <h4>{user.name}</h4>
                        <p>{user.email}</p>
                        <span className="team-role">{user.role}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'requests' && (
          <div className="requests-view">
            <div className="section-card">
              <h3>Pending Join Requests</h3>
              {requests.length === 0 ? (
                <div className="empty-state">
                  <div className="empty-icon">✅</div>
                  <p>No pending join requests</p>
                </div>
              ) : (
                <div className="requests-list">
                  {requests.map(request => (
                    <div key={request.id} className="request-item">
                      <div className="request-email">
                        <span className="email-icon">📧</span>
                        <span>{request.email}</span>
                      </div>
                      <div className="request-actions">
                        <button 
                          className="btn-approve"
                          onClick={() => handleApproveRequest(request)}
                        >
                          Approve
                        </button>
                        <button 
                          className="btn-reject"
                          onClick={() => handleRejectRequest(request)}
                        >
                          Reject
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </main>

      {showCreateModal && (
        <div className="modal-overlay" onClick={() => setShowCreateModal(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Create New Task</h3>
              <button className="modal-close" onClick={() => setShowCreateModal(false)}>✕</button>
            </div>
            <form onSubmit={handleCreateTask}>
              <div className="form-group">
                <label>Title *</label>
                <input
                  type="text"
                  value={formData.title}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                  required
                  placeholder="Enter task title"
                />
              </div>
              <div className="form-group">
                <label>Description</label>
                <textarea
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  rows="4"
                  placeholder="Enter task description"
                />
              </div>
              <div className="form-group">
                <label>Assign To *</label>
                <select
                  value={formData.assignedTo}
                  onChange={(e) => setFormData({ ...formData, assignedTo: e.target.value })}
                  required
                >
                  <option value="">Select a team member</option>
                  {users.map(user => (
                    <option key={user.id} value={user.id}>{user.name}</option>
                  ))}
                </select>
              </div>
              <div className="modal-actions">
                <button type="button" className="btn-secondary" onClick={() => setShowCreateModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn-primary" disabled={loading}>
                  {loading ? 'Creating...' : 'Create Task'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminDashboard;
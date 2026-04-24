import React, { useState, useEffect } from 'react';
import api from '../api/axios';
import '../styles/memberDashboard.css';

const MemberDashboard = () => {
  const [user, setUser] = useState(null);
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState('dashboard');
  const [organizationId, setOrganizationId] = useState('');
  const [requestSent, setRequestSent] = useState(false);
  const [updatingTaskId, setUpdatingTaskId] = useState(null);

  // use shared api instance which sets baseURL and Authorization header

  useEffect(() => {
    fetchUserData();
  }, []);

  useEffect(() => {
    if (user?.organization_id) {
      fetchTasks();
    }
  }, [user]);

  const fetchUserData = async () => {
    try {
      const response = await api.get('/auth/me');
      setUser(response.data.user || response.data);
    } catch (error) {
      console.error('Error fetching user data:', error);
    }
  };

  const fetchTasks = async () => {
    setLoading(true);
    try {
      const response = await api.get('/task');
      let payload = [];
      if (Array.isArray(response.data)) payload = response.data;
      else if (Array.isArray(response.data.tasks)) payload = response.data.tasks;
      else if (Array.isArray(response.data.tasks?.rows)) payload = response.data.tasks.rows;
      // If the logged-in user is not an admin, show only tasks assigned to them
      if (user && user.role !== 'ADMIN') {
        payload = payload.filter(t => {
          const assigned = t.assigned_to ?? t.assignedTo ?? t.assigned;
          return Number(assigned) === Number(user.id);
        });
      }
      setTasks(payload);
    } catch (error) {
      console.error('Error fetching tasks:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleSendJoinRequest = async (e) => {
    e.preventDefault();
    if (!organizationId.trim()) return;

    setLoading(true);
    try {
      const token = localStorage.getItem('token');
      if (!token) {
        alert('Please log in to send a join request');
        setLoading(false);
        return;
      }

      const input = organizationId.trim();
      const payload = { organizationId: input, organizationName: input };
      console.debug('Sending join-request', { url: api.defaults.baseURL + '/org/join-request', payload, tokenPresent: !!token });
      const res = await api.post('/org/join-request', payload);
      console.debug('join-request response', res.data);
      setRequestSent(true);
    } catch (error) {
      console.error('Error sending join request:', error, error.response?.data, error.config);
      const serverMsg = error.response?.data?.msg || error.response?.data?.message || error.response?.data || 'Failed to send request';
      alert(serverMsg);
    } finally {
      setLoading(false);
    }
  };

  const handleStatusUpdate = async (taskId, newStatus) => {
    setUpdatingTaskId(taskId);
    try {
      await api.put(`/task/status/${taskId}`, { status: newStatus });
      await fetchTasks();
    } catch (error) {
      console.error('Error updating status:', error);
      alert(error.response?.data?.message || 'Failed to update status');
    } finally {
      setUpdatingTaskId(null);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('token');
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

  const formatDate = (dateValue) => {
    if (!dateValue) return '—';
    const d = new Date(dateValue);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleDateString();
  };

  // Join Organization View
  if (!user?.organization_id) {
    return (
      <div className="join-org-container">
        <div className="join-org-card">
          <div className="join-org-icon" aria-hidden>
            <svg viewBox="0 0 24 24" width="64" height="64" fill="none"><rect x="3" y="6" width="18" height="12" rx="2" stroke="#7C3AED" strokeWidth="1.5" fill="#F8F6FF"/><rect x="7" y="10" width="3" height="3" fill="#7C3AED"/><rect x="12" y="10" width="3" height="3" fill="#A78BFA"/></svg>
          </div>
          <h2>Join an Organization</h2>
          <p className="join-org-subtitle">Enter your organization ID or organization name to get started</p>

          {!requestSent ? (
            <form onSubmit={handleSendJoinRequest}>
              <div className="form-group">
                <label>Organization ID or name</label>
                <input
                  type="text"
                  value={organizationId}
                  onChange={(e) => setOrganizationId(e.target.value)}
                  placeholder="Enter organization ID or name"
                  required
                  disabled={loading}
                />
              </div>
              <button type="submit" disabled={loading}>
                {loading ? 'Sending...' : 'Send Request'}
              </button>
            </form>
          ) : (
            <div className="request-sent-message">
              <div className="success-icon" aria-hidden>
                <svg viewBox="0 0 24 24" width="32" height="32" fill="none"><circle cx="12" cy="12" r="10" fill="#10B981"/><path d="M7 12l3 3 7-7" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/></svg>
              </div>
              <p>Request sent. Waiting for admin approval.</p>
              <p className="request-note">You'll be notified once your request is approved.</p>
            </div>
          )}
        </div>
      </div>
    );
  }

  // Member Dashboard View
  return (
    <div className="member-dashboard">
      {/* Sidebar */}
      <aside className="sidebar">
        <div className="logo">
          <div className="logo-icon" aria-hidden>
            <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><rect x="3" y="6" width="18" height="12" rx="2" stroke="#7C3AED" strokeWidth="1.5" fill="#F8F6FF"/><rect x="7" y="10" width="3" height="3" fill="#7C3AED"/><rect x="12" y="10" width="3" height="3" fill="#A78BFA"/></svg>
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
            className={`nav-item ${activeTab === 'my-tasks' ? 'active' : ''}`}
            onClick={() => setActiveTab('my-tasks')}
          >
            <span className="nav-icon" aria-hidden>
              <svg viewBox="0 0 24 24" fill="none"><path d="M20 6L9 17l-5-5" stroke="#10B981" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>
            </span>
            <span>My Tasks</span>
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

      {/* Main Content */}
      <main className="main-content">
        {/* Topbar */}
        <header className="topbar">
          <div className="topbar-left">
            <h1 className="page-title">
              {activeTab === 'dashboard' && 'Dashboard'}
              {activeTab === 'my-tasks' && 'My Tasks'}
            </h1>
          </div>
          <div className="topbar-right">
            <div className="user-info">
              <span className="user-name">{user?.name || 'Member'}</span>
              <div className="avatar">
                <span className="avatar-initials">
                  {user?.name?.charAt(0) || 'M'}
                </span>
              </div>
            </div>
          </div>
        </header>

        {/* Dashboard View */}
        {activeTab === 'dashboard' && (
          <div className="dashboard-view">
            <div className="welcome-section">
              <h2>Welcome back, {user?.name?.split(' ')[0] || 'Member'}</h2>
              <p>Here's what's happening with your tasks.</p>
            </div>

            <div className="stats-grid">
              <div className="stat-card">
                <div className="stat-icon total" aria-hidden>
                  <svg viewBox="0 0 24 24"><rect x="3" y="6" width="18" height="12" rx="2" fill="#ede9fe"/></svg>
                </div>
                <div className="stat-info">
                  <h3>{tasks.length}</h3>
                  <p>Total Tasks</p>
                </div>
              </div>
              <div className="stat-card">
                <div className="stat-icon completed" aria-hidden>
                  <svg viewBox="0 0 24 24"><path d="M20 6L9 17l-5-5" stroke="#10B981" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/></svg>
                </div>
                <div className="stat-info">
                  <h3>{tasks.filter(t => t.status === 'DONE').length}</h3>
                  <p>Completed</p>
                </div>
              </div>
              <div className="stat-card">
                <div className="stat-icon pending" aria-hidden>
                  <svg viewBox="0 0 24 24"><path d="M12 6v6l4 2" stroke="#f59e0b" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/></svg>
                </div>
                <div className="stat-info">
                  <h3>{tasks.filter(t => t.status === 'IN_PROGRESS').length}</h3>
                  <p>In Progress</p>
                </div>
              </div>
            </div>

            <div className="section-card">
              <div className="section-header">
                <h3>My Recent Tasks</h3>
              </div>
              {loading ? (
                <div className="loading-state">Loading tasks...</div>
              ) : tasks.length === 0 ? (
                <div className="empty-state">
                  <div className="empty-icon" aria-hidden>
                    <svg viewBox="0 0 24 24"><rect x="3" y="6" width="18" height="12" rx="2" stroke="#7C3AED" strokeWidth="1.2"/></svg>
                  </div>
                  <p>No tasks assigned yet</p>
                </div>
              ) : (
                <div className="table-container">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Title</th>
                        <th>Description</th>
                        <th>Status</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {tasks.slice(0, 5).map(task => (
                        <tr key={task.id}>
                          <td className="task-title">{task.title}</td>
                          <td>{task.description || '—'}</td>
                          <td>{getStatusBadge(task.status)}</td>
                          <td>
                            <select
                              value={task.status}
                              onChange={(e) => handleStatusUpdate(task.id, e.target.value)}
                              disabled={updatingTaskId === task.id}
                              className="status-select"
                            >
                              <option value="TODO">TODO</option>
                              <option value="IN_PROGRESS">IN_PROGRESS</option>
                              <option value="DONE">DONE</option>
                            </select>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* My Tasks View */}
        {activeTab === 'my-tasks' && (
          <div className="tasks-view">
            <div className="section-card">
              <div className="section-header">
                <h3>All My Tasks</h3>
              </div>
              {loading ? (
                <div className="loading-state">Loading tasks...</div>
              ) : tasks.length === 0 ? (
                <div className="empty-state">
                  <div className="empty-icon" aria-hidden>
                    <svg viewBox="0 0 24 24"><rect x="3" y="6" width="18" height="12" rx="2" stroke="#7C3AED" strokeWidth="1.2"/></svg>
                  </div>
                  <p>No tasks assigned to you yet</p>
                  <p className="empty-subtitle">Tasks assigned by admin will appear here</p>
                </div>
              ) : (
                <div className="tasks-grid">
                  {tasks.map(task => (
                    <div key={task.id} className="task-card">
                      <div className="task-header">
                        <h4 className="task-title">{task.title}</h4>
                        {getStatusBadge(task.status)}
                      </div>
                      <p className="task-description">{task.description || 'No description provided'}</p>
                      <div className="task-footer">
                        <div className="task-meta">
                          <span className="meta-label">Created:</span>
                          <span className="meta-value">
                            {formatDate(task.created_at || task.createdAt)}
                          </span>
                        </div>
                        <div className="task-status-update">
                          <label>Update status:</label>
                          <select
                            value={task.status}
                            onChange={(e) => handleStatusUpdate(task.id, e.target.value)}
                            disabled={updatingTaskId === task.id}
                            className="status-select-inline"
                          >
                            <option value="TODO">TODO</option>
                            <option value="IN_PROGRESS">IN_PROGRESS</option>
                            <option value="DONE">DONE</option>
                          </select>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
};

export default MemberDashboard;

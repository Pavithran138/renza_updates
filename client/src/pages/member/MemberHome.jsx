import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../api';

const MemberHome = () => {
  const navigate = useNavigate();
  const dropdownRef = useRef(null);

  const [urgentTasks, setUrgentTasks] = useState([]);
  const [activeTasks, setActiveTasks] = useState([]);
  const [loading, setLoading] = useState(true);

  // WORKING CALENDAR STATE
  const [calendarDate, setCalendarDate] = useState(new Date());

  // BELL ICON NOTIFICATION STATE
  const [notifications, setNotifications] = useState([]);
  const [showDropdown, setShowDropdown] = useState(false);

  // UPDATE MODAL STATE
  const [showUpdateModal, setShowUpdateModal] = useState(false);
  const [updateText, setUpdateText] = useState('');
  const [submittingUpdate, setSubmittingUpdate] = useState(false);

  const rawStorage = JSON.parse(sessionStorage.getItem('currentUser')) || {};
  const currentUser = rawStorage.user || rawStorage.data || rawStorage;
  const currentName = String(currentUser.name || currentUser.fullname || currentUser.username || 'Member').trim().toLowerCase();
  const currentUsername = String(currentUser.username || currentUser.email || '').trim().toLowerCase();
  const displayName = currentUser.name || currentUser.fullname || currentUser.username || 'Member';

  useEffect(() => {
    fetchDashboardData();
    const interval = setInterval(fetchDashboardData, 5000);

    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setShowDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      clearInterval(interval);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  const fetchDashboardData = async () => {
    try {
      const [compRes, cliRes, teamsRes, msgRes] = await Promise.all([
        api.get('/tasks'),
        api.get('/clienttasks'),
        api.get('/teams'),
        api.get('/messages')
      ]);

      const myTeamObjects = (teamsRes.data || []).filter(team => {
        if (!team.members || !Array.isArray(team.members)) return false;
        return team.members.some(member => {
          const mClean = typeof member === 'string'
            ? member.toLowerCase().trim()
            : (member.name || member.username || '').toLowerCase().trim();
          return mClean === currentName || mClean === currentUsername;
        });
      });

      const myTeamNames = myTeamObjects.map(team => (team.name || '').toLowerCase().trim());
      const myTeamMap = new Map(myTeamObjects.map(team => [String(team._id), team]));

      const myCompanyTasks = (compRes.data || []).filter(t => {
        const assigned = (t.assignedTo || '').toLowerCase().trim();
        return assigned === currentName || assigned === currentUsername || myTeamNames.includes(assigned);
      });

      const myClientTasks = (cliRes.data || []).filter(t => {
        const assigned = (t.assignedTo || '').toLowerCase().trim();
        return assigned === currentName || assigned === currentUsername || myTeamNames.includes(assigned);
      });

      const myAllTasks = [...myCompanyTasks, ...myClientTasks];

      const activeWorkflow = myAllTasks
        .filter(t => t.status !== 'Completed')
        .sort((a, b) => new Date(b.updatedAt || b.createdAt) - new Date(a.updatedAt || a.createdAt));

      setActiveTasks(activeWorkflow);

      const today = new Date();
      today.setHours(0, 0, 0, 0);

      const urgent = activeWorkflow.map(t => {
        if (!t.deadline) return { ...t, diff: 999 };
        const d = new Date(t.deadline);
        d.setHours(0, 0, 0, 0);
        const diff = (d - today) / (1000 * 60 * 60 * 24);
        return { ...t, diff };
      }).filter(t => t.diff <= 3).sort((a, b) => a.diff - b.diff);

      setUrgentTasks(urgent);

      // --- CLEAN NOTIFICATIONS: GLOBAL CHAT, DIRECT CHAT, TEAM CHAT, ANNOUNCEMENTS ONLY ---
      const storageKey = `dismissedMemberNotifs_${currentUsername || currentName}`;
      const dismissedIds = JSON.parse(localStorage.getItem(storageKey) || '[]');
      const notifs = [];

      (msgRes.data || []).forEach(m => {
        const sender = String(m.senderName || '').trim().toLowerCase();
        const recipient = String(m.recipient || '').trim();
        const recipientLower = recipient.toLowerCase();
        const time = new Date(m.createdAt || Date.now()).getTime();
        const isSelf = sender === currentName || (currentUsername && sender === currentUsername);

        // 1. Announcements from Admin
        if (recipient === 'SYSTEM_ANNOUNCEMENTS') {
          notifs.push({
            id: `announce_${m._id}`,
            time,
            category: 'ANNOUNCEMENT',
            title: `Announcement from ${m.senderName || 'Admin'}`,
            preview: m.text,
            link: '/member/announcements'
          });
          return;
        }

        // Ignore daily updates and own messages
        if (recipient === 'SYSTEM_DAILY_UPDATES' || isSelf) return;

        // 2. Team Workspace Chat (separate from Global Chat)
        if (myTeamMap.has(recipient)) {
          const squad = myTeamMap.get(recipient);
          notifs.push({
            id: `team_${m._id}`,
            time,
            category: `TEAM CHAT • ${squad.name}`,
            title: `${m.senderName || 'Teammate'} in ${squad.name}`,
            preview: m.text,
            link: `/member/team/${squad._id}`
          });
          return;
        }

        // 3. Global Chat
        if (recipientLower === 'general' || recipient === 'GLOBAL_CHAT') {
          notifs.push({
            id: `global_${m._id}`,
            time,
            category: 'GLOBAL CHAT',
            title: `${m.senderName || 'Team'} in General Feed`,
            preview: m.text,
            link: '/member/chat'
          });
          return;
        }

        // 4. Direct Chat to this Member
        if (recipientLower === currentName || (currentUsername && recipientLower === currentUsername)) {
          notifs.push({
            id: `dm_${m._id}`,
            time,
            category: 'DIRECT CHAT',
            title: `Message from ${m.senderName || 'Team'}`,
            preview: m.text,
            link: '/member/chat'
          });
        }
      });

      const visibleNotifs = notifs
        .filter(n => !dismissedIds.includes(n.id))
        .sort((a, b) => b.time - a.time)
        .slice(0, 20);

      setNotifications(visibleNotifs);
      setLoading(false);
    } catch (err) {
      console.error("Failed to load member dashboard:", err);
      setLoading(false);
    }
  };

  const handleStatusChange = async (task, newStatus) => {
    try {
      const endpoint = task.client ? `/clienttasks/${task._id}` : `/tasks/${task._id}`;
      await api.put(endpoint, { status: newStatus });
      fetchDashboardData();
    } catch (err) {
      alert("Failed to update status.");
    }
  };

  const handlePostUpdate = async () => {
    if (!updateText.trim()) return;
    setSubmittingUpdate(true);
    try {
      await api.post('/messages', {
        text: updateText,
        senderName: displayName,
        senderRole: currentUser.role || 'Member',
        recipient: 'SYSTEM_DAILY_UPDATES'
      });
      setUpdateText('');
      setShowUpdateModal(false);
      alert("Update posted successfully!");
    } catch (err) {
      console.error("Failed to post update", err);
      alert("Failed to post update.");
    }
    setSubmittingUpdate(false);
  };

  // --- NOTIFICATION MANAGEMENT ACTIONS ---
  const saveDismissed = (idsToAdd) => {
    const storageKey = `dismissedMemberNotifs_${currentUsername || currentName}`;
    const dismissed = JSON.parse(localStorage.getItem(storageKey) || '[]');
    const merged = Array.from(new Set([...dismissed, ...idsToAdd]));
    if (merged.length > 300) merged.splice(0, merged.length - 300);
    localStorage.setItem(storageKey, JSON.stringify(merged));
  };

  const dismissNotification = (e, notifId) => {
    e.stopPropagation();
    saveDismissed([notifId]);
    setNotifications(prev => prev.filter(n => n.id !== notifId));
  };

  const clearAllNotifications = () => {
    saveDismissed(notifications.map(n => n.id));
    setNotifications([]);
  };

  const handleNotificationClick = (notif) => {
    saveDismissed([notif.id]);
    setNotifications(prev => prev.filter(n => n.id !== notif.id));
    setShowDropdown(false);
    navigate(notif.link);
  };

  // --- CALENDAR COMPUTATION ---
  const calYear = calendarDate.getFullYear();
  const calMonth = calendarDate.getMonth();
  const monthLabel = calendarDate.toLocaleString('default', { month: 'long', year: 'numeric' });
  const firstDayOfMonth = new Date(calYear, calMonth, 1).getDay();
  const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
  const daysInPrevMonth = new Date(calYear, calMonth, 0).getDate();

  const prevMonthDays = Array.from({ length: firstDayOfMonth }, (_, i) => daysInPrevMonth - firstDayOfMonth + 1 + i);
  const currentMonthDays = Array.from({ length: daysInMonth }, (_, i) => i + 1);

  const nowDate = new Date();
  const isToday = (day) =>
    day === nowDate.getDate() &&
    calMonth === nowDate.getMonth() &&
    calYear === nowDate.getFullYear();

  const handlePrevMonth = () => setCalendarDate(new Date(calYear, calMonth - 1, 1));
  const handleNextMonth = () => setCalendarDate(new Date(calYear, calMonth + 1, 1));

  if (loading) return <div className="p-10 font-bold text-slate-400 text-center w-full mt-20 text-xs tracking-widest uppercase">Loading Your Workspace...</div>;

  return (
    <div className="p-6 sm:p-10 w-full mx-auto font-sans text-slate-800 bg-[#F4F6F8] min-h-screen relative">

      {/* HEADER */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-10 gap-4">
        <div>
          <h1 className="text-4xl font-black text-[#1e293b] tracking-tight capitalize">Welcome, {displayName}!</h1>
          <p className="text-xs font-bold text-slate-500 mt-1 uppercase tracking-widest">Here are your assigned deliverables for today</p>
        </div>

        <div className="flex items-center gap-3">
          {/* BELL ICON & DROPDOWN */}
          <div className="relative" ref={dropdownRef}>
            <button
              onClick={() => setShowDropdown(!showDropdown)}
              className="w-10 h-10 bg-white border border-slate-200 flex justify-center items-center rounded-full shadow-sm hover:bg-slate-50 transition cursor-pointer relative"
            >
              <svg className="w-5 h-5 text-[#4b5563]" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" /></svg>
              {notifications.length > 0 && (
                <span className="absolute -top-1 -right-1 flex h-3.5 w-3.5">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#f97316] opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-3.5 w-3.5 bg-[#f97316]"></span>
                </span>
              )}
            </button>

            {showDropdown && (
              <div className="absolute right-0 mt-3 w-[350px] bg-white border border-slate-200 shadow-2xl rounded-2xl overflow-hidden z-50">
                <div className="p-4 border-b border-slate-100 flex justify-between items-center">
                  <h3 className="font-black text-sm text-[#1e293b]">Notifications</h3>
                  {notifications.length > 0 && (
                    <button
                      onClick={clearAllNotifications}
                      className="text-xs font-bold text-[#f97316] hover:text-orange-700 transition-colors cursor-pointer"
                    >
                      Clear All
                    </button>
                  )}
                </div>
                <div className="max-h-80 overflow-y-auto divide-y divide-slate-50">
                  {notifications.length === 0 ? (
                    <div className="p-8 text-center text-slate-400 text-sm font-bold">You're all caught up!</div>
                  ) : (
                    notifications.map(n => (
                      <div
                        key={n.id}
                        className="p-4 hover:bg-slate-50 transition flex justify-between items-center group cursor-pointer"
                        onClick={() => handleNotificationClick(n)}
                      >
                        <div className="flex-1 pr-4 min-w-0">
                          <span className="text-[9px] font-black uppercase tracking-widest text-[#3949ab] block mb-0.5">
                            {n.category}
                          </span>
                          <p className="text-sm font-black text-slate-800 leading-snug truncate">{n.title}</p>
                          {n.preview && <p className="text-xs font-semibold text-slate-500 truncate mt-0.5">{n.preview}</p>}
                          <p className="text-[10px] font-bold text-slate-400 mt-1">{new Date(n.time).toLocaleString()}</p>
                        </div>
                        <button
                          onClick={(e) => dismissNotification(e, n.id)}
                          className="w-6 h-6 rounded-full bg-[#f97316]/10 text-[#f97316] flex items-center justify-center opacity-0 group-hover:opacity-100 hover:bg-[#f97316] hover:text-white transition-all transform rotate-45 flex-shrink-0 cursor-pointer"
                          title="Dismiss"
                        >
                          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="3" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" /></svg>
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          <button
            onClick={() => navigate('/member/my-updates')}
            className="px-6 py-3 h-11 bg-slate-200 text-slate-800 text-[11px] font-black uppercase tracking-widest hover:bg-slate-300 transition-colors rounded-none shadow-sm cursor-pointer"
          >
            View My Activity
          </button>

          <button
            onClick={() => setShowUpdateModal(true)}
            className="px-6 py-3 h-11 bg-[#1e293b] text-white text-[11px] font-black uppercase tracking-widest hover:bg-[#f97316] transition-colors rounded-none shadow-sm cursor-pointer flex items-center gap-2"
          >
            <span className="text-sm leading-none">+</span> Update
          </button>
        </div>
      </div>

      {/* TOP ROW: CALENDAR AND URGENT TASKS */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">

        {/* WORKING CALENDAR */}
        <div className="bg-white border border-slate-300 shadow-sm p-6 rounded-none flex flex-col items-center h-auto">
          <div className="flex justify-between items-center w-full mb-6">
            <h2 className="text-lg font-black text-[#1e293b]">{monthLabel}</h2>
            <div className="flex gap-2">
              <button
                onClick={handlePrevMonth}
                className="w-6 h-6 bg-[#1e293b] text-white rounded-none flex justify-center items-center font-bold text-xs hover:bg-[#F97316] cursor-pointer"
              >
                {"<"}
              </button>
              <button
                onClick={handleNextMonth}
                className="w-6 h-6 bg-[#1e293b] text-white rounded-none flex justify-center items-center font-bold text-xs hover:bg-[#F97316] cursor-pointer"
              >
                {">"}
              </button>
            </div>
          </div>
          <div className="w-full">
            <div className="grid grid-cols-7 text-center text-[10px] font-black uppercase tracking-widest text-slate-400 mb-4">
              <div>SUN</div><div>MON</div><div>TUE</div><div>WED</div><div>THU</div><div>FRI</div><div>SAT</div>
            </div>
            <div className="grid grid-cols-7 text-center text-sm font-bold text-slate-700 gap-y-4 items-center">
              {prevMonthDays.map((day, idx) => (
                <div key={`prev-${idx}`} className="text-slate-300">{day}</div>
              ))}
              {currentMonthDays.map((day) => (
                <div
                  key={`day-${day}`}
                  className={
                    isToday(day)
                      ? 'w-8 h-8 mx-auto bg-[#F97316] text-white rounded-none flex justify-center items-center shadow-md'
                      : ''
                  }
                >
                  {day}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* URGENT DEADLINES */}
        <div className="bg-white border border-slate-300 shadow-sm p-6 rounded-none lg:col-span-2">
          <div className="flex justify-between items-center mb-6">
            <h2 className="text-xl font-black text-[#1e293b]">My Urgent Deadlines</h2>
            {urgentTasks.length > 0 && (
              <span className="text-[10px] font-black text-[#F97316] bg-orange-50 border border-orange-200 px-3 py-1.5 uppercase tracking-widest">
                {urgentTasks.length} Approaching
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 max-h-[220px] overflow-y-auto pr-2">
            {urgentTasks.length === 0 ? (
              <p className="text-xs font-bold text-slate-400 p-6 border border-dashed border-slate-300 col-span-2 text-center uppercase tracking-widest">No urgent deadlines assigned to you.</p>
            ) : (
              urgentTasks.map(task => (
                <div key={task._id} className="flex justify-between items-center p-5 border border-orange-100 bg-orange-50/30 hover:bg-orange-50/60 transition-colors">
                  <div>
                    <h3 className="text-sm font-black text-slate-900">{task.title}</h3>
                    <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mt-1">
                      REF: {task.client || 'INTERNAL COMPANY'}
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-2">
                    <span className="text-[10px] font-black text-[#F97316] uppercase tracking-widest">
                      DUE: {task.deadline || 'SOON'}
                    </span>
                    <button
                      onClick={() => navigate('/member/tasks/mine')}
                      className="px-4 py-1.5 border border-[#1e293b] text-[#1e293b] text-[9px] font-black uppercase tracking-widest hover:bg-[#1e293b] hover:text-white transition-colors cursor-pointer"
                    >
                      View Details
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

      </div>

      {/* ACTIVE WORKFLOW PIPELINE */}
      <div className="bg-white border border-slate-300 shadow-sm p-6 rounded-none">
        <div className="flex justify-between items-center mb-6">
          <h2 className="text-xl font-black text-[#1e293b]">My Active Workflow</h2>
          <button
            onClick={() => navigate('/member/tasks/mine')}
            className="px-6 py-2 border border-[#F97316] text-[#F97316] text-[10px] font-black uppercase tracking-widest hover:bg-[#F97316] hover:text-white transition-colors cursor-pointer"
          >
            Go To Pipeline
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[900px]">
            <thead className="bg-slate-50 border-y border-slate-300">
              <tr className="text-[9px] font-black uppercase tracking-widest text-slate-500">
                <th className="py-4 px-6 border-r border-slate-200 w-1/3">Task Overview</th>
                <th className="py-4 px-6 border-r border-slate-200 text-center">Client / Context</th>
                <th className="py-4 px-6 border-r border-slate-200 text-center">Deadline</th>
                <th className="py-4 px-6 border-r border-slate-200 text-center">Action</th>
                <th className="py-4 px-6 text-center">My Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {activeTasks.length === 0 ? (
                <tr><td colSpan="5" className="py-10 text-center text-slate-400 font-bold uppercase tracking-widest text-xs">No active tasks in your workflow.</td></tr>
              ) : (
                activeTasks.map(task => (
                  <tr key={task._id} className="hover:bg-slate-50/50 transition-colors">

                    <td className="py-4 px-6 border-r border-slate-100 align-middle">
                      <p className="font-black text-slate-900 text-sm">{task.title}</p>
                      <p className="text-[10px] font-bold text-[#F97316] uppercase tracking-widest mt-1">
                        ASSIGNED TO: {task.assignedTo || 'UNASSIGNED'}
                      </p>
                    </td>

                    <td className="py-4 px-6 border-r border-slate-100 text-center align-middle">
                      <span className="text-[11px] font-black text-slate-700 uppercase tracking-widest">
                        {task.client || 'INTERNAL COMPANY'}
                      </span>
                    </td>

                    <td className="py-4 px-6 border-r border-slate-100 text-center align-middle">
                      <span className="text-xs font-bold text-slate-800">{task.deadline || 'Not Set'}</span>
                    </td>

                    <td className="py-4 px-6 border-r border-slate-100 text-center align-middle">
                      <button
                        onClick={() => {
                          const routeType = task.client ? 'client' : 'company';
                          navigate(`/member/tasks/discussion/${routeType}/${task._id}`);
                        }}
                        className="px-4 py-2 border border-slate-300 text-slate-600 text-[10px] font-black uppercase tracking-widest hover:border-[#1e293b] hover:text-[#1e293b] transition-colors cursor-pointer"
                      >
                        View Details
                      </button>
                    </td>

                    <td className="py-4 px-6 text-center align-middle">
                      <select
                        value={task.status}
                        onChange={(e) => handleStatusChange(task, e.target.value)}
                        className={`w-full max-w-[140px] mx-auto p-2 text-[9px] font-black uppercase tracking-widest border rounded-none cursor-pointer outline-none transition-colors ${
                          task.status === 'Completed' ? 'bg-emerald-50 text-emerald-600 border-emerald-200' :
                            task.status === 'In Progress' ? 'bg-blue-50 text-blue-600 border-blue-200' :
                              'bg-slate-50 text-slate-600 border-slate-200'
                        }`}
                      >
                        <option value="Pending">Pending</option>
                        <option value="In Progress">In Progress</option>
                        <option value="Completed">Completed</option>
                      </select>
                    </td>

                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* UPDATE PORTAL MODAL */}
      {showUpdateModal && (
        <div className="fixed inset-0 bg-black/60 z-[100] flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-lg shadow-2xl rounded-none border border-slate-300 animate-fade-in-up">
            <div className="bg-[#1e293b] px-6 py-4 flex justify-between items-center">
              <h2 className="text-white font-black uppercase tracking-widest text-sm">Post a Status Update</h2>
              <button onClick={() => setShowUpdateModal(false)} className="text-white hover:text-[#F97316] font-bold cursor-pointer transition-colors">✕</button>
            </div>
            <div className="p-8 bg-slate-50">
              <p className="text-[11px] text-slate-500 font-bold mb-4 uppercase tracking-widest">
                This update will be posted directly to the Admin's Live Activity Board.
              </p>
              <textarea
                value={updateText}
                onChange={(e) => setUpdateText(e.target.value)}
                placeholder="What did you work on today? Any blockers?"
                className="w-full h-36 p-4 text-sm font-bold bg-white border border-slate-300 rounded-none outline-none focus:border-[#F97316] transition-all resize-none"
              ></textarea>

              <div className="flex justify-end gap-3 mt-6">
                <button
                  onClick={() => setShowUpdateModal(false)}
                  className="px-6 py-3 text-[10px] font-black uppercase tracking-widest text-slate-700 bg-slate-200 hover:bg-slate-300 transition-colors rounded-none cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  onClick={handlePostUpdate}
                  disabled={submittingUpdate}
                  className="px-6 py-3 text-[10px] font-black uppercase tracking-widest bg-[#1e293b] text-white hover:bg-[#F97316] transition-colors rounded-none shadow-sm disabled:opacity-50 cursor-pointer"
                >
                  {submittingUpdate ? 'Posting...' : 'Post Update'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};

export default MemberHome;
import React, { useState, useEffect } from 'react';
import { Outlet, useNavigate, useLocation } from 'react-router-dom';
import api from '../api';

const MemberLayout = () => {
  const navigate = useNavigate();
  const location = useLocation();

  const [isHovered, setIsHovered] = useState(false);
  const [isPinned, setIsPinned] = useState(false);
  const [suppressHover, setSuppressHover] = useState(false);
  const [openDropdown, setOpenDropdown] = useState('');
  const [taskCount, setTaskCount] = useState({ mine: 0, team: 0, clients: 0,chat:0});

  const isExpanded = isPinned || isHovered;

  const rawStorage = JSON.parse(sessionStorage.getItem('currentUser')) || {};
  const currentUser = rawStorage.user || rawStorage.data || rawStorage;
  const currentName = String(currentUser.name || currentUser.fullname || currentUser.username || 'Member').trim().toLowerCase();
  const currentUsername = String(currentUser.username || currentUser.email || '').trim().toLowerCase();

  const handleLogout = () => {
    sessionStorage.removeItem('currentUser');
    localStorage.removeItem('user');
    localStorage.removeItem('currentUser');
    navigate('/');
  };

  const handleToggleSidebar = () => {
    if (isExpanded) {
      setIsPinned(false);
      setIsHovered(false);
      setSuppressHover(true);
      setOpenDropdown('');
    } else {
      setIsPinned(true);
      setSuppressHover(false);
    }
  };

  const handleNavigate = (path) => {
    navigate(path);
    if (window.innerWidth < 768) {
      setIsPinned(false);
      setIsHovered(false);
      setOpenDropdown('');
    }
  };

  const toggleDropdown = (name) => {
    if (!isExpanded) setIsPinned(true);
    setOpenDropdown(openDropdown === name ? null : name);
  };

  const isActive = (path) => location.pathname === path;

useEffect(() => {
    const fetchNotifications = async () => {
      try {
        const [compTasksRes, cliTasksRes, teamsRes, clientsRes, msgsRes] = await Promise.all([
          api.get('/tasks'),
          api.get('/clienttasks'),
          api.get('/teams'),
          api.get('/clients'),
          api.get('/messages')
        ]);

        const allTasks = [...compTasksRes.data, ...cliTasksRes.data];

        const myTeams = teamsRes.data.filter(team => {
          if (!team.members || !Array.isArray(team.members)) return false;
          return team.members.some(member => {
            const mClean = typeof member === 'string' ? member.toLowerCase().trim() : (member.name || member.username || '').toLowerCase().trim();
            return mClean === currentName || mClean === currentUsername;
          });
        }).map(team => (team.name || '').toLowerCase().trim());

        const storageKey = `lastReadTime_${currentUsername}`;
        const lastRead = JSON.parse(localStorage.getItem(storageKey)) || { mine: 0, team: 0, clients: 0 };
        const chatLastRead = JSON.parse(localStorage.getItem(`chatLastRead_${currentName}`)) || {};

        const now = Date.now();
        if (location.pathname.includes('/member/tasks/mine')) lastRead.mine = now;
        if (location.pathname.includes('/member/tasks/team')) lastRead.team = now;
        if (location.pathname.includes('/member/clients')) lastRead.clients = now;

        localStorage.setItem(storageKey, JSON.stringify(lastRead));

        let unreadMine = 0; let unreadTeam = 0; let unreadClients = 0; let unreadChat = 0;

        allTasks.forEach(task => {
          const assigned = (task.assignedTo || '').toLowerCase().trim();
          const taskTime = new Date(task.updatedAt || task.createdAt || 0).getTime();

          if (assigned === currentName || assigned === currentUsername) {
            if (taskTime > lastRead.mine) unreadMine++;
          } else if (myTeams.includes(assigned)) {
            if (taskTime > lastRead.team) unreadTeam++;
          }
        });

        clientsRes.data.forEach(client => {
          const clientTime = new Date(client.updatedAt || client.createdAt || 0).getTime();
          if (clientTime > lastRead.clients) unreadClients++;
        });

        msgsRes.data.forEach(msg => {
          if (msg.recipient === 'SYSTEM_DAILY_UPDATES' || msg.recipient === 'SYSTEM_ANNOUNCEMENTS') return;
          const sender = String(msg.senderName || '').trim().toLowerCase();
          const recipient = String(msg.recipient || '').trim().toLowerCase();
          const msgTime = new Date(msg.createdAt || 0).getTime();
          if (sender === currentName) return;

          if (recipient === 'general' || recipient === 'global_chat') {
            if (msgTime > (chatLastRead['general'] || 0)) unreadChat++;
          } else if (recipient === currentName || recipient === currentUsername) {
            if (msgTime > (chatLastRead[sender] || 0)) unreadChat++;
          }
        });

        setTaskCount({ mine: unreadMine, team: unreadTeam, clients: unreadClients, chat: unreadChat });
      } catch (err) {
        console.error("Failed to fetch notifications", err);
      }
    };

    fetchNotifications();
    const interval = setInterval(fetchNotifications, 3000);
    window.addEventListener('chatReadUpdated', fetchNotifications);
    return () => {
      clearInterval(interval);
      window.removeEventListener('chatReadUpdated', fetchNotifications);
    };
  }, [currentName, currentUsername, location.pathname]);

  const totalTaskNotifications = taskCount.mine + taskCount.team;

  const NotificationBadge = ({ count }) => {
    if (count <= 0) return null;
    return (
      <div className={`ml-auto mr-2 bg-[#F97316] text-white text-[10px] font-black w-5 h-5 flex items-center justify-center rounded-full transition-opacity duration-300 ${isExpanded ? 'opacity-100' : 'opacity-0 hidden'}`}>
        {count > 99 ? '99+' : count}
      </div>
    );
  };

  return (
    <div className="flex h-screen bg-[#F4F6F8] font-sans overflow-hidden relative">

      <style>{`
        .custom-dark-scrollbar::-webkit-scrollbar {
          width: 5px;
        }
        .custom-dark-scrollbar::-webkit-scrollbar-track {
          background: #3949ab;
        }
        .custom-dark-scrollbar::-webkit-scrollbar-thumb {
          background: #5c6bc0;
          border-radius: 10px;
        }
        .custom-dark-scrollbar::-webkit-scrollbar-thumb:hover {
          background: #7986cb;
        }
        .custom-dark-scrollbar {
          scrollbar-width: thin;
          scrollbar-color: #5c6bc0 #3949ab;
        }
      `}</style>

      {/* MOBILE BACKDROP WHEN EXPANDED */}
      {isPinned && (
        <div
          onClick={() => {
            setIsPinned(false);
            setIsHovered(false);
            setOpenDropdown('');
          }}
          className="fixed inset-0 bg-black/40 z-[90] md:hidden"
        />
      )}

      {/* MOBILE-ONLY SPACER FOR COLLAPSED RAIL (DESKTOP PUSHES NATURALLY) */}
      <div className="shrink-0 w-[72px] h-full md:hidden" />

      {/* PUSH SIDEBAR ON DESKTOP (HOVER + CLICK PIN) / SLIDE OVERLAY ON MOBILE */}
      <aside
        onMouseEnter={() => {
          if (window.innerWidth >= 768 && !suppressHover) {
            setIsHovered(true);
          }
        }}
        onMouseLeave={() => {
          if (window.innerWidth >= 768) {
            setIsHovered(false);
            setSuppressHover(false);
            if (!isPinned) setOpenDropdown('');
          }
        }}
        className={`fixed md:relative top-0 left-0 shrink-0 bg-[#3949ab] text-white flex flex-col h-full transition-all duration-300 ease-in-out border-r border-[#313f93] z-[100] overflow-hidden ${isExpanded ? 'w-64 shadow-2xl md:shadow-none' : 'w-[72px]'}`}
      >
        <div className="p-4 pt-6 border-b border-white/10 flex items-center h-24 shrink-0 whitespace-nowrap overflow-hidden bg-[#313f93] min-w-[256px]">
          <div className="w-10 h-10 bg-white text-[#3949ab] font-black text-xl flex items-center justify-center rounded-none shrink-0 shadow-md">R</div>
          <div className={`ml-4 transition-opacity duration-300 flex-1 flex justify-between items-center ${isExpanded ? 'opacity-100' : 'opacity-0'}`}>
            <div>
              <h2 className="text-sm font-black tracking-widest uppercase">Member Portal</h2>
              <p className="text-[10px] text-indigo-200 mt-1">Agency Workspace</p>
            </div>
          </div>
        </div>

        <nav className="flex-1 py-4 overflow-y-auto overflow-x-hidden space-y-1 custom-dark-scrollbar">

          <div onClick={() => handleNavigate('/member/home')} className={`flex items-center px-6 py-4 cursor-pointer transition-colors whitespace-nowrap rounded-none ${isActive('/member/home') ? 'bg-white/10 border-l-4 border-[#F97316]' : 'border-l-4 border-transparent hover:bg-white/5'}`}>
            <svg className={`w-5 h-5 shrink-0 ${isActive('/member/home') ? 'text-[#F97316]' : 'text-indigo-200'}`} fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" /></svg>
            <span className={`ml-4 text-[13px] font-black uppercase tracking-wider transition-opacity duration-300 ${isExpanded ? 'opacity-100' : 'opacity-0 hidden'}`}>Dashboard</span>
          </div>

          <div onClick={() => handleNavigate('/member/my-updates')} className={`flex items-center px-6 py-4 cursor-pointer transition-colors whitespace-nowrap rounded-none ${isActive('/member/my-updates') ? 'bg-white/10 border-l-4 border-[#F97316]' : 'border-l-4 border-transparent hover:bg-white/5'}`}>
            <svg className={`w-5 h-5 shrink-0 ${isActive('/member/my-updates') ? 'text-[#F97316]' : 'text-indigo-200'}`} fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
            <span className={`ml-4 text-[13px] font-black uppercase tracking-wider transition-opacity duration-300 ${isExpanded ? 'opacity-100' : 'opacity-0 hidden'}`}>
              My Updates
            </span>
          </div>

          <div onClick={() => handleNavigate('/member/clients')} className={`flex items-center justify-between px-6 py-4 cursor-pointer transition-colors whitespace-nowrap rounded-none ${isActive('/member/clients') ? 'bg-white/10 border-l-4 border-[#F97316]' : 'border-l-4 border-transparent hover:bg-white/5'}`}>
            <div className="flex items-center">
              <div className="relative">
                <svg className={`w-5 h-5 shrink-0 ${isActive('/member/clients') ? 'text-[#F97316]' : 'text-indigo-200'}`} fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M21 13.255A23.931 23.931 0 0112 15c-3.183 0-6.22-.62-9-1.745M16 6V4a2 2 0 00-2-2h-4a2 2 0 00-2 2v2m4 6h.01M5 20h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" /></svg>
                {!isExpanded && taskCount.clients > 0 && (
                  <span className="absolute -top-1 -right-1 flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#F97316] opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-[#F97316]"></span>
                  </span>
                )}
              </div>
              <span className={`ml-4 text-[13px] font-black uppercase tracking-wider transition-opacity duration-300 flex items-center ${isExpanded ? 'opacity-100' : 'opacity-0 hidden'}`}>
                Client Roster
              </span>
            </div>
            <div className="flex items-center">
              <NotificationBadge count={taskCount.clients} />
            </div>
          </div>

          <div className="flex flex-col w-full rounded-none">
            <div onClick={() => toggleDropdown('Tasks')} className={`flex items-center justify-between px-6 py-4 cursor-pointer transition-colors whitespace-nowrap rounded-none border-l-4 ${openDropdown === 'Tasks' || location.pathname.includes('/member/tasks') ? 'bg-white/5 border-[#F97316]' : 'border-transparent hover:bg-white/5'}`}>
              <div className="flex items-center">
                <div className="relative">
                  <svg className={`w-5 h-5 shrink-0 ${openDropdown === 'Tasks' || location.pathname.includes('/member/tasks') ? 'text-[#F97316]' : 'text-indigo-200'}`} fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01" /></svg>
                  {!isExpanded && totalTaskNotifications > 0 && (
                    <span className="absolute -top-1 -right-1 flex h-2 w-2">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#F97316] opacity-75"></span>
                      <span className="relative inline-flex rounded-full h-2 w-2 bg-[#F97316]"></span>
                    </span>
                  )}
                </div>
                <span className={`ml-4 text-[13px] font-black uppercase tracking-wider transition-opacity duration-300 flex items-center ${isExpanded ? 'opacity-100' : 'opacity-0 hidden'}`}>
                  Tasks Pipeline
                </span>
              </div>

              <div className="flex items-center">
                <NotificationBadge count={totalTaskNotifications} />
                {isExpanded && <span className={`text-[10px] text-indigo-200 transition-transform duration-300 ml-1 ${openDropdown === 'Tasks' ? 'rotate-180' : ''}`}>▼</span>}
              </div>
            </div>

            {isExpanded && openDropdown === 'Tasks' && (
              <div className="bg-[#2a3680] flex flex-col overflow-hidden rounded-none border-l-4 border-transparent">
                <div onClick={() => handleNavigate('/member/tasks/mine')} className={`flex justify-between items-center pl-16 pr-6 py-3 text-[11px] font-black uppercase tracking-widest cursor-pointer transition-colors rounded-none ${isActive('/member/tasks/mine') ? 'text-[#F97316] bg-white/5' : 'text-indigo-200 hover:text-white hover:bg-white/5'}`}>
                  My Tasks
                  <NotificationBadge count={taskCount.mine} />
                </div>
                <div onClick={() => handleNavigate('/member/tasks/team')} className={`flex justify-between items-center pl-16 pr-6 py-3 text-[11px] font-black uppercase tracking-widest cursor-pointer transition-colors rounded-none ${isActive('/member/tasks/team') ? 'text-[#F97316] bg-white/5' : 'text-indigo-200 hover:text-white hover:bg-white/5'}`}>
                  Team Tasks
                  <NotificationBadge count={taskCount.team} />
                </div>
              </div>
            )}
          </div>

          <div onClick={() => handleNavigate('/member/team')} className={`flex items-center px-6 py-4 cursor-pointer transition-colors whitespace-nowrap rounded-none ${isActive('/member/team') ? 'bg-white/10 border-l-4 border-[#F97316]' : 'border-l-4 border-transparent hover:bg-white/5'}`}>
            <svg className={`w-5 h-5 shrink-0 ${isActive('/member/team') ? 'text-[#F97316]' : 'text-indigo-200'}`} fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" /></svg>
            <span className={`ml-4 text-[13px] font-black uppercase tracking-wider transition-opacity duration-300 ${isExpanded ? 'opacity-100' : 'opacity-0 hidden'}`}>My Team</span>
          </div>

          <div onClick={() => handleNavigate('/member/announcements')} className={`flex items-center px-6 py-4 cursor-pointer transition-colors whitespace-nowrap rounded-none ${isActive('/member/announcements') ? 'bg-white/10 border-l-4 border-[#F97316]' : 'border-l-4 border-transparent hover:bg-white/5'}`}>
            <svg className={`w-5 h-5 shrink-0 ${isActive('/member/announcements') ? 'text-[#F97316]' : 'text-indigo-200'}`} fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M11 5.882V19.24a1.76 1.76 0 01-3.417.592l-2.147-6.15M18 13a3 3 0 100-6M5.436 13.683A4.001 4.001 0 017 6h1.832c4.1 0 7.625-1.234 9.168-3v14c-1.543-1.766-5.067-3-9.168-3H7a3.988 3.988 0 01-1.564-.317z" /></svg>
            <span className={`ml-4 text-[13px] font-black uppercase tracking-wider transition-opacity duration-300 ${isExpanded ? 'opacity-100' : 'opacity-0 hidden'}`}>Announcements</span>
          </div>

         <div onClick={() => handleNavigate('/member/chat')} className={`flex items-center justify-between px-6 py-4 cursor-pointer transition-colors whitespace-nowrap rounded-none ${isActive('/member/chat') ? 'bg-white/10 border-l-4 border-[#F97316]' : 'border-l-4 border-transparent hover:bg-white/5'}`}>
            <div className="flex items-center">
              <div className="relative">
                <svg className={`w-5 h-5 shrink-0 ${isActive('/member/chat') ? 'text-[#F97316]' : 'text-indigo-200'}`} fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z" /></svg>
                {!isExpanded && taskCount.chat > 0 && (
                  <span className="absolute -top-1 -right-1 flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#F97316] opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-[#F97316]"></span>
                  </span>
                )}
              </div>
              <span className={`ml-4 text-[13px] font-black uppercase tracking-wider transition-opacity duration-300 ${isExpanded ? 'opacity-100' : 'opacity-0 hidden'}`}>Global Chat</span>
            </div>
            <NotificationBadge count={taskCount.chat} />
          </div>

          <div onClick={() => handleNavigate('/member/profile')} className={`flex items-center px-6 py-4 cursor-pointer transition-colors whitespace-nowrap rounded-none ${isActive('/member/profile') ? 'bg-white/10 border-l-4 border-[#F97316]' : 'border-l-4 border-transparent hover:bg-white/5'}`}>
            <svg className={`w-5 h-5 shrink-0 ${isActive('/member/profile') ? 'text-[#F97316]' : 'text-indigo-200'}`} fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" /></svg>
            <span className={`ml-4 text-[13px] font-black uppercase tracking-wider transition-opacity duration-300 ${isExpanded ? 'opacity-100' : 'opacity-0 hidden'}`}>My Profile</span>
          </div>

        </nav>

        {/* PANEL TOGGLE ICON (SYNCED WITH HOVER ON LAPTOP, TAP TOGGLE ON MOBILE) */}
        <div className="border-t border-white/10 px-4 py-3 flex items-center shrink-0">
          <button
            onClick={handleToggleSidebar}
            title={isExpanded ? 'Collapse Sidebar' : 'Expand Sidebar'}
            className={`p-2 rounded-md transition-colors cursor-pointer ${isExpanded ? 'text-[#F97316] bg-white/10 ml-auto' : 'text-indigo-200 hover:text-white hover:bg-white/10 mx-auto'}`}
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
              <rect x="3" y="4" width="18" height="16" rx="2.5" />
              <path d="M15 4v16" />
              {isExpanded ? (
                <path d="M11 9l-3 3 3 3" />
              ) : (
                <path d="M8 9l3 3-3 3" />
              )}
            </svg>
          </button>
        </div>

        {/* BOTTOM LOGOUT SECTION */}
        <div className="border-t border-white/10 shrink-0">
          <div onClick={handleLogout} className="p-6 flex items-center justify-center cursor-pointer hover:bg-rose-500 transition-colors whitespace-nowrap overflow-hidden group rounded-none">
            <svg className="w-5 h-5 shrink-0 text-indigo-200 group-hover:text-white transition-colors" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" /></svg>
            <span className={`ml-4 text-[13px] font-black uppercase tracking-wider group-hover:text-white transition-all duration-300 ${isExpanded ? 'opacity-100 flex-1' : 'opacity-0 w-0 hidden'}`}>Logout</span>
          </div>
        </div>
      </aside>

      <main className="flex-1 min-w-0 overflow-y-auto h-screen bg-[#F4F6F8] relative">
        <Outlet />
      </main>
    </div>
  );
};

export default MemberLayout;
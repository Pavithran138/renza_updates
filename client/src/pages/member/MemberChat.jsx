import React, { useState, useEffect, useRef } from 'react';
import api from '../../api';

const MemberChat = () => {
  const [users, setUsers] = useState([]);
  const [messages, setMessages] = useState([]);
  const [activeChat, setActiveChat] = useState(null);
  const [messageInput, setMessageInput] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [editingMsgId, setEditingMsgId] = useState(null);
  const [editInput, setEditInput] = useState('');

  const messagesEndRef = useRef(null);

  const rawStorage = JSON.parse(sessionStorage.getItem('currentUser')) || {};
  const currentUser = rawStorage.user || rawStorage.data || rawStorage;
  const currentName = String(currentUser.name || currentUser.fullname || currentUser.username || 'Member').trim();
  const currentNameLower = currentName.toLowerCase();
  const chatReadStorageKey = `chatLastRead_${currentNameLower}`;

  const [lastReadMap, setLastReadMap] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(chatReadStorageKey)) || {};
    } catch {
      return {};
    }
  });

  const markChatAsRead = (chatKey) => {
    if (!chatKey) return;
    const key = String(chatKey).trim().toLowerCase();
    setLastReadMap(prev => {
      const updated = { ...prev, [key]: Date.now() };
      localStorage.setItem(chatReadStorageKey, JSON.stringify(updated));
      window.dispatchEvent(new Event('chatReadUpdated'));
      return updated;
    });
  };

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 3000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, activeChat]);

  // Keep the currently open chat marked as read as new messages arrive
  useEffect(() => {
    if (!activeChat) return;
    const key = activeChat === 'general' ? 'general' : String(activeChat.name || '').trim().toLowerCase();
    markChatAsRead(key);
  }, [activeChat, messages.length]);

  const fetchData = async () => {
    try {
      const [usersRes, msgsRes] = await Promise.all([
        api.get('/users'),
        api.get('/messages')
      ]);

      const allUsers = usersRes.data.filter(u => u._id !== currentUser._id && u.name !== currentName);
      const allMsgs = msgsRes.data.filter(
        m => m.recipient !== 'SYSTEM_DAILY_UPDATES' && m.recipient !== 'SYSTEM_ANNOUNCEMENTS'
      );

      setUsers(allUsers);
      setMessages(allMsgs);
    } catch (err) {
      console.error("Failed to load chat data");
    }
  };

  const handleSendMessage = async (e) => {
    if (e) e.preventDefault();
    if (!messageInput.trim() || !activeChat) return;

    const recipientName = activeChat === 'general' ? 'general' : (activeChat.name || activeChat.username || 'Unknown');

    const payload = {
      text: messageInput.trim(),
      senderName: currentName,
      senderRole: currentUser.role || 'Member',
      recipient: recipientName,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true })
    };

    try {
      await api.post('/messages', payload);
      setMessageInput('');
      fetchData();
    } catch (err) {
      console.error("MongoDB Save Error:", err);
      alert(`Database Error: ${err.response?.data?.error || err.message}`);
    }
  };

  const handleStartEdit = (msg) => {
    setEditingMsgId(msg._id);
    setEditInput(msg.text);
  };

  const handleSaveEdit = async (msgId) => {
    if (!editInput.trim()) return;
    try {
      await api.put(`/messages/${msgId}`, { text: editInput.trim() });
      setEditingMsgId(null);
      setEditInput('');
      fetchData();
    } catch (err) {
      console.error("Edit failed:", err);
      alert(`Failed to update message: ${err.response?.data?.error || err.message}`);
    }
  };

  const handleDeleteMessage = async (msgId) => {
    if (!window.confirm("Delete this message?")) return;
    try {
      await api.delete(`/messages/${msgId}`);
      if (editingMsgId === msgId) {
        setEditingMsgId(null);
        setEditInput('');
      }
      fetchData();
    } catch (err) {
      console.error("Delete failed:", err);
      alert(`Failed to delete message: ${err.response?.data?.error || err.message}`);
    }
  };

  const isDirectMessageWith = (msg, user) => {
    const sender = String(msg.senderName || '').trim().toLowerCase();
    const recipient = String(msg.recipient || '').trim().toLowerCase();
    const target = String(user.name || '').trim().toLowerCase();

    if (user.role === 'Admin') {
      const fromAdmin = sender === target || sender === 'master admin' || sender === 'admin' || msg.senderRole === 'Admin';
      const toAdmin = recipient === target || recipient === 'master admin' || recipient === 'admin';
      return (fromAdmin && recipient === currentNameLower) || (sender === currentNameLower && toAdmin);
    }

    return (sender === target && recipient === currentNameLower) || (sender === currentNameLower && recipient === target);
  };

  // --- STRICT SORTING LOGIC: General -> Admin -> Others (by recent) ---
  const getSidebarChats = () => {
    const chatList = [];

    // 1. PINNED AT TOP: General Feed
    const generalMsgs = messages.filter(m => m.recipient === 'general' || m.recipient === 'GLOBAL_CHAT');
    const lastGeneralMsg = generalMsgs[generalMsgs.length - 1];
    const generalLastRead = lastReadMap['general'] || 0;
    const generalUnread = generalMsgs.filter(m => {
      const isMe = String(m.senderName || '').trim().toLowerCase() === currentNameLower;
      const msgTime = new Date(m.createdAt || 0).getTime();
      return !isMe && msgTime > generalLastRead;
    }).length;

    chatList.push({
      id: 'general',
      name: 'General Feed',
      subtitle: lastGeneralMsg ? lastGeneralMsg.text : 'Agency-Wide Channel',
      initials: 'GF',
      color: 'bg-black text-white',
      lastMessageTime: Infinity,
      displayTime: lastGeneralMsg ? lastGeneralMsg.time : 'Now',
      unreadCount: activeChat === 'general' ? 0 : generalUnread
    });

    let adminChat = null;
    const userChats = [];

    // 2. Process all users
    users.forEach(user => {
      const userMsgs = messages.filter(m =>
        m.recipient !== 'general' && m.recipient !== 'GLOBAL_CHAT' && isDirectMessageWith(m, user)
      );

      const lastMsg = userMsgs[userMsgs.length - 1];
      const userKey = String(user.name || '').trim().toLowerCase();
      const userLastRead = lastReadMap[userKey] || 0;
      const unreadCount = userMsgs.filter(m => {
        const isMe = String(m.senderName || '').trim().toLowerCase() === currentNameLower;
        const msgTime = new Date(m.createdAt || 0).getTime();
        return !isMe && msgTime > userLastRead;
      }).length;

      const isCurrentlyOpen = activeChat && activeChat !== 'general' && activeChat._id === user._id;

      const chatObj = {
        id: user._id,
        name: user.name,
        subtitle: lastMsg ? lastMsg.text : 'Start a conversation...',
        initials: user.name.charAt(0).toUpperCase(),
        color: user.role === 'Admin' ? 'bg-[#fcd34d] text-amber-900' : 'bg-[#e2e8f0] text-slate-700',
        role: user.role,
        lastMessageTime: lastMsg ? new Date(lastMsg.createdAt).getTime() : 0,
        displayTime: lastMsg ? lastMsg.time : '',
        unreadCount: isCurrentlyOpen ? 0 : unreadCount
      };

      if (user.role === 'Admin') {
        adminChat = chatObj;
        adminChat.lastMessageTime = Infinity - 1;
      } else {
        userChats.push(chatObj);
      }
    });

    // 3. Sort standard users by most recent message time
    userChats.sort((a, b) => b.lastMessageTime - a.lastMessageTime);

    if (adminChat) chatList.push(adminChat);

    return [...chatList, ...userChats];
  };

  const sidebarChats = getSidebarChats().filter(chat =>
    chat.name.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const activeMessages = messages.filter(m => {
    if (!activeChat) return false;
    if (activeChat === 'general') return m.recipient === 'general' || m.recipient === 'GLOBAL_CHAT';

    return m.recipient !== 'general' && m.recipient !== 'GLOBAL_CHAT' && isDirectMessageWith(m, activeChat);
  });

  return (
    <div className="flex h-screen bg-[#f0f2f5] font-sans">

      {/* SIDEBAR (Left Panel) */}
      <div className="w-[350px] bg-white border-r border-slate-200 flex flex-col z-10 shrink-0">
        <div className="h-16 bg-white border-b border-slate-200 flex items-center px-4 shrink-0">
          <div className="w-8 h-8 rounded-full bg-[#3949ab] text-white flex items-center justify-center font-black text-xs mr-3">
            {currentName.charAt(0).toUpperCase()}
          </div>
          <h2 className="text-sm font-black text-slate-800">Messages</h2>
        </div>

        <div className="p-2 border-b border-slate-200 shrink-0">
          <div className="bg-[#f0f2f5] rounded-lg flex items-center px-3 py-1.5">
            <svg className="w-4 h-4 text-slate-500 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>
            <input
              type="text"
              placeholder="Search or start new chat"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="bg-transparent border-none outline-none text-xs font-semibold text-slate-700 w-full"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto">
          {sidebarChats.map((chat) => (
            <div
              key={chat.id}
              onClick={() => {
                setEditingMsgId(null);
                setEditInput('');
                const nextChat = chat.id === 'general' ? 'general' : users.find(u => u._id === chat.id);
                setActiveChat(nextChat);
                markChatAsRead(chat.id === 'general' ? 'general' : chat.name);
              }}
              className={`flex items-center px-4 py-3 cursor-pointer transition-colors border-b border-slate-100 ${
                (activeChat === 'general' && chat.id === 'general') || (activeChat && activeChat._id === chat.id)
                  ? 'bg-[#f0f2f5]' : 'hover:bg-[#f5f6f6]'
              }`}
            >
              <div className={`w-10 h-10 rounded-full flex items-center justify-center font-black text-sm shrink-0 mr-3 ${chat.color}`}>
                {chat.initials}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex justify-between items-baseline mb-0.5">
                  <h3 className="text-sm font-black text-slate-900 truncate">{chat.name}</h3>
                  <span className={`text-[10px] font-bold ml-2 shrink-0 ${chat.unreadCount > 0 ? 'text-[#F97316]' : 'text-slate-400'}`}>
                    {chat.displayTime}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <p className={`text-xs truncate ${chat.unreadCount > 0 ? 'font-bold text-slate-800' : 'font-semibold text-slate-500'}`}>
                    {chat.subtitle}
                  </p>
                  {chat.unreadCount > 0 && (
                    <span className="bg-[#F97316] text-white text-[10px] font-black min-w-[20px] h-5 px-1.5 rounded-full flex items-center justify-center shrink-0">
                      {chat.unreadCount > 99 ? '99+' : chat.unreadCount}
                    </span>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* MAIN CHAT AREA (Right Panel) */}
      <div className="flex-1 flex flex-col bg-[#efeae2] relative" style={{ backgroundImage: 'radial-gradient(#d5d7db 1px, transparent 0)', backgroundSize: '20px 20px' }}>

        {!activeChat ? (
          <div className="flex-1 flex flex-col items-center justify-center bg-[#f0f2f5] z-20">
            <div className="max-w-md text-center p-8 bg-white rounded-3xl shadow-sm border border-slate-200">
              <div className="w-24 h-24 bg-blue-50 rounded-full flex items-center justify-center mx-auto mb-6">
                <svg className="w-10 h-10 text-[#3949ab]" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
                </svg>
              </div>
              <h2 className="text-2xl font-black text-slate-900 mb-2 tracking-tight">Renza Secure Chat</h2>
              <p className="text-sm font-bold text-slate-500 leading-relaxed">
                Select a team member from the sidebar to start a private conversation, or open the General Feed to broadcast a message.
              </p>
            </div>
          </div>
        ) : (
          <>
            <div className="h-16 bg-[#f0f2f5] border-b border-slate-200 flex items-center px-4 shrink-0 z-10">
              <div className={`w-9 h-9 rounded-full flex items-center justify-center font-black text-sm mr-3 ${
                activeChat === 'general' ? 'bg-black text-white' :
                  activeChat.role === 'Admin' ? 'bg-[#fcd34d] text-amber-900' : 'bg-[#e2e8f0] text-slate-700'
              }`}>
                {activeChat === 'general' ? 'GF' : activeChat.name.charAt(0).toUpperCase()}
              </div>
              <div>
                <h2 className="text-sm font-black text-slate-900">{activeChat === 'general' ? 'General Feed' : activeChat.name}</h2>
                <p className="text-[10px] font-bold text-slate-500">{activeChat === 'general' ? 'Agency-Wide Channel' : activeChat.role || 'Member'}</p>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-4">
              {activeMessages.length === 0 ? (
                <div className="flex justify-center mt-10">
                  <span className="bg-[#fff9c4] text-slate-700 text-[10px] font-bold px-4 py-1.5 rounded-lg shadow-sm">
                    This is the start of your conversation.
                  </span>
                </div>
              ) : (
                activeMessages.map((msg, idx) => {
                  const isMe = String(msg.senderName || '').trim().toLowerCase() === currentNameLower;
                  const isEditing = editingMsgId === msg._id;

                  return (
                    <div key={msg._id || idx} className={`flex items-center group ${isMe ? 'justify-end' : 'justify-start'}`}>

                      {isMe && !isEditing && (
                        <div className="flex items-center gap-1.5 mr-2 opacity-0 group-hover:opacity-100 transition-opacity">
                          <button
                            onClick={() => handleStartEdit(msg)}
                            title="Edit message"
                            className="w-8 h-8 bg-white border border-slate-200/80 rounded-lg shadow-sm flex items-center justify-center text-slate-400 hover:text-[#3949ab] hover:border-slate-300 transition-colors cursor-pointer"
                          >
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                            </svg>
                          </button>
                          <button
                            onClick={() => handleDeleteMessage(msg._id)}
                            title="Delete message"
                            className="w-8 h-8 bg-white border border-slate-200/80 rounded-lg shadow-sm flex items-center justify-center text-slate-400 hover:text-rose-600 hover:border-rose-200 transition-colors cursor-pointer"
                          >
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                            </svg>
                          </button>
                        </div>
                      )}

                      <div className={`max-w-[75%] px-4 py-2.5 rounded-2xl shadow-sm ${
                        isMe ? 'bg-[#3949ab] text-white rounded-tr-none' : 'bg-white text-slate-900 rounded-tl-none'
                      }`}>
                        {!isMe && activeChat === 'general' && (
                          <div className={`text-[10px] font-black mb-0.5 ${msg.senderRole === 'Admin' ? 'text-[#F97316]' : 'text-[#3949ab]'}`}>
                            {msg.senderName}
                          </div>
                        )}

                        {isEditing ? (
                          <div className="flex flex-col gap-2 min-w-[220px]">
                            <input
                              type="text"
                              value={editInput}
                              onChange={(e) => setEditInput(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') handleSaveEdit(msg._id);
                                if (e.key === 'Escape') setEditingMsgId(null);
                              }}
                              autoFocus
                              className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm font-medium text-slate-900 outline-none"
                            />
                            <div className="flex justify-end gap-2">
                              <button
                                onClick={() => setEditingMsgId(null)}
                                className="text-[11px] font-bold text-white/75 hover:text-white cursor-pointer"
                              >
                                Cancel
                              </button>
                              <button
                                onClick={() => handleSaveEdit(msg._id)}
                                className="text-[11px] font-black bg-white text-[#3949ab] px-2.5 py-0.5 rounded hover:bg-slate-100 cursor-pointer"
                              >
                                Save
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-end gap-3">
                            <p className="text-[14px] font-bold leading-snug break-words">{msg.text}</p>
                            <div className={`text-[10px] font-bold whitespace-nowrap flex items-center gap-0.5 shrink-0 ${
                              isMe ? 'text-white/80' : 'text-slate-400'
                            }`}>
                              <span>{msg.time || new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true })}</span>
                              {isMe && (
                                <svg className="w-3.5 h-3.5 ml-0.5 text-white/90" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" d="M2 13l4 4L16 7M8 13l4 4L22 7" />
                                </svg>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={messagesEndRef} />
            </div>

            <div className="bg-[#f0f2f5] p-3 md:p-4 shrink-0 z-10">
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="Type a message"
                  value={messageInput}
                  onChange={(e) => setMessageInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleSendMessage();
                    }
                  }}
                  className="flex-1 bg-white border-none rounded-xl px-4 py-3 text-sm font-medium text-slate-800 outline-none shadow-sm focus:ring-2 focus:ring-[#3949ab]/20 transition-all"
                />
                <button
                  onClick={handleSendMessage}
                  disabled={!messageInput.trim()}
                  className="w-12 h-12 rounded-full bg-[#3949ab] text-white flex items-center justify-center hover:bg-blue-800 transition-colors disabled:opacity-50 shadow-sm cursor-pointer"
                >
                  <svg className="w-5 h-5 ml-1" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" /></svg>
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default MemberChat;
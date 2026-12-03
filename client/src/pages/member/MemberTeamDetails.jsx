import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import api from '../../api';

const MemberTeamDetails = () => {
  const { id } = useParams();
  const navigate = useNavigate();

  const rawStorage = JSON.parse(sessionStorage.getItem('currentUser')) || {};
  const currentUser = rawStorage.user || rawStorage.data || rawStorage;
  const currentName = currentUser.name || currentUser.fullname || currentUser.username || 'Member';

  const [team, setTeam] = useState(null);
  const [messages, setMessages] = useState([]);
  const [newMessage, setNewMessage] = useState('');
  const [editingMsgId, setEditingMsgId] = useState(null);
  const [editInput, setEditInput] = useState('');
  const [loading, setLoading] = useState(true);
  const chatEndRef = useRef(null);

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 4000);
    return () => clearInterval(interval);
  }, [id]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, id]);

  const fetchData = async () => {
    try {
      const [teamsRes, msgsRes] = await Promise.all([
        api.get('/teams'),
        api.get('/messages')
      ]);
      const foundTeam = teamsRes.data.find(t => t._id === id);
      if (foundTeam) setTeam(foundTeam);

      const teamMessages = msgsRes.data.filter(msg => msg.recipient === id);
      setMessages(teamMessages);
      setLoading(false);
    } catch (err) {
      console.error("Failed to fetch team details", err);
      setLoading(false);
    }
  };

  const handleSendMessage = async (e) => {
    if (e) e.preventDefault();
    if (!newMessage.trim()) return;

    try {
      await api.post('/messages', {
        text: newMessage.trim(),
        senderName: currentName,
        senderRole: 'Member',
        recipient: id,
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true })
      });
      setNewMessage('');
      fetchData();
    } catch (err) {
      alert("Failed to send message.");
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
      alert("Failed to update message.");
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
      alert("Failed to delete message.");
    }
  };

  if (loading) return <div className="p-10 font-bold text-[#3949ab] text-center w-full mt-20 text-xl tracking-widest uppercase">Syncing Workspace...</div>;
  if (!team) return <div className="p-10 text-center font-bold text-rose-600">Team not found.</div>;

  return (
    <div className="flex h-screen bg-[#f0f2f5] font-sans">

      {/* Left Sidebar: Team Roster */}
      <div className="w-[350px] bg-white border-r border-slate-200 flex flex-col z-10 shrink-0">
        <div className="h-16 px-4 border-b border-slate-200 bg-white flex items-center gap-3 shrink-0">
          <button onClick={() => navigate('/member/team')} className="p-2 hover:bg-slate-100 transition-colors rounded-lg cursor-pointer">
            <svg className="w-5 h-5 text-slate-600" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M10 19l-7-7m0 0l7-7m-7 7h18" /></svg>
          </button>
          <div>
            <h1 className="text-sm font-black uppercase tracking-widest text-slate-900">Team Workspace</h1>
            <p className="text-[10px] font-bold text-[#3949ab] uppercase tracking-widest">Live Sync Enabled</p>
          </div>
        </div>

        <div className="p-6 flex-1 overflow-y-auto space-y-8">
          <div>
            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">Squad Name</p>
            <h2 className="text-2xl font-black text-black leading-tight uppercase">{team.name}</h2>
            <span className="inline-block mt-2 px-3 py-1 bg-indigo-50 text-[#3949ab] border border-indigo-100 text-[10px] font-black uppercase tracking-widest rounded-none">
              {team.specialty || 'General'}
            </span>
          </div>

          <div>
            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-3 border-b border-slate-200 pb-2">
              Active Roster ({(team.members?.length || 0) + 1})
            </p>
            <div className="space-y-3">
              {/* Pinned Admin Presence */}
              <div className="flex items-center justify-between p-3 border border-amber-200 bg-amber-50/60 rounded-none">
                <div className="flex items-center">
                  <div className="w-8 h-8 bg-[#fcd34d] text-amber-900 flex items-center justify-center text-xs font-black rounded-none mr-3">
                    M
                  </div>
                  <span className="text-sm font-black text-slate-900">Master Admin</span>
                </div>
                <span className="px-2 py-0.5 bg-[#3949ab] text-white text-[9px] font-black uppercase tracking-widest">
                  Admin
                </span>
              </div>

              {team.members?.map((member, idx) => {
                const memberName = typeof member === 'string' ? member : member.name;
                return (
                  <div key={idx} className="flex items-center p-3 border border-slate-200 bg-slate-50 rounded-none">
                    <div className="w-8 h-8 bg-[#3949ab] text-white flex items-center justify-center text-xs font-black rounded-none mr-3">
                      {memberName.charAt(0).toUpperCase()}
                    </div>
                    <span className="text-sm font-bold text-slate-700">{memberName}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Right Column: Internal Team Chat (Matches MemberChat) */}
      <div
        className="flex-1 flex flex-col bg-[#efeae2] relative"
        style={{ backgroundImage: 'radial-gradient(#d5d7db 1px, transparent 0)', backgroundSize: '20px 20px' }}
      >
        <div className="h-16 px-5 bg-[#f0f2f5] border-b border-slate-200 shrink-0 flex justify-between items-center z-10">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-[#3949ab] text-white flex items-center justify-center font-black text-sm">
              {team.name.charAt(0).toUpperCase()}
            </div>
            <div>
              <h2 className="text-sm font-black text-slate-900 uppercase">{team.name}</h2>
              <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Internal Collaboration</p>
            </div>
          </div>
          <span className="flex items-center gap-2 text-[10px] font-black uppercase tracking-widest text-emerald-600">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span> Encrypted
          </span>
        </div>

        <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-4">
          {messages.length === 0 ? (
            <div className="flex justify-center mt-10">
              <span className="bg-[#fff9c4] text-slate-700 text-[10px] font-bold px-4 py-1.5 rounded-lg shadow-sm">
                Team chat is empty. Start the discussion.
              </span>
            </div>
          ) : (
            messages.map((msg, idx) => {
              const isMe = msg.senderName === currentName;
              const isAdmin = msg.senderRole === 'Admin';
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
                    {!isMe && (
                      <div className={`text-[10px] font-black mb-0.5 uppercase ${isAdmin ? 'text-[#F97316]' : 'text-[#3949ab]'}`}>
                        {msg.senderName} {isAdmin && '(Admin)'}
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
                        <p className="text-[14px] font-bold leading-snug break-words whitespace-pre-wrap">{msg.text}</p>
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
          <div ref={chatEndRef} />
        </div>

        <div className="bg-[#f0f2f5] p-3 md:p-4 shrink-0 z-10">
          <div className="flex gap-2">
            <input
              type="text"
              placeholder="Message your team..."
              value={newMessage}
              onChange={(e) => setNewMessage(e.target.value)}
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
              disabled={!newMessage.trim()}
              className="w-12 h-12 rounded-full bg-[#3949ab] text-white flex items-center justify-center hover:bg-blue-800 transition-colors disabled:opacity-50 shadow-sm cursor-pointer"
            >
              <svg className="w-5 h-5 ml-1" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
              </svg>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default MemberTeamDetails;
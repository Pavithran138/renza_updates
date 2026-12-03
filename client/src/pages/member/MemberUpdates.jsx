import React, { useState, useEffect } from 'react';
import api from '../../api';

const MemberUpdates = () => {
  const [updates, setUpdates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [dailyUpdateText, setDailyUpdateText] = useState('');
  const [posting, setPosting] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [timeFilter, setTimeFilter] = useState('24h');

  const rawStorage = JSON.parse(sessionStorage.getItem('currentUser')) || {};
  const currentUser = rawStorage.user || rawStorage.data || rawStorage; 
  const currentName = String(currentUser.name || currentUser.fullname || currentUser.username || 'Member').trim();

  useEffect(() => {
    fetchMyUpdates();
  }, []);

  const fetchMyUpdates = async () => {
    try {
      const res = await api.get('/messages');
      const myPosted = (res.data || []).filter(m => {
        const sender = (m.senderName || '').toLowerCase().trim();
        return sender === currentName.toLowerCase() && m.recipient === 'SYSTEM_DAILY_UPDATES';
      });
      setUpdates(myPosted.sort((a,b) => new Date(b.createdAt) - new Date(a.createdAt)));
      setLoading(false);
    } catch (err) {
      console.error(err);
      setLoading(false);
    }
  };

  const handlePostUpdate = async (e) => {
    e.preventDefault();
    if (!dailyUpdateText.trim()) return;
    setPosting(true);
    
    try {
      await api.post('/messages', {
        text: dailyUpdateText.trim(),
        senderName: currentName,
        senderRole: currentUser.role || 'Member',
        recipient: 'SYSTEM_DAILY_UPDATES'
      });
      setDailyUpdateText('');
      fetchMyUpdates();
      alert("Daily update posted successfully to Admin!");
    } catch (err) {
      alert("Failed to post update.");
    } finally {
      setPosting(false);
    }
  };

  // NEW: Delete Function
  const handleDeleteUpdate = async (id) => {
    const confirmDelete = window.confirm("Are you sure you want to delete this update? It will be removed from the Admin board as well.");
    if (!confirmDelete) return;

    try {
      await api.delete(`/messages/${id}`);
      fetchMyUpdates(); // Refresh list immediately
    } catch (err) {
      console.error("Failed to delete update:", err);
      alert("Failed to delete update.");
    }
  };

  const isWithinTime = (dateString) => {
    const time = new Date(dateString).getTime();
    const diff = Date.now() - time;
    const h24 = 24 * 60 * 60 * 1000;
    
    if (timeFilter === '24h') return diff <= h24;
    if (timeFilter === '5d') return diff <= h24 * 5;
    if (timeFilter === '1w') return diff <= h24 * 7;
    if (timeFilter === '2w') return diff <= h24 * 14;
    if (timeFilter === '1m') return diff <= h24 * 30;
    return true; 
  };

  const filteredUpdates = updates.filter(item => {
    const timeMatch = isWithinTime(item.createdAt);
    const content = (item.text || item.content || item.message || '').toLowerCase();
    const searchMatch = content.includes(searchTerm.toLowerCase());
    return timeMatch && searchMatch;
  });

  return (
    <div className="p-8 sm:p-12 w-full mx-auto font-sans text-slate-900 bg-[#F4F6F8] min-h-screen">
      
      {/* HEADER */}
      <div className="mb-8">
        <h1 className="text-3xl font-black text-[#1a237e] tracking-tight">Daily Stand-Up Updates</h1>
        <p className="text-xs font-bold text-slate-500 uppercase tracking-widest mt-1">Submit what you completed or are working on for the admin</p>
      </div>

      {/* POST UPDATE CARD */}
      <div className="bg-white border border-slate-200 p-6 sm:p-8 mb-8 rounded-2xl shadow-sm">
        <h3 className="text-xs font-black uppercase tracking-widest text-[#3949ab] mb-3">Post Today's Update</h3>
        <form onSubmit={handlePostUpdate} className="flex flex-col sm:flex-row gap-3">
          <input 
            type="text"
            placeholder="E.g., Completed API integration for client portal..."
            value={dailyUpdateText}
            onChange={(e) => setDailyUpdateText(e.target.value)}
            className="flex-1 bg-slate-50 border border-slate-200 p-3.5 text-xs font-bold text-slate-800 outline-none focus:border-[#F97316] rounded-xl transition-colors"
          />
          <button 
            type="submit" 
            disabled={posting} 
            className="px-6 py-3.5 bg-[#F97316] text-white text-xs font-black uppercase tracking-widest hover:bg-orange-600 transition-colors cursor-pointer shrink-0 rounded-xl shadow-md disabled:opacity-50"
          >
            {posting ? 'Posting...' : 'Post Update'}
          </button>
        </form>
      </div>

      {/* HISTORY HEADER + FILTERS */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-6 gap-4 bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
        <h2 className="text-sm font-black text-slate-900 uppercase tracking-wider">My Posted History</h2>
        
        <div className="flex flex-col sm:flex-row gap-3 w-full md:w-auto">
          <input 
            type="text" 
            placeholder="Search my updates..." 
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            className="w-full sm:w-64 bg-slate-50 border border-slate-200 py-2.5 px-4 text-xs font-bold text-slate-800 outline-none focus:border-[#3949ab] rounded-xl transition-colors"
          />
          <select 
            value={timeFilter}
            onChange={e => setTimeFilter(e.target.value)}
            className="w-full sm:w-48 bg-slate-50 border border-slate-200 p-2.5 text-xs font-bold text-slate-800 outline-none focus:border-[#3949ab] rounded-xl cursor-pointer transition-colors"
          >
            <option value="24h">Last 24 Hours (Recent)</option>
            <option value="5d">Last 5 Days (History)</option>
            <option value="1w">Last Week (History)</option>
            <option value="2w">Last 2 Weeks (History)</option>
            <option value="1m">Last Month (History)</option>
            <option value="all">All Time History</option>
          </select>
        </div>
      </div>

      {/* HISTORY TABLE */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
        <div className="w-full overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[700px]">
            <thead className="bg-slate-50 border-b border-slate-200">
              <tr className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                <th className="py-4 px-6 border-r border-slate-200">Update Content</th>
                <th className="py-4 px-6 text-center w-1/4 border-r border-slate-200">Timestamp</th>
                <th className="py-4 px-6 text-center w-24">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {loading ? (
                <tr><td colSpan="3" className="py-12 text-center text-slate-400 font-bold uppercase tracking-widest text-xs">Loading history...</td></tr>
              ) : filteredUpdates.length === 0 ? (
                <tr><td colSpan="3" className="py-12 text-center text-slate-400 font-bold uppercase tracking-widest text-xs">No updates found for this time period.</td></tr>
              ) : (
                filteredUpdates.map(item => (
                  <tr key={item._id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-5 px-6 font-semibold text-slate-800 text-sm border-r border-slate-100 align-middle">
                      <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-100 leading-relaxed">
                        "{item.text || item.content || item.message}"
                      </div>
                    </td>
                    <td className="py-5 px-6 text-center text-[10px] font-black text-slate-400 uppercase tracking-widest align-middle border-r border-slate-100">
                      {new Date(item.createdAt).toLocaleString()}
                    </td>
                    <td className="py-5 px-6 text-center align-middle">
                      <button 
                        onClick={() => handleDeleteUpdate(item._id)}
                        className="text-rose-400 hover:text-rose-600 transition-colors p-2 hover:bg-rose-50 rounded-full"
                        title="Delete this update"
                      >
                        <svg className="w-5 h-5 mx-auto" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                        </svg>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default MemberUpdates;
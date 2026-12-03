import React, { useState, useEffect } from 'react';
import api from '../../api';

const AdminLiveUpdates = () => {
  const [staffUpdates, setStaffUpdates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [timeFilter, setTimeFilter] = useState('24h');

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 5000);
    return () => clearInterval(interval);
  }, []);

  const fetchData = async () => {
    try {
      const msgRes = await api.get('/messages');
      const validStaffUpdates = (msgRes.data || []).filter(m => {
        const isSystemMsg = m.recipient === 'SYSTEM_DAILY_UPDATES';
        const content = (m.content || m.message || m.text || '').trim();
        return isSystemMsg && content !== '';
      });

      setStaffUpdates(validStaffUpdates.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)));
      setLoading(false);
    } catch (err) {
      console.error(err);
      setLoading(false);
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

  const filteredUpdates = staffUpdates.filter(item => {
    const timeMatch = isWithinTime(item.createdAt);
    const textFields = `${item.senderName || ''} ${item.senderRole || ''} ${item.text || item.content || item.message || ''}`;
    const searchMatch = textFields.toLowerCase().includes(searchTerm.toLowerCase());
    return timeMatch && searchMatch;
  });

  return (
    <div className="p-8 sm:p-12 w-full mx-auto font-sans text-slate-900 bg-slate-50 min-h-screen">
      
      {/* HEADER SECTION */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-8 gap-4 bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
        <div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">Staff Daily Updates</h1>
          <p className="text-xs font-bold text-slate-400 uppercase tracking-widest mt-1">Real-time stand-up updates submitted by team members</p>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 w-full md:w-auto">
          <input 
            type="text" 
            placeholder="Search member or update..." 
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            className="w-full sm:w-64 bg-slate-50 border border-slate-200 py-2.5 px-4 text-xs font-bold text-slate-800 outline-none focus:border-[#F97316] rounded-xl transition-colors"
          />
          <select 
            value={timeFilter}
            onChange={e => setTimeFilter(e.target.value)}
            className="w-full sm:w-48 bg-slate-50 border border-slate-200 p-2.5 text-xs font-bold text-slate-800 outline-none focus:border-[#F97316] rounded-xl cursor-pointer transition-colors"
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

      {/* TABLE CONTAINER */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
        <div className="w-full overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[800px]">
            <thead className="bg-slate-50 border-b border-slate-200">
              <tr className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                <th className="py-4 px-6 w-1/4">Team Member</th>
                <th className="py-4 px-6">Daily Stand-Up Message</th>
                <th className="py-4 px-6 text-right w-1/4">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {loading ? (
                <tr><td colSpan="3" className="py-12 text-center text-slate-400 font-bold uppercase tracking-widest text-xs">Syncing Updates...</td></tr>
              ) : filteredUpdates.length === 0 ? (
                <tr><td colSpan="3" className="py-12 text-center text-slate-400 font-bold uppercase tracking-widest text-xs">No daily updates found for this time period.</td></tr>
              ) : (
                filteredUpdates.map((item) => (
                  <tr key={item._id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-5 px-6 align-top">
                      <p className="font-black text-slate-900 text-sm uppercase tracking-tight">
                        {item.senderName || 'Staff Member'}
                      </p>
                      <span className="inline-block mt-1 px-2 py-0.5 bg-orange-50 text-[#F97316] border border-orange-200 text-[9px] font-black uppercase tracking-widest rounded-md">
                        {item.senderRole || 'Member'}
                      </span>
                    </td>
                    
                    <td className="py-5 px-6 align-top">
                      <p className="text-xs font-semibold text-slate-700 leading-relaxed bg-slate-50 p-3.5 rounded-xl border border-slate-100">
                        "{item.text || item.content || item.message}"
                      </p>
                    </td>
                    
                    <td className="py-5 px-6 align-top text-right">
                      <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                        {new Date(item.createdAt).toLocaleString()}
                      </p>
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

export default AdminLiveUpdates;
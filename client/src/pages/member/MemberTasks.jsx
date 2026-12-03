import React, { useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import api from '../../api';

const MemberTasks = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const isTeamView = location.pathname.includes('team'); 

  const rawStorage = JSON.parse(sessionStorage.getItem('currentUser')) || {};
  const currentUser = rawStorage.user || rawStorage.data || rawStorage; 
  const currentName = String(currentUser.name || currentUser.fullname || currentUser.username || 'Member').trim();
  const currentUsername = String(currentUser.username || currentUser.email || '').trim().toLowerCase();
  
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  useEffect(() => {
    fetchTasks();
    const interval = setInterval(fetchTasks, 4000); 
    return () => clearInterval(interval);
  }, [location.pathname]); 

  const fetchTasks = async () => {
    try {
      const [compTasksRes, cliTasksRes, teamsRes] = await Promise.all([
        api.get('/tasks'),
        api.get('/clienttasks'),
        api.get('/teams')
      ]);

      const allTasks = [...(compTasksRes.data || []), ...(cliTasksRes.data || [])];
      const myNameClean = currentName.toLowerCase();

      const myTeams = (teamsRes.data || []).filter(team => {
        if (!team.members || !Array.isArray(team.members)) return false;
        return team.members.some(member => {
          const mString = typeof member === 'string' ? member : (member.name || member.username || '');
          const mClean = mString.toLowerCase().trim();
          return mClean === myNameClean || mClean === currentUsername;
        });
      }).map(team => (team.name || '').toLowerCase().trim());

      const filteredTasks = allTasks.filter(task => {
        const assigned = (task.assignedTo || '').toLowerCase().trim();
        if (!assigned) return false;

        if (isTeamView) return myTeams.includes(assigned);
        return assigned === myNameClean || assigned === currentUsername;
      }).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

      setTasks(filteredTasks);
      setLoading(false);
    } catch (err) {
      console.error("Failed to sync tasks", err);
      setLoading(false);
    }
  };

  const handleStatusChange = async (task, newStatus) => {
    try {
      const isClientTask = task.client && task.client !== 'Internal' && task.client !== 'Internal Company';
      const endpoint = isClientTask ? `/clienttasks/${task._id}` : `/tasks/${task._id}`;
      await api.put(endpoint, { status: newStatus });
      fetchTasks(); 
    } catch (err) {
      alert("Failed to update status.");
    }
  };

  const openDiscussion = (task) => {
    const isClientTask = task.client && task.client !== 'Internal' && task.client !== 'Internal Company';
    if (isClientTask) {
      navigate(`/member/tasks/discussion/client/${task._id}`);
    } else {
      navigate(`/member/tasks/discussion/company/${task._id}`);
    }
  };

  const displayedTasks = tasks.filter(task => {
    const matchesSearch = (task.title || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
                          (task.client || '').toLowerCase().includes(searchTerm.toLowerCase());
    const matchesStatus = statusFilter === 'ALL' || task.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  return (
    <div className="p-6 sm:p-10 w-full mx-auto font-sans text-slate-800 bg-[#F4F6F8] min-h-screen max-w-[1600px]">
      
      <div className="mb-8">
        <h1 className="text-3xl font-black text-black tracking-tight">{isTeamView ? 'Team Pipeline' : 'My Deliverables'}</h1>
        <p className="text-xs font-bold text-slate-500 uppercase tracking-widest mt-1">
          {isTeamView ? 'Tasks assigned to your active squads' : 'Tasks assigned directly to you'}
        </p>
      </div>

      <div className="flex flex-col sm:flex-row justify-between items-center bg-white border border-slate-300 p-4 mb-6 gap-4">
        <input 
          type="text"
          placeholder="Search task title or client..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="w-full sm:w-80 bg-slate-50 border border-slate-300 p-2.5 text-xs font-bold outline-none focus:border-[#3949ab]"
        />
        <div className="flex items-center gap-2 w-full sm:w-auto">
          <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">Filter Status:</span>
          {['ALL', 'Pending', 'In Progress', 'Completed'].map(st => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 text-[10px] font-black uppercase tracking-widest border transition-colors ${statusFilter === st ? 'bg-[#3949ab] text-white border-[#3949ab]' : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'}`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      <div className="border border-slate-300 overflow-x-auto rounded-none shadow-sm bg-white">
        <table className="w-full text-left border-collapse min-w-[900px]">
          <thead>
            <tr className="bg-slate-50 text-[10px] font-black uppercase tracking-widest text-slate-500 border-b border-slate-300">
              <th className="py-4 px-6 border-r border-slate-200">Task Title & Details</th>
              <th className="py-4 px-6 border-r border-slate-200">Context / Client</th>
              <th className="py-4 px-6 border-r border-slate-200 text-center">Deadline</th>
              <th className="py-4 px-6 border-r border-slate-200 text-center">Status</th>
              <th className="py-4 px-6 text-center">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 text-sm bg-white">
            {loading ? (
              <tr><td colSpan="5" className="py-10 text-center text-slate-400 font-bold uppercase tracking-widest text-xs">Syncing Pipeline...</td></tr>
            ) : displayedTasks.length === 0 ? (
              <tr><td colSpan="5" className="py-10 text-center text-slate-400 font-bold">No tasks found matching your criteria.</td></tr>
            ) : (
              displayedTasks.map((task) => (
                <tr key={task._id} className="hover:bg-slate-50 transition-colors">
                  <td className="py-4 px-6 border-r border-slate-100">
                    <p className="font-black text-black text-sm">{task.title}</p>
                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-1">Assigned: {task.assignedTo}</p>
                  </td>
                  <td className="py-4 px-6 border-r border-slate-100">
                    <span className="font-black text-[#F97316] uppercase tracking-wide text-xs">{task.client || 'Internal'}</span>
                  </td>
                  <td className="py-4 px-6 border-r border-slate-100 text-center">
                    <span className="text-xs font-bold text-slate-600">{task.deadline || 'No Deadline'}</span>
                  </td>
                  <td className="py-4 px-6 border-r border-slate-100 text-center">
                    <select 
                      value={task.status} 
                      onChange={(e) => handleStatusChange(task, e.target.value)}
                      className={`w-full max-w-[150px] mx-auto p-2 text-[10px] font-black uppercase tracking-widest border rounded-none cursor-pointer outline-none transition-colors ${
                        task.status === 'Completed' ? 'bg-emerald-50 text-emerald-600 border-emerald-200' :
                        task.status === 'In Progress' ? 'bg-blue-50 text-blue-600 border-blue-200' :
                        'bg-orange-50 text-[#F97316] border-orange-200'
                      }`}
                    >
                      <option value="Pending">Pending</option>
                      <option value="In Progress">In Progress</option>
                      <option value="Completed">Completed</option>
                    </select>
                  </td>
                  <td className="py-4 px-6 text-center">
                    <button 
                      onClick={() => openDiscussion(task)}
                      className="px-4 py-2 bg-black text-white text-[10px] font-black uppercase tracking-widest rounded-none hover:bg-[#3949ab] transition-colors cursor-pointer inline-flex items-center gap-2"
                    >
                      Discussion ({task.comments?.length || 0})
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default MemberTasks;
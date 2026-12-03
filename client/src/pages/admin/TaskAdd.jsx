import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../api';

const TaskAdd = () => {
  const navigate = useNavigate();
  
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [assignedTo, setAssignedTo] = useState('');
  const [deadline, setDeadline] = useState('');
  
  const [assignOptions, setAssignOptions] = useState([]);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    fetchDropdowns();
  }, []);

  const fetchDropdowns = async () => {
    try {
      const [usersRes, teamsRes] = await Promise.all([
        api.get('/users'),
        api.get('/teams')
      ]);

      const combinedAssignees = [
        ...(teamsRes.data || []).map(t => ({ label: `Squad: ${t.name}`, value: t.name })),
        ...(usersRes.data || []).map(u => ({ label: `Member: ${u.name}`, value: u.name || u.username }))
      ];

      setAssignOptions(combinedAssignees);
    } catch (err) {
      console.error("Failed to load dropdown data", err);
    }
  };

  const handleDeployTask = async (e) => {
    e.preventDefault();
    if (!title || !assignedTo) {
      return alert("Task Title and Assignee are required.");
    }
    
    setSubmitting(true);
    try {
      // Posts to the Internal Tasks database collection
      await api.post('/tasks', {
        title,
        description,
        assignedTo,
        client: 'Internal', // Hardcoded for internal company tasks
        deadline,
        status: 'Pending'
      });
      
      alert("Company Task successfully deployed!");
      navigate(-1); // Automatically goes back to the Company Tasks list
    } catch (err) {
      console.error(err);
      alert("Failed to deploy task.");
      setSubmitting(false);
    }
  };

  return (
    <div className="p-6 sm:p-10 w-full mx-auto font-sans text-slate-800 bg-[#F4F6F8] min-h-screen">
      <div className="max-w-4xl mx-auto bg-white border border-slate-300 rounded-none shadow-sm p-8 sm:p-12">
        
        {/* HEADER & BUTTONS */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-10 gap-6">
          <div>
            <h1 className="text-3xl font-black text-black tracking-tight">Create Company Task</h1>
            <p className="text-xs font-bold text-slate-500 uppercase tracking-widest mt-1">Assign internal operations to a specific member or squad.</p>
          </div>
          
          <div className="flex gap-3">
            <button 
              onClick={() => navigate(-1)}
              type="button"
              className="px-6 py-3 bg-slate-100 hover:bg-slate-200 text-slate-800 text-[11px] font-black uppercase tracking-widest rounded-none transition-colors"
            >
              Cancel
            </button>
            <button 
              onClick={handleDeployTask}
              disabled={submitting}
              type="button"
              className="px-6 py-3 bg-black hover:bg-[#F97316] text-white text-[11px] font-black uppercase tracking-widest rounded-none shadow-sm transition-colors disabled:opacity-50"
            >
              {submitting ? 'Deploying...' : 'Deploy Task'}
            </button>
          </div>
        </div>

        {/* FORM FIELDS */}
        <form className="space-y-6" id="company-task-form">
          
          <div>
            <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 mb-2 block">Task Title</label>
            <input 
              type="text" 
              placeholder="e.g. Q4 Marketing Strategy Review" 
              value={title} 
              onChange={e => setTitle(e.target.value)} 
              className="w-full bg-slate-50 border border-slate-300 rounded-none p-3.5 text-sm font-bold outline-none focus:border-[#F97316] transition-colors"
            />
          </div>

          <div>
            <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 mb-2 block">Task Brief / Description</label>
            <textarea 
              placeholder="Detail the internal requirements, links, and objectives here..." 
              rows="5" 
              value={description} 
              onChange={e => setDescription(e.target.value)} 
              className="w-full bg-slate-50 border border-slate-300 rounded-none p-3.5 text-sm font-bold outline-none focus:border-[#F97316] transition-colors resize-none"
            ></textarea>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 mb-2 block">Assign To</label>
              <select 
                value={assignedTo} 
                onChange={e => setAssignedTo(e.target.value)} 
                className="w-full bg-slate-50 border border-slate-300 rounded-none p-3.5 text-sm font-bold text-slate-800 outline-none focus:border-[#F97316] transition-colors cursor-pointer"
              >
                <option value="" disabled>Select User or Team</option>
                {assignOptions.map((opt, idx) => (
                  <option key={idx} value={opt.value}>{opt.label}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 mb-2 block">Deadline</label>
              <input 
                type="date" 
                value={deadline} 
                onChange={e => setDeadline(e.target.value)} 
                className="w-full bg-slate-50 border border-slate-300 rounded-none p-3.5 text-sm font-bold text-slate-800 outline-none focus:border-[#F97316] transition-colors"
              />
            </div>
          </div>

        </form>
      </div>
    </div>
  );
};

export default TaskAdd;
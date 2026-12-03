const express = require('express');
const router = express.Router();
const { User, Client, Team, Task, ClientTask, Message } = require('../models/Models');

// ==========================================
// 1. AUTHENTICATION & ADMIN CREDENTIALS
// ==========================================
router.post('/login', async (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) return res.status(400).json({ error: 'Username and password are required' });

  try {
    let adminUser = await User.findOne({ role: 'Admin' });
    const adminEmail = adminUser ? adminUser.email : 'admin@renza.com';
    const adminPass = adminUser ? adminUser.password : 'admin123';

    if (username.trim() === adminEmail && password === adminPass) {
      return res.json({ name: 'Master Admin', role: 'Admin', email: adminEmail, _id: adminUser ? adminUser._id : 'admin123' });
    }

    const query = {
      $or: [
        { username: { $regex: new RegExp(`^${username.trim()}$`, 'i') } }, 
        { email: { $regex: new RegExp(`^${username.trim()}$`, 'i') } }
      ]
    };
    const user = await User.findOne(query);

    if (!user || user.password !== password) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const userObj = user.toObject();
    if (!userObj.role) userObj.role = 'Member';
    return res.json(userObj);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/admin/credentials', async (req, res) => {
  try {
    const admin = await User.findOne({ role: 'Admin' });
    res.json(admin ? { email: admin.email, password: admin.password } : { email: 'admin@renza.com', password: 'admin123' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/admin/credentials', async (req, res) => {
  try {
    const { email, password } = req.body;
    let admin = await User.findOne({ role: 'Admin' });
    
    if (admin) {
      admin.email = email;
      admin.username = email;
      admin.password = password;
      await admin.save();
    } else {
      admin = await User.create({ name: 'Master Admin', role: 'Admin', email, username: email, password, memberType: 'System Administrator' });
    }
    res.json(admin);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ==========================================
// 2. CASCADING DELETES
// ==========================================
router.delete('/clients/:id', async (req, res) => {
  try {
    const client = await Client.findById(req.params.id);
    if (client) {
      await ClientTask.deleteMany({ $or: [{ client: client.name }, { client: client.companyName }] });
      await Client.findByIdAndDelete(req.params.id);
    }
    res.json({ msg: 'Client and all associated tasks deleted' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ==========================================
// 3. GENERIC CRUD FACTORY 
// ==========================================
const registerRoute = (path, model) => {
  
  // GET ALL
  router.get(`/${path}`, async (req, res) => {
    try {
      res.json(await model.find().sort({ createdAt: 1 }));
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });
  
  // GET ONE
  router.get(`/${path}/:id`, async (req, res) => {
    try {
      const item = await model.findById(req.params.id);
      if (!item) return res.status(404).json({ message: "Not found" });
      res.json(item);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });
  
  // CREATE (POST) - Removed the success console.log here!
  router.post(`/${path}`, async (req, res) => {
    try {
      const item = await model.create(req.body);
      res.status(201).json(item);
    } catch (err) {
      console.error(`❌ [${path.toUpperCase()}] SAVE FAILED:`, err.message);
      res.status(500).json({ error: err.message });
    }
  });
  
  // UPDATE (PUT)
  router.put(`/${path}/:id`, async (req, res) => {
    try {
      const updatedItem = await model.findByIdAndUpdate(req.params.id, { $set: req.body }, { returnDocument: 'after' });
      res.json(updatedItem);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // DELETE
  router.delete(`/${path}/:id`, async (req, res) => { 
    try {
      const deletedItem = await model.findByIdAndDelete(req.params.id); 
      if (!deletedItem) return res.status(404).json({ error: `Not found` });
      res.json({ msg: 'Deleted', deletedItem }); 
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });
};

// REGISTER ALL COLLECTIONS
registerRoute('users', User);
registerRoute('clients', Client);
registerRoute('teams', Team);
registerRoute('tasks', Task);
registerRoute('clienttasks', ClientTask);
registerRoute('messages', Message);

module.exports = router;
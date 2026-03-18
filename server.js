const express = require('express');
const cors = require('cors');
const path = require('path');
const crypto = require('crypto');
const { initDb, getAvailableCars, bookCar, registerUser, getUserByUsername } = require('./db');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Helper for hashing
function hashPassword(password) {
    return crypto.createHash('sha256').update(password).digest('hex');
}

// API Endpoints
app.get('/api/cars', async (req, res) => {
    try {
        const cars = await getAvailableCars();
        res.json(cars);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.post('/api/book', async (req, res) => {
    const { id, username, duration, unit } = req.body;
    if (!id || !username || !duration || !unit) return res.status(400).json({ error: 'All fields required' });

    try {
        const result = await bookCar(id, username, duration, unit);
        if (result.changes > 0) {
            res.json({ success: true, message: 'Car booked successfully!', bookedUntil: result.bookedUntil });
        } else {
            res.status(404).json({ success: false, message: 'Car not found or already booked' });
        }
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.get('/api/my-bookings', async (req, res) => {
    const { username } = req.query;
    if (!username) return res.status(400).json({ error: 'Username required' });

    try {
        const bookings = await require('./db').getMyBookings(username);
        res.json(bookings);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.post('/api/seed', async (req, res) => {
    const { lat, lng } = req.body;
    if (!lat || !lng) return res.status(400).json({ error: 'Lat/Lng required' });

    try {
        await require('./db').seedCarsNear(lat, lng);
        res.json({ success: true, message: 'Cars spawned near you!' });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Auth Endpoints
app.post('/api/register', async (req, res) => {
    const { username, password } = req.body;
    if (!username || !password) return res.status(400).json({ error: 'Username and password required' });

    try {
        const hashedPassword = hashPassword(password);
        await registerUser(username, hashedPassword);
        res.json({ success: true, message: 'User registered' });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.post('/api/login', async (req, res) => {
    const { username, password } = req.body;
    if (!username || !password) return res.status(400).json({ error: 'Username and password required' });

    try {
        const user = await getUserByUsername(username);
        if (user && hashPassword(password) === user.password) {
            res.json({ success: true, token: 'fake-jwt-token-' + user.id, username: user.username });
        } else {
            res.status(401).json({ success: false, message: 'Invalid credentials' });
        }
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.post('/api/change-password', async (req, res) => {
    const { username, oldPassword, newPassword } = req.body;
    if (!username || !oldPassword || !newPassword) return res.status(400).json({ error: 'All fields required' });

    try {
        const user = await getUserByUsername(username);
        if (user && hashPassword(oldPassword) === user.password) {
            const hashedNewPassword = hashPassword(newPassword);
            await require('./db').updatePassword(username, hashedNewPassword);
            res.json({ success: true, message: 'Password updated' });
        } else {
            res.status(401).json({ success: false, message: 'Invalid old password' });
        }
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Start server
initDb().then(() => {
    app.listen(PORT, () => {
        console.log(`Server running at http://localhost:${PORT}`);
    });
}).catch(err => {
    console.error('Failed to initialize database:', err);
});

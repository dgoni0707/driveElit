const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const dbPath = path.resolve(__dirname, 'database.sqlite');
const db = new sqlite3.Database(dbPath);

const initDb = () => {
    return new Promise((resolve, reject) => {
        db.serialize(() => {
            db.run(`CREATE TABLE IF NOT EXISTS cars (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                brand TEXT,
                model TEXT,
                price_day REAL,
                price_week REAL,
                price_month REAL,
                lat REAL,
                lng REAL,
                booked INTEGER DEFAULT 0,
                booked_until TEXT,
                booked_by_user TEXT
            )`, (err) => {
                if (err) return reject(err);
                console.log('Cars table ready');
                
                // Migration: check if columns exist (for safety)
                db.all("PRAGMA table_info(cars)", (err, rows) => {
                    if (err) return reject(err);
                    const columns = rows.map(r => r.name);
                    
                    // Rename name to brand if needed
                    if (columns.includes('name') && !columns.includes('brand')) {
                        db.run("ALTER TABLE cars RENAME COLUMN name TO brand");
                    }
                    
                    if (!columns.includes('booked')) {
                        db.run("ALTER TABLE cars ADD COLUMN booked INTEGER DEFAULT 0");
                    }
                    if (!columns.includes('booked_until')) {
                        db.run("ALTER TABLE cars ADD COLUMN booked_until TEXT");
                    }
                    if (!columns.includes('booked_by_user')) {
                        db.run("ALTER TABLE cars ADD COLUMN booked_by_user TEXT");
                    }
                });

                db.run(`CREATE TABLE IF NOT EXISTS users (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    username TEXT UNIQUE,
                    password TEXT
                )`, (err) => {
                    if (err) return reject(err);
                    
                    db.get("SELECT COUNT(*) as count FROM cars", (err, row) => {
                        if (err) return reject(err);
                        if (row.count === 0) {
                            const stmt = db.prepare("INSERT INTO cars (brand, model, lat, lng, price_day, price_week, price_month) VALUES (?, ?, ?, ?, ?, ?, ?)");
                            const dummyCars = [
                                ['BMW', 'X5', 43.238, 76.889, 50, 300, 1000],
                                ['Mercedes', 'E-Class', 43.240, 76.892, 45, 280, 950],
                                ['Audi', 'A6', 43.235, 76.885, 40, 250, 850],
                                ['Tesla', 'Model 3', 43.242, 76.895, 60, 350, 1200],
                                ['Toyota', 'Camry', 43.230, 76.900, 30, 180, 600]
                            ];
                            dummyCars.forEach(car => stmt.run(car));
                            stmt.finalize();
                            console.log("Database initialized with dummy data.");
                        }
                        resolve();
                    });
                });
            });
        });
    });
};

const getAvailableCars = () => {
    return new Promise((resolve, reject) => {
        const now = new Date().toISOString();
        db.all("SELECT * FROM cars WHERE booked = 0 OR (booked = 1 AND booked_until < ?)", [now], (err, rows) => {
            if (err) return reject(err);
            resolve(rows);
        });
    });
};

const bookCar = (id, username, duration, unit) => {
    return new Promise((resolve, reject) => {
        let endDate = new Date();
        if (unit === 'month') {
            endDate.setMonth(endDate.getMonth() + duration);
        } else { // Default to day
            endDate.setDate(endDate.getDate() + duration);
        }
        const bookedUntil = endDate.toISOString();

        db.run("UPDATE cars SET booked = 1, booked_until = ?, booked_by_user = ? WHERE id = ? AND (booked = 0 OR booked_until < ?)", 
            [bookedUntil, username, id, new Date().toISOString()], function(err) {
            if (err) return reject(err);
            resolve({ changes: this.changes, bookedUntil });
        });
    });
};

const getMyBookings = (username) => {
    return new Promise((resolve, reject) => {
        const now = new Date().toISOString();
        db.all("SELECT * FROM cars WHERE booked_by_user = ? AND (booked_until > ? OR booked_until IS NULL)", 
            [username, now], (err, rows) => {
            if (err) return reject(err);
            resolve(rows);
        });
    });
};

const seedCarsNear = (lat, lng) => {
    return new Promise((resolve, reject) => {
        db.serialize(() => {
            // Delete existing available cars to "respawn" them near user
            db.run("DELETE FROM cars WHERE status = 'available'", (err) => {
                if (err) return reject(err);

                const stmt = db.prepare("INSERT INTO cars (brand, model, lat, lng, price_day, price_week, price_month) VALUES (?, ?, ?, ?, ?, ?, ?)");
                
                // Random offsets to spread cars around the user (within ~1-3km)
                const dummyData = [
                    ['BMW', 'M4', lat + 0.005, lng + 0.005, 70, 450, 1500],
                    ['Mercedes', 'C63', lat - 0.004, lng + 0.008, 65, 420, 1400],
                    ['Porsche', '911', lat + 0.010, lng - 0.003, 120, 750, 2500],
                    ['Tesla', 'Model Y', lat - 0.007, lng - 0.006, 55, 350, 1200],
                    ['Lexus', 'IS', lat + 0.002, lng - 0.009, 40, 260, 900]
                ];

                dummyData.forEach(car => stmt.run(car));
                stmt.finalize();
                resolve();
            });
        });
    });
};

const registerUser = (username, password) => {
    return new Promise((resolve, reject) => {
        db.run("INSERT INTO users (username, password) VALUES (?, ?)", [username, password], function(err) {
            if (err) {
                if (err.message.includes('UNIQUE constraint failed')) {
                    return reject(new Error('Username already exists'));
                }
                return reject(err);
            }
            resolve({ id: this.lastID });
        });
    });
};

const getUserByUsername = (username) => {
    return new Promise((resolve, reject) => {
        db.get("SELECT * FROM users WHERE username = ?", [username], (err, row) => {
            if (err) return reject(err);
            resolve(row);
        });
    });
};

const updatePassword = (username, newPassword) => {
    return new Promise((resolve, reject) => {
        db.run("UPDATE users SET password = ? WHERE username = ?", [newPassword, username], function(err) {
            if (err) return reject(err);
            resolve({ changes: this.changes });
        });
    });
};

module.exports = { initDb, getAvailableCars, bookCar, getMyBookings, seedCarsNear, registerUser, getUserByUsername, updatePassword };

let carMarkers = [];
let routingControl = null;
let currentUser = null;
let currentLang = 'ru';

const i18n = {
    ru: {
        profile_title: 'Профиль пользователя',
        language: 'Язык',
        theme: 'Тема',
        change_password: 'Смена пароля',
        save_changes: 'Сохранить изменения',
        logout: 'Выйти',
        booking_confirmed: 'Бронирование подтверждено! Рисуем маршрут...',
        welcome: 'Привет, ',
        locating: 'Определяем местоположение...',
        login_title: 'С возвращением',
        register_title: 'Создать аккаунт',
        password_updated: 'Пароль обновлен!',
        select_duration: 'Выберите длительность',
        days: 'Дней',
        months: 'Месяцев',
        active_bookings: 'Ваши бронирования',
        time_left: 'Осталось: '
    },
    en: {
        profile_title: 'User Profile',
        language: 'Language',
        theme: 'Theme',
        change_password: 'Change Password',
        save_changes: 'Save Changes',
        logout: 'Logout',
        booking_confirmed: 'Booking confirmed! Drawing route...',
        welcome: 'Hello, ',
        locating: 'Locating you...',
        login_title: 'Welcome Back',
        register_title: 'Create Account',
        password_updated: 'Password updated!',
        select_duration: 'Select Duration',
        days: 'Days',
        months: 'Months',
        active_bookings: 'Active Bookings',
        time_left: 'Time Left: '
    }
};

// Auth Logic
async function checkAuth() {
    const savedUser = localStorage.getItem('driveElite_user');
    if (savedUser) {
        currentUser = JSON.parse(savedUser);
        document.getElementById('auth-overlay').classList.add('hidden');
        document.getElementById('logout-btn').classList.remove('hidden');
        document.getElementById('profile-btn').classList.remove('hidden');
        document.getElementById('profile-username').textContent = `@${currentUser.username}`;
        updateUI();
        initGeolocation();
        fetchMyBookings();
    } else {
        document.getElementById('auth-overlay').classList.remove('hidden');
    }
}

function updateUI() {
    const t = i18n[currentLang];
    document.querySelectorAll('[data-i18n]').forEach(el => {
        const key = el.getAttribute('data-i18n');
        if (t[key]) el.textContent = t[key];
    });
    
    if (currentUser) {
        document.getElementById('user-status').textContent = `${t.welcome}${currentUser.username}`;
    } else {
        document.getElementById('user-status').textContent = t.locating;
    }
}

// Geolocation wrapper
function initGeolocation() {
    if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
            (pos) => {
                initMap(pos.coords.latitude, pos.coords.longitude);
            },
            (err) => {
                console.error("Geolocation error:", err);
                initMap(43.2389, 76.8897);
                document.getElementById('user-status').textContent = `Hello, ${currentUser.username} (Default Location)`;
            }
        );
    } else {
        initMap(43.2389, 76.8897);
    }
}

// Initialize Map
function initMap(lat, lng) {
    map = L.map('map', {
        zoomControl: false,
        attributionControl: false
    }).setView([lat, lng], 14);

    // Dark Mode Tiles (CartoDB Dark Matter)
    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
        maxZoom: 19
    }).addTo(map);

    // User Marker
    const userIcon = L.divIcon({
        className: 'user-marker',
        iconSize: [20, 20],
        iconAnchor: [10, 10]
    });
    L.marker([lat, lng], { icon: userIcon }).addTo(map);
    
    document.getElementById('user-status').textContent = 'Location confirmed';
    userCoords = { lat, lng };

    seedCarsNearMe(lat, lng);
}

// Seed Cars Near User
async function seedCarsNearMe(lat, lng) {
    try {
        await fetch('/api/seed', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ lat, lng })
        });
        fetchCars(); // Refresh markers
    } catch (err) {
        console.error("Failed to seed cars:", err);
    }
}

// This initial geolocation block is now redundant as checkAuth() will handle it.
// It's commented out to avoid duplicate execution and ensure auth flow.
/*
// Get User Location
if (navigator.geolocation) {
    navigator.geolocation.getCurrentPosition(
        (pos) => {
            initMap(pos.coords.latitude, pos.coords.longitude);
        },
        (err) => {
            console.error("Geolocation error:", err);
            // Default to Almaty if geolocation fails or is blocked
            initMap(43.2389, 76.8897);
            document.getElementById('user-status').textContent = 'Using default location';
        }
    );
} else {
    initMap(43.2389, 76.8897);
}
*/

// Auth handling logic: Call checkAuth() to initialize the application flow
checkAuth();

// Fetch Cars from API
async function fetchCars() {
    try {
        const res = await fetch('/api/cars');
        const cars = await res.json();
        
        // Clear existing markers
        carMarkers.forEach(m => map.removeLayer(m));
        carMarkers = [];

        cars.forEach(car => {
            const carIcon = L.divIcon({
                className: 'car-marker',
                iconSize: [30, 30],
                iconAnchor: [15, 30]
            });

            const marker = L.marker([car.lat, car.lng], { icon: carIcon }).addTo(map);
            marker.on('click', () => showCarDetails(car));
            carMarkers.push(marker);
        });
    } catch (err) {
        console.error("Failed to fetch cars:", err);
    }
}

// Show Car Panel
function showCarDetails(car) {
    currentCar = car;
    document.getElementById('car-title').textContent = car.brand;
    document.getElementById('car-model').textContent = car.model;
    document.getElementById('price-day').textContent = `$${car.price_day}`;
    document.getElementById('price-week').textContent = `$${car.price_week}`;
    document.getElementById('price-month').textContent = `$${car.price_month}`;
    
    const panel = document.getElementById('car-panel');
    panel.classList.remove('hidden');

    // Smoothly pan to car
    map.flyTo([car.lat, car.lng], 15, { duration: 1 });
}

// Close Panel
document.querySelector('.close-btn').onclick = () => {
    document.getElementById('car-panel').classList.add('hidden');
};

// Booking Action
document.getElementById('book-btn').onclick = async () => {
    if (!currentCar || !currentUser) return;

    const duration = parseInt(document.getElementById('booking-duration').value);
    const unit = document.getElementById('booking-unit').value;

    try {
        const res = await fetch('/api/book', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ 
                id: currentCar.id, 
                username: currentUser.username,
                duration,
                unit
            })
        });
        const data = await res.json();
        if (data.success) {
            showNotification(i18n[currentLang].booking_confirmed);
            document.getElementById('car-panel').classList.add('hidden'); // Changed from car-details to car-panel to match existing HTML
            drawRoute(currentCar.lat, currentCar.lng);
            fetchMyBookings();
        } else {
            alert(data.message);
        }
    } catch (err) {
        console.error("Booking error:", err);
    }
};

async function fetchMyBookings() {
    if (!currentUser) return;
    try {
        const res = await fetch(`/api/my-bookings?username=${currentUser.username}`);
        const bookings = await res.json();
        updateBookingsUI(bookings);
    } catch (err) {
        console.error("Fetch bookings error:", err);
    }
}

let activeTimers = [];
function updateBookingsUI(bookings) {
    const list = document.getElementById('bookings-list');
    const win = document.getElementById('status-window');
    
    // Clear old timers
    activeTimers.forEach(t => clearInterval(t));
    activeTimers = [];

    if (bookings.length === 0) {
        win.classList.add('hidden');
        return;
    }

    win.classList.remove('hidden');
    list.innerHTML = '';

    bookings.forEach(b => {
        const item = document.createElement('div');
        item.className = 'booking-item';
        item.innerHTML = `
            <div class="car-name">${b.brand} ${b.model}</div>
            <div class="timer" id="timer-${b.id}">--:--:--</div>
        `;
        list.appendChild(item);

        const timerEl = document.getElementById(`timer-${b.id}`);
        const interval = setInterval(() => {
            const now = new Date().getTime();
            const end = new Date(b.booked_until).getTime();
            const diff = end - now;

            if (diff <= 0) {
                timerEl.textContent = "Expired";
                clearInterval(interval);
            } else {
                const days = Math.floor(diff / (1000 * 60 * 60 * 24));
                const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
                const mins = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
                const secs = Math.floor((diff % (1000 * 60)) / 1000);
                timerEl.textContent = `${days}d ${hours}h ${mins}m ${secs}s`;
            }
        }, 1000);
        activeTimers.push(interval);
    });
}

// Draw Route from User to Car
function drawRoute(destLat, destLng) {
    if (routingControl) {
        map.removeControl(routingControl);
    }

    routingControl = L.Routing.control({
        waypoints: [
            L.latLng(userCoords.lat, userCoords.lng),
            L.latLng(destLat, destLng)
        ],
        lineOptions: {
            styles: [{ color: '#00f2ff', weight: 6, opacity: 0.8 }]
        },
        createMarker: function() { return null; }, // Hide default markers
        addWaypoints: false,
        draggableWaypoints: false,
        fitSelectedRoutes: true,
        show: false // Hide text instructions
    }).addTo(map);
}

function showNotification(msg) {
    const note = document.getElementById('notification');
    note.textContent = msg;
    note.classList.remove('hidden');
    setTimeout(() => note.classList.add('hidden'), 4000);
}

// Auth UI Handlers
let isLogin = true;
const tabLogin = document.getElementById('tab-login');
const tabRegister = document.getElementById('tab-register');
const authTitle = document.getElementById('auth-title');
const authSubmit = document.getElementById('auth-submit');
const authForm = document.getElementById('auth-form');
const authError = document.getElementById('auth-error');

tabLogin.onclick = () => {
    isLogin = true;
    tabLogin.classList.add('active');
    tabRegister.classList.remove('active');
    authTitle.textContent = 'Welcome Back';
    authSubmit.textContent = 'Sign In';
    authError.classList.add('hidden');
};

tabRegister.onclick = () => {
    isLogin = false;
    tabRegister.classList.add('active');
    tabLogin.classList.remove('active');
    authTitle.textContent = 'Create Account';
    authSubmit.textContent = 'Register';
    authError.classList.add('hidden');
};

authForm.onsubmit = async (e) => {
    e.preventDefault();
    const username = document.getElementById('username').value;
    const password = document.getElementById('password').value;
    const endpoint = isLogin ? '/api/login' : '/api/register';

    try {
        const res = await fetch(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, password })
        });
        const data = await res.json();

        if (data.success) {
            if (isLogin) {
                localStorage.setItem('driveElite_user', JSON.stringify(data));
                checkAuth();
            } else {
                showNotification('Account created! Please login.');
                tabLogin.click();
            }
        } else {
            authError.textContent = data.message || data.error;
            authError.classList.remove('hidden');
        }
    } catch (err) {
        authError.textContent = 'Connection error';
        authError.classList.remove('hidden');
    }
};

document.getElementById('logout-btn').onclick = () => {
    localStorage.removeItem('driveElite_user');
    location.reload();
};

// Profile & Settings Handlers
const profilePanel = document.getElementById('profile-panel');
document.getElementById('profile-btn').onclick = () => {
    profilePanel.classList.toggle('hidden');
};

profilePanel.querySelector('.close-btn').onclick = () => {
    profilePanel.classList.add('hidden');
};

// Language Toggle
document.getElementById('lang-en').onclick = () => {
    currentLang = 'en';
    document.getElementById('lang-en').classList.add('active');
    document.getElementById('lang-ru').classList.remove('active');
    updateUI();
};

document.getElementById('lang-ru').onclick = () => {
    currentLang = 'ru';
    document.getElementById('lang-ru').classList.add('active');
    document.getElementById('lang-en').classList.remove('active');
    updateUI();
};

// Theme Toggle
document.getElementById('theme-light').onclick = () => {
    document.body.classList.add('light-theme');
    document.getElementById('theme-light').classList.add('active');
    document.getElementById('theme-dark').classList.remove('active');
    // Reload map tiles for light theme? Let's just keep dark tiles for premium feel or use OSM
};

document.getElementById('theme-dark').onclick = () => {
    document.body.classList.remove('light-theme');
    document.getElementById('theme-dark').classList.add('active');
    document.getElementById('theme-light').classList.remove('active');
};

// Password Change
document.getElementById('save-pass-btn').onclick = async () => {
    const oldPassword = document.getElementById('old-pass').value;
    const newPassword = document.getElementById('new-pass').value;

    if (!oldPassword || !newPassword) return;

    try {
        const res = await fetch('/api/change-password', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                username: currentUser.username,
                oldPassword,
                newPassword
            })
        });
        const data = await res.json();

        if (data.success) {
            showNotification(i18n[currentLang].password_updated);
            document.getElementById('old-pass').value = '';
            document.getElementById('new-pass').value = '';
        } else {
            alert(data.message);
        }
    } catch (err) {
        console.error(err);
    }
};

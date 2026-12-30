import { initChatbot } from './chat.js';
// The 3D background loads on its own, so the page still works without it. People who
// ask their device for less motion get a still picture instead (see css/story.css).
let galaxy = null;
if (matchMedia('(prefers-reduced-motion: reduce)').matches) document.body.classList.add('still');
else import('./galaxy.js').then(m => { galaxy = m; galaxy.setDark(isDarkMode); return m.firstPicture; }).then(() => document.body.classList.add('lit')).catch(err => {
    console.warn('3D scene not available:', err.message);
    document.body.classList.add('still');
});

// --- THEME DATA ---
const themes = {
    default: {
        p: '#00f2ff', s: '#a855f7', stars: [0xffffff, 0x00f2ff, 0xa855f7],
        font: "'Space Grotesk', sans-serif", radius: '12px', radiusSm: '6px',
        transform: 'none', style: 'normal', blur: '18px', spacing: 'normal'
    }
};

let currentBrand = 'default';
let isDarkMode = true;

// --- INITIALIZATION ---
document.addEventListener('DOMContentLoaded', () => {
    initTheme();
    initCursor();
    initScrollReveal();
    initInteraction();
    initChatbot();
    initForms();
    initCommandPalette();
    initClock();
    initScrollProgress();
    initProjectFilters();
});

// --- SESSION ANALYTICS DATA ---
const sessionData = {
    startTime: Date.now(),
    clicks: []
};

// --- PROJECT FILTERS ---
function initProjectFilters() {
    const btns = document.querySelectorAll('.filter-btn');
    const cards = document.querySelectorAll('#projects .project');
    const more = document.querySelector('.more-projects');

    btns.forEach(btn => {
        btn.addEventListener('click', () => {
            btns.forEach(b => { b.classList.toggle('active', b === btn); b.setAttribute('aria-pressed', b === btn); });

            const filter = btn.getAttribute('data-filter');

            cards.forEach(card => {
                card.hidden = filter !== 'all' && !card.dataset.tags.split(' ').includes(filter);
            });
            // The smaller projects open by themselves when the filter finds some there
            const found = more.querySelectorAll('.project:not([hidden])').length;
            more.hidden = !found;
            more.open = filter !== 'all' && found > 0;
            playSound('click');
        });
    });
}

// --- SCROLL PROGRESS ---
function initScrollProgress() {
    const bar = document.getElementById('scroll-progress');
    window.addEventListener('scroll', () => {
        const winScroll = document.body.scrollTop || document.documentElement.scrollTop;
        const height = document.documentElement.scrollHeight - document.documentElement.clientHeight;
        const scrolled = (winScroll / height) * 100;
        bar.style.width = scrolled + "%";
    });
}

// --- SYSTEM CLOCK ---
function initClock() {
    const timeEl = document.getElementById('local-time');
    const update = () => {
        const now = new Date();
        timeEl.innerText = now.toLocaleTimeString('en-ZA', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    };
    setInterval(update, 1000);
    update();
}

// --- COMMAND PALETTE ---
function initCommandPalette() {
    const cp = document.getElementById('command-palette');
    const input = document.getElementById('cp-input');
    const results = document.getElementById('cp-results');

    const commands = [
        { name: 'Go to Home', action: () => window.scrollTo({top: 0, behavior: 'smooth'}), key: 'H' },
        { name: 'View Projects', action: () => document.getElementById('projects').scrollIntoView({behavior: 'smooth'}), key: 'P' },
        { name: 'Skills & Tech Stack', action: () => document.getElementById('about').scrollIntoView({behavior: 'smooth'}), key: 'S' },
        { name: 'Contact Info', action: () => document.getElementById('contact').scrollIntoView({behavior: 'smooth'}), key: 'C' },
        { name: 'Toggle Theme Mode', action: () => document.getElementById('mode-toggle').click(), key: 'M' },
        { name: 'Download CV', action: () => window.open('Asemahle_Nkwali_IT_CV.pdf', '_blank'), key: 'D' }
    ];

    window.addEventListener('keydown', (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
            e.preventDefault();
            cp.classList.add('open');
            input.focus();
        }
        if (e.key === 'Escape') cp.classList.remove('open');
    });

    input.addEventListener('input', () => {
        const query = input.value.toLowerCase();
        results.innerHTML = '';
        const filtered = commands.filter(c => c.name.toLowerCase().includes(query));
        filtered.forEach(c => {
            const div = document.createElement('div');
            div.className = 'cp-item';
            div.innerHTML = `<span>${c.name}</span> <span class="cp-shortcut">${c.key}</span>`;
            div.onclick = () => { c.action(); cp.classList.remove('open'); input.value = ''; };
            results.appendChild(div);
        });
    });

    input.dispatchEvent(new Event('input'));
}

// --- THEME ENGINE ---
function initTheme() {
    const modeToggle = document.getElementById('mode-toggle');

    modeToggle.addEventListener('click', () => {
        isDarkMode = !isDarkMode;
        modeToggle.innerText = isDarkMode ? '☀' : '☾';
        applyTheme();
    });

    const hour = new Date().getHours();
    if (hour >= 6 && hour < 18) {
        isDarkMode = false;
        modeToggle.innerText = '☾';
    }
    applyTheme();
}

function applyTheme() {
    const theme = themes[currentBrand];
    const target = document.body.style;
    document.body.setAttribute('data-brand', currentBrand);
    document.body.setAttribute('data-profile', 'terminal');

    target.setProperty('--font-primary', theme.font);
    target.setProperty('--border-radius-lg', theme.radius);
    target.setProperty('--border-radius-sm', theme.radiusSm);
    target.setProperty('--heading-transform', theme.transform);
    target.setProperty('--heading-style', theme.style);
    target.setProperty('--glass-blur', theme.blur);
    target.setProperty('--letter-spacing', theme.spacing);

    if (isDarkMode) {
        target.setProperty('--primary', '#6fd6e6');
        target.setProperty('--secondary', '#ffc878');
        target.setProperty('--accent-color', '#ffc878');
        target.setProperty('--text-main', '#f6efe2');
        target.setProperty('--text-muted', '#bcc8cc');
        target.setProperty('--glass-bg', 'rgba(10, 23, 29, 0.93)');
        target.setProperty('--bg-gradient', 'radial-gradient(circle at center, #06050b 0%, #000000 100%)');
        target.setProperty('--bg-panel', 'rgba(10, 23, 29, 0.93)');
        target.setProperty('--btn-text-hover', '#000000');
        target.setProperty('--btn-shadow', '0 6px 20px rgba(0, 0, 0, 0.35)');
        target.setProperty('--input-bg', 'rgba(0, 0, 0, 0.45)');
    } else {
        target.setProperty('--primary', '#0c6675');
        target.setProperty('--secondary', '#a05a10');
        target.setProperty('--accent-color', '#0c6675');
        target.setProperty('--text-main', '#0f172a');
        target.setProperty('--text-muted', '#475569');
        target.setProperty('--glass-bg', 'rgba(255, 255, 255, 0.93)');
        target.setProperty('--bg-gradient', 'radial-gradient(circle at center, #f8fafc 0%, #e2e8f0 100%)');
        target.setProperty('--bg-panel', 'rgba(255, 255, 255, 0.93)');
        target.setProperty('--btn-text-hover', '#ffffff');
        target.setProperty('--btn-shadow', '0 4px 12px rgba(2, 132, 199, 0.3)');
        target.setProperty('--input-bg', 'rgba(240, 244, 248, 0.95)');
    }

    document.body.classList.toggle('light', !isDarkMode);
    galaxy?.setDark(isDarkMode);
}

// --- CURSOR ---
function initCursor() {
    const dot = document.querySelector('[data-cursor-dot]');
    const outline = document.querySelector('[data-cursor-outline]');
    if (!dot || !outline) return;

    dot.setAttribute('aria-hidden', 'true');
    outline.setAttribute('aria-hidden', 'true');

    window.addEventListener('mousemove', (e) => {
        dot.style.left = `${e.clientX}px`;
        dot.style.top = `${e.clientY}px`;
        outline.animate({ left: `${e.clientX}px`, top: `${e.clientY}px` }, { duration: 400, fill: "forwards" });
    });

    const interactive = document.querySelectorAll('a, button, input, textarea, .card');
    interactive.forEach(el => {
        el.addEventListener('mouseenter', () => document.body.classList.add('hovering'));
        el.addEventListener('mouseleave', () => document.body.classList.remove('hovering'));
    });
}

// --- 3D OBJECTS IN EDUCATION: loaded when the reader gets close ---
const education = document.getElementById('education');
if (education) new IntersectionObserver((list, watch) => {
    if (!list.some(e => e.isIntersecting)) return;
    watch.disconnect();
    import('./training.js').catch(e => { console.warn('Education objects not available:', e.message); education.classList.add('no-objects'); });
}, { rootMargin: '1200px' }).observe(education);

// --- SCROLL REVEAL ---
function initScrollReveal() {
    const revealElements = document.querySelectorAll('.reveal');
    const observer = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if(entry.isIntersecting) entry.target.classList.add('active');
        });
    }, { threshold: 0.1, rootMargin: "0px 0px -40px 0px" });

    revealElements.forEach(el => observer.observe(el));
}

// --- INTERACTION ---
function initInteraction() {
    const logo = document.querySelector('.logo');
    if (logo) {
        logo.style.cursor = 'pointer';
        logo.addEventListener('click', () => {
            window.scrollTo({ top: 0, behavior: 'smooth' });
        });
    }

    const profileImg = document.querySelector('.profile-photo');
    if (profileImg) {
        profileImg.addEventListener('mouseenter', () => document.body.classList.add('scanning'));
        profileImg.addEventListener('mouseleave', () => document.body.classList.remove('scanning'));
    }

    // 3D Tilt on Cards
    const cards = document.querySelectorAll('.card:not(.more-projects)');
    cards.forEach(card => {
        card.addEventListener('mousemove', (e) => {
            const rect = card.getBoundingClientRect();
            const x = e.clientX - rect.left;
            const y = e.clientY - rect.top;
            const centerX = rect.width / 2;
            const centerY = rect.height / 2;
            const rotateX = ((y - centerY) / centerY) * -4;
            const rotateY = ((x - centerX) / centerX) * 4;
            card.style.transform = `perspective(1000px) rotateX(${rotateX}deg) rotateY(${rotateY}deg) scale3d(1.015, 1.015, 1.015)`;
        });
        card.addEventListener('mouseleave', () => {
            card.style.transform = 'perspective(1000px) rotateX(0) rotateY(0) scale3d(1, 1, 1)';
        });
    });

    // Magnet style hover on buttons
    document.querySelectorAll('.btn').forEach(btn => {
        btn.addEventListener('mousemove', (e) => {
            const rect = btn.getBoundingClientRect();
            const x = e.clientX - rect.left - rect.width / 2;
            const y = e.clientY - rect.top - rect.height / 2;
            btn.style.transform = `translate(${x * 0.25}px, ${y * 0.25}px)`;
        });
        btn.addEventListener('mouseleave', () => {
            btn.style.transform = 'translate(0, 0)';
        });
    });

    // Warp speed toggle & smooth scroll flow
    const warpBtn = document.getElementById('warpBtn');
    if (warpBtn) {
        warpBtn.addEventListener('click', (e) => {
            e.preventDefault();
            // 1. Engage high warp speed
            galaxy?.setTargetSpeed(5);
            
            // 2. Smoothly scroll to projects section
            const targetSection = document.getElementById('projects');
            if (targetSection) {
                targetSection.scrollIntoView({ behavior: 'smooth' });
            }
            
            // 3. Decelerate back to normal speed after scroll finishes (1.2 seconds)
            setTimeout(() => {
                galaxy?.setTargetSpeed(1);
            }, 1200);
            playSound('click');
        });
    }

    // Phone menu
    const menuButton = document.getElementById('hamburger-btn'), menu = document.querySelector('.nav-links');
    if (menuButton && menu) {
        const show = open => {
            menu.classList.toggle('active', open);
            menuButton.textContent = open ? '✕' : '☰';
            menuButton.setAttribute('aria-expanded', open);
            menuButton.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
        };
        menuButton.addEventListener('click', () => show(!menu.classList.contains('active')));
        menu.querySelectorAll('a').forEach(link => link.addEventListener('click', () => show(false)));
        document.addEventListener('click', e => { if (!e.target.closest('nav')) show(false); });
        document.addEventListener('keydown', e => { if (e.key === 'Escape' && menu.classList.contains('active')) { show(false); menuButton.focus(); } });
    }
}

// --- AUDIO FEEDBACK ---
const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
function playSound(type) {
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain); gain.connect(audioCtx.destination);

    if (type === 'hover') {
        osc.type = 'sine'; osc.frequency.setValueAtTime(420, now);
        osc.frequency.exponentialRampToValueAtTime(620, now + 0.08);
        gain.gain.setValueAtTime(0.008, now); gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
        osc.start(); osc.stop(now + 0.08);
    } else if (type === 'click') {
        osc.type = 'triangle'; osc.frequency.setValueAtTime(320, now);
        osc.frequency.exponentialRampToValueAtTime(120, now + 0.12);
        gain.gain.setValueAtTime(0.04, now); gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
        osc.start(); osc.stop(now + 0.12);
    }
}

// --- FORMS ---
function initForms() {
    const form = document.querySelector('.contact-form');
    const btn = form.querySelector('button');

    btn.addEventListener('click', () => {
        const name = document.getElementById('from_name').value;
        const email = document.getElementById('from_email').value;
        const message = document.getElementById('message').value;

        if(!name || !email || !message) return alert("Please fill in required fields.");

        btn.innerText = "Sending...";
        btn.disabled = true;

        const duration = Math.floor((Date.now() - sessionData.startTime) / 1000);
        const templateParams = {
            from_name: name,
            from_email: email,
            reply_to: email,
            message: message
        };

        const failed = () => Promise.reject(new Error('The email helper did not load'));
        window.emailjs?.init("wZ2bF3cSKuEfDbcsu");
        (window.emailjs ? emailjs.send('service_07w6w6d', 'template_dpzjmqc', templateParams) : failed())
            .then(() => {
                btn.innerText = "Message sent";
                form.reset();
                setTimeout(() => { btn.innerText = "Send Message"; btn.disabled = false; }, 3000);
            })
            .catch((err) => {
                console.error("EmailJS Error:", err);
                btn.innerText = "Not sent. Please email me";
                btn.style.background = "#b3261e"; btn.style.color = "#fff";
                setTimeout(() => { btn.innerText = "Send Message"; btn.disabled = false; btn.style.background = btn.style.color = ""; }, 5000);
            });
    });
}

// --- PRELOADER ---

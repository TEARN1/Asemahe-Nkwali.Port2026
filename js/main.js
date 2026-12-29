import { setGalaxyState, updateStarColors, rebuildShapes, setTargetSpeed, getTargetSpeed, takeScreenshot } from './galaxy.js';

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
    emailjs.init("wZ2bF3cSKuEfDbcsu"); // Initialize with your key
    initTheme();
    initCursor();
    initScrollReveal();
    initInteraction();
    initChatbot();
    initForms();
    initPreloader();
    initCommandPalette();
    initClock();
    initScrollProgress();
    initExpTimer();
    initProjectFilters();
    initHeroLog();
});

// --- SESSION ANALYTICS DATA ---
const sessionData = {
    startTime: Date.now(),
    clicks: []
};

// --- PROJECT FILTERS ---
function initProjectFilters() {
    const btns = document.querySelectorAll('.filter-btn');
    const cards = document.querySelectorAll('.project-card-container');

    btns.forEach(btn => {
        btn.addEventListener('click', () => {
            btns.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');

            const filter = btn.getAttribute('data-filter');

            cards.forEach(card => {
                const tags = card.getAttribute('data-tags') || '';
                if(filter === 'all' || tags.includes(filter)) {
                    card.style.display = 'block';
                } else {
                    card.style.display = 'none';
                }
            });
            playSound('click');
        });
    });
}

// --- EXPERIENCE TIMER ---
function initExpTimer() {
    const timer = document.getElementById('exp-timer');
    const startDate = new Date('2024-05-01'); // May 2024
    const update = () => {
        const now = new Date();
        const diff = now - startDate;
        const days = Math.floor(diff / (1000 * 60 * 60 * 24));
        const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
        const mins = Math.floor((diff / (1000 * 60)) % 60);
        const secs = Math.floor((diff / 1000) % 60);
        timer.innerText = `${days} DAYS | ${hours}h ${mins}m ${secs}s`;
    };
    setInterval(update, 1000);
    update();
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

// --- HERO LOG ---
function initHeroLog() {
    const log = document.getElementById('hero-log');
    if (!log) return;
    const messages = [
        "INITIALIZING ASEMAHLE.OS...",
        "LOADING LOGISTICS KERNEL...",
        "SYNCING MSD 365 MASTER DATA...",
        "ESTABLISHING FULL-STACK UPLINK...",
        "SYSTEM OPTIMIZED. WELCOME."
    ];
    let i = 0;
    const interval = setInterval(() => {
        log.innerText = messages[i];
        i++;
        if(i >= messages.length) clearInterval(interval);
    }, 900);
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
        { name: 'Download CV', action: () => window.print(), key: 'D' }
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
        target.setProperty('--primary', '#00f2ff');
        target.setProperty('--secondary', '#a855f7');
        target.setProperty('--accent-color', '#00f2ff');
        target.setProperty('--text-main', '#f8fafc');
        target.setProperty('--text-muted', '#94a3b8');
        target.setProperty('--glass-bg', 'rgba(13, 14, 28, 0.88)');
        target.setProperty('--bg-gradient', 'radial-gradient(circle at center, #06050b 0%, #000000 100%)');
        target.setProperty('--bg-panel', 'rgba(13, 14, 28, 0.88)');
        target.setProperty('--btn-text-hover', '#000000');
        target.setProperty('--btn-shadow', '0 0 28px rgba(0, 242, 255, 0.4)');
        target.setProperty('--input-bg', 'rgba(0, 0, 0, 0.45)');
    } else {
        target.setProperty('--primary', '#0284c7');
        target.setProperty('--secondary', '#7c3aed');
        target.setProperty('--accent-color', '#0284c7');
        target.setProperty('--text-main', '#0f172a');
        target.setProperty('--text-muted', '#475569');
        target.setProperty('--glass-bg', 'rgba(255, 255, 255, 0.93)');
        target.setProperty('--bg-gradient', 'radial-gradient(circle at center, #f8fafc 0%, #e2e8f0 100%)');
        target.setProperty('--bg-panel', 'rgba(255, 255, 255, 0.93)');
        target.setProperty('--btn-text-hover', '#ffffff');
        target.setProperty('--btn-shadow', '0 4px 12px rgba(2, 132, 199, 0.3)');
        target.setProperty('--input-bg', 'rgba(240, 244, 248, 0.95)');
    }

    setGalaxyState(currentBrand, isDarkMode);
    updateStarColors(isDarkMode ? theme.stars : [0xffffff, 0x0284c7, 0x7c3aed], isDarkMode);
    rebuildShapes(currentBrand, theme, isDarkMode);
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
    const cards = document.querySelectorAll('.card:not(.project-card-front):not(.project-card-back), .project-card-container');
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

    // Flip Cards
    document.querySelectorAll('.project-card-container').forEach(container => {
        container.addEventListener('click', (e) => {
            if(e.target.tagName === 'A' || e.target.classList.contains('preview-btn')) {
                // If it is the view repository button, navigate to the URL directly
                const url = container.getAttribute('data-url');
                if (url && url !== '#') {
                    window.open(url, '_blank', 'noopener,noreferrer');
                }
                return;
            }
            container.classList.toggle('flipped');
            playSound('click');
        });
    });

    // Warp speed toggle & smooth scroll flow
    const warpBtn = document.getElementById('warpBtn');
    if (warpBtn) {
        warpBtn.addEventListener('click', (e) => {
            e.preventDefault();
            // 1. Engage high warp speed
            setTargetSpeed(10.0);
            
            // 2. Smoothly scroll to projects section
            const targetSection = document.getElementById('projects');
            if (targetSection) {
                targetSection.scrollIntoView({ behavior: 'smooth' });
            }
            
            // 3. Decelerate back to normal speed after scroll finishes (1.2 seconds)
            setTimeout(() => {
                setTargetSpeed(0.2);
            }, 1200);
            playSound('click');
        });
    }

    // Hamburger Menu Mobile
    const hamburger = document.getElementById('hamburger-btn');
    const navLinks = document.querySelector('.nav-links');
    if (hamburger && navLinks) {
        hamburger.addEventListener('click', () => {
            navLinks.classList.toggle('active');
            hamburger.textContent = navLinks.classList.contains('active') ? '✕' : '☰';
        });
        // Close menu on click link
        navLinks.querySelectorAll('a').forEach(link => {
            link.addEventListener('click', () => {
                navLinks.classList.remove('active');
                hamburger.textContent = '☰';
            });
        });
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

// --- CHATBOT ---
function initChatbot() {
    const btn = document.getElementById('chatbot-btn');
    const win = document.getElementById('chat-window');
    const input = document.getElementById('chat-input');
    const send = document.getElementById('chat-send');
    const messages = document.getElementById('chat-messages');

    btn.addEventListener('click', () => win.classList.toggle('open'));
    document.getElementById('close-chat').addEventListener('click', () => win.classList.remove('open'));

    function addMsg(text, sender) {
        const div = document.createElement('div');
        div.className = `chat-msg ${sender}`; div.textContent = text;
        messages.appendChild(div); messages.scrollTop = messages.scrollHeight;
    }

    function handleChat() {
        const text = input.value.trim();
        if(!text) return;
        addMsg(text, 'user'); input.value = '';
        setTimeout(() => addMsg(getAIResponse(text), 'bot'), 400);
    }

    send.addEventListener('click', handleChat);
    input.addEventListener('keypress', (e) => e.key === 'Enter' && handleChat());
}

function getAIResponse(input) {
    const text = input.toLowerCase();
    if (text.includes('who') || text.includes('name')) return "I am Asemahle Nkwali's digital assistant. He is a Systems Architect, Full-Stack Developer, and GenAI Architect based in Johannesburg.";
    if (text.includes('skill') || text.includes('stack')) return "He specializes in React, Next.js, TypeScript, PostgreSQL, and Logistics Systems like MSD 365, Blue Yonder, and Outperform. He also builds custom 3D WebGL visualizations!";
    if (text.includes('contact') || text.includes('email')) return "You can reach him at asemahlenkwali@gmail.com or +27 68 820 3806. He worked at CCBSA until August 2026 and is available immediately.";
    if (text.includes('certification') || text.includes('cert')) return "Asemahle is certified in GenAI (WeThinkCode_), Data Engineering on Azure (Microsoft), and holds a National Certificate in Management (NQF 3).";
    if (text.includes('coke') || text.includes('coca-cola') || text.includes('bottle') || text.includes('picker')) return "At Coca-Cola, Asemahle built the CCBSA Pickers Accelerator and WMS/ERP scripts to recapture 6+ hours of capacity weekly and reduce decision latency by 40%.";
    if (text.includes('resident')) return "TheResident is a premier Next.js & TypeScript social ecosystem for vetting and verifying elite interactions with secure encrypted messaging.";
    if (text.includes('gruv')) return "The_Gruvs is an event ecosystem built with Node.js and WebSockets to enable real-time ticket sweeps and interactive group geolocations.";
    if (text.includes('erp') || text.includes('ase-system')) return "The ERP Ase System coordinates invoices, warehouse distribution orders, and master inventory scheduling across a secure SQL-backed platform.";
    if (text.includes('project') || text.includes('system') || text.includes('repo')) return "Some of his notable projects include TheResident, Nomimi AI, CCBSA Pickers Accelerator, ERP Ase, CyPee SIS, Mariclan Logistics, and Bull Game 2025.";
    if (text.includes('joke')) return "Why do programmers prefer dark mode? Because light attracts bugs.";
    return "I'm not sure about that, but you should check out his work reducing decision latency by 40% at CCBSA or his Nomimi AI project.";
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

        btn.innerText = "Transmitting...";
        btn.disabled = true;

        const duration = Math.floor((Date.now() - sessionData.startTime) / 1000);
        const templateParams = {
            from_name: name,
            from_email: email,
            reply_to: email,
            message: message
        };

        emailjs.send('service_07w6w6d', 'template_dpzjmqc', templateParams)
            .then(() => {
                btn.innerText = "Transmission Sent";
                form.reset();
                setTimeout(() => { btn.innerText = "Send Message"; btn.disabled = false; }, 3000);
            })
            .catch((err) => {
                console.error("EmailJS Error:", err);
                btn.innerText = "Transmission Failed";
                btn.style.background = "#ff0000";
                setTimeout(() => { btn.innerText = "Send Message"; btn.disabled = false; btn.style.background = ""; }, 3000);
            });
    });
}

// --- PRELOADER ---
function initPreloader() {
    window.addEventListener('load', () => {
        const preloader = document.getElementById('preloader');
        const bar = document.getElementById('progress-bar');
        if(bar) bar.style.width = '100%';
        setTimeout(() => {
            if (preloader) {
                preloader.style.opacity = '0';
                setTimeout(() => {
                    preloader.style.display = 'none';
                    document.body.classList.remove('locked');
                }, 800);
            }
        }, 1500);
    });
}

'use strict';

(() => {
  const root = document.documentElement;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const progressBar = document.getElementById('scroll-progress');
  const navLinks = Array.from(document.querySelectorAll('.nav-links a[href^="#"]'));
  const sections = navLinks
    .map((link) => document.querySelector(link.getAttribute('href')))
    .filter(Boolean);

  if (!reducedMotion && 'IntersectionObserver' in window) {
    root.classList.add('js-reveal');
    const targets = document.querySelectorAll('[data-reveal]');
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('in-view');
        observer.unobserve(entry.target);
      });
    }, { threshold: 0.14, rootMargin: '0px 0px -6% 0px' });

    targets.forEach((el) => observer.observe(el));
  }

  let ticking = false;
  function updateOnScroll() {
    ticking = false;
    const scrollTop = window.scrollY || document.documentElement.scrollTop || 0;
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    const ratio = Math.min(1, Math.max(0, scrollTop / maxScroll));

    if (progressBar) {
      progressBar.style.transform = `scaleX(${ratio.toFixed(4)})`;
    }

    if (!reducedMotion) {
      const heroShift = Math.min(48, scrollTop * 0.085);
      root.style.setProperty('--hero-shift', `${heroShift.toFixed(1)}px`);
    }

    if (sections.length) {
      let currentId = sections[0].id;
      const offset = window.innerHeight * 0.35;
      for (const sec of sections) {
        if (sec.getBoundingClientRect().top <= offset) {
          currentId = sec.id;
        }
      }
      navLinks.forEach((link) => {
        link.classList.toggle('active', link.getAttribute('href') === `#${currentId}`);
      });
    }
  }

  window.addEventListener('scroll', () => {
    if (ticking) return;
    ticking = true;
    window.requestAnimationFrame(updateOnScroll);
  }, { passive: true });
  updateOnScroll();

  const pingButton = document.getElementById('health-check-btn');
  const pingStatus = document.getElementById('health-check-status');
  if (pingButton && pingStatus) {
    pingButton.addEventListener('click', async () => {
      pingButton.disabled = true;
      pingStatus.textContent = 'Đang kiểm tra...';
      try {
        const start = performance.now();
        const res = await fetch('/health?format=json', { cache: 'no-store' });
        const data = await res.json();
        const ms = Math.max(1, Math.round(performance.now() - start));
        pingStatus.textContent = data && data.ok
          ? `Sora trực tuyến · ${ms}ms`
          : 'Không phản hồi';
      } catch {
        pingStatus.textContent = 'Không thể kết nối lúc này';
      } finally {
        pingButton.disabled = false;
      }
    });
  }
})();

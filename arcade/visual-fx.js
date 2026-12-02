/**
 * visual-fx.js
 * Sistema de Efectos Visuales e Interactividad Retro Game Night
 * - Animación DecryptedText (scramble effect adaptado de Portfolio Svelte)
 * - Sistema de Partículas Pixel Art (fondo temático Game Night)
 * - Efectos de interacción táctil arcade
 */

(function () {
  'use strict';

  const SCRAMBLE_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#*+~/';

  /**
   * Ejecuta el efecto DecryptedText en un elemento DOM
   * @param {HTMLElement} el - Elemento a animar
   * @param {Object} options - Parámetros de animación
   */
  function decryptElement(el, options = {}) {
    if (!el || el.dataset.isDecrypting === 'true') return;

    const originalText = el.dataset.originalText || el.textContent.trim();
    if (!el.dataset.originalText) {
      el.dataset.originalText = originalText;
    }

    const speed = options.speed || parseInt(el.dataset.decryptSpeed, 10) || 18;
    const chars = options.characters || SCRAMBLE_CHARS;

    el.dataset.isDecrypting = 'true';

    const len = originalText.length;
    let iteration = 0;
    // Revelar ágilmente para que dure entre 180ms y 320ms máx
    const stepReveal = Math.max(1, Math.ceil(len / 10));
    let revealedCount = 0;

    function getRandomChar() {
      return chars[Math.floor(Math.random() * chars.length)];
    }

    function renderScramble(revealed) {
      let result = '';
      for (let i = 0; i < len; i++) {
        const origChar = originalText[i];
        if (origChar === ' ' || origChar === '\n' || origChar === '\t') {
          result += origChar;
        } else if (i < revealed) {
          result += origChar;
        } else {
          result += getRandomChar();
        }
      }
      el.textContent = result;
    }

    const intervalId = setInterval(() => {
      if (revealedCount < len) {
        renderScramble(revealedCount);
        revealedCount += stepReveal;
        iteration++;
      } else {
        clearInterval(intervalId);
        el.textContent = originalText;
        el.dataset.isDecrypting = 'false';
      }
    }, speed);
  }

  /**
   * Inicializa DecryptedText en todos los elementos marcados con data-decrypt="true" o .decrypt-text
   */
  function initDecryptedText() {
    const targets = document.querySelectorAll('[data-decrypt="true"], .decrypt-text, .decrypt-title');

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const el = entry.target;
            if (!el.dataset.hasAnimatedOnce) {
              el.dataset.hasAnimatedOnce = 'true';
              const delay = parseInt(el.dataset.decryptDelay || '0', 10);
              setTimeout(() => decryptElement(el), delay);
            }
          }
        });
      },
      { threshold: 0.15 }
    );

    targets.forEach((el) => {
      if (!el.dataset.originalText) {
        el.dataset.originalText = el.textContent.trim();
      }

      // Solo descifrar al entrar en vista si tiene data-decrypt-on="view"
      if (el.dataset.decryptOn === 'view') {
        observer.observe(el);
      }

      // Re-trigger en mouseenter por defecto (idéntico al Portfolio Svelte)
      if (el.dataset.decryptHover !== 'false' && !el.dataset.hasHoverAttached) {
        el.dataset.hasHoverAttached = 'true';
        el.addEventListener('mouseenter', () => {
          decryptElement(el, { speed: 18 });
        });
      }
    });
  }

  /**
   * Sistema de Partículas Pixel Art de Fondo
   * Crea partículas cuadradas y estrellas de gemas flotantes con estética 8/16-bit
   */
  function initPixelBackground() {
    const canvas = document.getElementById('retro-particles-canvas');
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = 0;
    let height = 0;
    let particles = [];
    let animationFrameId = null;

    const COLORS = [
      'rgba(255, 42, 141, 0.7)',   // Rosa Neón
      'rgba(255, 230, 0, 0.75)',   // Amarillo Pixel
      'rgba(0, 240, 255, 0.7)',    // Cyan Neón
      'rgba(255, 255, 255, 0.85)',  // Blanco destello
      'rgba(192, 38, 211, 0.6)'    // Púrpura
    ];

    function resize() {
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
      createParticles();
    }

    function createParticles() {
      const count = Math.min(65, Math.floor((width * height) / 22000));
      particles = [];
      for (let i = 0; i < count; i++) {
        particles.push({
          x: Math.random() * width,
          y: Math.random() * height,
          size: Math.floor(Math.random() * 3 + 2) * 2, // 4px, 6px, 8px cuadrados
          speedY: -(Math.random() * 0.45 + 0.15),
          speedX: (Math.random() - 0.5) * 0.25,
          color: COLORS[Math.floor(Math.random() * COLORS.length)],
          opacity: Math.random() * 0.6 + 0.3,
          pulse: Math.random() * Math.PI,
          pulseSpeed: Math.random() * 0.04 + 0.02,
          isStar: Math.random() > 0.82
        });
      }
    }

    function drawPixelStar(cx, cy, size, color) {
      ctx.fillStyle = color;
      // Cruz pixel art (estrella)
      ctx.fillRect(cx - size, cy, size * 2 + 2, 2);
      ctx.fillRect(cx, cy - size, 2, size * 2 + 2);
      ctx.fillRect(cx - 1, cy - 1, 4, 4);
    }

    function render() {
      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.y += p.speedY;
        p.x += p.speedX;
        p.pulse += p.pulseSpeed;

        const currentOpacity = p.opacity * (0.6 + 0.4 * Math.sin(p.pulse));

        if (p.y < -20) {
          p.y = height + 10;
          p.x = Math.random() * width;
        }
        if (p.x < -20) p.x = width + 10;
        if (p.x > width + 20) p.x = -10;

        ctx.globalAlpha = Math.max(0.1, Math.min(1, currentOpacity));

        if (p.isStar) {
          drawPixelStar(Math.floor(p.x), Math.floor(p.y), p.size + 1, p.color);
        } else {
          ctx.fillStyle = p.color;
          ctx.fillRect(Math.floor(p.x), Math.floor(p.y), p.size, p.size);
        }
      }

      ctx.globalAlpha = 1.0;
      animationFrameId = requestAnimationFrame(render);
    }

    window.addEventListener('resize', resize, { passive: true });
    resize();
    render();

    // Pausar cuando la pestaña no esté visible para ahorrar GPU/CPU
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        if (animationFrameId) cancelAnimationFrame(animationFrameId);
      } else {
        render();
      }
    });
  }

  /**
   * ScrollSpy para sincronizar la clase 'active' de la navegación
   * en escritorio y cajón móvil según la sección visible
   */
  function initScrollSpy() {
    const sections = [
      { id: 'hero-section', link: '#hero-section' },
      { id: 'catalog-section', link: '#catalog-section' },
      { id: 'games-section', link: '#games-section' },
      { id: 'escrow-section', link: '#escrow-section' },
      { id: 'faq-section', link: '#faq-section' }
    ];

    const desktopLinks = document.querySelectorAll('#main-nav-desktop a');
    const mobileLinks = document.querySelectorAll('.mobile-nav-links a');

    function setActiveLink(activeHref) {
      desktopLinks.forEach(a => {
        if (a.getAttribute('href') === activeHref) {
          a.classList.add('active');
        } else {
          a.classList.remove('active');
        }
      });

      mobileLinks.forEach(a => {
        if (a.getAttribute('href') === activeHref) {
          a.classList.add('active');
        } else {
          a.classList.remove('active');
        }
      });
    }

    // Smooth scroll handler robusto con scrollIntoView
    function handleNavClick(e) {
      const href = this.getAttribute('href');
      if (href && href.startsWith('#')) {
        const target = document.querySelector(href);
        if (target) {
          e.preventDefault();
          target.scrollIntoView({ behavior: 'smooth' });
          history.replaceState(null, '', href);
          setActiveLink(href);
          if (typeof window.closeMobileNav === 'function') {
            window.closeMobileNav();
          }
        }
      }
    }

    desktopLinks.forEach(a => a.addEventListener('click', handleNavClick));
    mobileLinks.forEach(a => a.addEventListener('click', handleNavClick));

    // IntersectionObserver para actualizar el link activo al hacer scroll
    if ('IntersectionObserver' in window) {
      const observer = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
          if (entry.isIntersecting) {
            setActiveLink('#' + entry.target.id);
          }
        });
      }, {
        rootMargin: '-30% 0px -50% 0px',
        threshold: 0
      });

      sections.forEach(s => {
        const el = document.getElementById(s.id);
        if (el) observer.observe(el);
      });
    }
  }

  // Exponer al scope global para que app.js pueda volver a disparar el descifrado si se cargan PCs nuevas
  window.triggerDecryptedText = decryptElement;
  window.initDecryptedText = initDecryptedText;

  // Auto-iniciar al cargar el DOM
  document.addEventListener('DOMContentLoaded', () => {
    initPixelBackground();
    initDecryptedText();
    initScrollSpy();
  });
})();

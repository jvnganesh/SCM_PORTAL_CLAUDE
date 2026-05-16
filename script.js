/* ============================================================
   SCM Portal — Frontend JS (no build, no server)
   - Smooth scroll & sticky-nav shadow
   - Reveal-on-scroll
   - Mobile nav toggle
   - Chat panel toggle
   - Loads CLAUDE_API_KEY from .env via fetch
   - Direct Anthropic Messages API call from the browser
============================================================ */

(() => {
  'use strict';

  /* ---------- Anthropic config ---------- */
  const ANTHROPIC_URL     = 'https://api.anthropic.com/v1/messages';
  const ANTHROPIC_MODEL   = 'claude-sonnet-4-20250514';
  const ANTHROPIC_VERSION = '2023-06-01';
  const SYSTEM_PROMPT =
    'You are an expert Supply Chain Management assistant. You only answer questions ' +
    'related to supply chain management, procurement, logistics, inventory, ERP systems ' +
    'like SAP and Coupa, and related business processes. If someone asks about something ' +
    'unrelated to supply chain, politely redirect them. Keep answers concise but informative.';

  // Resolved after .env is loaded; null until then.
  let CLAUDE_API_KEY = null;
  let envLoadError = null;

  /* ---------- .env loader ---------- */
  function parseEnv(text) {
    const out = {};
    text.split(/\r?\n/).forEach(line => {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) return;
      const eq = trimmed.indexOf('=');
      if (eq === -1) return;
      const key = trimmed.slice(0, eq).trim();
      let value = trimmed.slice(eq + 1).trim();
      // Strip wrapping quotes
      if ((value.startsWith('"') && value.endsWith('"')) ||
          (value.startsWith("'") && value.endsWith("'"))) {
        value = value.slice(1, -1);
      }
      out[key] = value;
    });
    return out;
  }

  async function loadEnv() {
    try {
      const res = await fetch('.env', { cache: 'no-store' });
      if (!res.ok) throw new Error(`Could not fetch .env (HTTP ${res.status})`);
      const text = await res.text();
      const env = parseEnv(text);
      CLAUDE_API_KEY = env.CLAUDE_API_KEY || env.ANTHROPIC_API_KEY || null;
      if (!CLAUDE_API_KEY || CLAUDE_API_KEY === 'your-api-key-here') {
        envLoadError = 'CLAUDE_API_KEY is missing in .env. Add it and reload the page.';
      }
    } catch (err) {
      envLoadError =
        'Could not load .env. Open the site via Live Server (or another local HTTP server) — ' +
        'opening index.html directly with file:// is blocked from reading local files.';
      console.error('[.env load error]', err);
    }
  }

  // Kick off the .env fetch immediately
  const envReady = loadEnv();

  /* ---------- Navigation ---------- */
  const nav = document.querySelector('.nav');
  const navMenu = document.querySelector('.nav__menu');
  const navToggle = document.querySelector('.nav__toggle');

  const onScroll = () => {
    if (window.scrollY > 8) nav.classList.add('scrolled');
    else nav.classList.remove('scrolled');
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  if (navToggle) {
    navToggle.addEventListener('click', () => {
      const open = navMenu.classList.toggle('is-open');
      navToggle.setAttribute('aria-expanded', String(open));
    });
  }

  navMenu.querySelectorAll('a').forEach(link => {
    link.addEventListener('click', () => {
      navMenu.classList.remove('is-open');
      navToggle?.setAttribute('aria-expanded', 'false');
    });
  });

  /* ---------- Reveal-on-scroll ---------- */
  const revealEls = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          io.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
    revealEls.forEach(el => io.observe(el));
  } else {
    revealEls.forEach(el => el.classList.add('is-visible'));
  }

  /* ============================================================
     CHATBOT
  ============================================================ */
  const chatToggle   = document.getElementById('chatToggle');
  const chatClose    = document.getElementById('chatClose');
  const chatPanel    = document.getElementById('chatPanel');
  const chatBackdrop = document.getElementById('chatBackdrop');
  const chatMessages = document.getElementById('chatMessages');
  const chatForm     = document.getElementById('chatForm');
  const chatInput    = document.getElementById('chatInput');
  const chatSend     = document.getElementById('chatSend');

  const history = [];
  let isSending = false;

  function openChat() {
    chatPanel.classList.add('is-open');
    chatPanel.setAttribute('aria-hidden', 'false');
    chatToggle.classList.add('is-hidden');
    chatToggle.setAttribute('aria-expanded', 'true');
    if (window.innerWidth <= 720) chatBackdrop.hidden = false;
    setTimeout(() => chatInput.focus(), 350);
  }

  function closeChat() {
    chatPanel.classList.remove('is-open');
    chatPanel.setAttribute('aria-hidden', 'true');
    chatToggle.classList.remove('is-hidden');
    chatToggle.setAttribute('aria-expanded', 'false');
    chatBackdrop.hidden = true;
  }

  chatToggle.addEventListener('click', openChat);
  chatClose.addEventListener('click', closeChat);
  chatBackdrop.addEventListener('click', closeChat);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && chatPanel.classList.contains('is-open')) closeChat();
  });

  /* ---------- Rendering helpers ---------- */
  function appendMessage(role, text, opts = {}) {
    const wrap = document.createElement('div');
    wrap.className = `msg msg--${role}`;
    if (opts.error) wrap.classList.add('msg--error');

    const bubble = document.createElement('div');
    bubble.className = 'msg__bubble';
    bubble.textContent = text;

    wrap.appendChild(bubble);
    chatMessages.appendChild(wrap);
    chatMessages.scrollTop = chatMessages.scrollHeight;
    return wrap;
  }

  function showTyping() {
    const wrap = document.createElement('div');
    wrap.className = 'msg msg--bot';
    wrap.id = 'typingIndicator';
    wrap.innerHTML = '<div class="typing"><span></span><span></span><span></span></div>';
    chatMessages.appendChild(wrap);
    chatMessages.scrollTop = chatMessages.scrollHeight;
  }

  function hideTyping() {
    const el = document.getElementById('typingIndicator');
    if (el) el.remove();
  }

  function setSending(state) {
    isSending = state;
    chatSend.disabled = state;
    chatInput.disabled = state;
  }

  /* ---------- Anthropic call ---------- */
  async function callClaude(messages) {
    const res = await fetch(ANTHROPIC_URL, {
      method: 'POST',
      headers: {
        'x-api-key': CLAUDE_API_KEY,
        'anthropic-version': ANTHROPIC_VERSION,
        'content-type': 'application/json',
        'anthropic-dangerous-direct-browser-access': 'true'
      },
      body: JSON.stringify({
        model: ANTHROPIC_MODEL,
        max_tokens: 1024,
        system: SYSTEM_PROMPT,
        messages
      })
    });

    if (!res.ok) {
      let detail = `HTTP ${res.status}`;
      try {
        const j = await res.json();
        detail = j?.error?.message || detail;
      } catch (_) { /* ignore */ }
      const err = new Error(detail);
      err.status = res.status;
      throw err;
    }

    const data = await res.json();
    const reply = data?.content?.[0]?.text;
    if (!reply) throw new Error('Empty response from the assistant.');
    return reply;
  }

  /* ---------- Submit ---------- */
  chatForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (isSending) return;

    const text = chatInput.value.trim();
    if (!text) return;

    // Make sure .env has finished loading
    await envReady;

    if (envLoadError) {
      appendMessage('bot', envLoadError, { error: true });
      return;
    }
    if (!CLAUDE_API_KEY) {
      appendMessage('bot', 'CLAUDE_API_KEY is not set. Add it to .env and reload.', { error: true });
      return;
    }

    appendMessage('user', text);
    history.push({ role: 'user', content: text });
    chatInput.value = '';
    setSending(true);
    showTyping();

    try {
      const reply = await callClaude(history);
      hideTyping();
      appendMessage('bot', reply);
      history.push({ role: 'assistant', content: reply });
    } catch (err) {
      hideTyping();
      let msg = 'Sorry — something went wrong. Please try again.';
      if (err.status === 401) {
        msg = 'Authentication failed. Check that CLAUDE_API_KEY in .env is valid.';
      } else if (err.status === 429) {
        msg = 'Rate limit reached. Please wait a moment and try again.';
      } else if (err.message?.toLowerCase().includes('failed to fetch')) {
        msg = 'Network error — could not reach the Anthropic API. Check your internet connection.';
      } else if (err.message) {
        msg = `Sorry — ${err.message}`;
      }
      appendMessage('bot', msg, { error: true });
      history.pop();
    } finally {
      setSending(false);
      chatInput.focus();
    }
  });
})();

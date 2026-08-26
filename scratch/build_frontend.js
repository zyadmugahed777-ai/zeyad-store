const fs = require('fs');
const path = require('path');

// Ensure directories
['assets/css', 'assets/js'].forEach(dir => {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
});

// =========================================================================
// 1. ASSETS/CSS/NAJM.CSS
// =========================================================================
const cssContent = `
/* =========================================================================
   NAJM AI CUSTOMER EMPLOYEE — MASTER LUXURY STYLESHEET
   Mobile First, Desktop Responsive, Light/Dark Modes, RTL Native
   ========================================================================= */

:root {
  --najm-bg: #f6f4ee;
  --najm-surface: #ffffff;
  --najm-card: #fbfaf6;
  --najm-border: rgba(15, 107, 79, 0.12);
  --najm-primary: #0f6b4f;
  --najm-primary-dark: #0b4f3a;
  --najm-gold: #c79a52;
  --najm-gold-dark: #9f7532;
  --najm-gold-light: #fbf5ea;
  --najm-ink: #111c17;
  --najm-ink-muted: #5f7068;
  --najm-ink-subtle: #899b93;
  --najm-online: #22c55e;
  --najm-radius-sm: 8px;
  --najm-radius-md: 14px;
  --najm-radius-lg: 22px;
  --najm-radius-full: 999px;
  --najm-shadow-sm: 0 4px 12px rgba(15, 23, 42, 0.05);
  --najm-shadow-md: 0 12px 28px rgba(15, 23, 42, 0.08);
  --najm-shadow-lg: 0 20px 48px rgba(15, 23, 42, 0.12);
  --najm-glow-gold: 0 0 24px rgba(199, 154, 82, 0.22);
}

[data-theme="dark"], body.dark-mode {
  --najm-bg: #0d1411;
  --najm-surface: #131c18;
  --najm-card: #18241f;
  --najm-border: rgba(199, 154, 82, 0.2);
  --najm-primary: #c79a52;
  --najm-primary-dark: #d6a84f;
  --najm-gold: #d6a84f;
  --najm-gold-dark: #c79a52;
  --najm-gold-light: #242c26;
  --najm-ink: #f4f7f5;
  --najm-ink-muted: #a3b3ac;
  --najm-ink-subtle: #6c7e76;
  --najm-shadow-sm: 0 4px 14px rgba(0, 0, 0, 0.35);
  --najm-shadow-md: 0 12px 32px rgba(0, 0, 0, 0.5);
  --najm-glow-gold: 0 0 28px rgba(214, 168, 79, 0.32);
}

* { box-sizing: border-box; }
body.najm-body {
  margin: 0; padding: 0;
  background: var(--najm-bg); color: var(--najm-ink);
  font-family: 'IBM Plex Sans Arabic', system-ui, -apple-system, sans-serif;
  direction: rtl; -webkit-tap-highlight-color: transparent;
  padding-bottom: 120px;
}

/* Header */
.najm-app-header {
  position: sticky; top: 0; z-index: 1000;
  display: flex; align-items: center; justify-content: space-between;
  padding: 12px 18px;
  background: rgba(246, 244, 238, 0.94);
  backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px);
  border-bottom: 1px solid var(--najm-border);
}
[data-theme="dark"] .najm-app-header, body.dark-mode .najm-app-header {
  background: rgba(13, 20, 17, 0.94);
}

.najm-header-left, .najm-header-right { display: flex; align-items: center; gap: 12px; }
.najm-header-btn {
  background: none; border: none; padding: 6px;
  display: inline-flex; align-items: center; justify-content: center;
  color: var(--najm-ink); cursor: pointer; border-radius: var(--najm-radius-sm);
  position: relative; text-decoration: none; transition: transform 0.15s ease;
}
.najm-header-btn:active { transform: scale(0.92); }
.najm-header-btn svg { width: 24px; height: 24px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
.najm-cart-badge {
  position: absolute; top: 0; right: 0;
  background: #22c55e; color: #ffffff;
  font-size: 11px; font-weight: 800; min-width: 18px; height: 18px;
  border-radius: 50%; display: flex; align-items: center; justify-content: center;
  border: 2px solid var(--najm-surface);
}

.najm-brand-link { display: flex; flex-direction: column; align-items: center; text-decoration: none; color: var(--najm-ink); }
.najm-brand-link strong { font-size: 17px; font-weight: 800; }
.najm-brand-link small { font-size: 11px; color: var(--najm-gold); font-weight: 600; margin-top: -2px; }

/* Main Wrapper */
.najm-main-wrapper { max-width: 680px; margin: 0 auto; padding: 16px 16px 24px; }
@media (min-width: 1024px) { .najm-main-wrapper { max-width: 860px; padding: 24px 20px 40px; } }

/* Hero Card */
.najm-hero-card {
  position: relative; background: var(--najm-surface);
  border-radius: var(--najm-radius-lg); border: 1px solid var(--najm-border);
  padding: 22px 18px 20px; box-shadow: var(--najm-shadow-md); overflow: hidden;
}
.najm-hero-top { display: flex; align-items: center; gap: 16px; margin-bottom: 18px; }
.najm-avatar-wrap { position: relative; width: 84px; height: 84px; flex-shrink: 0; }
.najm-avatar-img { width: 100%; height: 100%; border-radius: 50%; object-fit: cover; border: 3px solid var(--najm-gold); box-shadow: var(--najm-glow-gold); background: #ffffff; display: block; }
.najm-avatar-status { position: absolute; bottom: 2px; right: 4px; width: 15px; height: 15px; border-radius: 50%; background: var(--najm-online); border: 2.5px solid var(--najm-surface); box-shadow: 0 0 10px rgba(34, 197, 94, 0.8); }
.najm-hero-text { flex: 1; }
.najm-hero-title { display: flex; align-items: baseline; gap: 8px; margin: 0 0 4px; }
.najm-hero-title h1 { font-size: 26px; font-weight: 900; color: var(--najm-primary); margin: 0; }
[data-theme="dark"] .najm-hero-title h1, body.dark-mode .najm-hero-title h1 { color: var(--najm-gold); }
.najm-badge-spark { display: inline-flex; align-items: center; gap: 4px; font-size: 13px; font-weight: 700; color: var(--najm-gold); }
.najm-hero-greeting { font-size: 13.5px; line-height: 1.6; color: var(--najm-ink-muted); margin: 0; }

.najm-hero-input-form {
  position: relative; display: flex; align-items: center;
  background: var(--najm-card); border: 1px solid var(--najm-border);
  border-radius: var(--najm-radius-full); padding: 4px 6px 4px 18px;
  box-shadow: var(--najm-shadow-sm); transition: border-color 0.2s, box-shadow 0.2s;
}
.najm-hero-input-form:focus-within { border-color: var(--najm-gold); box-shadow: var(--najm-glow-gold); }
.najm-hero-input { flex: 1; background: none; border: none; outline: none; font-family: inherit; font-size: 14.5px; color: var(--najm-ink); padding: 10px 0; }
.najm-hero-input::placeholder { color: var(--najm-ink-subtle); }
.najm-hero-send-btn {
  width: 42px; height: 42px; border-radius: 50%; border: none;
  background: var(--najm-primary); color: #ffffff;
  display: flex; align-items: center; justify-content: center;
  cursor: pointer; transition: transform 0.18s ease; flex-shrink: 0;
}
[data-theme="dark"] .najm-hero-send-btn, body.dark-mode .najm-hero-send-btn { background: var(--najm-gold); color: #0b1510; }
.najm-hero-send-btn:active { transform: scale(0.92); }
.najm-hero-send-btn svg { width: 19px; height: 19px; fill: none; stroke: currentColor; stroke-width: 2.2; stroke-linecap: round; stroke-linejoin: round; transform: scaleX(-1); }

/* Quick Action Chips */
.najm-pills-row { display: flex; gap: 8px; overflow-x: auto; padding: 14px 2px 6px; scrollbar-width: none; }
.najm-pills-row::-webkit-scrollbar { display: none; }
.najm-pill-btn {
  display: inline-flex; align-items: center; gap: 6px; padding: 8px 14px;
  border-radius: var(--najm-radius-full); background: var(--najm-surface);
  border: 1px solid var(--najm-border); color: var(--najm-ink);
  font-family: inherit; font-size: 12.5px; font-weight: 700; white-space: nowrap;
  cursor: pointer; box-shadow: var(--najm-shadow-sm); transition: all 0.18s ease;
}
.najm-pill-btn:hover { border-color: var(--najm-gold); background: var(--najm-gold-light); color: var(--najm-gold-dark); }
.najm-pill-btn:active { transform: scale(0.95); }

/* Sections */
.najm-section { margin-top: 24px; }
.najm-section-header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 12px; }
.najm-section-title { display: inline-flex; align-items: center; gap: 6px; font-size: 16px; font-weight: 800; color: var(--najm-ink); margin: 0; }
.najm-section-title span { color: var(--najm-gold); }
.najm-view-all-link { font-size: 12.5px; font-weight: 700; color: var(--najm-gold); text-decoration: none; }

/* Product Carousel */
.najm-products-carousel { display: flex; gap: 12px; overflow-x: auto; padding: 4px 2px 14px; scrollbar-width: none; }
.najm-products-carousel::-webkit-scrollbar { display: none; }
.najm-product-card {
  flex: 0 0 168px; width: 168px; background: var(--najm-surface);
  border: 1px solid var(--najm-border); border-radius: var(--najm-radius-md);
  padding: 8px; display: flex; flex-direction: column; box-shadow: var(--najm-shadow-sm);
  position: relative; transition: transform 0.2s ease, box-shadow 0.2s ease;
}
@media (min-width: 768px) { .najm-product-card { flex: 0 0 190px; width: 190px; padding: 10px; } }
.najm-product-card:hover { transform: translateY(-3px); box-shadow: var(--najm-shadow-md); }
.najm-card-thumb-wrap { position: relative; width: 100%; aspect-ratio: 1 / 1; border-radius: 10px; overflow: hidden; background: #f1f5f3; margin-bottom: 8px; }
.najm-card-thumb { width: 100%; height: 100%; object-fit: cover; display: block; }
.najm-discount-tag { position: absolute; top: 6px; right: 6px; background: #dc2626; color: #ffffff; font-size: 10.5px; font-weight: 800; padding: 2px 6px; border-radius: var(--najm-radius-sm); }
.najm-wish-btn { position: absolute; top: 6px; left: 6px; background: rgba(255, 255, 255, 0.85); border: none; border-radius: 50%; width: 26px; height: 26px; display: flex; align-items: center; justify-content: center; cursor: pointer; color: #64748b; }
.najm-wish-btn:hover { color: #ef4444; }
.najm-wish-btn.active { color: #ef4444; background: #ffffff; }
.najm-card-title { font-size: 13px; font-weight: 800; line-height: 1.35; margin: 0 0 2px; color: var(--najm-ink); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.najm-card-subtitle { font-size: 11px; color: var(--najm-ink-muted); margin: 0 0 6px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.najm-card-rating { display: flex; align-items: center; gap: 4px; font-size: 11px; color: var(--najm-gold); font-weight: 700; margin-bottom: 6px; }
.najm-card-pricing { display: flex; flex-direction: column; margin-top: auto; margin-bottom: 8px; }
.najm-current-price { font-size: 14.5px; font-weight: 900; color: var(--najm-primary); }
[data-theme="dark"] .najm-current-price, body.dark-mode .najm-current-price { color: var(--najm-gold); }
.najm-old-price { font-size: 11px; color: var(--najm-ink-subtle); text-decoration: line-through; }
.najm-add-cart-btn {
  width: 100%; padding: 8px 10px; border-radius: var(--najm-radius-sm);
  background: #112d22; color: #ffffff; border: 1px solid #112d22;
  font-family: inherit; font-size: 12px; font-weight: 800; cursor: pointer;
  display: flex; align-items: center; justify-content: center; gap: 6px;
  transition: all 0.18s ease;
}
[data-theme="dark"] .najm-add-cart-btn, body.dark-mode .najm-add-cart-btn { background: var(--najm-gold); color: #0b1510; border-color: var(--najm-gold); }
.najm-add-cart-btn:hover { background: var(--najm-primary); border-color: var(--najm-primary); }
.najm-add-cart-btn:active { transform: scale(0.96); }

/* Trust Grid */
.najm-trust-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-top: 20px; }
.najm-trust-pill { background: var(--najm-surface); border: 1px solid var(--najm-border); border-radius: var(--najm-radius-md); padding: 12px 6px; display: flex; flex-direction: column; align-items: center; text-align: center; box-shadow: var(--najm-shadow-sm); }
.najm-trust-icon { font-size: 22px; margin-bottom: 4px; }
.najm-trust-pill strong { font-size: 11.5px; font-weight: 800; color: var(--najm-ink); display: block; }
.najm-trust-pill span { font-size: 9.5px; color: var(--najm-ink-subtle); display: block; margin-top: 1px; }

/* Categories */
.najm-categories-row { display: flex; justify-content: space-around; gap: 8px; overflow-x: auto; padding: 6px 2px 10px; scrollbar-width: none; }
.najm-category-item { display: flex; flex-direction: column; align-items: center; text-decoration: none; color: var(--najm-ink); gap: 6px; flex: 0 0 auto; }
.najm-category-circle { width: 58px; height: 58px; border-radius: 50%; border: 2px solid var(--najm-gold); overflow: hidden; background: var(--najm-surface); box-shadow: var(--najm-shadow-sm); transition: transform 0.18s ease; display: grid; place-items: center; }
.najm-category-circle img { width: 100%; height: 100%; object-fit: cover; }
.najm-category-item:hover .najm-category-circle { transform: scale(1.08); }
.najm-category-item span { font-size: 12px; font-weight: 700; }

/* Offer Banner */
.najm-banner-card { position: relative; border-radius: var(--najm-radius-lg); overflow: hidden; background: linear-gradient(135deg, #102b21, #081611); color: #ffffff; padding: 24px 20px; box-shadow: var(--najm-shadow-md); margin-top: 22px; display: flex; flex-direction: column; justify-content: center; min-height: 150px; }
[data-theme="dark"] .najm-banner-card, body.dark-mode .najm-banner-card { background: linear-gradient(135deg, #182820, #0d1612); border: 1px solid rgba(214, 168, 79, 0.25); }
.najm-banner-card h3 { font-size: 20px; font-weight: 900; margin: 0 0 6px; color: #ffffff; }
.najm-banner-card p { font-size: 13px; color: #cbd5e1; margin: 0 0 14px; }
.najm-banner-btn { align-self: flex-start; background: var(--najm-gold); color: #0b1510; padding: 8px 18px; border-radius: var(--najm-radius-full); font-size: 13px; font-weight: 800; text-decoration: none; }
.najm-banner-btn:active { transform: scale(0.94); }

/* FAQ */
.najm-faq-list { display: flex; flex-direction: column; gap: 8px; margin-top: 10px; }
.najm-faq-item { background: var(--najm-surface); border: 1px solid var(--najm-border); border-radius: var(--najm-radius-md); overflow: hidden; }
.najm-faq-question { width: 100%; padding: 14px 16px; display: flex; align-items: center; justify-content: space-between; background: none; border: none; font-family: inherit; font-size: 13.5px; font-weight: 700; color: var(--najm-ink); cursor: pointer; text-align: right; }
.najm-faq-question svg { width: 18px; height: 18px; fill: none; stroke: currentColor; stroke-width: 2; transition: transform 0.2s ease; }
.najm-faq-item.active .najm-faq-question svg { transform: rotate(45deg); }
.najm-faq-answer { padding: 0 16px 14px; font-size: 13px; line-height: 1.7; color: var(--najm-ink-muted); display: none; }
.najm-faq-item.active .najm-faq-answer { display: block; }

/* Floating Upload Pill */
.najm-fixed-upload-pill {
  position: fixed; bottom: 84px; left: 50%; transform: translateX(-50%);
  z-index: 999; width: calc(100% - 32px); max-width: 500px;
  background: #112d22; color: #ffffff; border-radius: var(--najm-radius-full);
  padding: 10px 16px; display: flex; align-items: center; gap: 12px;
  box-shadow: 0 14px 34px rgba(7, 19, 31, 0.4); border: 1px solid rgba(214, 168, 79, 0.35);
  cursor: pointer; transition: transform 0.2s ease;
}
[data-theme="dark"] .najm-fixed-upload-pill, body.dark-mode .najm-fixed-upload-pill { background: #16241e; border-color: rgba(214, 168, 79, 0.5); }
.najm-fixed-upload-pill:hover { transform: translateX(-50%) translateY(-2px); }
.najm-upload-action-side { display: flex; align-items: center; gap: 8px; border-left: 1px solid rgba(255, 255, 255, 0.2); padding-left: 12px; flex-shrink: 0; }
.najm-upload-icon-circle { width: 34px; height: 34px; border-radius: 50%; background: var(--najm-gold); color: #0b1510; display: grid; place-items: center; }
.najm-upload-icon-circle svg { width: 18px; height: 18px; fill: none; stroke: currentColor; stroke-width: 2; }
.najm-upload-action-text strong { font-size: 12.5px; display: block; font-weight: 800; color: #ffffff; }
.najm-upload-action-text small { font-size: 10px; color: var(--najm-gold); display: block; }
.najm-upload-prompt-side { font-size: 11px; line-height: 1.4; color: #e2e8f0; flex: 1; }

/* Chat Modal */
.najm-chat-modal {
  position: fixed; top: 0; left: 0; right: 0; bottom: 0;
  z-index: 10000; background: var(--najm-bg);
  display: flex; flex-direction: column;
  opacity: 0; pointer-events: none; transform: translateY(100%);
  transition: opacity 0.25s ease, transform 0.25s ease;
}
.najm-chat-modal.active { opacity: 1; pointer-events: auto; transform: translateY(0); }
.najm-chat-topbar { display: flex; align-items: center; justify-content: space-between; padding: 12px 18px; background: var(--najm-surface); border-bottom: 1px solid var(--najm-border); }
.najm-chat-topbar-profile { display: flex; align-items: center; gap: 10px; }
.najm-chat-topbar-avatar { width: 40px; height: 40px; border-radius: 50%; border: 2px solid var(--najm-gold); overflow: hidden; }
.najm-chat-topbar-avatar img { width: 100%; height: 100%; object-fit: cover; }
.najm-chat-messages { flex: 1; overflow-y: auto; padding: 18px 16px 100px; display: flex; flex-direction: column; gap: 14px; }
.najm-msg-item { display: flex; gap: 10px; max-width: 90%; }
.najm-msg-item.user { align-self: flex-start; flex-direction: row-reverse; }
.najm-msg-item.assistant { align-self: flex-end; }
.najm-msg-avatar { width: 32px; height: 32px; border-radius: 50%; overflow: hidden; flex-shrink: 0; border: 1px solid var(--najm-gold); }
.najm-msg-avatar img { width: 100%; height: 100%; object-fit: cover; }
.najm-msg-bubble { background: var(--najm-surface); border: 1px solid var(--najm-border); border-radius: var(--najm-radius-md); padding: 12px 14px; font-size: 14px; line-height: 1.7; color: var(--najm-ink); box-shadow: var(--najm-shadow-sm); white-space: pre-wrap; }
.najm-msg-item.user .najm-msg-bubble { background: #112d22; color: #ffffff; border-color: #112d22; }
[data-theme="dark"] .najm-msg-item.user .najm-msg-bubble, body.dark-mode .najm-msg-item.user .najm-msg-bubble { background: #23352c; color: #ffffff; border-color: #23352c; }
.najm-chat-composer-bar { position: fixed; bottom: 0; left: 0; right: 0; padding: 12px 16px; background: var(--najm-surface); border-top: 1px solid var(--najm-border); display: flex; align-items: center; gap: 8px; z-index: 10001; }
.najm-chat-composer-bar input { flex: 1; border: 1px solid var(--najm-border); border-radius: var(--najm-radius-full); padding: 10px 16px; background: var(--najm-card); color: var(--najm-ink); font-family: inherit; font-size: 14px; outline: none; }
.najm-chat-composer-bar input:focus { border-color: var(--najm-gold); }
.najm-chat-camera-btn { background: none; border: none; color: var(--najm-gold); cursor: pointer; padding: 6px; }

.najm-typing-indicator { display: inline-flex; align-items: center; gap: 4px; padding: 8px 12px; background: var(--najm-surface); border-radius: var(--najm-radius-md); border: 1px solid var(--najm-border); }
.najm-typing-dot { width: 6px; height: 6px; background: var(--najm-gold); border-radius: 50%; animation: najmBounce 1.4s infinite ease-in-out both; }
.najm-typing-dot:nth-child(1) { animation-delay: -0.32s; }
.najm-typing-dot:nth-child(2) { animation-delay: -0.16s; }
@keyframes najmBounce { 0%, 80%, 100% { transform: scale(0); } 40% { transform: scale(1); } }

/* Chat Widgets */
.najm-chat-products-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 8px; margin-top: 10px; width: 100%; }
.najm-chat-order-card { background: var(--najm-surface); border: 1.5px solid var(--najm-gold); border-radius: var(--najm-radius-md); padding: 14px; margin-top: 10px; }
.najm-btn-confirm-order { background: var(--najm-primary); color: #fff; border: none; border-radius: var(--najm-radius-sm); padding: 10px 16px; font-weight: 800; cursor: pointer; width: 100%; margin-top: 10px; font-family: inherit; }
[data-theme="dark"] .najm-btn-confirm-order, body.dark-mode .najm-btn-confirm-order { background: var(--najm-gold); color: #0b1510; }
`;
fs.writeFileSync('assets/css/najm.css', cssContent.trim(), 'utf8');
console.log('✓ assets/css/najm.css generated');

// =========================================================================
// 2. NAJM.HTML
// =========================================================================
const najmHtml = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
  <title>مساعد نجم الذكي — زياد للتجارة | Zeyad Store</title>
  <meta name="description" content="تحدث مع نجم، الموظف الذكي الرسمي لمتجر زياد للتجارة لمساعدتك في التصفح والطلب والاقتراحات وتتبع الشحنات.">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@300;400;500;600;700;800;900&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="styles.css">
  <link rel="stylesheet" href="responsive-pro.css">
  <link rel="stylesheet" href="assets/css/najm.css">
</head>
<body class="najm-body">
  <!-- 1. Top App Header -->
  <header class="najm-app-header">
    <div class="najm-header-left">
      <button class="najm-header-btn" id="najmDrawerBtn" aria-label="القائمة الرئيسية">
        <svg viewBox="0 0 24 24"><line x1="3" y1="12" x2="21" y2="12"></line><line x1="3" y1="6" x2="21" y2="6"></line><line x1="3" y1="18" x2="21" y2="18"></line></svg>
      </button>
      <button class="najm-header-btn" id="najmSearchBtn" aria-label="البحث">
        <svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>
      </button>
    </div>
    <a href="index.html" class="najm-brand-link">
      <strong>زياد للتجارة</strong>
      <small>ZEYAD STORE</small>
    </a>
    <div class="najm-header-right">
      <a href="cart.html" class="najm-header-btn" aria-label="سلة التسوق">
        <svg viewBox="0 0 24 24"><circle cx="9" cy="21" r="1"></circle><circle cx="20" cy="21" r="1"></circle><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"></path></svg>
        <span class="najm-cart-badge" id="najmCartCount">0</span>
      </a>
      <a href="account.html" class="najm-header-btn" aria-label="حسابي">
        <svg viewBox="0 0 24 24"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>
      </a>
    </div>
  </header>

  <!-- 2. Main Page Content -->
  <main class="najm-main-wrapper">
    <!-- Hero Card -->
    <section class="najm-hero-card">
      <div class="najm-hero-top">
        <div class="najm-avatar-wrap">
          <img src="assets/images/najm-avatar.webp" alt="نجم — موظف الذكاء الاصطناعي" class="najm-avatar-img">
          <span class="najm-avatar-status" title="متصل وجاهز لخدمتك"></span>
        </div>
        <div class="najm-hero-text">
          <div class="najm-hero-title">
            <h1>نجم</h1>
            <span class="najm-badge-spark">✦ مساعدك الذكي</span>
          </div>
          <p class="najm-hero-greeting">مرحبًا بك، أنا نجم. مساعدك الذكي من زياد للتجارة، كيف أستطيع مساعدتك اليوم؟</p>
        </div>
      </div>
      <form class="najm-hero-input-form" id="najmHeroForm">
        <input type="text" class="najm-hero-input" id="najmHeroInput" placeholder="اكتب سؤالك أو ما تبحث عنه هنا..." autocomplete="off">
        <button type="submit" class="najm-hero-send-btn" aria-label="إرسال">
          <svg viewBox="0 0 24 24"><line x1="22" y1="2" x2="11" y2="13"></line><polygon points="22 2 15 22 11 13 2 9 22 2"></polygon></svg>
        </button>
      </form>
    </section>

    <!-- Quick Action Chips -->
    <div class="najm-pills-row" id="najmPillsRow">
      <button class="najm-pill-btn" data-prompt="أين طلبي؟ وكيف أعرف حالة شحنتي؟">📦 حالة الطلب</button>
      <button class="najm-pill-btn" data-prompt="اقترح لي أفضل المنتجات والعروض المميزة اليوم">🎁 اقتراح منتجات</button>
      <button class="najm-pill-btn" data-prompt="أريد تتبع طلبي المسجل">🚚 تتبع طلب</button>
      <button class="najm-pill-btn" data-prompt="أريد التحدث مع موظف خدمة العملاء">🎧 تواصل مع الدعم</button>
      <button class="najm-pill-btn" data-prompt="ما هي سياسات التوصيل والضمان والدفع المعتمدة؟">💡 الأسئلة الشائعة</button>
    </div>

    <!-- Product Recommendations Carousel -->
    <section class="najm-section">
      <div class="najm-section-header">
        <h2 class="najm-section-title"><span>✦</span> اقتراحات مميزة لك</h2>
        <a href="products.html" class="najm-view-all-link">عرض الكل</a>
      </div>
      <div class="najm-products-carousel" id="najmRecommendationsCarousel">
        <!-- Dynamically injected -->
      </div>
    </section>

    <!-- Trust Badges -->
    <section class="najm-trust-grid">
      <div class="najm-trust-pill">
        <span class="najm-trust-icon">🚚</span>
        <strong>شحن مجاني</strong>
        <span>للطلبات المؤهلة</span>
      </div>
      <div class="najm-trust-pill">
        <span class="najm-trust-icon">🛡️</span>
        <strong>ضمان الجودة</strong>
        <span>معتمد وموثق</span>
      </div>
      <div class="najm-trust-pill">
        <span class="najm-trust-icon">💳</span>
        <strong>دفع آمن</strong>
        <span>عند الاستلام وبنكي</span>
      </div>
      <div class="najm-trust-pill">
        <span class="najm-trust-icon">🎧</span>
        <strong>دعم فوري</strong>
        <span>على مدار الساعة</span>
      </div>
    </section>

    <!-- Categories Showroom Circles -->
    <section class="najm-section">
      <div class="najm-section-header">
        <h2 class="najm-section-title">تصفح الأقسام</h2>
        <a href="categories.html" class="najm-view-all-link">عرض الكل</a>
      </div>
      <div class="najm-categories-row">
        <a href="majalis.html" class="najm-category-item">
          <div class="najm-category-circle"><img src="assets/images/najm-avatar-thumb.webp" alt="المجالس"></div>
          <span>المجالس</span>
        </a>
        <a href="bedrooms.html" class="najm-category-item">
          <div class="najm-category-circle"><img src="assets/images/najm-avatar-thumb.webp" alt="غرف النوم"></div>
          <span>غرف النوم</span>
        </a>
        <a href="kitchens.html" class="najm-category-item">
          <div class="najm-category-circle"><img src="assets/images/najm-avatar-thumb.webp" alt="المطابخ"></div>
          <span>المطابخ</span>
        </a>
        <a href="solar.html" class="najm-category-item">
          <div class="najm-category-circle"><img src="assets/images/najm-avatar-thumb.webp" alt="الطاقة"></div>
          <span>الطاقة</span>
        </a>
        <a href="appliances.html" class="najm-category-item">
          <div class="najm-category-circle"><img src="assets/images/najm-avatar-thumb.webp" alt="الأجهزة"></div>
          <span>الأجهزة</span>
        </a>
      </div>
    </section>

    <!-- Special Offer Banner -->
    <section class="najm-banner-card">
      <h3>خصم يصل إلى 20%</h3>
      <p>على مجموعة مختارة من أطقم المجالس وغرف النوم الفاخرة والأجهزة</p>
      <a href="offers.html" class="najm-banner-btn">تسوق الآن</a>
    </section>

    <!-- FAQ Accordion -->
    <section class="najm-section">
      <div class="najm-section-header">
        <h2 class="najm-section-title">الأسئلة الشائعة</h2>
        <a href="faq.html" class="najm-view-all-link">عرض الكل</a>
      </div>
      <div class="najm-faq-list">
        <div class="najm-faq-item">
          <button class="najm-faq-question" type="button">
            <span>ما هي مدة توصيل الطلب؟</span>
            <svg viewBox="0 0 24 24"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
          </button>
          <div class="najm-faq-answer">
            نوفر توصيلاً سريعاً خلال 24 إلى 48 ساعة داخل المدن الرئيسية (صنعاء، عدن، تعز، إب، المكلا) عبر أسطولنا الخاص مع فحص المنتج قبل الاستلام.
          </div>
        </div>
        <div class="najm-faq-item">
          <button class="najm-faq-question" type="button">
            <span>هل يمكنني إرجاع أو استبدال المنتج؟</span>
            <svg viewBox="0 0 24 24"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
          </button>
          <div class="najm-faq-answer">
            نعم، نوفر سياسة استبدال وإرجاع مريحة خلال 3 أيام من تاريخ الاستلام بشرط أن يكون المنتج بحالته وتغليفه الأصلي غير مستخدم.
          </div>
        </div>
        <div class="najm-faq-item">
          <button class="najm-faq-question" type="button">
            <span>ما هي طرق الدفع المتاحة؟</span>
            <svg viewBox="0 0 24 24"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
          </button>
          <div class="najm-faq-answer">
            نوفر الدفع نقداً عند الاستلام (COD)، أو عبر التحويلات البنكية (بنك الكريمي)، أو المحافظ الإلكترونية المعتمدة (ون كاش، جايبي، فلوسك).
          </div>
        </div>
      </div>
    </section>
  </main>

  <!-- 3. Floating Image Upload Pill -->
  <div class="najm-fixed-upload-pill" id="najmUploadPillBtn">
    <div class="najm-upload-action-side">
      <div class="najm-upload-icon-circle">
        <svg viewBox="0 0 24 24"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"></path><circle cx="12" cy="13" r="4"></circle></svg>
      </div>
      <div class="najm-upload-action-text">
        <strong>إضافة صور</strong>
        <small>تحليل فوري</small>
      </div>
    </div>
    <div class="najm-upload-prompt-side">
      ✨ ارفع صورة المنتج أو الغرفة وسيقوم نجم بمساعدتك فوراً
    </div>
    <input type="file" id="najmVisionFileInput" accept="image/*" style="display: none;">
  </div>

  <!-- 4. Interactive Live Chat Modal -->
  <div class="najm-chat-modal" id="najmChatModal">
    <div class="najm-chat-topbar">
      <div class="najm-chat-topbar-profile">
        <div class="najm-chat-topbar-avatar">
          <img src="assets/images/najm-avatar.webp" alt="نجم">
        </div>
        <div>
          <strong style="font-size: 15px; display: block;">نجم AI</strong>
          <span style="font-size: 11px; color: var(--najm-online); display: flex; align-items: center; gap: 4px;">● متصل الآن</span>
        </div>
      </div>
      <div style="display: flex; align-items: center; gap: 8px;">
        <button class="najm-header-btn" id="najmSoundToggleBtn" title="تشغيل/كتم الصوت">
          <svg viewBox="0 0 24 24" id="najmSoundIcon"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07"></path></svg>
        </button>
        <button class="najm-header-btn" id="najmCloseChatBtn" title="إغلاق المحادثة">
          <svg viewBox="0 0 24 24"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
        </button>
      </div>
    </div>

    <div class="najm-chat-messages" id="najmChatMessages">
      <!-- Messages stream -->
    </div>

    <form class="najm-chat-composer-bar" id="najmChatForm">
      <button type="button" class="najm-chat-camera-btn" id="najmModalCameraBtn" title="رفع صورة">
        <svg viewBox="0 0 24 24" style="width: 22px; height: 22px; fill: none; stroke: currentColor; stroke-width: 2;"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"></path><circle cx="12" cy="13" r="4"></circle></svg>
      </button>
      <input type="text" id="najmChatInput" placeholder="اكتب رسالتك لنجم..." autocomplete="off">
      <button type="submit" class="najm-hero-send-btn" style="width: 38px; height: 38px;" aria-label="إرسال">
        <svg viewBox="0 0 24 24"><line x1="22" y1="2" x2="11" y2="13"></line><polygon points="22 2 15 22 11 13 2 9 22 2"></polygon></svg>
      </button>
    </form>
  </div>

  <!-- Scripts -->
  <script src="assets/js/core/global-ux.js"></script>
  <script src="assets/js/najm-chat.js"></script>
</body>
</html>`;
fs.writeFileSync('najm.html', najmHtml.trim(), 'utf8');
console.log('✓ najm.html generated');

// =========================================================================
// 3. ASSETS/JS/NAJM-CHAT.JS
// =========================================================================
const najmJs = `
/**
 * NAJM AI CLIENT CONTROLLER
 * Full Interactive Commerce Experience for Zeyad Store
 */
(function() {
  'use strict';

  let sessionId = localStorage.getItem('najm_session_id');
  if (!sessionId) {
    sessionId = 'najm-sess-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8);
    localStorage.setItem('najm_session_id', sessionId);
  }

  let soundEnabled = true;
  const audioCtx = (typeof window.AudioContext !== 'undefined' || typeof window.webkitAudioContext !== 'undefined')
    ? new (window.AudioContext || window.webkitAudioContext)()
    : null;

  function playChime(frequency = 580, duration = 0.12) {
    if (!soundEnabled || !audioCtx) return;
    try {
      if (audioCtx.state === 'suspended') audioCtx.resume();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(frequency, audioCtx.currentTime);
      gain.gain.setValueAtTime(0.08, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + duration);
    } catch (_) {}
  }

  // DOM Elements
  const heroForm = document.getElementById('najmHeroForm');
  const heroInput = document.getElementById('najmHeroInput');
  const chatModal = document.getElementById('najmChatModal');
  const closeChatBtn = document.getElementById('najmCloseChatBtn');
  const chatMessages = document.getElementById('najmChatMessages');
  const chatForm = document.getElementById('najmChatForm');
  const chatInput = document.getElementById('najmChatInput');
  const uploadPillBtn = document.getElementById('najmUploadPillBtn');
  const visionFileInput = document.getElementById('najmVisionFileInput');
  const modalCameraBtn = document.getElementById('najmModalCameraBtn');
  const soundToggleBtn = document.getElementById('najmSoundToggleBtn');
  const recommendationsCarousel = document.getElementById('najmRecommendationsCarousel');
  const pillsRow = document.getElementById('najmPillsRow');

  // Load Featured Recommendations
  async function loadRecommendations() {
    if (!recommendationsCarousel) return;
    try {
      const res = await fetch('/api/ai/featured-recommendations');
      const data = await res.json();
      if (data.success && Array.isArray(data.products)) {
        renderRecommendations(data.products);
      }
    } catch (err) {
      console.warn('Failed to load featured products:', err);
    }
  }

  function renderRecommendations(products) {
    if (!recommendationsCarousel) return;
    recommendationsCarousel.innerHTML = products.map(p => {
      const discountHtml = p.discountPercent ? \`<span class="najm-discount-tag">-\${p.discountPercent}%</span>\` : '';
      const oldPriceHtml = p.oldPriceFormatted ? \`<span class="najm-old-price">\${p.oldPriceFormatted}</span>\` : '';
      return \`
        <div class="najm-product-card" data-id="\${p.product_id || p.id}">
          <div class="najm-card-thumb-wrap">
            <img src="\${p.main_image || 'assets/placeholder.svg'}" alt="\${p.title}" class="najm-card-thumb" loading="lazy">
            \${discountHtml}
            <button class="najm-wish-btn" aria-label="أضف للمفضلة" onclick="window.toggleWishlist && window.toggleWishlist('\${p.product_id || p.id}')">❤</button>
          </div>
          <h3 class="najm-card-title">\${p.title}</h3>
          <p class="najm-card-subtitle">\${p.category_name || 'قسم المنتجات'}</p>
          <div class="najm-card-rating">
            <span>★</span> \${p.rating || 4.8} <small>(\${p.reviews_count || 24})</small>
          </div>
          <div class="najm-card-pricing">
            <span class="najm-current-price">\${p.priceFormatted || p.price + ' ر.ي'}</span>
            \${oldPriceHtml}
          </div>
          <button class="najm-add-cart-btn" onclick="NajmClient.addToCart('\${p.product_id || p.id}')">
            🛒 أضف للسلة
          </button>
        </div>
      \`;
    }).join('');
  }

  function openChatModal() {
    if (chatModal) {
      chatModal.classList.add('active');
      document.body.style.overflow = 'hidden';
      setTimeout(() => chatInput?.focus(), 250);
    }
  }

  function closeChatModal() {
    if (chatModal) {
      chatModal.classList.remove('active');
      document.body.style.overflow = '';
    }
  }

  function appendMessage(sender, content, extra = {}) {
    if (!chatMessages) return;
    const msgEl = document.createElement('div');
    msgEl.className = 'najm-msg-item ' + sender;

    const avatarHtml = sender === 'assistant'
      ? \`<div class="najm-msg-avatar"><img src="assets/images/najm-avatar.webp" alt="نجم"></div>\`
      : '';

    let widgetsHtml = '';

    // Render Product Cards if any
    if (extra.products && extra.products.length > 0) {
      widgetsHtml += '<div class="najm-chat-products-grid">' + extra.products.map(p => \`
        <div class="najm-product-card" style="width: 100%; flex: 1 1 auto;">
          <div class="najm-card-thumb-wrap">
            <img src="\${p.mainImage || p.main_image || 'assets/placeholder.svg'}" class="najm-card-thumb">
          </div>
          <h4 class="najm-card-title">\${p.title}</h4>
          <span class="najm-current-price">\${p.priceFormatted || p.price + ' ر.ي'}</span>
          <button class="najm-add-cart-btn" style="margin-top: 6px;" onclick="NajmClient.addToCart('\${p.id || p.product_id}')">
            🛒 أضف للسلة
          </button>
        </div>
      \`).join('') + '</div>';
    }

    // Render Draft Order Card if present
    if (extra.draftOrder) {
      const d = extra.draftOrder;
      widgetsHtml += \`
        <div class="najm-chat-order-card">
          <strong style="color: var(--najm-gold); display: block; margin-bottom: 6px;">📋 ملخص مسودة الطلب</strong>
          <div style="font-size: 13px; line-height: 1.6; color: var(--najm-ink);">
            <div>الاسم: <strong>\${d.customer.name}</strong></div>
            <div>الهاتف: <strong>\${d.customer.phone}</strong></div>
            <div>العنوان: <strong>\${d.customer.city} - \${d.customer.address}</strong></div>
            <div style="margin-top: 6px; border-top: 1px dashed var(--najm-border); padding-top: 6px;">
              الإجمالي: <strong style="color: var(--najm-primary); font-size: 15px;">\${d.totalFormatted}</strong>
            </div>
          </div>
          <button class="najm-btn-confirm-order" onclick="NajmClient.confirmOrder('\${d.draftToken}')">
            ✓ تأكيد الطلب الآن
          </button>
        </div>
      \`;
    }

    // Render Tracking Card if present
    if (extra.tracking) {
      const t = extra.tracking;
      widgetsHtml += \`
        <div class="najm-chat-order-card">
          <strong style="color: var(--najm-primary); display: block; margin-bottom: 6px;">🚚 تتبع الطلب #\${t.orderId}</strong>
          <div style="font-size: 13px; line-height: 1.6;">
            <div>الحالة: <strong style="color: var(--najm-gold);">\${t.statusLabel}</strong></div>
            <div>العميل: \${t.customerName}</div>
            <div>المدينة: \${t.city}</div>
            <div>المبلغ: \${t.totalFormatted}</div>
          </div>
        </div>
      \`;
    }

    msgEl.innerHTML = \`
      \${avatarHtml}
      <div class="najm-msg-bubble">
        <div>\${content}</div>
        \${widgetsHtml}
      </div>
    \`;

    chatMessages.appendChild(msgEl);
    chatMessages.scrollTop = chatMessages.scrollHeight;
    playChime(sender === 'assistant' ? 620 : 440);
  }

  function showTypingIndicator() {
    const ind = document.createElement('div');
    ind.id = 'najmTypingIndicator';
    ind.className = 'najm-msg-item assistant';
    ind.innerHTML = \`
      <div class="najm-msg-avatar"><img src="assets/images/najm-avatar.webp" alt="نجم"></div>
      <div class="najm-typing-indicator">
        <span class="najm-typing-dot"></span>
        <span class="najm-typing-dot"></span>
        <span class="najm-typing-dot"></span>
      </div>
    \`;
    chatMessages.appendChild(ind);
    chatMessages.scrollTop = chatMessages.scrollHeight;
  }

  function hideTypingIndicator() {
    const ind = document.getElementById('najmTypingIndicator');
    if (ind) ind.remove();
  }

  async function sendMessage(text, imagePayload = null) {
    if (!text && !imagePayload) return;
    openChatModal();
    appendMessage('user', text || '📷 [صورة مرفقة للتحليل]');

    showTypingIndicator();

    try {
      const res = await fetch('/api/ai/customer-chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-guest-id': sessionId
        },
        body: JSON.stringify({
          message: text,
          sessionId,
          image: imagePayload
        })
      });

      const data = await res.json();
      hideTypingIndicator();

      if (data.success) {
        appendMessage('assistant', data.answer, {
          products: data.products,
          draftOrder: data.draftOrder,
          tracking: data.tracking
        });
      } else {
        appendMessage('assistant', data.error || 'عذراً، حدث خطأ مؤقت. يرجى المحاولة بعد قليل.');
      }
    } catch (err) {
      hideTypingIndicator();
      appendMessage('assistant', 'تعذر الاتصال بالخادم حالياً. يرجى التحقق من اتصالك بالإنترنت.');
    }
  }

  // Global methods
  window.NajmClient = {
    addToCart: async function(productId) {
      try {
        const guestId = sessionId;
        const res = await fetch('/api/cart/add', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-guest-id': guestId },
          body: JSON.stringify({ productId, quantity: 1 })
        });
        const data = await res.json();
        if (data.success) {
          playChime(750, 0.18);
          // Update cart badge
          const badge = document.getElementById('najmCartCount');
          if (badge) {
            const current = parseInt(badge.textContent || '0', 10);
            badge.textContent = current + 1;
          }
          if (window.ZFB && window.ZFB.Notification) {
            window.ZFB.Notification.show('تمت إضافة المنتج إلى سلتك بنجاح!', 'success');
          } else {
            alert('تمت إضافة المنتج إلى السلة بنجاح!');
          }
        }
      } catch (err) {
        console.error('Add to cart error:', err);
      }
    },

    confirmOrder: async function(draftToken) {
      try {
        const res = await fetch('/api/ai/confirm-order', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-guest-id': sessionId },
          body: JSON.stringify({ draftToken, sessionId })
        });
        const data = await res.json();
        if (data.success) {
          appendMessage('assistant', \`🎉 \${data.message}\nيمكنك متابعة شحنتك عبر: \${data.trackingUrl}\`);
        } else {
          appendMessage('assistant', data.error || 'تعذر تأكيد الطلب.');
        }
      } catch (err) {
        appendMessage('assistant', 'حدث خطأ أثناء تأكيد الطلب.');
      }
    }
  };

  // Event Listeners
  if (heroForm) {
    heroForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const val = heroInput.value.trim();
      if (val) {
        heroInput.value = '';
        sendMessage(val);
      }
    });
  }

  if (chatForm) {
    chatForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const val = chatInput.value.trim();
      if (val) {
        chatInput.value = '';
        sendMessage(val);
      }
    });
  }

  if (closeChatBtn) {
    closeChatBtn.addEventListener('click', closeChatModal);
  }

  if (uploadPillBtn && visionFileInput) {
    uploadPillBtn.addEventListener('click', () => visionFileInput.click());
  }
  if (modalCameraBtn && visionFileInput) {
    modalCameraBtn.addEventListener('click', () => visionFileInput.click());
  }

  if (visionFileInput) {
    visionFileInput.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;

      const formData = new FormData();
      formData.append('image', file);

      openChatModal();
      appendMessage('user', '⏳ جاري رفع الصورة وضغطها...');

      try {
        const res = await fetch('/api/ai/upload-image', {
          method: 'POST',
          body: formData
        });
        const data = await res.json();
        if (data.success) {
          sendMessage('حلل هذه الصورة واقترح منتجات متطابقة من كتالوج المتجر', {
            url: data.imageUrl,
            base64: data.base64,
            mimeType: data.mimeType
          });
        } else {
          appendMessage('assistant', data.error || 'فشل رفع الصورة.');
        }
      } catch (err) {
        appendMessage('assistant', 'تعذر رفع الصورة حالياً.');
      }
    });
  }

  if (pillsRow) {
    pillsRow.addEventListener('click', (e) => {
      const btn = e.target.closest('.najm-pill-btn');
      if (btn && btn.dataset.prompt) {
        sendMessage(btn.dataset.prompt);
      }
    });
  }

  if (soundToggleBtn) {
    soundToggleBtn.addEventListener('click', () => {
      soundEnabled = !soundEnabled;
      soundToggleBtn.style.opacity = soundEnabled ? '1' : '0.4';
    });
  }

  // FAQ Accordion
  document.querySelectorAll('.najm-faq-question').forEach(btn => {
    btn.addEventListener('click', () => {
      const item = btn.closest('.najm-faq-item');
      if (item) {
        item.classList.toggle('active');
      }
    });
  });

  // Init
  loadRecommendations();

})();
`;
fs.writeFileSync('assets/js/najm-chat.js', najmJs.trim(), 'utf8');
console.log('✓ assets/js/najm-chat.js generated');
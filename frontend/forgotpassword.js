// forgotpassword.js - "Forgot password?" popup, shared by the learner and admin login pages.
// Load after api.js. Needs a link with id="forgotLink" on the page.
(function(){
  'use strict';

  const link = document.getElementById('forgotLink');
  if(!link) return;

  // ---- styles (kept here so neither login page needs a CSS change) ----
  const style = document.createElement('style');
  style.textContent = `
    .fp-overlay{position:fixed;inset:0;background:rgba(15,25,45,.55);display:none;align-items:center;justify-content:center;padding:16px;z-index:1000}
    .fp-overlay.open{display:flex}
    .fp-card{background:#fff;width:100%;max-width:420px;border-radius:14px;padding:26px 24px 22px;box-shadow:0 18px 50px rgba(15,25,45,.25);font-family:Inter,Arial,sans-serif;color:#1b2436;position:relative}
    .fp-card h3{font-family:Archivo,Inter,Arial,sans-serif;font-size:1.25rem;color:#16294d;margin:0 0 6px}
    .fp-card p{font-size:.9rem;line-height:1.55;color:#4a5468;margin:0 0 16px}
    .fp-card label{display:block;font-size:.82rem;font-weight:600;color:#16294d;margin-bottom:6px}
    .fp-card input{width:100%;box-sizing:border-box;padding:12px 14px;border:1px solid #d6dbe6;border-radius:9px;font-size:.95rem;font-family:inherit}
    .fp-card input:focus{outline:none;border-color:#284f9e;box-shadow:0 0 0 3px rgba(40,79,158,.15)}
    .fp-card input.invalid{border-color:#b23a34}
    .fp-btn{width:100%;margin-top:14px;padding:12px;border:0;border-radius:9px;background:#16294d;color:#fff;font-weight:600;font-size:.95rem;cursor:pointer;font-family:inherit}
    .fp-btn:disabled{opacity:.6;cursor:default}
    .fp-close{position:absolute;top:10px;right:12px;background:none;border:0;font-size:1.5rem;line-height:1;color:#98a1b3;cursor:pointer}
    .fp-done{display:none}
    .fp-ok{background:#eef6ef;border-left:4px solid #2e7d4f;border-radius:0 8px 8px 0;padding:12px 14px;font-size:.9rem;line-height:1.55;color:#24563a;margin-bottom:4px}
  `;
  document.head.appendChild(style);

  // ---- popup ----
  const overlay = document.createElement('div');
  overlay.className = 'fp-overlay';
  overlay.innerHTML =
    '<div class="fp-card" role="dialog" aria-modal="true" aria-labelledby="fpTitle">'+
      '<button type="button" class="fp-close" aria-label="Close">&times;</button>'+
      '<div class="fp-form">'+
        '<h3 id="fpTitle">Forgot your password?</h3>'+
        '<p>Enter the email you registered with and we will email you a link to choose a new password.</p>'+
        '<form novalidate>'+
          '<label for="fpEmail">Email address</label>'+
          '<input type="email" id="fpEmail" placeholder="you@example.com" autocomplete="email">'+
          '<button type="submit" class="fp-btn">Send reset link</button>'+
        '</form>'+
      '</div>'+
      '<div class="fp-done">'+
        '<h3>Check your email</h3>'+
        '<div class="fp-ok"></div>'+
        '<button type="button" class="fp-btn fp-back">Back to login</button>'+
      '</div>'+
    '</div>';
  document.body.appendChild(overlay);

  const formWrap = overlay.querySelector('.fp-form');
  const doneWrap = overlay.querySelector('.fp-done');
  const form = overlay.querySelector('form');
  const emailInput = overlay.querySelector('#fpEmail');
  const sendBtn = overlay.querySelector('.fp-btn');
  const isEmail = v => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);

  function open(){
    formWrap.style.display = 'block';
    doneWrap.style.display = 'none';
    emailInput.classList.remove('invalid');
    const loginEmail = document.getElementById('loginEmail');
    emailInput.value = loginEmail ? loginEmail.value.trim() : '';
    overlay.classList.add('open');
    setTimeout(()=>emailInput.focus(), 50);
  }
  function close(){ overlay.classList.remove('open'); }

  link.addEventListener('click', e=>{ e.preventDefault(); open(); });
  overlay.querySelector('.fp-close').addEventListener('click', close);
  overlay.querySelector('.fp-back').addEventListener('click', close);
  overlay.addEventListener('click', e=>{ if(e.target===overlay) close(); });
  document.addEventListener('keydown', e=>{ if(e.key==='Escape') close(); });
  emailInput.addEventListener('input', ()=>emailInput.classList.remove('invalid'));

  form.addEventListener('submit', async e=>{
    e.preventDefault();
    const email = emailInput.value.trim();
    if(!isEmail(email)){ emailInput.classList.add('invalid'); emailInput.focus(); return; }

    sendBtn.disabled = true;
    try{
      const res = await apiFetch('/auth/password-reset', { method:'POST', body: JSON.stringify({ email: email }) });
      const out = await res.json().catch(()=>({}));
      if(!res.ok){
        alert(out.detail || 'Could not send the reset link. Please check the email address.');
        return;
      }
      overlay.querySelector('.fp-ok').textContent = out.detail ||
        'If an account exists for that email, a password reset link has been sent. Please check your inbox and spam folder.';
      formWrap.style.display = 'none';
      doneWrap.style.display = 'block';
    }catch(err){
      alert('Could not reach the server. Please try again in a moment.');
    }finally{
      sendBtn.disabled = false;
    }
  });
})();
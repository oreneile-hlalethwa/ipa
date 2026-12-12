(function(){
  'use strict';

  const params = new URLSearchParams(window.location.search);
  const uid = params.get('uid');
  const token = params.get('token');
  // admin reset links carry &for=admin, so every button goes back to the admin login
  const forAdmin = params.get('for') === 'admin';
  const loginUrl = forAdmin ? '../customer/custlogin.html' : 'loginregistration.html#login';

  const resetView = document.getElementById('resetView');
  const doneView = document.getElementById('doneView');
  const form = document.getElementById('resetForm');
  const pw = document.getElementById('newPassword');
  const pw2 = document.getElementById('newPassword2');

  function showDone(title, text, isAdmin){
    resetView.style.display = 'none';
    doneView.style.display = '';
    document.getElementById('doneTitle').textContent = title;
    document.getElementById('doneText').textContent = text;
    document.getElementById('doneBtn').href = (isAdmin || forAdmin) ? '../customer/custlogin.html' : 'loginregistration.html#login';
  }

  // "Remembered it? Back to login" also goes to the right login page
  const backLink = document.querySelector('#resetForm .switch-line a');
  if(backLink) backLink.href = loginUrl;

  if(!uid || !token){
    showDone('Invalid link', 'This reset link is incomplete. Please use the link from your email, or request a new one from the login page.', false);
    return;
  }

  // show / hide password
  document.querySelectorAll('.toggle-pw').forEach(btn=>{
    btn.addEventListener('click', ()=>{
      const input = document.getElementById(btn.dataset.target);
      if(!input) return;
      const showing = input.type === 'text';
      input.type = showing ? 'password' : 'text';
      btn.classList.toggle('off', showing);
      btn.setAttribute('aria-label', showing ? 'Show password' : 'Hide password');
    });
  });
  [pw, pw2].forEach(i=>i.addEventListener('input', ()=>i.classList.remove('invalid')));

  form.addEventListener('submit', async e=>{
    e.preventDefault();
    let ok = true;
    if(pw.value.length < 6){ pw.classList.add('invalid'); ok = false; }
    if(pw2.value !== pw.value || pw2.value.length < 6){ pw2.classList.add('invalid'); ok = false; }
    if(!ok){
      if(pw.value.length < 6) alert('Your new password must be at least 6 characters.');
      else alert('The two passwords do not match.');
      return;
    }

    const btn = form.querySelector('.btn-submit');
    btn.disabled = true;
    try{
      const res = await apiFetch('/auth/password-reset/confirm', {
        method: 'POST',
        body: JSON.stringify({ uid: uid, token: token, password: pw.value }),
      });
      const out = await res.json().catch(()=>({}));
      if(!res.ok){
        if(/at least 6/.test(out.detail || '')){ alert(out.detail); return; }
        showDone('Link expired', out.detail || 'This reset link is invalid or has expired. Please request a new one from the login page.', false);
        return;
      }
      // the old login on this device no longer works, so clear it
      if(typeof clearAuth === 'function') clearAuth();
      showDone('Password changed', out.detail || 'Your password has been changed. You can now log in.', !!out.is_admin);
    }catch(err){
      alert('Could not reach the server. Please try again in a moment.');
    }finally{
      btn.disabled = false;
    }
  });
})();
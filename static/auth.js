/* [AUTH] JWT login gate for the server deployment: overlay + Bearer transport.
   Loaded before every other script; app code reads window.BrycenAuth. */
(function(root){
 'use strict';
 if(typeof root.crypto==='object'&&!root.crypto.randomUUID){
  root.crypto.randomUUID=function randomUUID(){
   return ([1e7]+-1e3+-4e3+-8e3+-1e11).replace(/[018]/g,c=>
    (c^(root.crypto.getRandomValues(new Uint8Array(1))[0]&(15>>(c/4)))).toString(16)
   );
  };
 }
 const ACCESS_KEY='brycen3d_access_token',REFRESH_KEY='brycen3d_refresh_token',STYLE_ID='brycen-auth-style';
 const overlayMarkup=''
  +'<form class="brycen-auth-card" novalidate>'
  +'<h1 class="brycen-auth-title">BRYCEN BPO 3D</h1>'
  +'<p class="brycen-auth-sub">Đăng nhập để sử dụng công cụ.</p>'
  +'<label class="brycen-auth-field"><span>Tên đăng nhập</span><input name="username" autocomplete="username" required></label>'
  +'<label class="brycen-auth-field"><span>Mật khẩu</span><input name="password" type="password" autocomplete="current-password" required></label>'
  +'<button class="brycen-auth-submit" type="submit">Đăng nhập</button>'
  +'<p class="brycen-auth-status" role="alert"></p>'
  +'</form>';
 const overlayStyle='#brycen-auth-backdrop{position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;background:rgba(9,14,22,.62);}'
  +'#brycen-auth-backdrop .brycen-auth-card{width:min(360px,92vw);background:#151c26;color:#e8edf4;border:1px solid #2a3542;border-radius:12px;padding:24px 28px;box-shadow:0 18px 48px rgba(0,0,0,.45);font:14px/1.5 system-ui,sans-serif;}'
  +'#brycen-auth-backdrop .brycen-auth-title{margin:0 0 4px;font-size:17px;font-weight:600;}'
  +'#brycen-auth-backdrop .brycen-auth-sub{margin:0 0 16px;color:#8fa1b5;font-size:12.5px;}'
  +'#brycen-auth-backdrop .brycen-auth-field{display:block;margin-bottom:12px;}'
  +'#brycen-auth-backdrop .brycen-auth-field span{display:block;margin-bottom:4px;font-size:12px;color:#8fa1b5;}'
  +'#brycen-auth-backdrop .brycen-auth-field input{width:100%;box-sizing:border-box;padding:9px 10px;border:1px solid #2a3542;border-radius:8px;background:#0e141c;color:#e8edf4;font:inherit;}'
  +'#brycen-auth-backdrop .brycen-auth-field input:focus{outline:none;border-color:#3b82f6;}'
  +'#brycen-auth-backdrop .brycen-auth-submit{width:100%;padding:10px;border:0;border-radius:8px;background:#2563eb;color:#fff;font:inherit;font-weight:600;cursor:pointer;}'
  +'#brycen-auth-backdrop .brycen-auth-submit:disabled{opacity:.6;cursor:default;}'
  +'#brycen-auth-backdrop .brycen-auth-status{min-height:18px;margin:10px 0 0;color:#f87171;font-size:12.5px;}';
 let overlay=null,usernameInput=null,passwordInput=null,submitButton=null,statusEl=null,waiters=[],submitting=false,refreshPromise=null,ensurePromise=null;
 function read(key){try{return root.localStorage.getItem(key)||'';}catch(error){return '';}}
 function access(){return read(ACCESS_KEY);}
 function authHeaders(extra){const headers={...(extra||{})},token=access();if(token)headers['Authorization']='Bearer '+token;return headers;}
 function store(access_token,refresh_token){try{if(access_token)root.localStorage.setItem(ACCESS_KEY,access_token);if(refresh_token)root.localStorage.setItem(REFRESH_KEY,refresh_token);}catch(error){}}
 function clear(){try{root.localStorage.removeItem(ACCESS_KEY);root.localStorage.removeItem(REFRESH_KEY);}catch(error){}}
 function ensureOverlay(){
  if(overlay)return;
  if(!root.document.getElementById(STYLE_ID)){const style=root.document.createElement('style');style.id=STYLE_ID;style.textContent=overlayStyle;root.document.head.append(style);}
  overlay=root.document.createElement('div');overlay.id='brycen-auth-backdrop';overlay.hidden=true;
  overlay.innerHTML=overlayMarkup;
  root.document.body.append(overlay);
  usernameInput=overlay.querySelector('input[name=username]');passwordInput=overlay.querySelector('input[name=password]');
  submitButton=overlay.querySelector('.brycen-auth-submit');statusEl=overlay.querySelector('.brycen-auth-status');
  overlay.querySelector('form').addEventListener('submit',async event=>{
   event.preventDefault();
   if(submitting)return;submitting=true;
   const username=usernameInput.value.trim(),password=passwordInput.value;
   submitButton.disabled=true;statusEl.textContent='Đang đăng nhập…';
   try{
    const response=await root.fetch('/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username,password})});
    const result=await response.json().catch(()=>({}));
    if(!response.ok)throw Error(result?.error||('HTTP '+response.status));
    store(result.access_token,result.refresh_token);
    statusEl.textContent='';overlay.hidden=true;passwordInput.value='';
    const pending=waiters.splice(0);for(const resolve of pending)resolve(true);
   }catch(error){statusEl.textContent=error.message||'Đăng nhập thất bại.';passwordInput.select();}
   finally{submitting=false;submitButton.disabled=false;}
  });
 }
 function showLogin(){
  ensureOverlay();
  statusEl.textContent='';overlay.hidden=false;passwordInput.value='';
  usernameInput.focus();
  return new Promise(resolve=>{waiters.push(resolve);});
 }
 function refreshSingle(){
  if(refreshPromise)return refreshPromise;
  refreshPromise=(async()=>{
   try{
    const token=read(REFRESH_KEY);
    if(!token)return false;
    const response=await root.fetch('/api/auth/refresh',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({refresh_token:token})});
    const result=await response.json().catch(()=>({}));
    if(!response.ok)return false;
    store(result.access_token,result.refresh_token);
    return true;
   }catch(error){return false;}
   finally{root.setTimeout(()=>{refreshPromise=null;},0);}
  })();
  return refreshPromise;
 }
 async function ensure(){
  if(!ensurePromise)ensurePromise=(async()=>{
   if(access()){
    try{const response=await root.fetch('/api/auth/me',{headers:authHeaders()});if(response.ok)return true;}catch(error){}
   }
   if(await refreshSingle())return true;
   clear();
   await showLogin();
   return true;
  })();
  return ensurePromise;
 }
 async function recover(){
  if(await refreshSingle())return true;
  clear();
  await showLogin();
  return true;
 }
 async function logout(){
  const token=read(REFRESH_KEY);
  if(token){try{await root.fetch('/api/auth/logout',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({refresh_token:token})});}catch(error){}}
  clear();
 }
 root.BrycenAuth={ensure,authHeaders,recover,logout,access,store,clear};
})(window);

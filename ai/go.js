/* 포털 로그인(같은 탭의 irb_tk 토큰)으로 AI 심의 세션을 연다. 토큰은 서버로만 보내고 저장하지 않음 */
(function(){
  var msg=document.getElementById('msg');
  function fail(t,demo){msg.innerHTML='<p>'+t+'</p><a class="btn" href="../portal/#login">포털에서 로그인</a>'+(demo?'<a class="btn g" href="index.php?demo=1">데모 사용자로 둘러보기</a>':'');}
  var tk='';try{tk=sessionStorage.getItem('irb_tk')||''}catch(e){}
  function demoAvail(cb){fetch('../irb/api.php?a=public',{headers:{'X-IRB':'1'}}).then(function(r){return r.json()}).then(function(j){cb(!!(j&&j.mock))}).catch(function(){cb(false)})}
  if(!tk){demoAvail(function(d){fail('연구지원 포털에 로그인한 뒤, 포털의 <b>AI 심의</b> 카드로 들어오세요.',d)});return}
  fetch('../irb/api.php?a=ai_sso',{method:'POST',credentials:'same-origin',headers:{'X-IRB':'1','X-IRB-Token':tk,'Content-Type':'application/json'},body:'{}'})
   .then(function(r){return r.json().then(function(j){return {ok:r.ok,j:j}})})
   .then(function(x){if(x.ok&&x.j&&x.j.ok){location.replace('index.php')}else{demoAvail(function(d){fail((x.j&&x.j.error)||'로그인이 만료되었습니다. 포털에서 다시 로그인하세요.',d)})}})
   .catch(function(){fail('서버에 연결하지 못했습니다. 잠시 뒤 다시 시도하세요.',false)});
})();

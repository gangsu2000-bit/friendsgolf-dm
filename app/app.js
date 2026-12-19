// Friends Golf 球友會 — 前端
(function () {
  var CFG = window.FG_CONFIG, C = window.FG_COURSES;
  var LIVE = !!(CFG.LIFF_ID && CFG.API_URL);
  var LEVELS = ['100+', '90~100', '80~90', '80以下'];
  var TAGS = ['新手友善', '女生友善', '早場', '打完聚餐', '認真打', '輕鬆打'];
  var EVENT_KINDS = ['月例賽', '新手下場團', '球友聚會', '其他活動'];
  var WEEK = ['日','一','二','三','四','五','六'];
  var ERR = {
    not_member: '查無此手機號碼的會員資料。請確認是 17fit 登記的手機，或洽櫃台。',
    phone_bound_to_other: '這個手機號碼已綁定其他 LINE 帳號，請洽櫃台協助。',
    bad_phone: '手機號碼格式不正確（09 開頭共 10 碼）。',
    full: '名額已滿。', already: '你已經申請過了。', is_host: '你是這場球局的主揪。',
    round_not_found: '球局已取消或不存在。', event_not_found: '活動已結束或不存在。',
    invalid_token: '登入已過期，請重新開啟。', not_registered: '請先完成會員驗證。',
    forbidden: '沒有權限。', bad_date: '日期不正確。', bad_time: '時間不正確。', bad_score: '桿數不正確。',
    low_manner: '球品溫度低於 30°，暫時無法申請或揪球，請洽 Friends Golf 櫃台。',
    not_reviewable: '已超過可評價的期間。',
    bad_body: '請輸入內容。', bad_course: '請選擇球場。', bad_title: '請輸入活動名稱。', bad_cap: '名額不正確。'
  };

  // ───────── 小工具 ─────────
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
  function ymd(d) { return d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2); }
  function addDays(n) { var d = new Date(); d.setHours(0,0,0,0); d.setDate(d.getDate()+n); return d; }
  function dateLabel(ds) { var d = new Date(ds+'T00:00:00'), diff = Math.round((d - addDays(0))/86400000);
    return (d.getMonth()+1)+'/'+d.getDate()+'（'+WEEK[d.getDay()]+'）'+(diff===0?' 今天':diff===1?' 明天':''); }
  function isWeekend(ds) { var w = new Date(ds+'T00:00:00').getDay(); return w===0 || w===6; }
  function levelOf(avg) { return !avg ? '未設定' : avg>=100?'100+':avg>=90?'90~100':avg>=80?'80~90':'80以下'; }
  function money(n) { return 'NT$' + Number(n||0).toLocaleString(); }
  function courseInfo(o) { var c = C.byId(o.course_id); return { name:o.course_name, area:c ? c.area : '', region:c ? c.region : '' }; }
  function toast(msg) { var t = document.getElementById('toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(function () { t.classList.remove('show'); }, 2200); }
  function errMsg(e) { return ERR[e && (e.code || e.message)] || '發生錯誤，請稍後再試（' + (e && (e.code || e.message)) + '）'; }

  // ───────── API ─────────
  var idToken = null;
  function call(action, params) {
    if (!LIVE) return window.FG_MOCK.call(action, params);
    var body = Object.assign({ action: action }, params || {});
    return fetch(CFG.API_URL, { method:'POST', headers:{ 'Content-Type':'application/json', Authorization:'Bearer ' + idToken }, body:JSON.stringify(body) })
      .then(function (r) { return r.json().then(function (j) {
        if (!r.ok) { var e = new Error(j.error || 'http_' + r.status); e.code = j.error;
          if (e.code === 'invalid_token') { liff.logout(); liff.login({ redirectUri: location.href }); }
          throw e; }
        return j; }); });
  }

  // ───────── 狀態 ─────────
  var data = null, ui = { tab:'rounds', region:'all', course:'all', when:'all', adminQ:'' }, adminMembers = null;
  var app = document.getElementById('app');
  var busy = false;
  function run(promise, okMsg) {
    if (busy) return Promise.resolve();
    busy = true; document.body.classList.add('busy');
    return promise.then(function (out) { return refresh().then(function () { if (okMsg) toast(typeof okMsg === 'function' ? okMsg(out) : okMsg); }); })
      .catch(function (e) { toast(errMsg(e)); })
      .then(function () { busy = false; document.body.classList.remove('busy'); });
  }
  function refresh() { return call('feed').then(function (d) { data = d; render(); }); }
  function myId() { return data.me.id; }

  // ───────── 啟動 ─────────
  function boot() {
    var p = LIVE ? liff.init({ liffId: CFG.LIFF_ID }).then(function () {
      if (!liff.isLoggedIn()) { liff.login({ redirectUri: location.href }); return new Promise(function () {}); }
      idToken = liff.getIDToken();
    }) : Promise.resolve();
    p.then(function () { return call('whoami'); })
      .then(function (w) { if (!w.bound) { renderGate(w.line_name); return; } return refresh().then(openDeepLink); })
      .catch(function (e) { app.innerHTML = '<div class="err-box">無法載入球友會：' + esc(errMsg(e)) + '<br>請關閉後重新開啟，或洽 Friends Golf 櫃台。</div>'; });
  }
  function openDeepLink() {
    var m = (location.search + location.hash).match(/[?&#]r=([\w-]+)/); if (!m) return;
    var r = findRound(m[1]); if (r) detail(r);
  }

  // ───────── 會員入口 ─────────
  function renderGate(lineName) {
    app.innerHTML =
      '<div class="gate"><div class="brand" style="margin-bottom:28px">FRIENDS <b>GOLF</b><small>球 友 會 · MEMBERS ONLY</small></div>' +
      '<h1>從模擬器，<br>到<em>一起下場</em></h1>' +
      '<p>Friends Golf 會員專屬的下場揪球社群。<br>跟每週在店裡碰面的球友，一起去打真正的 18 洞。</p>' +
      '<ul><li>找有空位的球局，或把自己的空位分享出去</li><li>參加店家主辦的月例賽、新手下場團</li><li>程度以模擬器平均桿數顯示，不怕配錯組</li></ul>' +
      '<form id="gateForm" class="form" style="padding:0">' +
      '<div class="field"><label>暱稱（球友看到的名字）</label><input name="nickname" maxlength="12" required value="' + esc(lineName || '') + '"></div>' +
      '<div class="field"><label>17fit 會員手機號碼</label><input name="phone" inputmode="tel" maxlength="12" required placeholder="09xxxxxxxx"></div>' +
      '<button class="btn btn-gold" type="submit">驗證會員並進入</button>' +
      '<p class="hint" style="margin:0">' + (LIVE ? '只需驗證一次，之後用 LINE 自動登入。' : '※ 示範模式：輸入任意 09 開頭 10 碼即可進入。') + '</p>' +
      '</form></div>';
  }

  // ───────── 揪球 ─────────
  function seatsLeft(r) { return r.size - r.companions - r.members.length; }
  function roundCard(r) {
    var c = courseInfo(r), open = seatsLeft(r), mine = r.host_id === myId(), host = r.members.filter(function (m) { return m.id === r.host_id; })[0] || {};
    var badge = mine ? '<span class="badge mine">我是主揪</span>'
      : r.my_status === 'accepted' ? '<span class="badge mine">已加入</span>'
      : r.my_status === 'applied' ? '<span class="badge pending">等待主揪確認</span>'
      : open > 0 ? '<span class="badge">缺 ' + open + ' 位</span>' : '<span class="badge full">已滿</span>';
    var seats = r.members.map(function (m) { return '<div class="seat taken' + (m.id === r.host_id ? ' host' : '') + '" title="' + esc(m.nickname) + '">' + esc((m.nickname || '?').charAt(0)) + '</div>'; }).join('');
    for (var i = 0; i < r.companions; i++) seats += '<div class="seat comp" title="主揪的同行友人">友</div>';
    for (var j = 0; j < open; j++) seats += '<div class="seat open">＋</div>';
    var avgs = r.members.map(function (m) { return m.sim_avg; }).filter(Boolean);
    var tags = (avgs.length ? '<span class="tag hl">平均 ' + Math.round(avgs.reduce(function (a, b) { return a + b; }, 0) / avgs.length) + ' 桿</span>' : '') +
      (r.carpool ? '<span class="tag hl">🚗 共乘</span>' : '') + (r.level ? '<span class="tag">希望 ' + esc(r.level) + '</span>' : '') +
      (r.tags || []).map(function (t) { return '<span class="tag">#' + esc(t) + '</span>'; }).join('');
    var act;
    if (mine) act = '<button class="btn btn-line" data-share="' + r.id + '">分享到 LINE</button><button class="btn btn-red" data-cancel="' + r.id + '">取消球局</button>';
    else if (r.my_status === 'accepted') act = '<button class="btn btn-ghost" data-detail="' + r.id + '">查看詳情</button><button class="btn btn-red" data-leave="' + r.id + '">退出</button>';
    else if (r.my_status === 'applied') act = '<button class="btn btn-ghost" data-withdraw="' + r.id + '">取消申請</button>';
    else act = '<button class="btn btn-gold" data-detail="' + r.id + '" ' + (open <= 0 ? 'disabled' : '') + '>' + (open > 0 ? '查看並申請' : '已額滿') + '</button>';
    var appl = '';
    if (mine && r.applicants.length) appl = '<div class="applicants"><h4>申請中（' + r.applicants.length + '）</h4>' + r.applicants.map(function (a) {
      return '<div class="appl"><div class="av">' + esc((a.nickname || '?').charAt(0)) + '</div><div class="meta">' + esc(a.nickname) + '<small>模擬器平均 ' + (a.sim_avg || '—') + ' 桿</small></div>' +
        '<button class="btn btn-gold btn-sm" data-accept="' + r.id + '|' + a.id + '">接受</button><button class="btn btn-ghost btn-sm" data-decline="' + r.id + '|' + a.id + '">婉拒</button></div>'; }).join('') + '</div>';
    return '<article class="card"><div class="row"><div><div class="when">' + dateLabel(r.play_date) + ' · 開球 ' + esc(r.tee_time) + '</div>' +
      '<div class="course">' + esc(c.name) + '<small>' + (c.area ? esc(c.area) + ' · ' : '') + '主揪 ' + esc(host.nickname || '') + ' · 每人約 ' + money(r.cost) + '</small></div></div>' + badge + '</div>' +
      '<div class="seats">' + seats + '</div><div class="tags">' + tags + '</div>' +
      (r.note ? '<div class="note">「' + esc(r.note) + '」</div>' : '') + appl + '<div class="actions">' + act + '</div></article>';
  }

  function renderRounds() {
    var cp = [{ id:'all', name:'全部地區' }].concat(C.regions).map(function (rg) { return '<button class="pill' + (ui.region === rg.id ? ' on' : '') + '" data-fregion="' + rg.id + '">' + rg.name + '</button>'; }).join('');
    var csel = '<div style="padding:8px 16px 0"><select id="fCourse"><option value="all">' + (ui.region === 'all' ? '全部球場' : '此地區全部球場') + '</option>' + C.options(ui.course, ui.region, false) + '</select></div>';
    var wp = [['all','不限'],['weekday','平日'],['weekend','週末'],['mine','我的球局']].map(function (w) { return '<button class="pill' + (ui.when === w[0] ? ' on' : '') + '" data-fwhen="' + w[0] + '">' + w[1] + '</button>'; }).join('');
    var rs = data.rounds.filter(function (r) {
      if (ui.region !== 'all' && courseInfo(r).region !== ui.region) return false;
      if (ui.course !== 'all' && r.course_id !== ui.course) return false;
      if (ui.when === 'weekday' && isWeekend(r.play_date)) return false;
      if (ui.when === 'weekend' && !isWeekend(r.play_date)) return false;
      if (ui.when === 'mine' && !r.my_status) return false;
      return true;
    });
    return '<section class="hero"><h1>店裡的球友，<br><em>一起去下場</em></h1><p>會員把訂到的空位分享出來，申請後由主揪確認。球局、費用、共乘都在這裡說清楚。</p></section>' +
      '<div class="filters">' + cp + '</div>' + csel + '<div class="filters" style="padding-top:8px">' + wp + '</div>' +
      '<div class="list">' + (rs.length ? rs.map(roundCard).join('') : '<div class="empty">目前沒有符合的球局<br><button class="btn btn-gold" style="margin:12px auto 0;max-width:200px" data-go="create">我有空位，來揪人</button></div>') + '</div>';
  }

  // ───────── 活動 ─────────
  function renderEvents() {
    return '<section class="hero"><h1>店家主辦，<br><em>每月一起下場</em></h1><p>旗艦店每月固定辦活動。第一次下場、或還不認識其他球友，從這裡開始最輕鬆。</p></section>' +
      '<div class="list">' + (data.events.length ? data.events.map(function (e) {
        var c = courseInfo(e), n = e.signups.length, on = e.signups.some(function (s) { return s.id === myId(); }), full = n >= e.cap;
        return '<article class="event"><div class="kind">' + esc(e.kind) + '</div><h3>' + esc(e.title) + '</h3>' +
          '<p>📅 ' + dateLabel(e.event_date) + ' ' + esc(e.tee) + '<br>⛳ ' + esc(c.name) + (c.area ? '（' + esc(c.area) + '）' : '') + '<br>💰 每人 ' + money(e.fee) + '</p>' +
          (e.description ? '<p style="margin-top:8px">' + esc(e.description) + '</p>' : '') +
          '<div class="bar"><i style="width:' + Math.min(100, n / e.cap * 100) + '%"></i></div><div class="bar-l"><span>已報名 ' + n + ' / ' + e.cap + ' 人</span><span>' + (full ? '額滿' : '剩 ' + (e.cap - n) + ' 位') + '</span></div>' +
          '<div class="actions">' + (on ? '<button class="btn btn-red" data-eleave="' + e.id + '">取消報名</button>' : '<button class="btn btn-gold" data-ejoin="' + e.id + '" ' + (full ? 'disabled' : '') + '>' + (full ? '已額滿' : '我要報名') + '</button>') + '</div></article>';
      }).join('') : '<div class="empty">目前沒有活動，敬請期待</div>') + '</div>';
  }

  // ───────── 球友圈 ─────────
  function renderFeed() {
    return '<section class="hero"><h1>球友圈</h1><p>下場回來分享成績與心得，標記一起打的球友。</p></section>' +
      '<div class="list"><button class="btn btn-ghost" data-compose>＋ 分享我的下場紀錄</button>' + data.posts.map(function (p) {
        var a = p.author || {}, liked = p.likes.indexOf(myId()) >= 0;
        return '<article class="card"><div class="post-head"><div class="av' + (a.id === myId() ? ' gold' : '') + '">' + esc((a.nickname || '?').charAt(0)) + '</div>' +
          '<div class="nm">' + esc(a.nickname) + '<small>' + dateLabel(p.played_on) + ' · ' + esc(p.course_name) + '</small></div>' +
          '<div class="score"><b>' + p.score + '</b><span>桿</span></div></div>' +
          '<div class="post-body">' + esc(p.body) + '</div>' +
          (p.with_names.length ? '<div class="tags" style="margin-top:8px">' + p.with_names.map(function (w) { return '<span class="tag">@' + esc(w) + '</span>'; }).join('') + '</div>' : '') +
          '<div class="post-foot"><button class="' + (liked ? 'on' : '') + '" data-like="' + p.id + '">' + (liked ? '❤️' : '🤍') + ' ' + p.likes.length + '</button>' +
          (a.sim_avg ? '<span>模擬器平均 ' + a.sim_avg + ' → 實戰 ' + p.score + '</span>' : '') + '</div></article>';
      }).join('') + '</div>';
  }

  // ───────── 揪人 ─────────
  var draft = { course_id: C.idByName('北投國華高爾夫俱樂部'), courseName:'', play_date: ymd(addDays(7)), tee_time:'07:00', have:2, cost:3500, carpool:'', level:'', tags:[], note:'' };
  function seg(name, arr, cur, fmt) { return '<div class="seg">' + arr.map(function (x) { return '<button type="button" class="' + (String(x) === String(cur) ? 'on' : '') + '" data-seg="' + name + '" data-val="' + esc(x) + '">' + (fmt ? fmt(x) : esc(x)) + '</button>'; }).join('') + '</div>'; }
  function renderCreate() {
    var dOpts = ''; for (var i = 0; i <= 60; i++) { var k = ymd(addDays(i)); dOpts += '<option value="' + k + '"' + (k === draft.play_date ? ' selected' : '') + '>' + dateLabel(k) + '</option>'; }
    return '<section class="hero"><h1>訂到球場了？<br><em>把空位分享給球友</em></h1><p>只有 Friends Golf 會員看得到。申請的人由你確認後才會加入。</p></section>' +
      '<form class="form" id="createForm">' +
      '<div class="field"><label>球場（依地區・縣市分類）</label><select name="course_id">' + C.options(draft.course_id, 'all', true) + '</select></div>' +
      (draft.course_id === 'other' ? '<div class="field"><label>球場名稱</label><input name="courseName" maxlength="40" required placeholder="輸入球場名稱" value="' + esc(draft.courseName) + '"></div>' : '') +
      '<div class="grid2"><div class="field"><label>日期</label><select name="play_date">' + dOpts + '</select></div><div class="field"><label>開球時間</label><input name="tee_time" type="time" required value="' + esc(draft.tee_time) + '"></div></div>' +
      '<div class="field"><label>目前已確定幾人（含自己）</label>' + seg('have', [1,2,3], draft.have, function (x) { return x + ' 人 · 缺 ' + (4 - x); }) + '<p class="hint" style="margin-top:6px">非會員的同行友人也算在內，會顯示為「友」。</p></div>' +
      '<div class="field"><label>每人預估費用（果嶺＋桿弟＋球車）</label><input name="cost" type="number" inputmode="numeric" min="0" max="50000" step="100" value="' + draft.cost + '"></div>' +
      '<div class="field"><label>共乘（選填）</label><input name="carpool" maxlength="40" placeholder="例：北投旗艦店 05:40 出發，可載 2 人" value="' + esc(draft.carpool) + '"></div>' +
      '<div class="field"><label>希望程度（模擬器平均桿數）</label>' + seg('level', [''].concat(LEVELS), draft.level, function (x) { return x || '不限'; }) + '</div>' +
      '<div class="field"><label>球局氣氛（最多 3 個）</label><div class="seg">' + TAGS.map(function (t) { return '<button type="button" class="' + (draft.tags.indexOf(t) >= 0 ? 'on' : '') + '" data-tag="' + t + '">#' + t + '</button>'; }).join('') + '</div></div>' +
      '<div class="field"><label>給球友的話（選填）</label><textarea name="note" maxlength="120" placeholder="例：平日早場，打完回台北吃早午餐">' + esc(draft.note) + '</textarea></div>' +
      '<div class="rules">費用由球友在球場各自支付，平台不經手金流。<br>開球 <b>48 小時</b>內取消球局，主揪球品溫度 −3°。<a href="#" data-mrules>球品溫度規則</a></div>' +
      '<button class="btn btn-gold" type="submit">發佈球局</button></form>';
  }
  function syncDraft() {
    var f = document.getElementById('createForm'); if (!f) return;
    draft.course_id = f.course_id.value; if (f.courseName) draft.courseName = f.courseName.value;
    draft.play_date = f.play_date.value; draft.tee_time = f.tee_time.value || draft.tee_time;
    draft.cost = Math.max(0, Number(f.cost.value) || 0); draft.carpool = f.carpool.value; draft.note = f.note.value;
  }

  // ───────── 我的 ─────────
  function renderMy() {
    var m = data.me, mine = data.rounds.filter(function (r) { return r.my_status; });
    var evs = data.events.filter(function (e) { return e.signups.some(function (s) { return s.id === m.id; }); });
    return '<div class="profile"><div class="top-row"><div class="avatar">' + esc((m.nickname || '?').charAt(0)) + '</div><div><div class="nm">' + esc(m.nickname) + ' <button class="btn-sm btn-ghost btn" style="display:inline-block;padding:3px 8px;font-size:11px" data-rename>改暱稱</button></div>' +
      '<div class="meta">Friends Golf 北投旗艦店會員 · 程度 ' + levelOf(m.sim_avg) + '</div></div></div>' +
      '<div class="stats"><div class="stat"><b>' + (m.sim_avg || '—') + '</b><span>模擬器平均桿數</span></div><div class="stat"><b>' + m.rounds_played + '</b><span>球友會下場次數</span></div><button class="stat" data-mrules style="border:0;font:inherit;color:inherit;cursor:pointer"><b>' + Number(m.manner).toFixed(1) + '°</b><span>球品溫度 ⓘ</span></button></div>' +
      '<p class="sim-note">※ 模擬器平均桿數由店家依旗艦店模擬器紀錄登錄' + (m.sim_avg ? '' : '，尚未登錄的請洽櫃台') + '。球品溫度：打完一場 +0.5、同組好評 +0.2、48 小時內退出 −3、放鳥 −5，點上方數字看完整規則。</p></div>' +
      (Number(m.manner) < m.manner_min ? '<div class="err-box" style="margin:0 16px 8px">球品溫度低於 ' + m.manner_min + '°，暫時無法申請或揪球。請洽 Friends Golf 櫃台。</div>' : '') +
      renderPast() +
      '<div class="section-t">我的球局</div><div class="list">' + (mine.length ? mine.map(roundCard).join('') : '<div class="empty">還沒有球局<br><button class="btn btn-gold" style="margin:12px auto 0;max-width:200px" data-go="rounds">去找球局</button></div>') + '</div>' +
      (evs.length ? '<div class="section-t">已報名活動</div><div class="list">' + evs.map(function (e) { return '<div class="card"><div class="when">' + dateLabel(e.event_date) + '</div><div class="course">' + esc(e.title) + '</div></div>'; }).join('') + '</div>' : '') +
      (m.is_admin ? '<div class="section-t">店家管理</div><div class="list"><button class="btn btn-gold" data-go="admin">開啟管理頁（活動・會員）</button></div>' : '') +
      '<div class="list"><a class="btn btn-line" href="https://line.me/R/ti/p/@005viumy" target="_blank" rel="noopener">LINE 聯絡 Friends Golf</a>' +
      (LIVE ? '' : '<button class="btn btn-ghost" data-reset>重設示範資料</button>') + '</div>' +
      (LIVE ? '' : '<p class="demo">※ 示範模式：資料只存在本機瀏覽器。示範帳號預設為店家管理員。</p>');
  }

  function renderPast() {
    var ps = data.past_rounds || []; if (!ps.length) return '';
    return '<div class="section-t">最近打完的球局 · 給球友好評</div><div class="list">' + ps.map(function (r) {
      return '<div class="card"><div class="when">' + dateLabel(r.play_date) + ' · ' + esc(r.tee_time) + '</div><div class="course">' + esc(r.course_name) + '</div>' +
        r.members.filter(function (x) { return x.id !== myId(); }).map(function (x) {
          var praised = r.praised.indexOf(x.id) >= 0, ns = r.noshow.indexOf(x.id) >= 0;
          return '<div class="appl"><div class="av">' + esc((x.nickname || '?').charAt(0)) + '</div><div class="meta">' + esc(x.nickname) + (x.id === r.host_id ? '<small>主揪</small>' : '') + '</div>' +
            (ns ? '<span class="badge full">已回報放鳥</span>' :
              '<button class="btn btn-sm ' + (praised ? 'btn-ghost' : 'btn-gold') + '" data-praise="' + r.id + '|' + x.id + '" ' + (praised ? 'disabled' : '') + '>' + (praised ? '已好評' : '👍 好評') + '</button>' +
              (r.can_report ? '<button class="btn btn-sm btn-red" data-noshow="' + r.id + '|' + x.id + '|' + esc(x.nickname) + '">放鳥</button>' : '')) + '</div>';
        }).join('') + '</div>';
    }).join('') + '<p class="hint" style="margin:0 4px">好評可在打完 7 天內給，每人每場一次。主揪可在打完 3 天內回報沒出現的球友。</p></div>';
  }
  function mannerRules() {
    openSheet('<h3>球品溫度規則</h3><p class="sub">讓大家放心約球的信用分數。從 36.5° 開始，範圍 0 ~ 99.9°。</p>' +
      '<div class="kv"><span>打完一場球局</span><b style="color:var(--gold)">+0.5°</b></div>' +
      '<div class="kv"><span>同組球友給好評（每人每場一次）</span><b style="color:var(--gold)">+0.2°</b></div>' +
      '<div class="kv"><span>已確定加入，開球前 48 小時內退出</span><b>−3°</b></div>' +
      '<div class="kv"><span>主揪在開球前 48 小時內取消球局</span><b>−3°</b></div>' +
      '<div class="kv"><span>放鳥（主揪於打完 3 天內回報）</span><b>−5°，該場完成分不計</b></div>' +
      '<div class="rules" style="margin:14px 0">低於 <b>30°</b> 時暫停申請與揪球，請到櫃台由店家確認後恢復。<br>48 小時前退出、申請中取消、被婉拒都不扣分。<br>如有誤報（例如天候封場），請聯絡店家更正。</div>' +
      '<div class="actions"><button class="btn btn-ghost" data-close>知道了</button></div>');
  }

  // ───────── 管理 ─────────
  var edraft = { kind:'月例賽', title:'', course_id:C.idByName('北投國華高爾夫俱樂部'), event_date:ymd(addDays(14)), tee:'06:30', cap:24, fee:3600, description:'' };
  function renderAdmin() {
    if (!data.me.is_admin) return '<div class="empty">沒有權限</div>';
    var dOpts = ''; for (var i = 1; i <= 120; i++) { var k = ymd(addDays(i)); dOpts += '<option value="' + k + '"' + (k === edraft.event_date ? ' selected' : '') + '>' + dateLabel(k) + '</option>'; }
    var ms = (adminMembers || []).filter(function (m) { var q = ui.adminQ.trim(); return !q || (m.nickname || '').indexOf(q) >= 0 || (m.phone || '').indexOf(q) >= 0 || (m.name || '').indexOf(q) >= 0; }).slice(0, 100);
    return '<section class="hero"><h1>店家管理</h1><p>建立活動、匯入 17fit 會員名單、登錄模擬器平均桿數。</p></section>' +
      '<div class="section-t">新增活動</div><form class="form" id="eventForm">' +
      '<div class="field"><label>類型</label>' + seg('ekind', EVENT_KINDS, edraft.kind) + '</div>' +
      '<div class="field"><label>活動名稱</label><input name="title" maxlength="40" required placeholder="例：Friends Golf 一月月例賽" value="' + esc(edraft.title) + '"></div>' +
      '<div class="field"><label>球場</label><select name="course_id">' + C.options(edraft.course_id, 'all', false) + '</select></div>' +
      '<div class="grid2"><div class="field"><label>日期</label><select name="event_date">' + dOpts + '</select></div><div class="field"><label>時間</label><input name="tee" maxlength="20" value="' + esc(edraft.tee) + '"></div></div>' +
      '<div class="grid2"><div class="field"><label>名額</label><input name="cap" type="number" min="1" max="200" required value="' + edraft.cap + '"></div><div class="field"><label>每人費用</label><input name="fee" type="number" min="0" step="100" value="' + edraft.fee + '"></div></div>' +
      '<div class="field"><label>說明</label><textarea name="description" maxlength="300">' + esc(edraft.description) + '</textarea></div>' +
      '<button class="btn btn-gold" type="submit">建立活動</button></form>' +
      (data.events.length ? '<div class="list">' + data.events.map(function (e) { return '<div class="card row"><div><div class="when">' + dateLabel(e.event_date) + ' · ' + e.signups.length + '/' + e.cap + ' 人</div><div class="course">' + esc(e.title) + '</div></div><button class="btn btn-red btn-sm" data-edel="' + e.id + '">刪除</button></div>'; }).join('') + '</div>' : '') +
      '<div class="section-t">匯入 17fit 會員名單</div><form class="form" id="importForm">' +
      '<div class="field"><label>每行一位：手機,姓名（從 17fit 匯出的 Excel 複製兩欄貼上即可）</label><textarea name="rows" rows="5" placeholder="0912345678,王小明&#10;0987654321,陳美美"></textarea></div>' +
      '<button class="btn btn-ghost" type="submit">匯入（已存在的手機只會更新姓名）</button></form>' +
      '<div class="section-t">會員與模擬器平均桿數 <button class="btn btn-ghost btn-sm" data-mreload>重新整理</button></div>' +
      '<div style="padding:8px 16px"><input id="mq" placeholder="搜尋暱稱／姓名／手機" value="' + esc(ui.adminQ) + '"></div>' +
      (adminMembers ? '<div style="padding:0 16px 16px"><table class="mtable"><tr><th>會員</th><th>LINE</th><th>平均桿數</th><th>溫度</th></tr>' + ms.map(function (m) {
        return '<tr><td>' + esc(m.nickname || m.name || '（未綁定）') + '<br><small style="color:var(--ink-dim)">' + esc(m.phone) + '</small></td>' +
          '<td><span class="dot' + (m.line_user_id ? ' on' : '') + '"></span>' + (m.line_user_id ? '已綁定' : '未綁定') + '</td>' +
          '<td><input type="number" min="50" max="160" data-simavg="' + m.id + '" value="' + (m.sim_avg || '') + '"></td>' +
          '<td><input type="number" min="0" max="99.9" step="0.1" data-manner="' + m.id + '" value="' + Number(m.manner).toFixed(1) + '"' + (Number(m.manner) < data.me.manner_min ? ' style="color:var(--red,#e5584f)"' : '') + '></td></tr>'; }).join('') +
        '</table><p class="hint" style="margin-top:6px">共 ' + adminMembers.length + ' 位，顯示前 100 筆。輸入後離開欄位即儲存。溫度低於 30° 的會員無法申請或揪球，確認後可在這裡調回。</p></div>'
        : '<div class="empty">載入中…</div>');
  }
  function loadAdminMembers() { return call('admin_members').then(function (ms) { adminMembers = ms; if (ui.tab === 'admin') render(); }).catch(function (e) { toast(errMsg(e)); }); }

  // ───────── 外框 ─────────
  function render() {
    var keepY = window.scrollY;
    var body = ui.tab === 'events' ? renderEvents() : ui.tab === 'feed' ? renderFeed() : ui.tab === 'create' ? renderCreate() : ui.tab === 'my' ? renderMy() : ui.tab === 'admin' ? renderAdmin() : renderRounds();
    var tabs = [['rounds','⛳','揪球'],['events','🏆','活動'],['create','＋','揪人'],['feed','💬','球友圈'],['my','☺','我的']];
    app.innerHTML = '<header class="top"><div class="brand">FRIENDS <b>GOLF</b><small>球 友 會 · MEMBERS ONLY</small></div>' +
      '<div class="me-chip">' + esc(data.me.nickname) + ' · <b>' + (data.me.sim_avg || '—') + '</b> 桿</div></header>' + body +
      '<nav class="tabbar">' + tabs.map(function (t) { return '<button class="tab' + (t[0] === 'create' ? ' make' : '') + (ui.tab === t[0] || (ui.tab === 'admin' && t[0] === 'my') ? ' on' : '') + '" data-tab="' + t[0] + '"><span class="ic">' + t[1] + '</span>' + t[2] + '</button>'; }).join('') + '</nav>';
    window.scrollTo(0, keepY);
  }
  function go(tab) { ui.tab = tab; render(); window.scrollTo(0, 0); if (tab === 'admin' && !adminMembers) loadAdminMembers(); }

  var bg = document.getElementById('sheetBg'), sheet = document.getElementById('sheet');
  function openSheet(html) { sheet.innerHTML = html; bg.classList.add('show'); }
  function closeSheet() { bg.classList.remove('show'); }
  bg.addEventListener('click', function (e) { if (e.target === bg) closeSheet(); });

  function findRound(id) { return data.rounds.filter(function (r) { return r.id === id; })[0]; }
  function detail(r) {
    var c = courseInfo(r), open = seatsLeft(r), can = !r.my_status && open > 0 && r.host_id !== myId();
    var host = r.members.filter(function (m) { return m.id === r.host_id; })[0] || {};
    var lvWarn = r.level && r.level !== levelOf(data.me.sim_avg) ? '<br>⚠️ 主揪希望程度 <b>' + esc(r.level) + '</b>，你的模擬器平均為 ' + (data.me.sim_avg || '未登錄') + '。' : '';
    openSheet('<h3>' + esc(c.name) + '</h3><p class="sub">' + dateLabel(r.play_date) + ' · 開球 ' + esc(r.tee_time) + (c.area ? ' · ' + esc(c.area) : '') + '</p>' +
      '<div class="kv"><span>同組球友</span><b>' + r.members.map(function (m) { return esc(m.nickname) + (m.sim_avg ? '（' + m.sim_avg + '）' : ''); }).join('、') + (r.companions ? '＋同行友人 ' + r.companions + ' 位' : '') + '</b></div>' +
      '<div class="kv"><span>空位</span><b>' + open + ' 位</b></div>' +
      '<div class="kv"><span>每人預估</span><b style="color:var(--gold)">' + money(r.cost) + '</b></div>' +
      '<div class="kv"><span>共乘</span><b>' + (r.carpool ? esc(r.carpool) : '各自前往') + '</b></div>' +
      (r.note ? '<div class="kv"><span>主揪的話</span><b>' + esc(r.note) + '</b></div>' : '') +
      '<div class="rules" style="margin:14px 0">申請後由主揪 <b>' + esc(host.nickname || '') + '</b> 確認，結果會用 LINE 通知你。<br>費用在球場各自支付。確定後開球 48 小時內退出 −3°、放鳥 −5°。<a href="#" data-mrules>球品溫度規則</a>' + lvWarn + '</div>' +
      '<div class="actions"><button class="btn btn-ghost" data-close>關閉</button>' + (can ? '<button class="btn btn-gold" data-apply="' + r.id + '">送出申請</button>' : '') + '</div>');
  }
  function compose() {
    openSheet('<h3>分享下場紀錄</h3><p class="sub">球友圈只有會員看得到</p><form id="postForm" class="form" style="padding:0">' +
      '<div class="field"><label>球場</label><select name="course_id">' + C.options(C.idByName('北投國華高爾夫俱樂部'), 'all', false) + '</select></div>' +
      '<div class="field"><label>桿數</label><input name="score" type="number" inputmode="numeric" min="50" max="200" required placeholder="例：95"></div>' +
      '<div class="field"><label>同組球友（用空格分隔，最多 3 位）</label><input name="with" placeholder="例：阿明 Kevin"></div>' +
      '<div class="field"><label>心得</label><textarea name="body" maxlength="300" required placeholder="今天打得如何？"></textarea></div>' +
      '<div class="actions"><button type="button" class="btn btn-ghost" data-close>取消</button><button class="btn btn-gold" type="submit">發佈</button></div></form>');
  }
  function rename() {
    openSheet('<h3>修改暱稱</h3><form id="renameForm" class="form" style="padding:0"><div class="field"><input name="nickname" maxlength="12" required value="' + esc(data.me.nickname) + '"></div>' +
      '<div class="actions"><button type="button" class="btn btn-ghost" data-close>取消</button><button class="btn btn-gold" type="submit">儲存</button></div></form>');
  }
  function share(r) {
    var c = courseInfo(r), open = seatsLeft(r);
    var link = LIVE ? 'https://liff.line.me/' + CFG.LIFF_ID + '?r=' + r.id : location.href.split('#')[0] + '#r=' + r.id;
    var text = '⛳ Friends Golf 球友會揪球\n' + dateLabel(r.play_date) + ' ' + r.tee_time + '｜' + c.name + '\n每人約 ' + money(r.cost) +
      (r.carpool ? '｜共乘：' + r.carpool : '') + '\n還缺 ' + open + ' 位，會員請點 👉 ' + link;
    if (LIVE && liff.isApiAvailable && liff.isApiAvailable('shareTargetPicker')) {
      liff.shareTargetPicker([{ type:'text', text:text }]).then(function (res) { if (res) toast('已分享'); }).catch(function () { toast('分享失敗'); });
    } else window.open('https://line.me/R/msg/text/?' + encodeURIComponent(text), '_blank');
  }

  // ───────── 事件 ─────────
  document.addEventListener('click', function (e) {
    var t = e.target.closest('button,[data-close],[data-mrules]'); if (!t || !data && !t.closest('#gateForm')) return;
    var d = t.dataset;
    if (d.tab || d.go) go(d.tab || d.go);
    else if (d.fregion) { ui.region = d.fregion; ui.course = 'all'; render(); }
    else if (d.fwhen) { ui.when = d.fwhen; render(); }
    else if (d.detail) detail(findRound(d.detail));
    else if (d.apply) { closeSheet(); run(call('apply', { round_id:d.apply }), '已送出申請，主揪確認後會 LINE 通知你'); }
    else if (d.withdraw) run(call('withdraw', { round_id:d.withdraw }), '已取消申請');
    else if (d.leave) { if (confirm(lateMsg(d.leave, '確定要退出這場球局？'))) run(call('leave', { round_id:d.leave }), deltaMsg('已退出球局')); }
    else if (d.cancel) { if (confirm(lateMsg(d.cancel, '確定要取消這場球局？會通知所有已加入的球友。'))) run(call('cancel', { round_id:d.cancel }), deltaMsg('球局已取消')); }
    else if (d.praise) { var pp = d.praise.split('|'); run(call('praise', { round_id:pp[0], member_id:pp[1] }), '已送出好評 👍'); }
    else if (d.noshow) { var pn = d.noshow.split('|'); if (confirm('確定回報「' + pn[2] + '」沒有出現？對方球品溫度會 −5°，並收到 LINE 通知。')) run(call('report_noshow', { round_id:pn[0], member_id:pn[1] }), '已回報'); }
    else if (d.mrules !== undefined) { e.preventDefault(); mannerRules(); }
    else if (d.accept || d.decline) { var p = (d.accept || d.decline).split('|'); run(call('decide', { round_id:p[0], member_id:p[1], accept:!!d.accept }), d.accept ? '已接受，已 LINE 通知對方' : '已婉拒'); }
    else if (d.share) share(findRound(d.share));
    else if (d.ejoin) run(call('event_join', { event_id:d.ejoin }), '報名成功！');
    else if (d.eleave) run(call('event_leave', { event_id:d.eleave }), '已取消報名');
    else if (d.edel) { if (confirm('確定刪除這個活動？已報名資料也會一併刪除。')) run(call('admin_delete_event', { event_id:d.edel }), '已刪除活動'); }
    else if (d.like) run(call('like_toggle', { post_id:d.like }));
    else if (d.compose !== undefined) compose();
    else if (d.rename !== undefined) rename();
    else if (d.mreload !== undefined) { adminMembers = null; render(); loadAdminMembers(); }
    else if (d.seg === 'ekind') { syncEvent(); edraft.kind = d.val; render(); }
    else if (d.seg) { syncDraft(); draft[d.seg] = d.seg === 'have' ? Number(d.val) : d.val; render(); }
    else if (d.tag) { syncDraft(); var k = draft.tags.indexOf(d.tag); if (k >= 0) draft.tags.splice(k, 1); else if (draft.tags.length < 3) draft.tags.push(d.tag); render(); }
    else if (d.reset !== undefined) { if (confirm('重設所有示範資料？')) call('reset').then(function () { location.reload(); }); }
    else if (d.close !== undefined) closeSheet();
  });

  function hoursUntil(r) { return (new Date(r.play_date + 'T' + r.tee_time + ':00+08:00') - new Date()) / 3600000; }
  function lateMsg(id, base) { var r = findRound(id); return r && hoursUntil(r) < 48 ? base + '\n\n⚠️ 距離開球不到 48 小時，球品溫度會 −3°。' : base; }
  function deltaMsg(base) { return function (out) { return out && out.manner_delta ? base + '（球品溫度 ' + out.manner_delta + '°）' : base; }; }

  function syncEvent() {
    var f = document.getElementById('eventForm'); if (!f) return;
    edraft.title = f.title.value; edraft.course_id = f.course_id.value; edraft.event_date = f.event_date.value; edraft.tee = f.tee.value;
    edraft.cap = Number(f.cap.value) || edraft.cap; edraft.fee = Number(f.fee.value) || 0; edraft.description = f.description.value;
  }

  document.addEventListener('change', function (e) {
    var t = e.target;
    if (t.id === 'fCourse') { ui.course = t.value; render(); }
    else if (t.name === 'course_id' && t.form && t.form.id === 'createForm') { syncDraft(); render(); }
    else if (t.dataset && t.dataset.manner) {
      call('admin_set_member', { member_id:t.dataset.manner, manner:Number(t.value) })
        .then(function () { var m = adminMembers.filter(function (x) { return x.id === t.dataset.manner; })[0]; if (m) m.manner = Number(t.value); toast('已更新球品溫度'); return refresh(); })
        .catch(function (err) { toast(errMsg(err)); });
    }
    else if (t.dataset && t.dataset.simavg) {
      var v = t.value.trim();
      call('admin_set_member', { member_id:t.dataset.simavg, sim_avg: v === '' ? '' : Number(v) })
        .then(function () { var m = adminMembers.filter(function (x) { return x.id === t.dataset.simavg; })[0]; if (m) m.sim_avg = v === '' ? null : Number(v); toast('已儲存'); return refresh(); })
        .catch(function (err) { toast(errMsg(err)); });
    }
  });
  document.addEventListener('input', function (e) {
    if (e.target.id === 'mq') { ui.adminQ = e.target.value; var pos = e.target.selectionStart; render(); var q = document.getElementById('mq'); q.focus(); q.setSelectionRange(pos, pos); }
  });

  document.addEventListener('submit', function (e) {
    e.preventDefault();
    var f = e.target;
    if (f.id === 'gateForm') {
      var btn = f.querySelector('button'); btn.disabled = true;
      call('register', { phone:f.phone.value, nickname:f.nickname.value.trim() })
        .then(function () { return refresh(); }).then(function () { toast('歡迎加入 Friends Golf 球友會！'); openDeepLink(); })
        .catch(function (err) { btn.disabled = false; toast(errMsg(err)); });
    } else if (f.id === 'createForm') {
      syncDraft();
      var c = C.byId(draft.course_id);
      var params = { course_id:draft.course_id, course_name: c ? c.name : (draft.courseName.trim() || '其他球場'), play_date:draft.play_date, tee_time:draft.tee_time,
        have:draft.have, cost:draft.cost, carpool:draft.carpool.trim(), level:draft.level, tags:draft.tags.slice(), note:draft.note.trim() };
      run(call('create_round', params).then(function (out) {
        draft.tags = []; draft.note = ''; draft.carpool = ''; ui.tab = 'rounds'; ui.region = 'all'; ui.course = 'all'; ui.when = 'mine'; window.scrollTo(0, 0); return out;
      }), function (out) { return out && out.demo_applicant ? '已發佈！示範：' + out.demo_applicant + ' 送出了申請，請到卡片上確認' : '已發佈！分享到 LINE 揪更快'; });
    } else if (f.id === 'postForm') {
      var pc = C.byId(f.course_id.value);
      closeSheet();
      run(call('create_post', { course_id:f.course_id.value, course_name:pc ? pc.name : '', score:Number(f.score.value),
        with_names:f.with.value.split(/\s+/).filter(Boolean).slice(0, 3), body:f.body.value.trim() }), '已分享到球友圈');
    } else if (f.id === 'renameForm') {
      closeSheet(); run(call('update_profile', { nickname:f.nickname.value.trim() }), '已更新暱稱');
    } else if (f.id === 'eventForm') {
      syncEvent();
      var ec = C.byId(edraft.course_id);
      run(call('admin_create_event', { kind:edraft.kind, title:edraft.title.trim(), course_id:edraft.course_id, course_name:ec ? ec.name : '',
        event_date:edraft.event_date, tee:edraft.tee, cap:edraft.cap, fee:edraft.fee, description:edraft.description.trim() })
        .then(function (o) { edraft.title = ''; edraft.description = ''; return o; }), '活動已建立');
    } else if (f.id === 'importForm') {
      var rows = f.rows.value.split(/\r?\n/).map(function (l) { var x = l.split(/[,\t，]/); return { phone:(x[0] || '').trim(), name:(x[1] || '').trim() }; })
        .filter(function (r) { return r.phone; });
      if (!rows.length) { toast('請貼上名單'); return; }
      call('admin_import_members', { rows:rows }).then(function (o) { toast('已匯入 ' + o.imported + ' 位' + (o.skipped ? '，略過 ' + o.skipped + ' 筆格式錯誤' : '')); adminMembers = null; render(); loadAdminMembers(); })
        .catch(function (err) { toast(errMsg(err)); });
    }
  });

  boot();
})();

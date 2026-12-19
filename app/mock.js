// 示範模式的假後端：與 supabase/functions/api 相同的 action 介面，資料存在 localStorage。
// 設定 config.js 後就不會載入使用。
(function () {
  var KEY = 'fg_club_mock_v1';
  var C = window.FG_COURSES;
  function ymd(d) { return d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2); }
  function addDays(n) { var d = new Date(); d.setHours(0,0,0,0); d.setDate(d.getDate()+n); return d; }
  function nextDow(n, dow) { var d = addDays(n); while (d.getDay() !== dow) d.setDate(d.getDate()+1); return ymd(d); }
  function uid() { return 'x' + Math.random().toString(36).slice(2, 10); }
  function err(code) { var e = new Error(code); e.code = code; throw e; }

  function seed() {
    var M = [['阿明',92],['小美',104],['Kevin',86],['Jason',95],['Amy',99],['老王',83],['Eric',89],['Vivian',101],['志豪',78],['佩珊',97],['Leo',90],['Tina',96],['Sam',88],['Ivy',108]];
    var members = M.map(function (m, i) { return { id:'m'+i, nickname:m[0], sim_avg:m[1], manner:36.5, is_admin:false, phone:'09000000'+('0'+i).slice(-2) }; });
    function mid(n) { for (var i=0;i<members.length;i++) if (members[i].nickname===n) return members[i].id; }
    function round(id, date, tee, course, mem, cost, carpool, level, tags, note) {
      var cid = C.idByName(course);
      return { id:id, host_id:mid(mem[0]), course_id:cid, course_name:course, play_date:date, tee_time:tee, size:4, companions:0, cost:cost,
               carpool:carpool, level:level, tags:tags, note:note, status:'open',
               rm: mem.map(function (n) { return { member_id:mid(n), status:'accepted' }; }) };
    }
    return {
      me: null, members: members,
      rounds: [
        round('r1', ymd(addDays(2)), '06:42', '北投國華高爾夫俱樂部', ['阿明','Jason'], 3200, '北投旗艦店 05:40 出發，可載 2 人', '90~100', ['早場','打完聚餐'], '平日早場，打完回台北吃早午餐'),
        round('r2', ymd(addDays(4)), '11:30', '臺灣高爾夫俱樂部', ['小美'], 3800, '', '100+', ['新手友善','輕鬆打'], '第三次下場，希望找有耐心的球友一起'),
        round('r3', nextDow(3,6), '07:15', '東華高爾夫俱樂部', ['老王','志豪','Kevin'], 4500, '', '80~90', ['認真打'], '週末好不容易訂到，缺一位，節奏偏快'),
        round('r4', nextDow(8,0), '12:10', '林口高爾夫俱樂部', ['佩珊','Vivian'], 3500, '台北車站 10:30', '90~100', ['女生友善'], ''),
        round('r6', nextDow(10,6), '08:20', '長庚高爾夫俱樂部', ['Amy','Jason'], 4200, '北投旗艦店 06:50 出發', '90~100', ['打完聚餐'], '桃園長庚，週末場'),
        round('r5', ymd(addDays(13)), '06:30', '北投國華高爾夫俱樂部', ['Eric'], 3200, '', '80~90', ['早場'], '')
      ],
      events: [
        { id:'e1', kind:'月例賽', title:'Friends Golf 月例賽・國華', course_id:C.idByName('北投國華高爾夫俱樂部'), course_name:'北投國華高爾夫俱樂部',
          event_date:ymd(addDays(16)), tee:'06:30 出發', cap:24, fee:3600,
          description:'旗艦店主辦。新新貝利亞計分、分組由店家依模擬器平均桿數安排。賽後頒獎聚餐（費用另計）。',
          signups:['阿明','Kevin','老王','志豪','Eric','Jason','佩珊','Vivian','Amy','小美','Leo','Tina','Sam','Ivy'].map(mid) },
        { id:'e2', kind:'新手下場團', title:'教練陪打・第一次下場', course_id:C.idByName('臺灣高爾夫俱樂部'), course_name:'臺灣高爾夫俱樂部',
          event_date:ymd(addDays(23)), tee:'11:00', cap:8, fee:4800,
          description:'模擬器平均 105 桿以上、還沒下過場的會員優先。教練全程陪打，教你球場禮儀與節奏，含教練費。',
          signups:['小美','Vivian','Ivy'].map(mid) }
      ],
      posts: [
        { id:'p1', author_id:mid('老王'), course_id:C.idByName('東華高爾夫俱樂部'), course_name:'東華高爾夫俱樂部', score:84, played_on:ymd(addDays(-2)),
          with_names:['志豪','Kevin','Eric'], body:'東華今天果嶺很快，三推兩次 😂 跟模擬器差最多的就是推桿，週三去店裡練推桿。', likes:[mid('阿明'),mid('Kevin')], created_at:addDays(-2).toISOString() },
        { id:'p2', author_id:mid('小美'), course_id:C.idByName('臺灣高爾夫俱樂部'), course_name:'臺灣高爾夫俱樂部', score:112, played_on:ymd(addDays(-5)),
          with_names:['佩珊','Vivian'], body:'第二次下場！跟模擬器上練的一樣，開球終於沒有 OB 了，謝謝兩位學姊一路教 🙏', likes:[mid('佩珊'),mid('Vivian'),mid('阿明'),mid('Amy')], created_at:addDays(-5).toISOString() }
      ]
    };
  }

  var db;
  function load() { try { db = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { db = null; } if (!db) db = seed(); }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) {} }
  function mem(id) { for (var i=0;i<db.members.length;i++) if (db.members[i].id===id) return db.members[i]; }
  function pub(m) { return m ? { id:m.id, nickname:m.nickname, sim_avg:m.sim_avg } : null; }
  function round(id) { for (var i=0;i<db.rounds.length;i++) if (db.rounds[i].id===id && db.rounds[i].status==='open') return db.rounds[i]; err('round_not_found'); }
  function acc(r) { return r.rm.filter(function (x) { return x.status==='accepted'; }); }
  function left(r) { return r.size - r.companions - acc(r).length; }
  function me() { if (!db.me) err('not_registered'); return mem(db.me); }

  var A = {
    whoami: function () { return { bound: !!db.me, line_name: '' }; },
    register: function (p) {
      if (!/^0?9\d{8}$/.test(String(p.phone||'').replace(/\D/g,''))) err('bad_phone');
      var m = { id:uid(), nickname:(p.nickname||'球友').slice(0,12), sim_avg:94, manner:36.5, is_admin:true, phone:p.phone };
      db.members.push(m); db.me = m.id; return { ok:true };
    },
    feed: function () {
      var m = me(), today = ymd(addDays(0));
      return {
        me: { id:m.id, nickname:m.nickname, sim_avg:m.sim_avg, manner:m.manner, is_admin:m.is_admin, rounds_played:3 },
        rounds: db.rounds.filter(function (r) { return r.status==='open' && r.play_date >= today; })
          .sort(function (a,b) { return (a.play_date+a.tee_time).localeCompare(b.play_date+b.tee_time); })
          .map(function (r) {
            var mine = r.rm.filter(function (x) { return x.member_id===m.id; })[0];
            return { id:r.id, host_id:r.host_id, course_id:r.course_id, course_name:r.course_name, play_date:r.play_date, tee_time:r.tee_time,
              size:r.size, companions:r.companions, cost:r.cost, carpool:r.carpool, level:r.level, tags:r.tags, note:r.note,
              members: acc(r).map(function (x) { return pub(mem(x.member_id)); }),
              applicants: r.host_id===m.id ? r.rm.filter(function (x) { return x.status==='applied'; }).map(function (x) { return pub(mem(x.member_id)); }) : [],
              my_status: mine ? mine.status : null };
          }),
        events: db.events.filter(function (e) { return e.event_date >= today; }).map(function (e) {
          var o = JSON.parse(JSON.stringify(e)); o.signups = e.signups.map(function (id) { return pub(mem(id)); }); return o; }),
        posts: db.posts.slice().sort(function (a,b) { return b.created_at.localeCompare(a.created_at); }).map(function (p) {
          var o = JSON.parse(JSON.stringify(p)); o.author = pub(mem(p.author_id)); return o; })
      };
    },
    update_profile: function (p) { me().nickname = String(p.nickname||'').slice(0,12) || me().nickname; return { ok:true }; },
    create_round: function (p) {
      var m = me(), have = Number(p.have)||1;
      var r = { id:uid(), host_id:m.id, course_id:p.course_id, course_name:p.course_name, play_date:p.play_date, tee_time:p.tee_time, size:4,
        companions:have-1, cost:Number(p.cost)||0, carpool:p.carpool||'', level:p.level||'', tags:p.tags||[], note:p.note||'', status:'open',
        rm:[{ member_id:m.id, status:'accepted' }] };
      // 示範：Kevin 立刻送出申請，讓主揪可以試「接受／婉拒」
      var k = db.members.filter(function (x) { return x.nickname==='Kevin'; })[0];
      if (k) r.rm.push({ member_id:k.id, status:'applied' });
      db.rounds.push(r); return { id:r.id, demo_applicant:'Kevin' };
    },
    apply: function (p) { var r = round(p.round_id), m = me(); if (left(r) <= 0) err('full');
      r.rm = r.rm.filter(function (x) { return x.member_id!==m.id; }); r.rm.push({ member_id:m.id, status:'applied' }); return { ok:true }; },
    withdraw: function (p) { var r = round(p.round_id), m = me(); r.rm = r.rm.filter(function (x) { return !(x.member_id===m.id && x.status==='applied'); }); return { ok:true }; },
    leave: function (p) { var r = round(p.round_id), m = me(); r.rm = r.rm.filter(function (x) { return x.member_id!==m.id; }); return { ok:true }; },
    cancel: function (p) { var r = round(p.round_id); if (r.host_id!==me().id) err('forbidden'); r.status = 'cancelled'; return { ok:true }; },
    decide: function (p) { var r = round(p.round_id); if (r.host_id!==me().id) err('forbidden');
      var x = r.rm.filter(function (y) { return y.member_id===p.member_id && y.status==='applied'; })[0]; if (!x) err('no_application');
      if (p.accept && left(r) <= 0) err('full'); x.status = p.accept ? 'accepted' : 'declined'; return { ok:true }; },
    event_join: function (p) { var e = db.events.filter(function (x) { return x.id===p.event_id; })[0], m = me();
      if (e.signups.indexOf(m.id) < 0) { if (e.signups.length >= e.cap) err('full'); e.signups.push(m.id); } return { ok:true }; },
    event_leave: function (p) { var e = db.events.filter(function (x) { return x.id===p.event_id; })[0], m = me();
      e.signups = e.signups.filter(function (id) { return id!==m.id; }); return { ok:true }; },
    create_post: function (p) { db.posts.push({ id:uid(), author_id:me().id, course_id:p.course_id, course_name:p.course_name, score:Number(p.score),
      played_on:ymd(addDays(0)), with_names:p.with_names||[], body:p.body, likes:[], created_at:new Date().toISOString() }); return { ok:true }; },
    like_toggle: function (p) { var po = db.posts.filter(function (x) { return x.id===p.post_id; })[0], id = me().id, i = po.likes.indexOf(id);
      if (i >= 0) po.likes.splice(i,1); else po.likes.push(id); return { ok:true }; },
    admin_members: function () { return db.members.map(function (m) { return { id:m.id, phone:m.phone, name:'', nickname:m.nickname, sim_avg:m.sim_avg, is_admin:m.is_admin, line_user_id:m.id===db.me?'U-demo':null, manner:m.manner }; }); },
    admin_set_member: function (p) { var m = mem(p.member_id); if (p.sim_avg !== undefined) m.sim_avg = p.sim_avg===''||p.sim_avg===null ? null : Number(p.sim_avg); return { ok:true }; },
    admin_import_members: function (p) { var n = 0; (p.rows||[]).forEach(function (r) { n++; db.members.push({ id:uid(), nickname:null, sim_avg:null, manner:36.5, is_admin:false, phone:r.phone }); }); return { imported:n, skipped:0 }; },
    admin_create_event: function (p) { db.events.push({ id:uid(), kind:p.kind||'活動', title:p.title, course_id:p.course_id, course_name:p.course_name,
      event_date:p.event_date, tee:p.tee||'', cap:Number(p.cap), fee:Number(p.fee)||0, description:p.description||'', signups:[] }); return { ok:true }; },
    admin_delete_event: function (p) { db.events = db.events.filter(function (e) { return e.id!==p.event_id; }); return { ok:true }; },
    reset: function () { db = seed(); return { ok:true }; }
  };

  window.FG_MOCK = {
    call: function (action, params) {
      load();
      return new Promise(function (resolve, reject) {
        setTimeout(function () {
          try { var fn = A[action]; if (!fn) err('unknown_action'); var out = fn(params || {}); save(); resolve(JSON.parse(JSON.stringify(out))); }
          catch (e) { reject(e); }
        }, 120);
      });
    }
  };
})();

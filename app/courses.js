// 全台營運中高爾夫球場（來源：維基百科「台灣高爾夫球場列表」，不含已停業球場）
// 格式：縣市|鄉鎮區|名稱|洞數。新增球場請加在最後面，不要改動既有順序（id 依序為 c1、c2…，已存進資料庫）。
(function () {
  var COURSE_DATA = '新北市|淡水區|臺灣高爾夫俱樂部|18;新北市|淡水區|揮皇高爾夫俱樂部（原新淡水球場）|18;新北市|淡水區|大屯高爾夫球場|18;新北市|淡水區|北投國華高爾夫俱樂部|18;新北市|林口區|八里國際高爾夫俱樂部|18;新北市|林口區|美麗華高爾夫俱樂部|36;新北市|林口區|林口高爾夫俱樂部|27;新北市|林口區|幸福高爾夫俱樂部|27;新北市|林口區|東華高爾夫俱樂部|18;新北市|石門區|黃金海岸高爾夫球場（原北海球場）|18;新北市|石門區|濱海高爾夫俱樂部|18;新北市|萬里區|翡翠高爾夫俱樂部|18;桃園市|蘆竹區|台北高爾夫俱樂部|36;桃園市|蘆竹區|統帥高爾夫俱樂部|18;桃園市|蘆竹區|第一高爾夫俱樂部|36;桃園市|蘆竹區|永漢高爾夫俱樂部|18;桃園市|龜山區|長庚高爾夫俱樂部|27;桃園市|龜山區|東方高爾夫俱樂部|18;桃園市|楊梅區|楊梅高爾夫俱樂部|18;桃園市|楊梅區|揚昇高爾夫鄉村俱樂部|18;桃園市|龍潭區|桃園高爾夫俱樂部|27;桃園市|龍潭區|龍潭高爾夫俱樂部|18;桃園市|大溪區|大溪高爾夫俱樂部|27;新竹縣|新豐鄉|新竹高爾夫俱樂部|27;新竹縣|湖口鄉|再興高爾夫俱樂部|18;新竹縣|關西鎮|山溪地高爾夫俱樂部|18;新竹縣|關西鎮|立益高爾夫俱樂部|18;新竹縣|關西鎮|老爺關西高爾夫俱樂部|18;新竹縣|關西鎮|旭陽高爾夫俱樂部|18;新竹縣|寶山鄉|寶山高爾夫俱樂部|18;苗栗縣|頭屋鄉|皇家高爾夫俱樂部|18;苗栗縣|苑裡鎮|全國高爾夫俱樂部|18;台中市|北屯區|台中國際高爾夫球場|27;台中市|太平區|鴻禧太平高爾夫俱樂部|9;台中市|霧峰區|霧峰高爾夫俱樂部|18;台中市|豐原區|豐原高爾夫俱樂部|18;台中市|清水區|空軍清泉崗高爾夫俱樂部|18;彰化縣|彰化市|彰化高爾夫俱樂部|18;彰化縣|大村鄉|台豐高爾夫俱樂部|18;南投縣|南投市|南峰高爾夫俱樂部|18;南投縣|南投市|中興新村高爾夫球場|9;南投縣|名間鄉|松柏嶺高爾夫俱樂部|18;嘉義縣|番路鄉|棕梠湖高爾夫俱樂部|18;嘉義縣|水上鄉|嘉光高爾夫俱樂部|9;台南市|東山區|斑芝花高爾夫俱樂部（原永安球場）|27;台南市|官田區|嘉南高爾夫俱樂部|18;台南市|新化區|台南高爾夫俱樂部|18;台南市|大內區|南寶高爾夫俱樂部|27;台南市|關廟區|南一高爾夫俱樂部|18;高雄市|大樹區|觀音山高爾夫俱樂部|18;高雄市|大樹區|信誼高爾夫俱樂部|18;高雄市|田寮區|大崗山高爾夫俱樂部|18;高雄市|左營區|海軍高爾夫俱樂部|9;高雄市|旗山區|大衛營高爾夫俱樂部|9;屏東縣|高樹鄉|山湖觀高爾夫球場（原台鳳球場）|27;宜蘭縣|礁溪鄉|礁溪高爾夫俱樂部|18;花蓮縣|花蓮市|花蓮高爾夫俱樂部|18';
  var REGIONS = [
    { id:'north',   name:'北北基桃', counties:['臺北市','新北市','基隆市','桃園市'] },
    { id:'zhumiao', name:'竹苗',     counties:['新竹縣','新竹市','苗栗縣'] },
    { id:'central', name:'中彰投',   counties:['台中市','臺中市','彰化縣','南投縣'] },
    { id:'south1',  name:'雲嘉南',   counties:['雲林縣','嘉義縣','嘉義市','台南市','臺南市'] },
    { id:'south2',  name:'高屏',     counties:['高雄市','屏東縣'] },
    { id:'east',    name:'宜花東',   counties:['宜蘭縣','花蓮縣','台東縣','臺東縣'] }
  ];
  function regionOf(county) { for (var i=0;i<REGIONS.length;i++) if (REGIONS[i].counties.indexOf(county)>=0) return REGIONS[i].id; return ''; }
  var COURSES = COURSE_DATA.split(';').map(function (row, i) {
    var f = row.split('|'), name = f[2].replace(/（.*?）/g, '');
    return { id:'c'+(i+1), county:f[0], district:f[1], name:name, full:f[2], holes:+f[3], region:regionOf(f[0]), area:f[0]+f[1] };
  });
  function byId(id) { for (var i=0;i<COURSES.length;i++) if (COURSES[i].id===id) return COURSES[i]; return null; }
  function idByName(name) { for (var i=0;i<COURSES.length;i++) if (COURSES[i].name===name) return COURSES[i].id; return 'other'; }
  // 依地區 → 縣市分組的 <option>
  function options(sel, regionId, withOther) {
    var html = '';
    REGIONS.forEach(function (rg) {
      if (regionId && regionId !== 'all' && rg.id !== regionId) return;
      rg.counties.forEach(function (ct) {
        var cs = COURSES.filter(function (c) { return c.county === ct; }); if (!cs.length) return;
        html += '<optgroup label="'+rg.name+'・'+ct+'">' + cs.map(function (c) {
          return '<option value="'+c.id+'"'+(c.id===sel?' selected':'')+'>'+c.full+'（'+c.district+'・'+c.holes+'洞）</option>'; }).join('') + '</optgroup>';
      });
    });
    if (withOther) html += '<option value="other"'+(sel==='other'?' selected':'')+'>其他球場（自行輸入）</option>';
    return html;
  }
  window.FG_COURSES = { list:COURSES, regions:REGIONS, byId:byId, idByName:idByName, options:options };
})();

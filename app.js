(function(){
'use strict';
var D = window.DATA || {venues:[],zones:{}};
var cards = Array.prototype.slice.call(document.querySelectorAll('#list .card'));
var count = document.getElementById('count');
var f = {zone:document.getElementById('f-zone'), tone:document.getElementById('f-tone'), green:document.getElementById('f-green')};
var colors = {ok:'#1d6b3a', maybe:'#2a5fa8', no:'#a3302a', unk:'#6b6b6b'};
var markers = {}, map = null, group = null;

function tone(v){var s=v.status; if(s.indexOf('разрешено')===0)return 'ok'; if(s.indexOf('можно')===0)return 'maybe'; if(s.indexOf('нет')===0)return 'no'; return 'unk';}
function visible(c){
  if (f.zone.value && c.dataset.zone !== f.zone.value) return false;
  if (f.tone.value && c.dataset.tone !== f.tone.value) return false;
  if (f.green.value && +c.dataset.dd > +f.green.value) return false;
  return true;
}
function apply(){
  var n = 0;
  cards.forEach(function(c){
    var ok = visible(c); c.hidden = !ok; if (ok) n++;
    var m = markers[c.dataset.id];
    if (m && group){ if (ok) group.addLayer(m); else group.removeLayer(m); }
  });
  count.textContent = 'Показано заведений: ' + n + ' из ' + cards.length + '.';
  if (map && group && n){ try{ map.fitBounds(group.getBounds().pad(0.15)); }catch(e){} }
}
Object.keys(f).forEach(function(k){ f[k].addEventListener('change', apply); });
document.getElementById('filters').addEventListener('reset', function(){ setTimeout(apply,0); });

function focusCard(id){
  cards.forEach(function(c){ c.classList.toggle('active', c.dataset.id===id); });
  var c = cards.filter(function(x){return x.dataset.id===id;})[0];
  if (c && !c.hidden){ c.scrollIntoView({block:'nearest'}); }
}
document.getElementById('list').addEventListener('click', function(e){
  var b = e.target.closest('.showmap'); if (!b) return;
  var m = markers[b.dataset.id];
  if (m && map){ map.setView(m.getLatLng(), 17); m.openPopup(); }
  focusCard(b.dataset.id);
});

function initMap(){
  if (!window.L){ document.getElementById('mapfail').hidden = false; return; }
  map = L.map('map',{scrollWheelZoom:false}).setView([55.76,37.6],11);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© участники OpenStreetMap'}).addTo(map);
  group = L.featureGroup().addTo(map);
  D.venues.filter(function(v){return v.in_frame;}).forEach(function(v){
    var t = tone(v);
    var m = L.circleMarker([v.lat,v.lon],{radius:8,color:'#fff',weight:2,fillColor:colors[t],fillOpacity:.95});
    m.bindPopup('<b>'+v.name+'</b><br>'+v.status+'<br>'+v.address);
    m.on('click', function(){ focusCard(v.id); });
    markers[v.id] = m; group.addLayer(m);
  });
  Object.keys(D.zones).forEach(function(k){
    var z = D.zones[k];
    L.marker([z.anchor_lat,z.anchor_lon],{title:z.anchor_name}).addTo(map).bindPopup('<b>Зелёный якорь:</b> '+z.anchor_name+'<br>'+z.green_rules);
  });
  apply();
}
function loadLeaflet(){
  var s = document.createElement('script');
  s.src = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js';
  s.onload = initMap; s.onerror = function(){ document.getElementById('mapfail').hidden = false; };
  document.head.appendChild(s);
}
apply();
loadLeaflet();
})();

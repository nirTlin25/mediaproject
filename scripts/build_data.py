#!/usr/bin/env python3
"""Сборка публикуемых таблиц из сырых выгрузок. Запуск: python3 scripts/build_data.py (из папки site/)."""
import csv, json, math, statistics as st, os, sys
RAW = os.path.join(os.path.dirname(__file__), 'raw')
OUT = os.path.join(os.path.dirname(__file__), '..', 'data')
CHECK_DATE = '2026-12-04'

def hav(lat1, lon1, lat2, lon2):
    R = 6371000; r = math.radians
    p = r(lat2-lat1); l = r(lon2-lon1)
    a = math.sin(p/2)**2 + math.cos(r(lat1))*math.cos(r(lat2))*math.sin(l/2)**2
    return 2*R*math.asin(math.sqrt(a))

ZONES = json.load(open(os.path.join(RAW, 'zones.json'), encoding='utf-8'))
DOGAREAS = json.load(open(os.path.join(RAW, 'dog_areas.json'), encoding='utf-8'))
SITECHECK = json.load(open(os.path.join(RAW, 'site_checks.json'), encoding='utf-8'))
rows = json.load(open(os.path.join(RAW, 'rows_a.json'), encoding='utf-8')) + json.load(open(os.path.join(RAW, 'rows_b.json'), encoding='utf-8'))

EXCLUDE_CATS = {'стриптиз-клуб'}
CHAINS = ('Караваев', 'Додо', 'Бургер Кинг', 'Му-Му', 'Chaihona', 'Теремок', 'Каравай', 'Hey Bro')

def label_class(lbl, flag=0):
    if lbl and lbl.startswith('запрещено'): return 'запрещено'
    if lbl: return 'разрешено'
    if flag: return 'флаг «можно с собакой»'
    return 'нет метки'

def status(lbl, dogflag, chk):
    if chk and chk['result'] == 'explicit_allowed':
        return 'разрешено (подтверждено на сайте заведения)'
    lc = label_class(lbl, dogflag)
    if lbl and lbl.startswith('запрещено') and dogflag:
        return 'неясно (метки карты противоречат друг другу)'
    if lc == 'запрещено':
        return 'нет (по метке карты)'
    if lc == 'разрешено':
        return 'можно (по метке карты, на сайте не подтверждено)'
    if lc.startswith('флаг'):
        return 'можно (по флагу карты, без условий)'
    return 'неясно (нет данных)'

venues = []
for z, vid, name, cat, addr, lat, lon, d, lbl, dogflag, site in rows:
    zone = ZONES[z]
    in_frame = cat not in EXCLUDE_CATS
    areas = [a for a in DOGAREAS if a['zone'] == z]
    nd = min(hav(lat, lon, a['lat'], a['lon']) for a in areas)
    chk = SITECHECK.get(vid) or SITECHECK.get('site:' + (site or '')) 
    sresult = chk['result'] if chk else ('no_site' if not site else 'not_checked')
    venues.append({
        'id': 'Y' + vid, 'zone': z, 'zone_name': zone['name'], 'name': name, 'category': cat, 'address': addr,
        'lat': round(lat, 6), 'lon': round(lon, 6),
        'dist_anchor_m': round(hav(lat, lon, zone['anchor_lat'], zone['anchor_lon'])),
        'dist_nearest_dog_area_m': round(nd),
        'map_pet_label': lbl, 'map_label_class': label_class(lbl, dogflag), 'map_dog_flag': int(bool(dogflag)),
        'own_site_url': site, 'own_site_check': sresult, 'own_site_note': (chk or {}).get('note', ''),
        'status': status(lbl, dogflag, chk) if in_frame else 'вне рамки (не заведение общепита)',
        'in_frame': int(in_frame), 'chain': int(any(c in name for c in CHAINS)),
        'check_date': CHECK_DATE,
        'evidence': 'карточка Яндекс.Карт' + ('; главная страница сайта заведения' if sresult in ('silent', 'explicit_allowed') else ''),
        'card_url': 'https://yandex.ru/maps/org/' + vid + '/',
        'route_url': 'https://yandex.ru/maps/?rtext=%s,%s~%s,%s&rtt=pd' % (zone['anchor_lat'], zone['anchor_lon'], lat, lon),
    })
assert len({v['id'] for v in venues}) == len(venues), 'дубли id'
# дубль по имени+адресу
assert len({(v['name'], v['address']) for v in venues}) == len(venues), 'дубль имя+адрес'

fields = list(venues[0].keys())
with open(os.path.join(OUT, 'venues.csv'), 'w', newline='', encoding='utf-8') as f:
    w = csv.DictWriter(f, fieldnames=fields); w.writeheader(); w.writerows(venues)
with open(os.path.join(OUT, 'venues.geojson'), 'w', encoding='utf-8') as f:
    json.dump({'type': 'FeatureCollection', 'features': [
        {'type': 'Feature', 'geometry': {'type': 'Point', 'coordinates': [v['lon'], v['lat']]},
         'properties': {k: v[k] for k in v if k not in ('lat', 'lon')}} for v in venues]}, f, ensure_ascii=False)
json.dump({'zones': ZONES, 'dogAreas': DOGAREAS}, open(os.path.join(OUT, 'zones.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)

# --- расчёты ---
def med(xs): return round(st.median(xs)) if xs else None
res = {'check_date': CHECK_DATE, 'zones': {}, 'total': {}}
def summarize(vs):
    n = len(vs)
    c = {}
    for v in vs: c[v['status']] = c.get(v['status'], 0) + 1
    lab = [v for v in vs if v['map_label_class'] != 'нет метки']
    allowed = [v for v in vs if v['map_label_class'] in ('разрешено',) or v['map_label_class'].startswith('флаг')]
    prohibited = [v for v in vs if v['map_label_class'] == 'запрещено']
    conflict = [v for v in vs if (v['map_pet_label'] or '').startswith('запрещено') and v['map_dog_flag']]
    checked = [v for v in vs if v['own_site_check'] in ('silent', 'explicit_allowed')]
    unreach = [v for v in vs if v['own_site_check'] == 'unreachable']
    explicit = [v for v in vs if v['own_site_check'] == 'explicit_allowed']
    return {
        'n': n, 'status': c,
        'with_map_signal': len(lab), 'map_positive': len(allowed), 'label_prohibited': len(prohibited),
        'no_signal': n - len(lab), 'conflicting_flags': len(conflict),
        'site_checked': len(checked), 'site_unreachable': len(unreach), 'site_explicit_allowed': len(explicit),
        'positive_confirmed_on_site': len([v for v in allowed if v['own_site_check'] == 'explicit_allowed']),
        'median_dist_anchor_m': med([v['dist_anchor_m'] for v in vs]),
        'median_dist_dog_area_m': med([v['dist_nearest_dog_area_m'] for v in vs]),
        'within_400m_anchor': len([v for v in vs if v['dist_anchor_m'] <= 400]),
        'within_400m_dog_area': len([v for v in vs if v['dist_nearest_dog_area_m'] <= 400]),
        'chains': len([v for v in vs if v['chain']]),
    }
fv = [v for v in venues if v['in_frame']]
for z in ZONES:
    res['zones'][z] = summarize([v for v in fv if v['zone'] == z])
res['total'] = summarize(fv)
res['excluded'] = [(v['name'], v['zone'], v['category']) for v in venues if not v['in_frame']]
json.dump(res, open(os.path.join(OUT, 'summary.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
json.dump(venues, open(os.path.join(OUT, 'venues.json'), 'w', encoding='utf-8'), ensure_ascii=False)
# для работы без сервера: тот же набор как JS
with open(os.path.join(OUT, 'data.js'), 'w', encoding='utf-8') as f:
    f.write('window.DATA=' + json.dumps({'venues': venues, 'zones': ZONES, 'dogAreas': DOGAREAS, 'summary': res}, ensure_ascii=False) + ';')
print(json.dumps(res, ensure_ascii=False, indent=1))

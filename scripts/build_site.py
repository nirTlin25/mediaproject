#!/usr/bin/env python3
"""Генерирует index.html из data/venues.json и data/summary.json (числа в тексте не пишутся руками)."""
import json, html, os
ROOT = os.path.join(os.path.dirname(__file__), '..')
V = [v for v in json.load(open(os.path.join(ROOT, 'data/venues.json'), encoding='utf-8'))]
S = json.load(open(os.path.join(ROOT, 'data/summary.json'), encoding='utf-8'))
Z = json.load(open(os.path.join(ROOT, 'data/zones.json'), encoding='utf-8'))['zones']
e = html.escape
F = [v for v in V if v['in_frame']]
T = S['total']
pos = lambda v: v['map_label_class'] == 'разрешено' or v['map_label_class'].startswith('флаг')
npos = T['map_positive']; n = T['n']
pct = lambda a, b: round(100 * a / b) if b else 0

def tone(v):
    s = v['status']
    if s.startswith('разрешено'): return 'ok'
    if s.startswith('можно'): return 'maybe'
    if s.startswith('нет'): return 'no'
    return 'unk'

def card(v):
    site = ('<a href="%s" rel="noopener">сайт заведения</a>' % e(v['own_site_url'])) if v['own_site_url'] else 'сайта в карточке нет'
    chk = {'silent': 'на главной странице правила про собак нет', 'explicit_allowed': 'на сайте есть прямой ответ',
           'unreachable': 'сайт не удалось проверить автоматически', 'not_checked': 'сайт не проверялся',
           'no_site': 'сайта в карточке нет'}[v['own_site_check']]
    note = (' ' + e(v['own_site_note'])) if v['own_site_note'] and v['own_site_check'] == 'explicit_allowed' else ''
    lab = e(v['map_pet_label']) if v['map_pet_label'] else ('флаг «можно с собакой»' if v['map_dog_flag'] else 'метки нет')
    if v['map_pet_label'] and v['map_dog_flag']: lab += ' + флаг «можно с собакой»'
    if not v['in_frame']: return ''
    return ('<li class="card %s" data-id="%s" data-zone="%s" data-tone="%s" data-d="%d" data-dd="%d">'
            '<h3>%s <span class="cat">%s</span></h3>'
            '<p class="st"><b>%s</b></p>'
            '<p>%s · %s</p>'
            '<dl><dt>Метка на карте</dt><dd>%s</dd><dt>Сайт</dt><dd>%s; %s.%s</dd>'
            '<dt>От зелёной зоны</dt><dd>%d м по прямой до «%s»; до ближайшей собачьей площадки %d м по прямой</dd>'
            '<dt>Проверено</dt><dd>%s</dd></dl>'
            '<p class="links"><a href="%s" rel="noopener">карточка на Яндекс.Картах</a> · <a href="%s" rel="noopener">пешеходный маршрут (проверьте сами)</a> '
            '<button type="button" class="showmap" data-id="%s">показать на карте</button></p></li>') % (
        tone(v), e(v['id']), v['zone'], tone(v), v['dist_anchor_m'], v['dist_nearest_dog_area_m'],
        e(v['name']), e(v['category']), e(v['status']), e(v['zone_name']), e(v['address']),
        lab, site, chk, note, v['dist_anchor_m'], e(Z[v['zone']]['anchor_name']), v['dist_nearest_dog_area_m'],
        e(v['check_date']), e(v['card_url']), e(v['route_url']), e(v['id']))

def rowz(z):
    s = S['zones'][z]
    return ('<tr><th scope="row">%s</th><td>%d</td><td>%d (%d%%)</td><td>%d</td><td>%d</td><td>%d</td><td>%d / %d</td><td>%d м</td><td>%d м</td></tr>' % (
        e(Z[z]['name']), s['n'], s['map_positive'], pct(s['map_positive'], s['n']), s['label_prohibited'], s['conflicting_flags'], s['no_signal'],
        s['site_explicit_allowed'], s['map_positive'], s['median_dist_anchor_m'], s['median_dist_dog_area_m']))

# маршруты: критерий прозрачный
routes = []
for z in ('B', 'H', 'L'):
    c = [v for v in F if v['zone'] == z and pos(v) and v['dist_anchor_m'] <= 400 and not (v['map_pet_label'] or '').startswith('запрещено')]
    c.sort(key=lambda v: v['dist_anchor_m'])
    if c: routes.append(c[0])
route_html = ''.join(
    '<li><b>%s</b>: от «%s» до «%s» (%s), %d м по прямой. Статус: %s. <a href="%s" rel="noopener">Открыть пешеходный маршрут</a></li>' % (
        e(r['zone_name']), e(Z[r['zone']]['anchor_name']), e(r['name']), e(r['address']), r['dist_anchor_m'], e(r['status']), e(r['route_url'])) for r in routes)

cards = '\n'.join(card(v) for v in sorted(F, key=lambda v: (v['zone'], v['dist_anchor_m'])))
tab = '\n'.join(rowz(z) for z in ('B', 'H', 'L'))
tot = ('<tr><th scope="row">Все три</th><td>%d</td><td>%d (%d%%)</td><td>%d</td><td>%d</td><td>%d</td><td>%d / %d</td><td>%d м</td><td>%d м</td></tr>' % (
    n, npos, pct(npos, n), T['label_prohibited'], T['conflicting_flags'], T['no_signal'], T['site_explicit_allowed'], npos, T['median_dist_anchor_m'], T['median_dist_dog_area_m']))

page = open(os.path.join(os.path.dirname(__file__), 'template.html'), encoding='utf-8').read()
rep = {'{{CARDS}}': cards, '{{TABLE}}': tab + '\n' + tot, '{{ROUTES}}': route_html, '{{N}}': str(n), '{{NPOS}}': str(npos), '{{PPOS}}': str(pct(npos, n)),
       '{{NPROH}}': str(T['label_prohibited']), '{{NCONF}}': str(T['conflicting_flags']), '{{NNOSIG}}': str(T['no_signal']),
       '{{NEXPL}}': str(T['site_explicit_allowed']), '{{NNEAR}}': str(T['within_400m_dog_area']), '{{PNEAR}}': str(pct(T['within_400m_dog_area'], n)),
       '{{MEDDOG}}': str(T['median_dist_dog_area_m']), '{{DATE}}': S['check_date']}
for k, val in rep.items(): page = page.replace(k, val)
assert '{{' not in page, 'остались плейсхолдеры'
open(os.path.join(ROOT, 'index.html'), 'w', encoding='utf-8').write(page)
print('ok', len(page))
